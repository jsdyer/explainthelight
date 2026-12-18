import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {agrees,bearing,check,coordinates,fireball,headline,magnetic,passes,solar} from '../web/model.mjs';
import {instants,utc} from '../web/time.mjs';
import {ledger,noaa,orbits} from '../web/updates.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../web/'+name+'.json',import.meta.url)));
const config=read('config');
const archive=read('editions/2026-12-18');
const ms=Date.parse('2026-09-11T01:12:00Z');
const place=id=>config.places.find(p=>p.id===id);
const pas=place('the-pas');
test('different local dates and the UTC day identify the same instant',()=>{
  for(const [d,t,z] of [['2026-09-10','20:12',pas.zone],['2026-09-10','22:12:00','America/Halifax'],
    ['2026-09-11','01:12','UTC'],['2026-09-11','06:57','Asia/Kathmandu']])
    assert.deepEqual(instants(d,t,z),[ms]);
  assert.equal(utc(ms),'2026-09-11 01:12:00 UTC');
});
test('DST gaps and repeated hours are never silently mapped',()=>{
  assert.throws(()=>instants('2024-03-10','02:15','America/Toronto'),/skipped/);
  assert.deepEqual(instants('2024-11-03','01:30','America/Toronto').map(utc),
    ['2024-11-03 05:30:00 UTC','2024-11-03 06:30:00 UTC']);
  assert.equal(utc(instants('2026-12-17','07:11','America/Vancouver')[0]),'2026-12-17 14:11:00 UTC');
  assert.equal(utc(instants('2026-12-17','07:11','America/Edmonton')[0]),'2026-12-17 13:11:00 UTC');
  assert.throws(()=>instants('2026-02-30','01:10','UTC'));
  assert.throws(()=>instants('2026-12-10','25:11','UTC'));
  assert.throws(()=>instants('2026-12-10','03:00','Moon/Station'));
});
test('the archived Manitoba peak matches the source and geometry',()=>{
  const result=check(archive,config,pas,ms,5);
  const [e]=result.events;
  assert.equal(e.at-ms,11000);
  assert.deepEqual([e.lat,e.lon,e.alt],[54.4,-100.1,38]);
  assert.equal(Math.round(e.km),99);
  assert.equal(bearing(e.az),'49° NE');
  assert.equal(e.el.toFixed(1),'20.5');
  assert.equal(result.mag[4].kp,1);
  assert.equal(result.sat.tested.length,0);
  assert.match(headline(result,'NE','streak'),/fireball/);
  assert.doesNotMatch(headline(result,'SW','streak'),/fireball/);
  assert.equal(check(archive,config,pas,e.at+60000,1).events.length,1);
  assert.equal(check(archive,config,pas,e.at+61000,1).events.length,0);
  assert.ok(check(archive,config,place('halifax'),ms,5).events[0].el<0);
});
test('missing positions and heights stay unknown',()=>{
  assert.deepEqual(fireball(pas,[new Date(ms).toISOString(),null,null,null]),{at:ms});
  assert.equal(fireball(pas,[new Date(ms).toISOString(),0,0,null]).el,null);
  assert.equal(agrees(355,'N'),true);
  assert.equal(agrees(45,'N'),true);
  assert.equal(agrees(225,'N'),false);
  assert.equal(agrees(null,'SE'),null);
  assert.throws(()=>coordinates('','0'));
  assert.throws(()=>coordinates('0','181'));
  assert.throws(()=>coordinates('NaN','0'));
  assert.deepEqual(coordinates('0','0'),{lat:0,lon:0});
});
test('three-hour UT bins, missing values, GFZ priority and storm example',()=>{
  const t=Date.parse('2024-05-11T01:30Z');
  const m=magnetic(archive,t);
  assert.equal(m[4].kp,9);
  assert.equal(m[5].kp,25/3);
  assert.equal(m[4].state,'GFZ definitive');
  assert.equal(magnetic(archive,Date.parse('2024-05-11T03:00Z'))[4].kp,m[5].kp);
  const beginning=magnetic(archive,Date.UTC(1932,0,1));
  assert.equal(beginning[3].kp,null);
  assert.equal(beginning[4].kp,10/3);
  const later=Date.UTC(2026,11,18);
  assert.equal(magnetic(archive,later)[4].kp,null);
  assert.equal(magnetic({...archive,noaa:{[later]:0}},later)[4].kp,0);
  assert.equal(magnetic({...archive,noaa:{[m[4].at]:0}},t)[4].kp,9);
});
test('ISS geometry near epoch and the historical cutoff',()=>{
  const t=Date.parse('2026-12-17T14:11Z'),p=place('vancouver');
  const out=check(archive,config,p,t,5);
  const iss=out.sat.matches.find(x=>x.omm.NORAD_CAT_ID===25544);
  assert.equal(iss.at,t);
  assert.equal(bearing(iss.az),'241° SW');
  assert.equal(Math.round(iss.el),39);
  assert.equal(Math.round(out.sun.el),-17);
  assert.equal(passes({...archive,orbits:archive.satellite},config,p,t,60000).tested.length,7);
  assert.equal(passes(archive,{...config,maxOrbitHours:1},p,t,60000).tested.some(r=>r.omm.NORAD_CAT_ID===25544),false);
  assert.equal(passes(archive,config,p,t+100*3600000,60000).tested.length,0);
  assert.ok(solar({lat:0,lon:0},Date.parse('2026-03-20T12:00Z')).el>87);
});
test('a new preset works without modifying the model',()=>{
  const newSite={id:'delta',name:'Delta, BC',lat:49.1,lon:-123.0,zone:'America/Vancouver'};
  const custom={...config,places:[...config.places,newSite]};
  assert.ok(check(archive,custom,custom.places.at(-1),ms,5).events[0].km>500);
});
test('reject bad updated records and partial editions',()=>{
  const row={Kp:3,time_tag:'2026-12-17T09:00:00',station_count:8};
  assert.equal(Object.keys(noaa([row])).length,1);
  assert.throws(()=>noaa([row,row]));
  assert.throws(()=>noaa([{...row,Kp:null}]));
  assert.throws(()=>noaa([{...row,Kp:11}]));
  assert.throws(()=>noaa([{...row,time_tag:'2026-12-17T07:00:00'}]));
  assert.equal(orbits(archive.satellite).objects.length,7);
  assert.throws(()=>orbits({...archive.satellite,objects:[...archive.satellite.objects,archive.satellite.objects[0]]}));
  const entry={count:1,capturedAt:'2026-12-18T01:00:00Z'};
  const data={schema:'coolcode.fireball.capture.v1',capturedAt:entry.capturedAt,signature:{source:'NASA/JPL Fireball Data API',version:'1.2'},
    records:[{date:'2026-09-11 01:12:11',lat:'54.4',lon:'100.1','lat-dir':'N','lon-dir':'W',alt:'38.0'}]};
  assert.deepEqual(ledger(data,entry,[]),[['2026-09-11T01:12:11Z',54.4,-100.1,38]]);
  assert.throws(()=>ledger(data,{...entry,count:3},[]));
  assert.throws(()=>ledger(data,entry,archive.fireball));
});
