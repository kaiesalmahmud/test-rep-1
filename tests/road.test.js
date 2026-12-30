import test from 'node:test';
import assert from 'node:assert/strict';
import { roadRows, surfaceFor, skyAt, skiesOf } from '../site/js/road.js';

const at = (text) => Date.parse(text) / 1000;
const HOUR = 3600;
const point = (hours) => ({ lat: 0, lon: -hours * 0.5, time: hours * HOUR, distance: hours * 50000 });

// A drive along the equator on an equinox, where the sun sets close to 18:10.
const trip = ({ start = '2026-03-20T10:00:00Z', codes = [0, 0, 0], ...rest } = {}) => roadRows({
  forecasts: codes.map((code, i) => ({ ...point(i), arrival: at(start) + i * HOUR, code, level: 0 })),
  light: { dark: [], glare: [], turns: [], startsLight: true, ...rest.light },
  alerts: rest.alerts ?? [],
  waffles: rest.waffles ?? [],
  scenic: rest.scenic,
  stops: rest.stops,
  lines: rest.lines,
  zones: rest.zones,
});
const kinds = (rows) => rows.map(({ kind }) => kind);
const luminance = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((total, c, i) => total + c * [0.2126, 0.7152, 0.0722][i], 0);

test('puts everything in the order the driver meets it', () => {
  const rows = trip({
    light: { glare: [{ from: point(0.25), to: point(0.5) }], dark: [{ from: point(1.75), to: point(2) }], turns: [{ name: 'Sunset', at: point(1.5) }] },
    alerts: [{ event: 'Flood Watch', stretches: [{ from: point(1), to: point(2) }] }],
    waffles: [{ ...point(0.75), city: 'Quito' }],
  });
  assert.deepEqual(kinds(rows), ['weather', 'glare', 'waffle', 'weather', 'alert', 'turn', 'dark', 'weather']);
  assert.equal(rows[2].waffle.city, 'Quito');
  assert.equal(rows[5].name, 'Sunset');
});

test('starts and ends with the weather, whatever else is there', () => {
  const rows = trip({ alerts: [{ event: 'Flood Watch', stretches: [{ from: point(0), to: point(2) }] }], waffles: [point(0), point(2)] });
  assert.equal(rows[0].kind, 'weather');
  assert.equal(rows.at(-1).kind, 'weather');
  assert.equal(rows.length, 6);
});

test('shows an alert once, where it is first met', () => {
  const stretches = [{ from: point(1), to: point(1) }, { from: point(1.5), to: point(2) }];
  assert.deepEqual(kinds(trip({ alerts: [{ event: 'Flood Watch', stretches }] })), ['weather', 'weather', 'alert', 'weather']);
});

test('folds a long run of Waffle Houses, but not a short one', () => {
  const run = (count) => Array.from({ length: count }, (_, i) => point(0.1 + i / 10));
  assert.deepEqual(kinds(trip({ waffles: run(3) })), ['weather', 'waffle', 'waffle', 'waffle', 'weather', 'weather']);
  assert.deepEqual(kinds(trip({ waffles: run(4) })), ['weather', 'waffles', 'weather', 'weather']);
  const rows = trip({ waffles: run(5) });
  assert.deepEqual(kinds(rows), ['weather', 'waffles', 'weather', 'weather']);
  assert.equal(rows[1].waffles.length, 5);
  assert.equal(rows[1].time, 0.1 * HOUR);
  assert.equal(rows[1].to.time, 0.5 * HOUR);
});

test('puts scenic stops among the rest', () => {
  const rows = trip({ scenic: [{ ...point(0.5), visit: { isDark: false } }], waffles: [point(0.5)] });
  assert.deepEqual(kinds(rows), ['weather', 'scenic', 'waffle', 'weather', 'weather']);
  assert.equal(rows[1].stop.visit.isDark, false);
});

test('changes from day to night at sunset, and back at sunrise', () => {
  const dusk = trip({ start: '2026-03-20T16:40:00Z', light: { turns: [{ name: 'Sunset', at: point(1.5) }] } });
  assert.deepEqual(dusk.map(({ isDay }) => isDay), [true, true, true, false]);
  const dawn = trip({ start: '2026-03-20T04:40:00Z', light: { startsLight: false, turns: [{ name: 'Sunrise', at: point(1.5) }] } });
  assert.deepEqual(dawn.map(({ isDay }) => isDay), [false, false, true, true]);
});

test('blends the sky from row to row, except across the horizon', () => {
  const rows = trip({ start: '2026-03-20T16:40:00Z', light: { turns: [{ name: 'Sunset', at: point(1.5) }] } });
  assert.equal(rows[0].skyAfter, rows[1].sky);
  assert.notEqual(rows[2].skyAfter, rows[3].sky);
  // Each side of it keeps its own color.
  assert.equal(rows[2].skyAfter, rows[2].sky);
});

test('keeps text readable on every sky', () => {
  for (let height = -90; height <= 90; height += 0.5) {
    for (const code of [0, 3, 63]) {
      // The text is #0e1a22 by day and white at night.
      const [day, night] = [true, false].map((isDay) => luminance(skyAt(height, code, isDay)));
      assert.ok((day + 0.05) / (luminance('#0e1a22') + 0.05) >= 4.5, `day at ${height}, code ${code}`);
      assert.ok(1.05 / (night + 0.05) >= 4.5, `night at ${height}`);
    }
  }
});

