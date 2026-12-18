import {directions,coordinates,bearing,agrees,check,headline} from './model.mjs';
import {instants,utc} from './time.mjs';
import {json,refresh} from './updates.mjs';

const $=id=>document.getElementById(id);
const val=id=>$(id).value.trim();
const put=(id,text)=>$(id).textContent=text;
const make=(tag,text,cls)=>{
  const el=document.createElement(tag); el.textContent=text;
  if(cls)el.className=cls;
  return el;
};
const day=t=>utc(t).slice(0,10);
const clock=t=>utc(t).slice(11,19);
const kpText=v=>String(+v.toFixed(2));
const fields=['site','day','at','zone','shape','direction','minutes'];
let config,archive,active,editions;
const selectedPlace=()=>config.places.find(p=>p.id===val('site'));
function offset(at,t) {
  const d=Math.abs(at-t)/1000;
  const s=d>=60 ? Math.floor(d/60)+' min '+(d%60)+' s' : d+' s';
  return d===0?'at the entered time':s+(at>t?' later':' earlier');
}
function directionNote(az,dir){
  const fit=agrees(az,dir);
  return fit===null?'':fit?' · fits your direction':' · outside your direction';
}

function paintSky({events,sat,sun},q) {
  const idx=directions.indexOf(q.direction);
  $('sector').setAttribute('visibility',idx<0?'hidden':'visible');
  $('sector').setAttribute('transform','rotate('+idx*45+')');
  $('dots').replaceChildren();
  $('key').replaceChildren();
  put('guide','North up, east right. The rim is the horizon and the centre is overhead.');
  function dot(az,el,label,cls) {
    if(az==null || el==null || el<0)return;
    const r=(90-el)*1.2, angle=az*Math.PI/180;
    const node=document.createElementNS('http://www.w3.org/2000/svg','circle');
    node.setAttribute('cx',r*Math.sin(angle));
    node.setAttribute('cy',-r*Math.cos(angle));
    node.setAttribute('r',6);
    node.setAttribute('class',cls);
    node.setAttribute('stroke','#071128');
    node.setAttribute('stroke-width','2');
    $('dots').append(node);
    $('key').append(make('li',label+' · '+bearing(az)+' / '+el.toFixed(1)+'° high',cls));
  }
  if(idx>=0)$('key').append(make('li','Looking '+q.direction+' ±45°','purple'));
  for(const e of events)dot(e.az,e.el,'Peak','orange');
  for(const s of sat.matches)dot(s.az,s.el,s.omm.NORAD_CAT_ID===25544?'ISS':s.name,'blue');
  if(!$('dots').childElementCount)$('key').append(make('li','No peak or pass to plot.'));
  put('sun','Sun '+Math.abs(sun.el).toFixed(1)+'° '+(sun.el<0?'below':'above')+' the horizon');
  put('sky-title','Compass. '+$('key').innerText+'. '+$('sun').textContent);
}

