"""Exercise the complete sighting flow, in a project subpath with external requests blocked."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import tempfile
import threading
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def exercise(browser, base, width, screenshots):
    context=browser.new_context(viewport=dict(width=width,height=900),timezone_id='Asia/Tokyo',
                                permissions=['clipboard-read','clipboard-write'])
    page=context.new_page()
    errors=[]
    external=[]
    def intercept(route):
        url=urlparse(route.request.url)
        if url.hostname=='127.0.0.1' and url.path.startswith('/explainthelight/'):
            return route.continue_()
        if url.path=='/assets/tool-metrics.js':
            return route.fulfill(status=200,body='',content_type='application/javascript')
        external.append(route.request.url)
        if url.path=='/products/noaa-planetary-k-index.json':
            return route.fulfill(json=[dict(time_tag='2026-12-18T00:00:00',Kp=0.33,station_count=8)])
        return route.abort()
    page.route('**/*',intercept)
    page.on('pageerror',lambda exc:errors.append(str(exc)))
    page.goto(base+'?example=manitoba')
    page.wait_for_selector('#report')
    text=page.inner_text
    assert text('#utc')=='2026-09-11 01:12:00 UTC'
    assert '11 s later' in text('#fireball') and '99 km' in text('#fireball')
    assert 'Kp 1 / 9' in text('#magnetic') and 'No suitable orbit' in text('#orbits')
    assert page.get_attribute('#ledger','href')=='https://coolcode.ca/fireballledger/?day=2026-09-11'
    assert '49° NE' in text('#key')
    fits(page)
    page.screenshot(path=screenshots/f'manitoba-{width}.png',full_page=True)
    page.click('#example-storm')
    assert 'Kp 9 / 9' in text('#magnetic')
    assert 'storm' in text('#headline')
    page.click('#example-iss')
    assert '241° SW' in text('#orbits') and 'International Space Station' in text('#orbits')
    assert '2026-12-17 14:11:00 UTC' in text('#utc')
    page.click('#copy')
    page.wait_for_function("document.querySelector('#notice').textContent.startsWith('Copied')")
    saved=page.evaluate('navigator.clipboard.readText()')
    assert '#sighting=' in saved and 'site=vancouver' in saved and 'lat=' not in saved
    page.goto('about:blank')
    page.goto(saved)
    page.wait_for_selector('#report')
    assert '241° SW' in text('#orbits')
    fits(page)
    page.select_option('#site','custom')
    assert not page.is_visible('#report')
    page.fill('#lat','53.825')
    page.fill('#lon','-101.254')
    page.fill('#day','2026-09-11')
    page.fill('#at','01:12:00')
    page.fill('#zone','UTC')
    page.select_option('#shape','streak')
    page.select_option('#direction','NE')
    page.click('#submit')
    assert '99 km' in text('#fireball')
    assert page.is_disabled('#copy')
    assert '-101.254' not in page.url
    with page.expect_download() as download:
        page.click('#save')
    report=Path(download.value.path()).read_text()
    assert '-101.254' in report and '01:12:11 UTC' in report
    page.select_option('#site','toronto')
    page.fill('#at','02:15')
    page.fill('#day','2024-03-10')
    page.click('#submit')
    assert 'skipped' in text('#error')
    page.fill('#day','2024-11-03')
    page.fill('#at','01:30')
    page.click('#submit')
    assert 'twice' in text('#error')
    page.select_option('#fold',index=2)
    page.click('#submit')
    assert '06:30:00 UTC' in text('#utc')
    assert not external, external
    page.fill('#zone','UTC')
    page.fill('#day','2026-12-18')
    page.click('#submit')
    assert 'No Kp reading' in text('#magnetic')
    page.click('#refresh')
    page.wait_for_function("document.querySelector('#update-note').textContent.includes('NOAA loaded')")
    assert 'Kp 0.33' in text('#magnetic') and 'NOAA estimate' in text('#magnetic')
    assert 'saved data retained' in text('#update-note')
    assert len(external)==3 and all('?' not in path for path in external)
    fits(page)
    assert not errors, errors
    context.close()


if __name__=='__main__':
    screenshots=ROOT/'browser-checks'
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        shutil.copytree(ROOT/'dist',Path(tmp)/'explainthelight')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=tmp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
                for width in [360,1280]:
                    exercise(browser,f'http://127.0.0.1:{server.server_port}/explainthelight/',width,screenshots)
                    print('Passed',width)
                browser.close()
        finally:
            server.shutdown()
