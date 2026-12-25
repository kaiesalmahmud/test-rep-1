// Refreshes site/data/waffle-houses.json from All the Places, which collects the
// chain's own store pages and gives the data away under CC0.
// Run: node tools/update-waffle-houses.mjs

import { writeFile } from 'node:fs/promises';
import { metresBetween } from '../site/js/route.js';

const get = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  return response.ok ? response.json() : null;
};

const runs = await get('https://data.alltheplaces.xyz/runs/history.json');
if (!runs) throw new Error('All the Places is not answering.');
let features = [];
// The newest run may be unfinished, so go back until one has the whole chain.
for (const { output_url: url } of runs.sort((a, b) => b.run_id.localeCompare(a.run_id)).slice(0, 5)) {
  const data = await get(new URL('output/waffle_house_us.geojson', url)).catch(() => null);
  if (data?.features.length > 1500) {
    features = data.features;
    break;
  }
}
if (!features.length) throw new Error('No recent run has the whole chain, so nothing was changed.');

const tidy = (text) => {
  if (text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/(^|[\s-])[a-z]/g, (start) => start.toUpperCase()).replace(/\b(Nw|Ne|Sw|Se|Us)\b/g, (word) => word.toUpperCase());
};
// Nothing for the usual 24 hours, or null where the hours are not known.
const hours = (text) => {
  if (!text) return [null];
  return text === 'Mo-Su 00:00-24:00' ? [] : [text.replace(/^Mo-Su (\S+)$/, 'daily $1')];
};
// The list can hold an old and a new page for one restaurant. The higher store
// number is the newer page.
const unique = [];
for (const feature of features.sort((a, b) => b.properties.ref - a.properties.ref)) {
  const [lon, lat] = feature.geometry.coordinates;
  if (!unique.some((other) => metresBetween(other.geometry.coordinates, [lon, lat]) < 50)) unique.push(feature);
}
const rows = unique.map(({ geometry, properties: p }) => {
  const [lon, lat] = geometry.coordinates;
  return JSON.stringify([lat, lon, tidy(p['addr:street_address']), tidy(p['addr:city']), p['addr:state'], ...hours(p.opening_hours)]);
}).sort();
await writeFile(new URL('../site/data/waffle-houses.json', import.meta.url), `[\n${rows.join(',\n')}\n]\n`);
console.log(`Saved ${rows.length} places.`);
