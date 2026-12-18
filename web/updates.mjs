// Opt-in downloads have fixed endpoints. No sighting, time or position parameters.
const numeric = (value, lo, hi) => typeof value==='number' && Number.isFinite(value) && value>=lo && value<=hi;
function ensure(value){if(!value) throw Error('Unexpected source data');}
function stamp(text) {
  ensure(typeof text==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(text));
  const ms=Date.parse(text);
  ensure(Number.isFinite(ms) && new Date(ms).toISOString().startsWith(text.slice(0,19)));
  return ms;
}
export async function json(url) {
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache',
    signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw Error('Network response '+response.status);
  return response.json();
}
export function noaa(rows){
  ensure(Array.isArray(rows) && rows.length>0);
  const values={};
  for (const row of rows) {
    const key=stamp(row.time_tag+'Z');
    ensure(key%10800000===0 && !(key in values) && numeric(row.Kp,0,9) && row.station_count>0);
    values[key]=row.Kp;
  }
  return values;
}
export function orbits(data) {
  stamp(data.retrieved);
  const ids=new Set();
  ensure(Array.isArray(data.objects) && data.objects.length>0 && data.objects.length<=100);
  for (const {name,omm:o} of data.objects){
    stamp(o.EPOCH);
    ensure(typeof name==='string' && name.length<125 && Number.isInteger(o.NORAD_CAT_ID) &&
      !ids.has(o.NORAD_CAT_ID) && numeric(o.MEAN_MOTION,0.01,20) &&
      numeric(o.ECCENTRICITY,0,0.999) && numeric(o.INCLINATION,0,180));
    for(const key of ['RA_OF_ASC_NODE','ARG_OF_PERICENTER','MEAN_ANOMALY']) ensure(numeric(o[key],0,360));
    for(const key of ['BSTAR','MEAN_MOTION_DOT','MEAN_MOTION_DDOT']) ensure(numeric(o[key],-10,10));
    ids.add(o.NORAD_CAT_ID);
  }
  return data;
}
export function ledger(data, entry, previous) {
  ensure(data.schema==='coolcode.fireball.capture.v1' && data.capturedAt===entry.capturedAt &&
    data.records.length===entry.count && data.signature.version==='1.2' &&
    data.signature.source==='NASA/JPL Fireball Data API');
  const ids=new Set();
  const list=data.records.map(r=>{
    const date=r.date.replace(' ','T')+'Z';
    stamp(date);
    ensure(!ids.has(date)); ids.add(date);
    function coord(key,dirs,limit) {
      if(r[key]===null && r[key+'-dir']===null) return null;
      const sign=dirs.indexOf(r[key+'-dir']);
      ensure(typeof r[key]==='string' && r[key].trim() && r[key+'-dir']?.length===1 &&
        sign>=0 && numeric(+r[key],0,limit));
      return sign===0 ? +r[key] : -r[key];
    }
    const lat=coord('lat','NS',90),lon=coord('lon','EW',180);
    ensure((lat===null)===(lon===null) && (r.alt===null || (r.alt && numeric(+r.alt,0,500))));
    return [date,lat,lon,r.alt===null?null:+r.alt];
  });
  ensure(previous.every(row=>ids.has(row[0])));
  return list.sort((a,b)=>a[0].localeCompare(b[0]));
}
async function recentFireballs(archive){
  const base='/fireballledger/data/';
  const entry=(await json(base+'index.json')).captures[0];
  ensure(/^captures\/\d{8}T\d{6}Z\.json$/.test(entry.file));
  if(stamp(entry.capturedAt)<=Date.parse(archive.checked))return {};
  const fireball=ledger(await json(base+entry.file),entry,archive.fireball);
  return {fireball,fireballChecked:entry.capturedAt};
}
export async function refresh(archive){
  const jobs=[
    recentFireballs(archive),
    json('/satpasses/elements.json').then(data=>({orbits:orbits(data)})),
    json('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json').then(rows=>({noaa:noaa(rows)}))
  ];
  const next={...archive}, messages=[];
  const labels=['Fireball Ledger','Satellite Pass','NOAA'];
  (await Promise.allSettled(jobs)).forEach((outcome,i)=>{
    if(outcome.status==='fulfilled'){
      Object.assign(next,outcome.value);
      messages.push(labels[i]+(Object.keys(outcome.value).length?' loaded':' already covered'));
    } else messages.push(labels[i]+' unavailable, saved data retained');
  });
  return {archive:next,note:messages.join('. ')+'.'};
}
