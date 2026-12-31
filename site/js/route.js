// Finds places, gets a driving route, and picks the points to check along it.

const MIN_GAP = 30 * 60;
const MAX_POINTS = 24;
const AROUND = 120; // Seconds.

export async function locateStops(stops, fetchFn = fetch) {
  const located = [];
  for (const stop of stops) {
    located.push(stop.lat === undefined ? await locate(stop, fetchFn) : stop);
  }
  return located;
}

async function locate(stop, fetchFn) {
  const response = await fetchFn(`https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(stop.name)}`, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('The place search is not answering. Try again in a minute.');
  const found = (await response.json()).features[0];
  if (!found) throw new Error(`Could not find “${stop.name}”. Try a link with a fuller address.`);
  const [lon, lat] = found.geometry.coordinates;
  return { ...stop, lat, lon };
}

// The best routes first. Each lists in `unavoided` what it uses, or may use, of
// the roads to avoid.
export async function getRoutes(stops, avoid = [], fetchFn = fetch) {
  try {
    return await askValhalla(stops, avoid, fetchFn);
  } catch {
    // It refuses trips over 1,500 km. OSRM takes those, and explains any other
    // problem, but knows nothing about tolls.
    return [{ ...await getRoute(stops, fetchFn), unavoided: avoid }];
  }
}

async function askValhalla(stops, avoid, fetchFn) {
  const question = {
    locations: stops.map(({ lat, lon }) => ({ lat, lon })),
    costing: 'auto',
    costing_options: { auto: Object.fromEntries(avoid.map((road) => [`use_${road}`, 0])) },
    alternates: 2,
  };
  const url = `https://valhalla1.openstreetmap.de/route?json=${encodeURIComponent(JSON.stringify(question))}`;
  const response = await fetchFn(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('No answer from Valhalla');
  const { trip, alternates = [] } = await response.json();
  return [trip, ...alternates.map((other) => other.trip)].map((option) => readTrip(option, avoid));
}

function readTrip({ legs, summary }, avoid) {
  const uses = { tolls: summary.has_toll, highways: summary.has_highway };
  const coordinates = [];
  const durations = [];
  const roads = new Map();
  const legEnds = [];
  for (const { shape, maneuvers } of legs) {
    const line = decodeLine(shape);
    // Each leg starts where the one before it ended.
    coordinates.push(...(coordinates.length ? line.slice(1) : line));
    for (const { begin_shape_index: begin, end_shape_index: end, time, length, street_names: [road] = [] } of maneuvers) {
      const lengths = line.slice(begin, end).map((point, i) => metresBetween(point, line[begin + i + 1]));
      const total = sum(lengths) || 1;
      durations.push(...lengths.map((metres) => (time * metres) / total));
      if (road) {
        const name = road.replace(/ (North|South|East|West)$/, '').replace(/^I (?=\d)/, 'I-');
        roads.set(name, (roads.get(name) ?? 0) + length);
      }
    }
    legEnds.push(coordinates.length - 1);
  }
  // The two longest roads, in the order they are driven.
  const main = [...roads.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([name]) => name);
  const total = { distance: summary.length * 1000, duration: summary.time };
  const points = timePoints(coordinates, durations, total);
  return {
    name: [...roads.keys()].filter((name) => main.includes(name)).join(' and '),
    tolls: uses.tolls,
    unavoided: avoid.filter((road) => uses[road]),
    ...total,
    points,
    // Where the route meets the stops on the way.
    via: legEnds.slice(0, -1).map((i) => points[i]),
  };
}

// Reads a line written as differences in millionths of a degree.
function decodeLine(text) {
  const line = [];
  let next = 0;
  const read = () => {
    let value = 0;
    let shift = 0;
    let bits;
    do {
      bits = text.charCodeAt(next++) - 63;
      value |= (bits & 31) << shift;
      shift += 5;
    } while (bits >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  let lat = 0;
  let lon = 0;
  while (next < text.length) {
    lat += read();
    lon += read();
    line.push([lon / 1e6, lat / 1e6]);
  }
  return line;
}

export async function getRoute(stops, fetchFn = fetch) {
  const path = stops.map((stop) => `${stop.lon},${stop.lat}`).join(';');
  const response = await fetchFn(`https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson&annotations=duration`, { signal: AbortSignal.timeout(15000) });
  const body = await response.json().catch((error) => {
    if (error instanceof SyntaxError) return {};
    throw error;
  });
  if (body.code === 'NoRoute' || body.code === 'NoSegment') throw new Error('There is no driving route between these places.');
  if (body.code !== 'Ok') throw new Error('The route service is not answering. Try again in a minute.');
  const [route] = body.routes;
  const points = timePoints(route.geometry.coordinates, route.legs.flatMap((leg) => leg.annotation?.duration ?? []), route);
  let time = 0;
  const legEnds = route.legs.map((leg) => (time += leg.duration));
  return {
    name: '',
    tolls: false,
    distance: route.distance,
    duration: route.duration,
    points,
    via: legEnds.slice(0, -1).map((end) => points.find((point) => point.time >= end - 1) ?? points.at(-1)),
  };
}

// Gives each point on the line the seconds and metres travelled to reach it.
export function timePoints(coordinates, durations, total) {
  const lengths = coordinates.slice(1).map((point, i) => metresBetween(coordinates[i], point));
  const length = sum(lengths) || 1;
  // Without one duration per piece of road, assume a steady speed.
  const seconds = durations.length === lengths.length ? durations : lengths.map((metres) => metres / length);
  const scaleTime = total.duration / (sum(seconds) || 1);
  const scaleLength = total.distance / length;
  let time = 0;
  let distance = 0;
  return coordinates.map(([lon, lat], i) => {
    if (i > 0) {
      time += seconds[i - 1] * scaleTime;
      distance += lengths[i - 1] * scaleLength;
    }
    return { lat, lon, time, distance };
  });
}

// Start, end, and evenly spaced times between: every half hour, or further
// apart on long trips so the weather service gets a bounded request.
export function samplePoints(points, duration) {
  const gaps = Math.max(1, Math.min(MAX_POINTS - 1, Math.ceil(duration / MIN_GAP)));
  const samples = [];
  let i = 0;
  for (let n = 0; n <= gaps; n++) {
    const target = (duration * n) / gaps;
    while (i < points.length - 1 && points[i].time < target) i++;
    const [before, after] = [points[Math.max(0, i - 1)], points[i]];
    // A straight road has no corner to stand at.
    const point = n === gaps ? points.at(-1) : after.time <= target ? after : pointBetween((target - before.time) / (after.time - before.time), before, after);
    samples.push({ ...point, heading: headingAt(points, point.time) });
  }
  return samples;
}

// A place on a straight piece of road, a `part` of the way along it.
export function pointBetween(part, from, to) {
  const mix = (name) => from[name] + (to[name] - from[name]) * part;
  const lon = mix('lon');
  // Across the line where 180 degrees east is 180 west, the short way is the other one.
  const turn = Math.abs(to.lon - from.lon) > 180 ? 360 * Math.sign(from.lon) : 0;
  const across = lon + turn * part;
  return { lat: mix('lat'), lon: Math.abs(across) > 180 ? across - turn : across, time: mix('time'), distance: mix('distance'), ...(from.drive === undefined ? {} : { drive: mix('drive') }) };
}

// The way the road goes around a time, over a few minutes, since one bend says
// little about the wind.
function headingAt(points, time) {
  const from = points.findLast((point) => point.time <= time - AROUND) ?? points[0];
  const to = points.find((point) => point.time >= time + AROUND) ?? points.at(-1);
  return headingFrom(from, to);
}

// Degrees clockwise from north.
export function headingFrom(from, to) {
  const rad = Math.PI / 180;
  const [lat1, lat2, turn] = [from.lat * rad, to.lat * rad, (to.lon - from.lon) * rad];
  return Math.atan2(Math.sin(turn) * Math.cos(lat2), Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(turn)) / rad;
}

export function metresBetween([lon1, lat1], [lon2, lat2]) {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

function sum(numbers) {
  return numbers.reduce((total, number) => total + number, 0);
}
