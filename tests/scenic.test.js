import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { metresBetween } from '../site/js/route.js';
import { choosePlaces } from '../site/js/waffles.js';
import { loadScenic, scenicNear, pickScenic, lightAt } from '../site/js/scenic.js';

// A road going east for about 940 km.
const road = Array.from({ length: 101 }, (_, i) => ({ lat: 32, lon: -84 + i / 10, distance: i * 9430, time: i * 377 }));
// `km` is how far north of the road it is.
const place = (name, lon, km, more = {}) => ({ name, lat: 32 + km / 111.195, lon, fame: 4, sunrise: 0, sunset: 0, detail: '', ...more });
const names = (places) => places.map(({ name }) => name);
const day = () => ({ isDark: false });
const measured = (name, distance, minutes, more) => ({ ...place(name, 0, 0, more), distance, away: 1000, detour: minutes === null ? null : minutes * 60 });
const shown = (places, visit = day) => pickScenic(places, visit).map(({ place: { name } }) => name);

test('looks further from the road for a famous place', () => {
  const far = [place('Known', -80, 25), place('Famous', -79, 25, { fame: 40 }), place('View', -78, 10, { fame: 0, sunset: 511 }), place('Close view', -77, 5, { fame: 0, sunset: 511 }), place('Too far', -76, 60, { fame: 90 })];
  assert.deepEqual(names(scenicNear(road, far)), ['Famous', 'Close view']);
});

test('leaves out what is close to the start, unless it is famous', () => {
  assert.deepEqual(names(scenicNear(road, [place('Local park', -83.9, 2), place('Famous', -83.9, 2, { fame: 40 }), place('Later', -83, 2)])), ['Famous', 'Later']);
});

test('uses the entrance of a big park that is closest to the road', () => {
  const doors = [place('Big Park', -80, 30, { fame: 59, detail: 'South' }), place('Big Park', -79.5, 2, { fame: 59, detail: 'North' })];
  assert.deepEqual(scenicNear(road, doors).map(({ detail }) => detail), ['North']);
  // Viewpoints with a common name are different places.
  assert.equal(scenicNear(road, [place('Scenic View', -80, 1, { fame: 0, sunset: 511 }), place('Scenic View', -78, 1, { fame: 0, sunset: 511 })]).length, 2);
});

test('keeps a shared stop, even one it would not suggest', () => {
  const doors = [place('Big Park', -80, 30, { fame: 59, detail: 'South' }), place('Big Park', -79.5, 2, { fame: 59, detail: 'North' })];
  assert.deepEqual(scenicNear(road, doors, [doors[0]]).map(({ detail }) => detail), ['South', 'North']);
});

test('ticks one place for each shared stop', () => {
  const twins = [place('Park', -80, 2), place('Close by', -80, 2.02)];
  const near = scenicNear(road, twins, [twins[1]]);
  choosePlaces(near, [twins[1]]);
  assert.deepEqual(names(near.filter(({ chosen }) => chosen)), ['Close by']);
});

test('measures a limited number of places, spread over the road', () => {
  const crowd = Array.from({ length: 300 }, (_, i) => place(`Park ${i}`, -83 + (i % 90) / 10, 1 + i / 100));
  assert.equal(scenicNear(road, crowd).length, 24);
  const heap = Array.from({ length: 20 }, (_, i) => place(`Park ${i}`, -80 + i / 1000, 1));
  assert.equal(scenicNear(road, heap).length, 4);
});

test('allows a detour of 30 minutes, or an hour for a famous place', () => {
  assert.deepEqual(shown([measured('A', 1e5, 29), measured('B', 2e5, 31), measured('C', 3e5, 59, { fame: 10 }), measured('D', 4e5, 61, { fame: 90 })]), ['A', 'C']);
});

test('shows at most six in driving order, and one of those close together', () => {
  const many = Array.from({ length: 9 }, (_, i) => measured(`P${i}`, i * 1e5, 20 - i));
  assert.deepEqual(shown(many), ['P3', 'P4', 'P5', 'P6', 'P7', 'P8']);
  assert.deepEqual(shown([measured('Slow', 1e5, 20), measured('Quick', 1.05e5, 5)]), ['Quick']);
});

test('waits for every detour, and copes with one that is not known', () => {
  const waiting = { ...measured('B', 2e5, 5), detour: undefined };
  assert.deepEqual(shown([measured('A', 1e5, 5), waiting]), []);
  assert.deepEqual(shown([{ ...measured('A', 1e5, 5), chosen: true }, waiting]), ['A']);
  assert.deepEqual(shown([measured('A', 1e5, null)]), ['A']);
  assert.deepEqual(shown([{ ...measured('A', 1e5, null), away: 14000 }]), []);
});

