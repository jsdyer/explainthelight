// Older time-zone databases still turn these clocks back in November 2026.
// The offsets already applied after the last spring transition. See README for sources.
const pacificChange = Date.parse('2026-03-08T10:00:00Z');
const mountainChange = Date.parse('2026-03-08T09:00:00Z');

function fixedHoursWest(zone, time) {
  if (zone === 'America/Vancouver' && time >= pacificChange) return 7;
  if (['America/Edmonton', 'America/Yellowknife'].includes(zone) && time >= mountainChange) return 6;
  return null;
}

export function displayZone(zone, time) {
  const west = fixedHoursWest(zone, time);
  // The IANA Etc/GMT sign is reversed.
  return west === null ? zone : 'Etc/GMT+' + west;
}

export function zoneLabel(zone, time) {
  const west = fixedHoursWest(zone, time);
  return west === null ? zone : zone + ' (UTC−' + west + ')';
}

export function localFormatter(zone, options) {
  const formats = new Map();
  return time => {
    const timeZone = displayZone(zone, time);
    if (!formats.has(timeZone)) formats.set(timeZone, new Intl.DateTimeFormat('en-CA', {...options, timeZone}));
    return formats.get(timeZone).format(time);
  };
}

// Interpret the entered wall clock in its own zone, independently of the browser.
// Derive candidate offsets from both sides of a possible clock change, then
// round-trip each candidate to detect gaps and folds (including half-hour shifts).
export function instants(day, clock, zone) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(clock))
    throw Error('Enter the date and a 24-hour time, for example 20:12:00.');
  const target = day + 'T' + clock + (clock.length===5 ? ':00' : '');
  const nominal = Date.parse(target + 'Z');
  if (!Number.isFinite(nominal) || new Date(nominal).toISOString().slice(0,19) !== target ||
      +day.slice(0,4) < 1932 || +day.slice(0,4) > 2100)
    throw Error('Enter a calendar date from 1932 through 2100.');
  if (!zone) throw Error('Choose UTC or a time zone such as America/Halifax.');
  const wall = ms => {
    let dtf;
    try {
      dtf = new Intl.DateTimeFormat('en-GB', {timeZone:displayZone(zone,ms), hourCycle:'h23',
        year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
    } catch { throw Error('Use UTC or a time zone your browser recognizes, such as America/Halifax.'); }
    const f = Object.fromEntries(dtf.formatToParts(ms).map(({type,value})=>[type,value]));
    return Date.UTC(+f.year,f.month-1,+f.day,+f.hour,+f.minute,+f.second);
  };
  const options = new Set();
  for (const n of [-36,0,36]) {
    const probe = nominal+n*3600000;
    const candidate = nominal - (wall(probe)-probe);
    if (wall(candidate)===nominal) options.add(candidate);
  }
  if (!options.size) throw Error('That local time was skipped by a clock change. Check the clock or use UTC.');
  return [...options].sort((a,b)=>a-b);
}

export const utc = t=>new Date(t).toISOString().slice(0,19).replace('T',' ')+' UTC';
