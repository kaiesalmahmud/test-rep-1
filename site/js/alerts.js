// Finds official alerts along a route, from the US National Weather Service.

import { metresBetween } from './route.js';

const SERVICE = 'https://api.weather.gov/alerts/active';
const MARGIN = 3600; // Drives run early and late, so alerts count this long before and after.
const PATIENCE = 8000; // ms
// Watches come first, “up to 72 hours in advance”: weather.gov/okx/wwa_definitions
const REACH = 72 * 3600;
const STEP = 1000; // Metres between the places checked against storm areas.
const SAME = 120; // Seconds between two storm areas that count as one.
// These are drawn around a storm, so one can fit between two forecast points.
const STORMS = ['Tornado Warning', 'Severe Thunderstorm Warning', 'Extreme Wind Warning', 'Flash Flood Warning', 'Flood Warning', 'Snow Squall Warning', 'Dust Storm Warning', 'Special Weather Statement'];
const NOT_FOR_ROADS = /marine|small craft|gale|seas|spray|surf|rip current|beach|low water|brisk wind|hurricane force|^storm (warning|watch)$/i;

// Never fails: `missing` counts the questions that got no answer, and `outside`
// the samples that the service does not cover.
export async function getAlerts(points, samples, fetchFn = fetch) {
  const found = new Map();
  const add = (feature, stretches) => {
    const { id, event, messageType } = feature.properties;
    if (!stretches.length || messageType === 'Cancel' || NOT_FOR_ROADS.test(event)) return;
    if (!found.has(id)) found.set(id, { ...readAlert(feature.properties), stretches: [] });
    found.get(id).stretches.push(...stretches);
  };
  const road = fillIn(points);
  let missing = 0;
  let outside = 0;
  const ask = async (query, use) => {
    try {
      const response = await fetchFn(`${SERVICE}?${new URLSearchParams(query)}`, { signal: AbortSignal.timeout(PATIENCE) });
      const body = await response.json();
      if (response.ok) body.features.forEach(use);
      else if (response.status === 400 && /out of bounds/.test(body.detail)) outside += 1;
      else missing += 1;
    } catch {
      missing += 1;
    }
  };
  await Promise.all([
    ask({ status: 'actual', event: STORMS.join() }, (feature) => add(feature, stretchesInside(road, feature.geometry))),
    ...samples.map((sample) => ask({ status: 'actual', point: `${sample.lat.toFixed(4)},${sample.lon.toFixed(4)}` }, (feature) => add(feature, [{ from: sample, to: sample, isSample: true }]))),
  ]);
  return { alerts: [...found.values()], asked: samples.length + 1, missing, outside };
}

function readAlert({ event, severity, senderName, onset, effective, ends, expires, description, instruction, parameters }) {
  // Ends with zeros when it holds until further notice.
  const isOpen = !ends && parameters?.VTEC?.some((code) => code.endsWith('-000000T0000Z/'));
  return {
    event,
    level: alertLevel({ event, severity }),
    sender: senderName,
    start: Date.parse(onset ?? effective) / 1000,
    end: isOpen ? Infinity : Date.parse(ends ?? expires) / 1000,
    // Lines are broken to a fixed width, and paragraphs by an empty line.
    text: [description, instruction].filter(Boolean).join('\n\n').replace(/(\S) *\n(?=\S)/g, '$1 '),
  };
}

// 1 needs care, 2 is hazardous, like the levels of the forecast.
export function alertLevel({ event, severity }) {
  // Flood warnings follow a river for weeks. Sudden floods have their own name.
  const isUrgent = /Warning$/.test(event) && !['Flood Warning', 'Red Flag Warning'].includes(event);
  return isUrgent && ['Severe', 'Extreme'].includes(severity) ? 2 : 1;
}

// The alerts met when leaving at `departure`, one for each kind, with the
// stretches of road it covers. `gap` is the usual time between two samples.
export function alertsAt(alerts, departure, gap) {
  const kinds = new Map();
  for (const { event, level, stretches, ...notice } of alerts) {
    const [first, last] = [notice.start - MARGIN - departure, notice.end + MARGIN - departure];
    const met = stretches
      .filter(({ from, to }) => to.time >= first && from.time <= last)
      .map(({ from, to, isSample }) => ({ isSample, from: from.time < first ? pointAt(first, from, to) : from, to: to.time > last ? pointAt(last, from, to) : to }))
      .sort((a, b) => a.from.time - b.from.time);
    if (!met.length) continue;
    const kind = kinds.get(event) ?? { event, level, stretches: [], notices: [] };
    kinds.set(event, kind);
    kind.level = Math.max(kind.level, level);
    kind.stretches.push(...met);
    kind.notices.push({ ...notice, at: met[0].from });
  }
  for (const kind of kinds.values()) {
    kind.stretches = join(kind.stretches, gap);
    kind.notices.sort((a, b) => a.at.time - b.at.time);
  }
  return [...kinds.values()].sort((a, b) => b.level - a.level || a.stretches[0].from.time - b.stretches[0].from.time);
}