function paintPeaks({events},q) {
  const target=$('peaks'), records=archive.fireball;
  const start=records[0][0].slice(0,10), end=records.at(-1)[0].slice(0,10);
  target.replaceChildren();
  for(const e of events){
    target.append(make('h4',offset(e.at,q.time)),make('p','Peak '+utc(e.at)+'.'));
    if(e.km==null)target.append(make('p','No reported position. The time alone cannot establish a match.'));
    else{
      const dir=e.az===null?'Overhead':bearing(e.az)+directionNote(e.az,q.direction);
      target.append(make('p',Math.round(e.km).toLocaleString('en-CA')+' km along the ground · '+dir+'.'));
      const altitude=e.el===null?'No altitude reported. Visibility is unknown.':
        e.alt+' km high. '+Math.abs(e.el).toFixed(1)+'° '+(e.el>0?'above':'at or below')+' the geometric horizon.';
      target.append(make('p','Peak at '+e.lat+'°, '+e.lon+'°. '+altitude));
    }
  }
  if(!events.length){
    const outside=day(q.time)<start||day(q.time)>end;
    target.append(make('h4',outside?'Outside the record span':'No timed peak'),
      make('p',outside?'This edition has no detections dated that far.':
        'No peak within ±'+q.minutes+' min. Many meteors go unrecorded.'));
  }
  target.append(make('small',records.length.toLocaleString('en-CA')+' NASA/JPL peaks · '+start+' to '+end+'. Detections may be delayed or revised.'));
  const selected=day(events[0]?.at??q.time);
  $('ledger').href='https://coolcode.ca/fireballledger/?day='+selected;
  put('ledger','Fireball Ledger · '+selected+' UTC ↗︎');
}
function paintMagnetic({mag,sun}) {
  const target=$('kp'), m=mag[4];
  const info=m.kp===null?'No reading for this three-hour interval.':
    (m.kp>=5?'Storm range. ': 'Below storm level. ')+
    (sun.el>=0?'Daylight makes auroras difficult to see.':'Local visibility remains unknown.');
  target.replaceChildren(make('h4',m.kp===null?'No Kp reading':'Kp '+kpText(m.kp)+' / 9'),
    make('p',info),make('p',day(m.at)+' · '+clock(m.at).slice(0,5)+'–'+clock(m.at+10800000).slice(0,5)+' UTC · '+m.state+'.'));
  const chart=make('div','','bars');
  const readings=make('details','');
  readings.append(make('summary','All nine intervals · UTC'));
  for(const v of mag){
    const label=utc(v.at).slice(0,16)+' · '+(v.kp===null?'—':'Kp '+kpText(v.kp))+' · '+v.state;
    const bar=make('div','',v.at===m.at?'chosen':'');
    bar.title=label;
    const rect=make('span','','bar');
    if(v.kp!==null)rect.style.height=Math.max(3,v.kp/9*100)+'%';
    else bar.classList.add('missing');
    const mark=make('small',clock(v.at).slice(0,2));
    bar.append(rect,mark);
    chart.append(bar);
    readings.append(make('small',label));
  }
  chart.setAttribute('aria-hidden','true');
  target.append(chart,make('small','Kp 0–9 · Start hour UTC · Centre is your interval. Hatched bars have no data.'),readings);
}
function paintOrbits({sat},q) {
  const target=$('orbits');
  target.replaceChildren();
  for(const s of sat.matches){
    target.append(make('h4',s.name),make('p',utc(s.at)+' · '+offset(s.at,q.time)+'.'),
      make('p',bearing(s.az)+' · '+s.el.toFixed(1)+'° high'+directionNote(s.az,q.direction)+'.'));
  }
  if(!sat.tested.length){
    const epochs=[archive.satellite,archive.orbits].filter(Boolean).flatMap(group=>
      group.objects.map(x=>Date.parse(x.omm.EPOCH)));
    const near=epochs.sort((a,b)=>Math.abs(a-q.time)-Math.abs(b-q.time))[0];
    target.append(make('h4','No suitable orbit'),make('p','The nearest available orbit is dated '+utc(near)+'. We skip reconstruction outside the ±'+config.maxOrbitHours+' h limit.'));
  }else{
    if(!sat.matches.length)target.append(make('h4','No qualifying pass'));
    target.append(make('p',sat.tested.length+' spacecraft checked. We show the closest qualifying sample in time for each. Other objects may have passed.'));
    const list=make('details','');
    list.append(make('summary','Objects and epochs'));
    for(const row of sat.tested)
      list.append(make('small',row.name+' · NORAD '+row.omm.NORAD_CAT_ID+' · '+utc(Date.parse(row.omm.EPOCH))));
    target.append(list);
  }
  target.append(make('small','CelesTrak via Satellite Pass · Modelled positions only.'));
  const id=sat.matches[0]?.omm.NORAD_CAT_ID;
  $('planner').href='https://coolcode.ca/satpasses/'+(id?'?norad='+id:'');
}

const clues={
  streak:'A streak lasting seconds can be a meteor. Compare the brightest part with the bearing, then check a second camera or witness.',
  curtain:'A shifting curtain or diffuse arc can fit an aurora. Look for changes over several minutes and compare pictures from the same area.',
  glide:'A steadily moving dot that fades can fit a satellite. Check the direction at the quoted time. Aircraft can also look steady from far away.',
  blink:'Regular flashes can come from aircraft or rotating objects. Check local aircraft records and look for a repeating pattern in video.',
  fixed:'A point fixed for minutes could be a planet or star. Compare the same horizon a little later using a sky chart.',
  unknown:'A brief streak, a slowly moving point and a shifting arc suggest different checks. Record the duration, direction and any blinking.'
};
function lead({events,mag,sat},q) {
  const pieces=[];
  if(events.length){
    const e=events[0];
    pieces.push('A sensor recorded peak brightness '+offset(e.at,q.time)+(e.km!=null?' about '+Math.round(e.km).toLocaleString('en-CA')+' km away':'')+'.');
    if(e.el!=null&&e.el<=0)pieces.push('That peak falls below the geometric horizon.');
    else if(agrees(e.az,q.direction)===false)pieces.push('Its bearing differs from yours.');
  }
  if(sat.matches.length)pieces.push(sat.matches[0].name+' met the sunlight and elevation checks in this window.');
  if(mag[4].kp>=5)pieces.push('Kp reached '+kpText(mag[4].kp)+' during this three-hour period. It is a global index.');
  return (pieces.join(' ')||'Records can be missing. Aircraft, planets and most meteors aren’t covered.')+' No identification is certain.';
}

