import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { OWN, endsOf, isNamed, loadTowns, readTowns, searchTowns, townsLink, townsOf } from '../site/js/town-search.js';
import { parseDirectionsLink, MissingStartError } from '../site/js/link.js';

const states = JSON.parse(await readFile(new URL('../site/data/us-towns.json', import.meta.url), 'utf8'));
const towns = readTowns(states);
const find = (text) => searchTowns(towns, text).map(({ label }) => label);

test('has the towns of every state, each once and with its place', () => {
  assert.equal(Object.keys(states).length, 51);
  assert.ok(towns.length > 15000, `${towns.length} towns`);
  assert.equal(new Set(towns.map(({ label }) => label)).size, towns.length);
  for (const { lat, lon, label, size } of towns) assert.ok(lat > 18 && lat < 72 && lon > -180 && lon < -66 && size >= 1, label);
  // Close to another state, on an island and at the end of a road.
  for (const label of ['Grand Forks, ND', 'Bristol, TN', 'Ketchikan, AK', 'Fort Myers Beach, FL', 'Key West, FL']) assert.ok(towns.some((town) => town.label === label), label);
});

test('has the largest town first, and the one whose whole name was typed before it', () => {
  assert.equal(find('portl')[0], 'Portland, OR');
  assert.ok(find('Portland').includes('Portland, ME'));
  assert.equal(find('york')[0], 'York, PA');
  assert.equal(find('new york')[0], 'New York City, NY');
  assert.ok(find('barbara').includes('Santa Barbara, CA'));
  assert.ok(find('a').length <= 5);
});

test('takes a state, short or long, with or without a comma', () => {
  for (const text of ['Portland, ME', 'portland me', 'Portland Maine', ' portland,maine ']) assert.equal(find(text)[0], 'Portland, ME', text);
});

test('takes the ways in which people write a name', () => {
  for (const [text, label] of [['saint louis', 'St. Louis, MO'], ['st louis', 'St. Louis, MO'], ['ft worth', 'Fort Worth, TX'], ['mt pleasant sc', 'Mount Pleasant, SC'], ['coeur dalene', 'Coeur d\'Alene, ID'], ['winston salem', 'Winston-Salem, NC']]) assert.equal(find(text)[0], label, text);
});

test('finds nothing for nothing, or for what is no town', () => {
  for (const text of ['', ' ', '...', 'Qwertyville']) assert.deepEqual(find(text), [], text);
});

test('knows a whole name from the start of one', () => {
  const [atlanta] = searchTowns(towns, 'atlanta');
  for (const text of ['Atlanta', 'atlanta ga', 'Atlanta, Georgia']) assert.ok(isNamed(atlanta, text), text);
  assert.ok(!isNamed(atlanta, 'Atl'));
});

test('writes two towns as a link that holds their names and places', () => {
  const [from, to] = ["Coeur d'Alene, ID", 'Key West, FL'].map((label) => towns.find((town) => town.label === label));
  const link = townsLink(from, to);
  const place = ({ label, lat, lon }) => ({ name: label, lat, lon });
  assert.deepEqual(parseDirectionsLink(link), { stops: [place(from), place(to)], mode: 'driving', avoid: [] });
  const ends = townsOf(link);
  assert.deepEqual([ends.from.label, ends.to.label], [from.label, to.label]);
});

test('starts from the position of the viewer when that was chosen', () => {
  const link = townsLink(OWN, towns[0]);
  assert.throws(() => parseDirectionsLink(link), MissingStartError);
  const { stops } = parseDirectionsLink(link, { lat: 40, lon: -80 });
  assert.deepEqual(stops.map(({ name }) => name), ['Your location', towns[0].label]);
  assert.equal(townsOf(link).from, OWN);
});

test('leaves a link alone that says more than two towns', () => {
  const [a, b] = towns;
  for (const link of [
    '',
    'https://maps.app.goo.gl/MadeUpTrip123',
    'https://www.google.com/maps/dir/Macon,+GA/Savannah,+GA/',
    'https://www.google.com/maps/dir/38.5,-99/38.5,-95.4/',
    townsLink(a, b).replace('!3e0', '!3e1'),
    townsLink(a, b).replace('/data=', '/@38.5,-97,8z/data='),
  ]) assert.equal(townsOf(link), null, link);
});

test('names the ends of any link that can be read', () => {
  const read = (link) => { const { from, to, between } = endsOf(link); return [from.name, to.name, between]; };
  assert.deepEqual(read('https://www.google.com/maps/dir/Macon,+GA/Dublin,+GA/Savannah,+GA/'), ['Macon, GA', 'Savannah, GA', 1]);
  assert.deepEqual(read('https://www.google.com/maps/dir//Savannah,+GA/'), ['Your location', 'Savannah, GA', 0]);
  assert.equal(endsOf('https://example.com/'), null);
  assert.equal(endsOf('https://maps.app.goo.gl/MadeUpTrip123'), null);
});

test('loads the list once, but again after it failed', async () => {
  const asked = [];
  let isOnline = false;
  const fetchFn = async (path) => { asked.push(path); return { ok: isOnline, json: async () => ({ GA: { name: 'Georgia', towns: [[32.84, -83.63, 'Macon', 153]] } }) }; };
  await assert.rejects(loadTowns(fetchFn), /did not load/);
  isOnline = true;
  assert.equal((await loadTowns(fetchFn))[0].label, 'Macon, GA');
  await loadTowns(fetchFn);
  assert.deepEqual(asked, ['data/us-towns.json', 'data/us-towns.json']);
});
