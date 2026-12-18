import {gstime, jday, geodeticToEcf, eciToEcf, ecfToLookAngles, json2satrec, propagate} from './vendor/satellite.mjs';

const rad = Math.PI/180;
const hour = 3600000;
export const directions = ['N','NE','E','SE','S','SW','W','NW'];
export const bearing = a=>Math.round(a)%360+'° '+directions[Math.round(a/45)%8];
export function agrees(azimuth, direction) {
  if (!directions.includes(direction) || !Number.isFinite(azimuth)) return null;
  return Math.abs((azimuth-45*directions.indexOf(direction)+540)%360-180)<=45;
}

export function coordinates(latitude, longitude) {
  const lat = Number(latitude), lon = Number(longitude);
  if ([latitude,longitude].some(v=>v == null || !String(v).trim()) ||
      !Number.isFinite(lat) || Math.abs(lat)>90 || !Number.isFinite(lon) || Math.abs(lon)>180)
    throw Error('Enter latitude −90 to 90 and longitude −180 to 180. Use a minus sign for west.');
  return {lat,lon};
}

function observer(place,height=0) {
  return {latitude:place.lat*rad,longitude:place.lon*rad,height};
}
function look(place,ecf) {
  const a=ecfToLookAngles(observer(place),ecf);
  return {az:(a.azimuth/rad+360)%360,el:a.elevation/rad};
}

// US Naval Observatory, https://aa.usno.navy.mil/faq/sun_approx.
// Solar longitude, obliquity and geocentric vector (km) at the selected instant.
function sunlight(date) {
  const d=jday(date)-2451545, g=(357.529+0.98560028*d)*rad;
  const l=(280.459+0.98564736*d+1.915*Math.sin(g)+0.020*Math.sin(2*g))*rad;
  const e=(23.439-0.00000036*d)*rad;
  const r=149597870.7*(1.00014-0.01671*Math.cos(g)-0.00014*Math.cos(2*g));
  return {x:r*Math.cos(l),y:r*Math.sin(l)*Math.cos(e),z:r*Math.sin(l)*Math.sin(e)};
}
export function solar(place,time) {
  const date=new Date(time);
  return look(place,eciToEcf(sunlight(date),gstime(date)));
}

function inShadow(p,s) {
  const dist=Math.hypot(s.x,s.y,s.z);
  const behind=-(p.x*s.x+p.y*s.y+p.z*s.z)/dist;
  if(behind<=0) return false;
  const radius=6378.137-behind*(695700-6378.137)/dist;
  return Math.hypot(p.x+behind*s.x/dist,p.y+behind*s.y/dist,p.z+behind*s.z/dist)<radius;
}

export function fireball(place,event) {
  const [stamp,lat,lon,alt]=event;
  const at=Date.parse(stamp);
  if(lat===null || lon===null) return {at};
  const a=Math.sin((lat-place.lat)*rad/2)**2+
    Math.cos(lat*rad)*Math.cos(place.lat*rad)*Math.sin((lon-place.lon)*rad/2)**2;
  const km=12742*Math.asin(Math.sqrt(Math.min(1,a)));
  const {az,el}=look(place,geodeticToEcf(observer({lat,lon},alt??0)));
  return {at,lat,lon,alt,km,az:km<0.1?null:az,el:alt===null?null:el};
}

export function magnetic(archive, time) {
  const step = hour*3;
  const selected = Math.floor(time/step)*step;
  const first = Date.parse(archive.kp.first+'T00:00:00Z');
  return Array.from({length:9},(_,i)=>{
    const at=selected+(i-4)*step, index=(at-first)/step;
    const dayOffset=Math.floor(index/8)*9;
    const digit=index<0 ? undefined : archive.kp.bins[dayOffset+1+index%8];
    const kp=digit && digit!=='_' ? parseInt(digit,36)/3 : null;
    const noaa=archive.noaa?.[at];
    if (kp===null && noaa!=null) return {at,kp:noaa,state:'NOAA estimate'};
    return {at,kp,state:kp===null?'Unavailable':archive.kp.bins[dayOffset]==='D'?'GFZ definitive':'GFZ preliminary'};
  });
}

// Prefer the orbital solution nearest the sighting for each object. Reject the
// entire interval if any part would exceed the configured epoch distance.
export function passes(archive, cfg, place, time, tolerance) {
  const eligible=new Map();
  for(const set of [archive.satellite,archive.orbits].filter(Boolean)) {
    for(const {name,omm} of set.objects){
      const age=Math.abs(time-Date.parse(omm.EPOCH));
      if(age+tolerance>cfg.maxOrbitHours*hour || !Number.isFinite(age))continue;
      const previous=eligible.get(omm.NORAD_CAT_ID);
      if(!previous || age<previous.age)
        eligible.set(omm.NORAD_CAT_ID,{age,name,omm,retrieved:set.retrieved});
    }
  }
  const matches=[],tested=[];
  for (const row of eligible.values()) {
    const rec=json2satrec(row.omm);
    let best, failed=false;
    for(let t=time-tolerance;t<=time+tolerance;t+=10000){
      const date=new Date(t), state=propagate(rec,date);
      if(!state?.position){ failed=true;break; }
      const gmst=gstime(date);
      const {az,el}=look(place,eciToEcf(state.position,gmst));
      if(!Number.isFinite(el)){failed=true;break;}
      if(el<cfg.minElevation)continue;
      const sun=sunlight(date);
      if(look(place,eciToEcf(sun,gmst)).el > -6 || inShadow(state.position,sun)) continue;
      const delta=Math.abs(t-time);
      if(!best || delta<best.delta)
        best={...row,delta,at:t,az,el};
    }
    if(failed) continue;
    tested.push(row);
    if(best)matches.push(best);
  }
  return {tested,matches:matches.sort((a,b)=>a.delta-b.delta)};
}

export function check(archive,cfg,place,time,minutes) {
  if(!Number.isInteger(minutes) || minutes<1 || minutes>60)throw Error('Choose a window of 1 to 60 minutes.');
  const tolerance=60000*minutes;
  const events=archive.fireball.filter(r=> Math.abs(Date.parse(r[0])-time)<=tolerance)
    .map(r=>fireball(place,r)).sort((a,b)=>Math.abs(a.at-time)-Math.abs(b.at-time));
  return {events,mag:magnetic(archive,time),sat:passes(archive,cfg,place,time,tolerance),sun:solar(place,time)};
}

export function headline({events,mag,sat,sun},direction,shape) {
  const event=events.find(e=>e.el!=null && e.el>0 && agrees(e.az,direction)!==false);
  const orbit=sat.matches.find(e=>agrees(e.az,direction)!==false);
  const storm=mag[4].kp>=5 && sun.el<0;
  if(event && ['streak','unknown'].includes(shape))return 'A fireball fits the window';
  if(orbit && ['glide','unknown'].includes(shape))return 'A sunlit pass fits the window';
  if(storm && ['curtain','unknown'].includes(shape))return 'A storm was in progress';
  if(event || orbit || storm)return 'The clues point different ways';
  if(events.length)return 'A time match needs a closer look';
  if(sat.matches.length)return 'Check the direction of the pass';
  return 'No clear match';
}