function blank(message){
  active=null;
  $('evidence').hidden=true;
  $('report').hidden=true;
  $('placeholder').hidden=false;
  put('placeholder',message);
}
function investigate(jump=false){
  put('error','');
  try{
    const q=Object.fromEntries(fields.map(id=>[id,val(id)]));
    q.minutes=Number(q.minutes);
    const place=selectedPlace()??{name:'Custom location',...coordinates(val('lat'),val('lon'))};
    const times=instants(q.day,q.at,q.zone);
    const fold=val('fold');
    $('repeat').hidden=times.length===1;
    if(times.length>1){
      $('fold').replaceChildren(new Option('Choose which occurrence',''),...times.map(t=>new Option(utc(t),String(t))));
      if(!times.map(String).includes(fold))throw Error('That time occurs twice. Choose the intended UTC instant.');
      $('fold').value=fold;
    }
    q.time=times.length===1?times[0]:Number(fold);
    const result=check(archive,config,place,q.time,q.minutes);
    $('report').hidden=false;
    $('evidence').hidden=false;
    $('placeholder').hidden=true;
    put('observer',place.name);
    put('utc',utc(q.time));
    put('headline',headline(result,q.direction,q.shape));
    put('lead',lead(result,q));
    put('selection','±'+q.minutes+' min · Saved '+val('edition'));
    paintSky(result,q); paintPeaks(result,q); paintMagnetic(result); paintOrbits(result,q);
    put('clues',clues[q.shape]);
    put('notice',q.site==='custom'?'Link sharing is off for custom locations. Reports include your coordinates.':'Links include the selected city and time. Reports also include coordinates.');
    $('copy').disabled=q.site==='custom';
    active={q,place};
    if(jump && window.matchMedia('(max-width: 800px)').matches)$('summary').focus();
  }catch(error){
    blank('Check your inputs to continue.');
    put('error',error.message);
    if(!$('repeat').hidden)$('fold').focus();
  }
}

