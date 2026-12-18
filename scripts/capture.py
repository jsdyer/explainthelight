"""Save a dated archive, explicitly invoked outside of the offline build."""
from datetime import date, datetime, timedelta, timezone
import argparse
import hashlib
import json
import math
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
SYMBOLS = "0123456789abcdefghijklmnopqr"


def parse_kp(raw):
    """One digit per 3-hour bin. All Kp steps in GFZ's series are thirds."""
    first = None
    days = []
    for line in raw.decode().splitlines():
        if line.startswith("#") or not line.strip():
            continue
        row = line.split()
        when = date(*map(int, row[:3]))
        if first is None:
            first = when
        if len(row) != 28 or when != first + timedelta(days=len(days)) or int(row[3]) != (when - date(1932,1,1)).days:
            raise ValueError(f"Incomplete or nonconsecutive GFZ row at {when}")
        if row[-1] not in ("0", "1", "2"):
            raise ValueError("Unknown Kp flag")
        days.append("P" if row[-1] == "0" else "D")
        for kp in map(float, row[7:15]):
            if kp == -1:
                days[-1] += "_"
            elif 0 <= kp <= 9 and abs(kp - round(kp * 3) / 3) < 0.0005:
                days[-1] += SYMBOLS[round(kp * 3)]
            else:
                raise ValueError("Bad Kp step")
    if not days or first != date(1932, 1, 1):
        raise ValueError("Missing start of Kp archive")
    return dict(first=first.isoformat(), last=when.isoformat(), bins="".join(days))


def parse_fireballs(raw):
    src = json.loads(raw)
    if src["signature"] != {"source":"NASA/JPL Fireball Data API","version":"1.2"}:
        raise ValueError("Review new API format")
    fields = src["fields"]
    if int(src["count"]) != len(src["data"]) or len(set(fields)) != len(fields):
        raise ValueError("Incomplete catalogue")
    events = []
    for row in src["data"]:
        r = dict(zip(fields, row, strict=True))
        dt = datetime.strptime(r["date"], "%Y-%m-%d %H:%M:%S")
        for key, side, limit in [("lat","NS",90),("lon","EW",180)]:
            if r[key] is None and r[key+"-dir"] is None:
                continue
            if r[key+"-dir"] not in list(side) or not 0 <= float(r[key]) <= limit:
                raise ValueError(f"Invalid {key}")
            r[key] = float(r[key]) * (1 if r[key+"-dir"] == side[0] else -1)
        if (r["lat"] is None) != (r["lon"] is None):
            raise ValueError("Bad coordinate pair")
        alt = None if r["alt"] is None else float(r["alt"])
        if alt is not None and not 0 <= alt <= 500:
            raise ValueError("Invalid altitude")
        events.append([dt.isoformat()+"Z",r["lat"],r["lon"],alt])
    if not events or len(events) != len({e[0] for e in events}):
        raise ValueError("Missing or ambiguous fireball times")
    return sorted(events)


def parse_orbits(raw):
    data = json.loads(raw)
    datetime.fromisoformat(data["retrieved"].replace("Z","+00:00"))
    ids = set()
    for row in data["objects"]:
        o = row["omm"]
        datetime.fromisoformat(o["EPOCH"].replace("Z","+00:00"))
        if not row["name"] or o["NORAD_CAT_ID"] in ids:
            raise ValueError("Missing or duplicate spacecraft")
        ids.add(o["NORAD_CAT_ID"])
        for field in ["MEAN_MOTION","ECCENTRICITY","INCLINATION","RA_OF_ASC_NODE","ARG_OF_PERICENTER","MEAN_ANOMALY","BSTAR","MEAN_MOTION_DOT","MEAN_MOTION_DDOT"]:
            if not math.isfinite(o[field]):
                raise ValueError("Bad OMM elements")
        if not (0 < o["MEAN_MOTION"] < 20 and 0 <= o["ECCENTRICITY"] < 1):
            raise ValueError("Invalid orbit")
    if not ids:
        raise ValueError("No orbital elements")
    return data


def validate(new, old):
    if new["kp"]["last"] < old["kp"]["last"] or new["fireball"][-1][0] < old["fireball"][-1][0]:
        raise ValueError("Archive ends earlier than the previous edition")
    for key in ["fireball","satellite"]:
        if key == "fireball":
            before, after = ({e[0] for e in d[key]} for d in (old, new))
        else:
            before, after = ({e["omm"]["NORAD_CAT_ID"] for e in d[key]["objects"]} for d in (old,new))
        if before - after:
            raise ValueError("Review removed records in "+key)
    if any(a != "_" and b == "_" for a,b in zip(old["kp"]["bins"],new["kp"]["bins"])):
        raise ValueError("Lost magnetic readings")


def capture(tag, folder):
    date.fromisoformat(tag)
    path = WEB / "editions" / (tag+".json")
    if path.exists():
        raise ValueError("Retained editions are immutable")
    sources = json.loads((WEB/"config.json").read_text())["sources"]
    archive = {"sources":{}, "checked":datetime.now(timezone.utc).isoformat(timespec='seconds')}
    for key, parse in [("fireball",parse_fireballs),("kp",parse_kp),("satellite",parse_orbits)]:
        url = sources[key]
        if folder:
            raw = (folder/key).read_bytes()
        else:
            with urlopen(Request(url, headers={"User-Agent":"CoolCode-ExplainTheLight/1.0 (+https://coolcode.ca/report/?tool=explainthelight)"}),timeout=60) as response:
                raw = response.read(12_000_000)
        archive["sources"][key] = {"url":url, "sha256":hashlib.sha256(raw).hexdigest()}
        archive[key] = parse(raw)
    if len(archive["fireball"]) < 1000 or len(archive["kp"]["bins"]) < 300000:
        raise ValueError("Suspected truncated download")
    index = WEB / "editions.json"
    retained = json.loads(index.read_text()) if index.exists() else []
    if retained:
        if tag <= retained[0]:
            raise ValueError("Use a newer edition date")
        validate(archive,json.loads((path.parent/(retained[0]+".json")).read_text()))
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(archive, separators=(",",":"), allow_nan=False)+"\n")
    index.write_text(json.dumps([tag,*retained])+"\n")
    print(tag,len(archive['fireball']),archive['kp']['last'],len(archive['satellite']['objects']))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("tag", help="YYYY-MM-DD")
    cli.add_argument("--from-dir",type=Path,help="Use original fireball, kp, satellite responses")
    args = cli.parse_args()
    capture(args.tag,args.from_dir)
