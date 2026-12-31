import test from 'node:test';
import assert from 'node:assert/strict';
import { weatherStretches, worstValues, nameTemperatures } from '../site/js/stretches.js';

const point = (temperature, more = {}) => ({ temperature, label: 'Rain', icon: 'r', level: 1, gusts: 10, sideGusts: 0, visibility: 20000, newSnow: 0, ...more });
const sizes = (points) => weatherStretches(points).map(({ length }) => length);

test('joins the same weather, but never the start or the arrival', () => {
  assert.deepEqual(sizes([1, 2, 3, 4, 5].map((t) => point(t))), [1, 3, 1]);
  assert.deepEqual(sizes([point(1), point(2)]), [1, 1]);
  assert.deepEqual(sizes([point(1), point(2), point(3)]), [1, 1, 1]);
});

test('starts a new row for other weather, nightfall, another level or a new danger', () => {
  for (const change of [{ label: 'Drizzle' }, { icon: 'moon' }, { level: 2 }, { gusts: 60 }, { sideGusts: 50 }, { visibility: 1000 }, { newSnow: 1 }]) {
    assert.deepEqual(sizes([point(1), point(1), point(1, change), point(1), point(1)]), [1, 1, 1, 1, 1], JSON.stringify(change));
  }
  assert.deepEqual(sizes([point(1), point(1), point(9, { gusts: 40 }), point(1)]), [1, 2, 1]);
});

test('splits at what is not known only where the row says so', () => {
  const across = (level) => sizes([{}, {}, { unknown: ['gusts'] }, {}].map((change) => point(1, { level, unknown: [], ...change })));
  assert.deepEqual(across(0), [1, 1, 1, 1]);
  assert.deepEqual(across(1), [1, 2, 1]);
});

test('keeps a value that is missing everywhere apart from zero', () => {
  assert.equal(worstValues([point(1, { wind: null })]).wind, null);
  assert.equal(worstValues([point(1, { wind: null }), point(1, { wind: 12 })]).wind, 12);
  assert.equal(worstValues([point(1, { wind: 0 })]).wind, 0);
});

test('gives the worst values and the range of temperatures', () => {
  const points = [point(4, { gusts: 20, visibility: Infinity, rainChance: null }), point(-1, { gusts: 45, visibility: 900, rainChance: 80 })];
  const { gusts, visibility, rainChance, label } = worstValues(points);
  assert.deepEqual([gusts, visibility, rainChance, label], [45, 900, 80, 'Rain']);
  const units = { temperature: (c) => `${Math.round(c)}°C` };
  assert.equal(nameTemperatures(points, units), '-1 to 4°C');
  assert.equal(nameTemperatures([point(4), point(4.2)], units), '4°C');
  // An unknown temperature is not 0°C.
  assert.equal(nameTemperatures([point(20), point(null)], units), '20°C');
  assert.equal(nameTemperatures([point(null)], units), '');
});
