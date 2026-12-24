// Finds places, gets a driving route, and picks the points to check along it.

const MIN_GAP = 30 * 60;
const MAX_POINTS = 24;

export async function locateStops(stops, fetchFn = fetch) {
  const located = [];
  for (const stop of stops) {
    located.push(stop.lat === undefined ? await locate(stop, fetchFn) : stop);
  }
  return located;
}

async function locate(stop, fetchFn) {
  const response = await fetchFn(`https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(stop.name)}`);
  if (!response.ok) throw new Error('The place search is not answering. Try again in a minute.');
  const found = (await response.json()).features[0];
  if (!found) throw new Error(`Could not find “${stop.name}”. Try a link with a fuller address.`);
  const [lon, lat] = found.geometry.coordinates;
  return { ...stop, lat, lon };
}

export async function getRoute(stops, fetchFn = fetch) {
  const path = stops.map((stop) => `${stop.lon},${stop.lat}`).join(';');
  const response = await fetchFn(`https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson&annotations=duration`);
  const body = await response.json().catch(() => ({}));
  if (body.code === 'NoRoute' || body.code === 'NoSegment') throw new Error('There is no driving route between these places.');
  if (body.code !== 'Ok') throw new Error('The route service is not answering. Try again in a minute.');
  const [route] = body.routes;
  return {
    distance: route.distance,
    duration: route.duration,
    points: timePoints(route.geometry.coordinates, route.legs.flatMap((leg) => leg.annotation?.duration ?? []), route),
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
    samples.push(n === gaps ? points.at(-1) : points[i]);
  }
  return samples;
}

function metresBetween([lon1, lat1], [lon2, lat2]) {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

function sum(numbers) {
  return numbers.reduce((total, number) => total + number, 0);
}