test('keeps the sky gray under clouds, and glowing when a low sun shows', () => {
  const start = '2026-03-20T17:30:00Z';
  const warmth = ({ sky }) => parseInt(sky.slice(1, 3), 16) - parseInt(sky.slice(5, 7), 16);
  assert.ok(warmth(trip({ start, codes: [0, 0] })[0]) > 60);
  assert.ok(warmth(trip({ start, codes: [3, 3] })[0]) < 20);
  assert.ok(warmth(trip({ codes: [0, 0] })[0]) < 0);
});

test('names the surface the forecast leaves on the road', () => {
  assert.deepEqual([0, 3, 45].map(surfaceFor), ['dry', 'dry', 'dry']);
  assert.deepEqual([51, 63, 82, 95].map(surfaceFor), ['wet', 'wet', 'wet', 'wet']);
  assert.deepEqual([48, 56, 67, 73, 77, 86].map(surfaceFor), ['white', 'white', 'white', 'white', 'white', 'white']);
  // It lasts until the next forecast.
  const rows = trip({ codes: [66, 0, 0], waffles: [point(0.5), point(1.5)] });
  assert.deepEqual(rows.map(({ surface }) => surface), ['white', 'white', 'dry', 'dry', 'dry']);
});

test('puts stops, state lines and clock changes on the road, after the weather there', () => {
  const rows = trip({ stops: [{ ...point(1), name: 'Lunch' }], lines: [{ ...point(1), to: 'Georgia' }], zones: [{ ...point(1.5) }] });
  assert.deepEqual(kinds(rows), ['weather', 'weather', 'stop', 'state', 'zone', 'weather']);
  assert.equal(rows[2].stop.name, 'Lunch');
});

test('draws the road white where new snow may lie', () => {
  const forecasts = [0, 1, 0].map((newSnow, i) => ({ ...point(i), arrival: at('2026-03-20T10:00:00Z') + i * HOUR, code: 0, level: 0, newSnow }));
  const rows = roadRows({ forecasts, light: { dark: [], glare: [], turns: [], startsLight: true }, alerts: [], waffles: [] });
  assert.deepEqual(rows.map(({ surface }) => surface), ['dry', 'white', 'dry']);
});

test('tells weather that goes on only once, under the sky of the whole stretch', () => {
  const rows = trip({ start: '2026-03-20T06:30:00Z', codes: Array(11).fill(0), stops: [{ ...point(3.5) }] });
  assert.deepEqual(kinds(rows), ['weather', 'weather', 'stop', 'weather']);
  assert.equal(rows[1].time, HOUR);
  assert.equal(rows[1].points.length, 9);
  assert.deepEqual(rows[1].skyBetween.map(({ distance }) => distance), [100000, 150000]);
  // A morning glow turns into a blue noon.
  assert.notEqual(rows[2].skyBetween.at(-2).sky, rows[0].sky);
});

test('folds the Waffle Houses of a stretch with the same weather together', () => {
  const rows = trip({ codes: Array(6).fill(0), waffles: [1.2, 1.8, 2.5, 3.5, 3.8].map(point) });
  assert.deepEqual(kinds(rows), ['weather', 'weather', 'waffles', 'weather']);
});

test('places the colors of the sky between a row and the next one', () => {
  const rows = trip({ codes: Array(6).fill(0), stops: [point(3.5)] });
  const percents = (row) => [...skiesOf(row).matchAll(/ ([\d.]+)%/g)].map(([, percent]) => Number(percent));
  assert.deepEqual(kinds(rows), ['weather', 'weather', 'stop', 'weather']);
  assert.deepEqual(percents(rows[1]), [40, 80]);
  assert.deepEqual(percents(rows[2]), [33]);
});

test('keeps the row of a sunset by day, and gives the strip the night after it', () => {
  const rows = trip({ start: '2026-03-20T15:20:00Z', codes: Array(8).fill(0), light: { turns: [{ name: 'Sunset', at: point(2.9) }] } });
  const sunset = rows.find(({ name }) => name === 'Sunset');
  assert.doesNotMatch(skiesOf(sunset), /%/);
  assert.equal(sunset.night, rows[rows.indexOf(sunset) + 1].sky, 'the horizon has the color of the night below it');
  assert.deepEqual(sunset.skyBetween.map(({ distance }) => distance), [150000, 200000, 250000, 300000]);
  assert.ok(sunset.skyBetween.every(({ sky }) => luminance(sky) < luminance(sunset.sky)));
});

test('lets the sky brighten until the sunrise, without turning back to night', () => {
  const rows = trip({ start: '2026-03-20T02:00:00Z', codes: Array(8).fill(0), light: { startsLight: false, turns: [{ name: 'Sunrise', at: point(4.9) }] } });
  const sunrise = rows.findIndex(({ name }) => name === 'Sunrise');
  const night = rows[sunrise - 1];
  assert.equal(rows[sunrise].night, night.skyAfter, 'the horizon has the color of the night above it');
  assert.ok(night.skyBetween.length > 0);
  assert.equal(night.skyAfter, night.skyBetween.at(-1).sky);
  assert.ok(luminance(night.skyAfter) > luminance(night.sky));
});

test('keeps the night dark between a sunset and a sunrise right after it', () => {
  const rows = trip({ start: '2026-03-20T15:20:00Z', codes: Array(8).fill(0), light: { turns: [{ name: 'Sunset', at: point(3.1) }, { name: 'Sunrise', at: point(3.5) }] } });
  const [sunset, sunrise] = rows.filter(({ kind }) => kind === 'turn');
  assert.equal(rows.indexOf(sunrise), rows.indexOf(sunset) + 1);
  for (const { night, sky } of [sunset, sunrise]) assert.ok(luminance(night) < luminance(sky) / 2);
});