function setSite(){
  const p=selectedPlace();
  $('coords').hidden=Boolean(p);
  for(const field of ['lat','lon']){
    $(field).disabled=Boolean(p);
    if(p)$(field).value=p[field];
  }
  if(p)$('zone').value=p.zone;
}
function loadExample(p){
  if(!config.places.some(place=>place.id===p.site))throw Error('Unknown preset location.');
  $('site').value=p.site;
  setSite();
  for(const field of fields){
    if(p[field]==null)continue;
    $(field).value=p[field];
    if(!val(field))throw Error('That link contains an unsupported setting.');
  }
  $('repeat').hidden=true;
  $('fold').replaceChildren(new Option('',String(p.fold??'')));
  for (const button of $('examples').querySelectorAll('button'))
    button.setAttribute('aria-pressed',String(button.id==='example-'+p.id));
  investigate();
}
function save(){
  if(!active)return;
  const {q,place}=active;
  const body=['Explain the Light · https://coolcode.ca/explainthelight/',place.name+' · '+place.lat+', '+place.lon,
    q.day+' '+q.at+' '+q.zone+' · '+q.shape+' · '+q.direction,
    ...['utc','headline','lead','key','sun','selection','peaks','kp','orbits','clues','capture','update-note','method']
      .map(id=>$(id).innerText), 'Check original records and limitations at https://coolcode.ca/explainthelight/#sources',
    'GFZ Kp adapted from Matzka et al. (2021), https://doi.org/10.5880/Kp.0001, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
    'NASA/JPL CNEOS https://cneos.jpl.nasa.gov/fireballs/ · CelesTrak https://celestrak.org/ · NOAA SWPC https://www.swpc.noaa.gov/'];
  const link=document.createElement('a');
  link.download='sky-check-'+q.day+'.txt';
  link.href=URL.createObjectURL(new Blob([body.join('\n\n')],{type:'text/plain'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
async function copy() {
  if(!active||active.q.site==='custom')return;
  const {q}=active;
  const params=new URLSearchParams({edition:val('edition'),fold:q.time});
  fields.forEach(field=>params.set(field,q[field]));
  const url=location.origin+location.pathname+'#sighting='+params;
  try{
    await navigator.clipboard.writeText(url);
    put('notice','Copied city and time. The link opens the saved edition without optional updates.');
  }catch{
    put('notice','Copy this link to the saved edition. Optional updates are excluded.');
    const input=make('input','');
    input.readOnly=true;input.value=url;input.setAttribute('aria-label','Shareable link');
    $('notice').append(input);input.select();
  }
}
function cite(){
  const additional=archive.orbits?' · Additional orbits '+utc(Date.parse(archive.orbits.retrieved)):'';
  const noaa=archive.noaa?' · NOAA intervals through '+utc(Math.max(...Object.keys(archive.noaa))):'';
  put('capture','Fireballs checked '+utc(Date.parse(archive.fireballChecked??archive.checked))+' · GFZ '+archive.kp.first+' to '+archive.kp.last+
    ' · Orbits retrieved '+utc(Date.parse(archive.satellite.retrieved))+additional+noaa+'. ');
  const a=make('a','Saved rows and source hashes ↗︎');
  a.href='./editions/'+val('edition')+'.json';
  $('capture').append(a);
}
async function selectEdition(tag){
  if(!editions.includes(tag) || !/^\d{4}-\d{2}-\d{2}$/.test(tag))throw Error('Saved edition unavailable.');
  const data=await json('./editions/'+tag+'.json');
  archive=data;
  $('edition').value=tag;
  put('update-note','');
  cite();
}
async function start() {
  [config,editions]=await Promise.all([json('./config.json'),json('./editions.json')]);
  for (const place of config.places)$('site').add(new Option(place.name,place.id));
  $('site').add(new Option('My coordinates…','custom'));
  const zones=new Set(['UTC',...config.places.map(p=>p.zone),...Intl.supportedValuesOf?.('timeZone')??[]]);
  for(const zone of zones)$('zones').append(new Option(zone,zone));
  for(const dir of directions)$('direction').add(new Option(dir,dir));
  for(const tag of editions)$('edition').add(new Option(tag,tag));
  for(const p of config.examples){
    const b=make('button',p.title);b.type='button';b.id='example-'+p.id;
    b.addEventListener('click',async()=>{
      try{
        if(p.edition && val('edition')!==p.edition)await selectEdition(p.edition);
        loadExample(p);
        if(innerWidth<=800)$('summary').focus();
      }catch(e){put('error',e.message);}
    });
    $('examples').append(b);
  }
  put('method','We sample every 10 seconds within ±'+config.maxOrbitHours+' hours of the orbit epoch. The object must be at least '+config.minElevation+'° above the horizon in sunlight, with the Sun 6° or more below your horizon. The limit is a screening choice. It does not guarantee accuracy.');
  const params=location.hash.startsWith('#sighting=')?Object.fromEntries(new URLSearchParams(location.hash.slice(10))):null;
  const example=new URLSearchParams(location.search).get('example');
  const chosen=params??config.examples.find(p=>p.id===example)??config.examples[0];
  await selectEdition(chosen.edition??editions[0]);
  $('submit').disabled=false;
  $('form').addEventListener('submit',e=>{e.preventDefault();investigate(true);});
  $('form').addEventListener('input',e=>{
    put('error','');
    if(e.target.id==='site')setSite();
    if(['site','day','at','zone'].includes(e.target.id)){$('repeat').hidden=true;$('fold').replaceChildren();}
    for(const b of $('examples').querySelectorAll('button'))b.setAttribute('aria-pressed','false');
    blank('Press “Check the sky” to compare your new settings.');
  });
  $('save').addEventListener('click',save);
  $('copy').addEventListener('click',copy);
  $('edition').addEventListener('change',async()=>{
    const tag=val('edition');
    const prior=editions.find(x=> $('capture').querySelector('a').href.endsWith('/'+x+'.json'));
    $('edition').value=prior;
    $('edition').disabled=$('refresh').disabled=true;
    try{await selectEdition(tag);investigate();}
    catch {put('update-note','Could not open that edition. Previous records retained.');}
    finally{$('edition').disabled=$('refresh').disabled=false;}
  });
  $('refresh').addEventListener('click',async()=>{
    $('edition').disabled=$('refresh').disabled=true;
    put('update-note','Checking two CoolCode tools and NOAA…');
    try{
      const result=await refresh(archive);
      archive=result.archive;
      put('update-note',result.note);
      cite();if(active)investigate();
    }finally{$('edition').disabled=$('refresh').disabled=false;}
  });
  if(params && !fields.every(id=>params[id]))throw Error('Incomplete shared sighting.');
  loadExample(chosen);
}
start().catch(e=>{
  blank('Could not open this sighting. '+e.message+' ');
  const a=make('a','Open the default example');a.href='./';$('placeholder').append(a);
});