// Whether a time to leave is before the first official alerts for it can come.
export function isTooEarly(departure, now) {
  return departure > now + REACH;
}

// Says that there are no alerts, or what is not known about them. `isEarly` is for a
// drive that is too far ahead for most of them.
export function describeAlerts(alerts, { asked, missing, outside, isPending, isAbroad, isOffline, isEarly }) {
  if (isPending) return 'Checking official alerts…';
  const notes = [];
  const isPart = alerts.length > 0 || (missing > 0 && missing + outside < asked);
  if (isAbroad) notes.push('Official alerts cover the United States only.');
  else if (missing || (isOffline && !alerts.length)) notes.push(`${isPart ? 'Some' : 'Official'} alerts could not be checked. See weather.gov before you leave.`);
  else if (isEarly) notes.push(`Too early for ${alerts.length ? 'other' : 'official'} alerts.`);
  else if (!alerts.length) notes.push('No official alerts for now.');
  if (outside && !isAbroad) notes.push('Alerts cover only the part in the United States.');
  if (isEarly) notes.push('This far ahead, the forecast can still change.');
  return notes.join(' ');
}

// The road between two samples in a row is taken to be covered as well. Storm
// areas have exact edges, so those only join where they meet.
function join(stretches, gap) {
  const joined = [];
  for (const { from, to, isSample } of [...stretches].sort((a, b) => a.from.time - b.from.time)) {
    const last = joined.at(-1);
    // Samples are not spaced exactly evenly.
    if (last && (isSample && last.isSample ? driven(from) - driven(last.to) <= gap * 1.5 : from.time - last.to.time <= SAME)) {
      if (to.time > last.to.time) Object.assign(last, { to, isSample });
    } else {
      joined.push({ from, to, isSample });
    }
  }
  return joined;
}

// Seconds of driving, without the breaks that may be in `time`.
const driven = ({ time, drive = time }) => drive;

function pointAt(time, from, to) {
  return { ...pointBetween((time - from.time) / (to.time - from.time || 1), from, to), time };
}

function pointBetween(part, from, to) {
  const mix = (name) => from[name] + (to[name] - from[name]) * part;
  return { lat: mix('lat'), lon: mix('lon'), time: mix('time'), distance: mix('distance'), ...(from.drive === undefined ? {} : { drive: mix('drive') }) };
}

// Straight roads have few points, so adds some between those far apart.
export function fillIn(points) {
  return points.flatMap((to, i) => {
    if (i === 0) return [to];
    const from = points[i - 1];
    const pieces = Math.ceil(metresBetween([from.lon, from.lat], [to.lon, to.lat]) / STEP);
    const between = Array.from({ length: Math.max(0, pieces - 1) }, (_, n) => pointBetween((n + 1) / pieces, from, to));
    return [...between, to];
  });
}

function stretchesInside(points, geometry) {
  const areas = { Polygon: [geometry?.coordinates], MultiPolygon: geometry?.coordinates }[geometry?.type] ?? [];
  return areas.flatMap(([ring]) => {
    const [lons, lats] = [0, 1].map((i) => ring.map((corner) => corner[i]));
    const [west, east, south, north] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
    const stretches = [];
    let from = null;
    points.forEach((point, i) => {
      const isInside = point.lon >= west && point.lon <= east && point.lat >= south && point.lat <= north && isWithin(point, ring);
      if (isInside && !from) from = point;
      if (from && (!isInside || i === points.length - 1)) {
        stretches.push({ from, to: isInside ? point : points[i - 1] });
        from = null;
      }
    });
    return stretches;
  });
}

// Counts how often a line due east from the point crosses the edge.
export function isWithin({ lat, lon }, ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [[lon1, lat1], [lon2, lat2]] = [ring[i - 1], ring[i]];
    if (lat1 > lat !== lat2 > lat && lon < lon1 + ((lat - lat1) * (lon2 - lon1)) / (lat2 - lat1)) inside = !inside;
  }
  return inside;
}
