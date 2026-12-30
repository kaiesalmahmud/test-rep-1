import test from 'node:test';
import assert from 'node:assert/strict';
import { stripOf } from '../site/js/strip.js';

const row = (distance, { forecast = { icon: 'a', level: 0 }, ...more } = {}) => ({ kind: 'weather', distance, time: distance, isDay: true, surface: 'dry', sky: '#aaaaaa', skyBetween: [], skyAfter: '#bbbbbb', points: [{ ...forecast, distance, time: distance }], ...more });

test('shows the surface, the sky and the danger where they are on the way', () => {
  const rows = [row(0), row(50, { surface: 'wet' }), row(100, { kind: 'turn', surface: 'wet' }), row(200, { surface: 'wet' })];
  const strip = stripOf(rows, [{ from: rows[0], to: rows[1], level: 0 }, { from: rows[1], to: rows[3], level: 2 }]);
  assert.deepEqual(strip.road, [{ surface: 'dry', from: 0, to: 25 }, { surface: 'wet', from: 25, to: 100 }]);
  assert.deepEqual(strip.levels, [{ level: 0, from: 0, to: 25 }, { level: 2, from: 25, to: 100 }]);
  assert.deepEqual(strip.sky.map(([, at]) => at), [0, 25, 25, 50, 50, 100]);
  assert.deepEqual(strip.icons.map(({ at }) => at), [0, 25, 100]);
});

test('is dark from the sunset on', () => {
  const rows = [row(0), row(80, { kind: 'turn', name: 'Sunset' }), row(100, { isDay: false, sky: '#000000', skyAfter: '#000000' })];
  assert.deepEqual(stripOf(rows, []).sky.slice(-2), [['#000000', 80], ['#000000', 100]]);
});

test('shows every forecast of a row that stands for several', () => {
  const [first, last] = [row(0), row(100, { isDay: false })];
  const points = [20, 40, 80].map((distance) => ({ icon: 'a', level: 0, distance, time: distance }));
  const long = row(20, { points, skyBetween: [{ distance: 40, sky: '#cccccc' }] });
  const { icons, sky } = stripOf([first, long, row(60, { kind: 'turn', name: 'Sunset' }), last], []);
  assert.deepEqual(icons.map(({ at, isDay }) => [at, isDay]), [[0, true], [20, true], [40, true], [80, false], [100, false]]);
  assert.ok(sky.some(([color, at]) => color === '#cccccc' && at === 40));
});

test('goes from the sunset through the twilight to the night', () => {
  const sunset = row(50, { kind: 'turn', name: 'Sunset', skyBetween: [{ distance: 60, sky: '#dddddd' }] });
  const { sky } = stripOf([row(0), sunset, row(100, { isDay: false, sky: '#111111' })], []);
  assert.deepEqual(sky.slice(-3), [['#dddddd', 50], ['#dddddd', 60], ['#111111', 100]]);
});

test('keeps the roughest weather where there is no room for every icon', () => {
  const rows = Array.from({ length: 21 }, (_, i) => row(i * 5, { forecast: { icon: String(i), level: i === 9 ? 2 : 0 } }));
  const { icons } = stripOf(rows, []);
  assert.ok(icons.some(({ level }) => level === 2));
  icons.slice(1).forEach((icon, i) => assert.ok(icon.at - icons[i].at >= 13));
});