test('keeps the chosen ones, and adds the ones the sun suits', () => {
  const places = [{ ...measured('Far', 1e5, 90), chosen: true }, measured('Park', 3e5, 5, { fame: 20 }), measured('Sunset Point', 3.01e5, 20, { fame: 0, sunset: 511 })];
  assert.deepEqual(shown(places), ['Far', 'Park']);
  assert.deepEqual(shown(places, ({ sunset }) => (sunset ? { sun: { name: 'sunset', wait: 600 }, isDark: false } : day())), ['Far', 'Park', 'Sunset Point']);
});

test('suggests no viewpoint in the dark', () => {
  const places = [measured('View', 1e5, 5, { fame: 0, sunset: 511 }), measured('Park', 3e5, 5)];
  assert.deepEqual(shown(places, () => ({ isDark: true })), ['Park']);
});

test('points out the sun only when the time, the clouds and the view suit it', () => {
  // On the equator at an equinox, the sun sets close to 18:10 and rises close to 6:04.
  const at = (time) => Date.parse(`2026-03-20T${time}:00Z`) / 1000;
  const view = { lat: 0, lon: 0, sunrise: 511, sunset: 511 };
  const { sun, isDark } = lightAt(view, at('17:50'), 1);
  assert.equal(sun.name, 'sunset');
  assert.ok(sun.wait > 900 && sun.wait < 1500);
  assert.equal(isDark, false);
  assert.equal(lightAt(view, at('05:40'), 0).sun.name, 'sunrise');
  assert.equal(lightAt(view, at('17:50'), 3).sun, undefined);
  assert.equal(lightAt({ ...view, sunset: 0 }, at('17:50'), 0).sun, undefined);
  assert.equal(lightAt(view, at('16:50'), 0).sun, undefined);
  assert.equal(lightAt(view, at('18:20'), 0).sun, undefined);
  assert.deepEqual(lightAt(view, at('23:00'), 0), { isDark: true });
});

test('knows on which days a ridge hides the sun', () => {
  // It sets close to due west here, which is the fifth of the nine ways.
  const evening = Date.parse('2026-03-20T17:50:00Z') / 1000;
  const view = { lat: 0, lon: 0, sunrise: 0 };
  assert.equal(lightAt({ ...view, sunset: 0b000010000 }, evening, 0).sun.name, 'sunset');
  assert.equal(lightAt({ ...view, sunset: 0b111101111 }, evening, 0).sun, undefined);
  // In December in Maine, it sets further south than the first way.
  const winter = Date.parse('2026-12-21T20:40:00Z') / 1000;
  assert.equal(lightAt({ lat: 47, lon: -68, sunrise: 0, sunset: 0b000000001 }, winter, 0).sun.name, 'sunset');
  assert.equal(lightAt({ lat: 47, lon: -68, sunrise: 0, sunset: 0b111111110 }, winter, 0).sun, undefined);
});

test('ships a list of places the page can read', async () => {
  const text = await readFile(new URL('../site/data/scenic.json', import.meta.url), 'utf8');
  await assert.rejects(loadScenic(async () => ({ ok: false })), /did not load/);
  const places = await loadScenic(async () => ({ ok: true, json: async () => JSON.parse(text) }));
  assert.ok(places.length > 2000);
  for (const { lat, lon, name, fame, sunrise, sunset } of places) {
    assert.ok(lat > 24 && lat < 50 && lon > -125 && lon < -66 && name);
    assert.ok(fame >= 3 || sunrise || sunset, `${name} has no reason to be listed`);
  }
  const close = places.filter((a, i) => places.slice(i + 1).some((b) => Math.abs(a.lat - b.lat) < 0.001 && metresBetween([a.lon, a.lat], [b.lon, b.lat]) < 50));
  assert.deepEqual(close, []);
  // Just across the border, in Canada.
  for (const abroad of ['Thousand Islands National Park', 'Horseshoe Falls', 'Boundary Bay Wildlife Management Area']) assert.ok(!places.some(({ name }) => name === abroad), abroad);
  // Not a place to visit, though its name has “Entrance” in it.
  assert.ok(!places.some(({ detail }) => /military|army|university/i.test(detail)));
  // The park has two entrances far apart, and one is next to the interstate.
  const zion = places.filter(({ name }) => name === 'Zion National Park');
  assert.ok(zion.some(({ lat }) => lat > 37.4) && zion.some(({ lat }) => lat < 37.3));
});

test('keeps a place that was just taken off, whatever is known of its detour', () => {
  const places = [measured('Off', 100000, null), measured('Fine', 300000, 5), { ...measured('Open', 500000, 5), detour: undefined }];
  assert.deepEqual(shown(places), []);
  assert.deepEqual(names(pickScenic(places, day, ({ name }) => name === 'Off').map(({ place: found }) => found)), ['Off']);
});
