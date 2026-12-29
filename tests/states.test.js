import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rulesOf, rulesChanged, stateLines } from '../site/js/states.js';

const states = JSON.parse(await readFile(new URL('../site/data/states.json', import.meta.url), 'utf8'));
const units = { speed: (k) => `${Math.round(k / 1.609)} mph` };
const line = (...places) => places.map(([lat, lon], i) => ({ lat, lon, time: i * 7200, distance: i * 200000 }));

test('finds the state lines on a drive, in order', () => {
  // Chattanooga to Atlanta to Birmingham.
  const lines = stateLines(line([35.05, -85.31], [33.75, -84.39], [33.52, -86.8]), states);
  assert.deepEqual(lines.map(({ from, to }) => [from, to]), [['Tennessee', 'Georgia'], ['Georgia', 'Alabama']]);
  assert.ok(Math.abs(lines[0].lat - 34.985) < 0.02, `the line is at ${lines[0].lat}`);
  assert.ok(lines[0].time > 0 && lines[0].time < 900);
});

test('leaves out a state that is only touched, unless the trip ends there', () => {
  const box = (west, east) => [[[west, 0], [east, 0], [east, 1], [west, 1], [west, 0]]];
  const made = { West: box(0, 1), Middle: box(1, 1.01), East: box(1.01, 2) };
  const drive = (to) => [{ lat: 0.5, lon: 0.5, time: 0, distance: 0 }, { lat: 0.5, lon: to, time: 3600, distance: 100000 }];
  assert.deepEqual(stateLines(drive(1.5), made).map(({ to }) => to), ['East']);
  assert.deepEqual(stateLines(drive(1.005), made).map(({ to }) => to), ['Middle']);
});

test('has nothing to say within one state or outside the country', () => {
  assert.deepEqual(stateLines(line([33.75, -84.39], [32.84, -83.63]), states), []);
  assert.deepEqual(stateLines(line([48.85, 2.35], [45.76, 4.84]), states), []);
});

test('knows the rules of every state', () => {
  assert.equal(Object.keys(states).length, 51);
  for (const name of Object.keys(states)) assert.ok(rulesOf(name).speed || name === 'District of Columbia', name);
  // As many as the Governors Highway Safety Association counts, and Washington, DC.
  assert.equal(Object.keys(states).filter((name) => rulesOf(name).phone === 'No phone in your hand while driving').length, 34);
});

test('tells only the rules that change', () => {
  assert.deepEqual(rulesChanged('Georgia', 'South Carolina', units), []);
  assert.deepEqual(rulesChanged('Georgia', 'Texas', units), ['No phone in your hand in school zones', 'Rural interstates: usually up to 75 mph']);
  assert.deepEqual(rulesChanged('Texas', 'Louisiana', units), ['No phone in your hand while driving', 'Headlights on in the rain']);
});

test('starts in the state where the drive starts, and tells all rules after a stretch abroad', () => {
  const box = (west, east) => [[[west, 0], [east, 0], [east, 1], [west, 1], [west, 0]]];
  const drive = (from, to) => [{ lat: 0.5, lon: from, time: 0, distance: 0 }, { lat: 0.5, lon: to, time: 7200, distance: 200000 }];
  const lines = (from, to) => stateLines(drive(from, to), { Michigan: box(0, 1), 'New York': box(1.5, 3) }).map((line) => [line.from, line.to]);
  assert.deepEqual(lines(0.5, 2), [[null, 'New York']]);
  assert.deepEqual(stateLines(drive(0.99, 2), { A: box(0, 1), B: box(1, 3) }).map((line) => line.to), ['B']);
  assert.deepEqual(stateLines(drive(0.5, 2.5), { A: [...box(0, 1), ...box(1.5, 3)] }), []);
  assert.equal(rulesChanged(null, 'New York', units).length, 3);
});

test('says nothing on the way back into a state after only touching another', () => {
  const box = (west, east) => [[[west, 0], [east, 0], [east, 1], [west, 1], [west, 0]]];
  const drive = [{ lat: 0.5, lon: 0.5, time: 0, distance: 0 }, { lat: 0.5, lon: 2.5, time: 7200, distance: 200000 }];
  assert.deepEqual(stateLines(drive, { Michigan: [...box(0, 1), ...box(2, 3)], 'New York': box(1.5, 1.51) }), []);
});
