// Writes the outlines of the US states for the site. Get the packages first:
//   npm pack us-atlas@3 topojson-client@3, and unpack both.
//   node tools/update-states.mjs <us-atlas>/states-10m.json <topojson-client>/src/index.js
// The outlines are the US Census Bureau's, which are in the public domain.

import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const [atlas, client] = process.argv.slice(2);
const { feature } = await import(pathToFileURL(client));
const topology = JSON.parse(await readFile(atlas, 'utf8'));
const TERRITORIES = ['60', '66', '69', '72', '78']; // Their driving rules are not listed.
const states = {};
for (const { id, properties, geometry } of feature(topology, topology.objects.states).features) {
  if (TERRITORIES.includes(id)) continue;
  const areas = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  // No state has a hole. Three decimals are about 100 metres, finer than the outlines.
  states[properties.name] = areas.map(([ring]) => ring.map((corner) => corner.map((degrees) => Number(degrees.toFixed(3)))));
}
await writeFile(new URL('../site/data/states.json', import.meta.url), JSON.stringify(states));
