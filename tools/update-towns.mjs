// Makes the files in site/data/towns/, and the list of US towns that the first page
// searches by name, from GeoNames, which gives its data away under CC BY 4.0. Download https://download.geonames.org/export/dump/cities1000.zip,
// unpack it, then run: node tools/update-towns.mjs path/to/cities1000.txt

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { squareOf } from '../site/js/towns.js';

if (!process.argv[2]) throw new Error('Say where cities1000.txt is.');
const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};
const states = Object.fromEntries(Object.entries(STATES).map(([code, name]) => [code, { name, towns: new Map() }]));
const squares = new Map();
let count = 0;
for (const line of (await readFile(process.argv[2], 'utf8')).split('\n')) {
  // The columns are listed at https://download.geonames.org/export/dump/readme.txt
  const { 1: name, 4: lat, 5: lon, 8: country, 10: state, 14: population } = line.split('\t');
  if (!name || !population) continue;
  // Two decimals are about a kilometre, and the population is in thousands.
  const row = [Number(Number(lat).toFixed(2)), Number(Number(lon).toFixed(2)), name, Math.max(1, Math.round(population / 1000))];
  const square = squareOf(row[0], row[1]);
  if (!squares.has(square)) squares.set(square, []);
  squares.get(square).push(JSON.stringify(row));
  count += 1;
  // Of two towns with one name in a state, only the larger could be told by it.
  const towns = country === 'US' && states[state]?.towns;
  if (towns && !(towns.get(name)?.[3] >= row[3])) towns.set(name, row);
}
// The file has far more, so fewer means it is not the right one.
if (count < 100000) throw new Error(`Found only ${count} towns, so nothing was changed.`);

const folder = new URL('../site/data/towns/', import.meta.url);
await rm(folder, { recursive: true, force: true });
await mkdir(folder, { recursive: true });
for (const [square, rows] of squares) await writeFile(new URL(`${square}.json`, folder), `[\n${rows.sort().join(',\n')}\n]\n`);
const byState = Object.entries(states).map(([code, { name, towns }]) => `${JSON.stringify(code)}:${JSON.stringify({ name, towns: [...towns.values()].sort((a, b) => b[3] - a[3]) })}`);
await writeFile(new URL('../us-towns.json', folder), `{\n${byState.join(',\n')}\n}\n`);
console.log(`Saved ${count} towns in ${squares.size} files.`);
