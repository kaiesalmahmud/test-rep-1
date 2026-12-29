// Makes the files in site/data/towns/ from GeoNames, which gives its data away
// under CC BY 4.0. Download https://download.geonames.org/export/dump/cities1000.zip,
// unpack it, then run: node tools/update-towns.mjs path/to/cities1000.txt

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { squareOf } from '../site/js/towns.js';

if (!process.argv[2]) throw new Error('Say where cities1000.txt is.');
const squares = new Map();
let count = 0;
for (const line of (await readFile(process.argv[2], 'utf8')).split('\n')) {
  // The columns are listed at https://download.geonames.org/export/dump/readme.txt
  const { 1: name, 4: lat, 5: lon, 14: population } = line.split('\t');
  if (!name || !population) continue;
  // Two decimals are about a kilometre, and the population is in thousands.
  const row = [Number(Number(lat).toFixed(2)), Number(Number(lon).toFixed(2)), name, Math.max(1, Math.round(population / 1000))];
  const square = squareOf(row[0], row[1]);
  if (!squares.has(square)) squares.set(square, []);
  squares.get(square).push(JSON.stringify(row));
  count += 1;
}
// The file has far more, so fewer means it is not the right one.
if (count < 100000) throw new Error(`Found only ${count} towns, so nothing was changed.`);

const folder = new URL('../site/data/towns/', import.meta.url);
await rm(folder, { recursive: true, force: true });
await mkdir(folder, { recursive: true });
for (const [square, rows] of squares) await writeFile(new URL(`${square}.json`, folder), `[\n${rows.sort().join(',\n')}\n]\n`);
console.log(`Saved ${count} towns in ${squares.size} files.`);
