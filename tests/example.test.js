import test from 'node:test';
import assert from 'node:assert/strict';
import { example } from '../site/js/example.js';

const { rows } = example;

test('the example drive shows each kind of thing a trip can have', () => {
  assert.deepEqual(rows.map(({ kind }) => kind), ['weather', 'weather', 'weather', 'turn', 'weather', 'glare', 'waffle', 'weather']);
  assert.deepEqual([...new Set(rows.map(({ surface }) => surface))].sort(), ['dry', 'wet', 'white']);
  assert.deepEqual([...new Set(example.forecasts.map(({ level }) => level))].sort(), [0, 1, 2]);
});

test('the example drive starts in the dark, as the picture above it ends, and arrives by day', () => {
  assert.deepEqual(rows.map(({ isDay }) => isDay), [false, false, false, true, true, true, true, true]);
  assert.equal(rows[0].sky, '#10142f');
});

test('the example drive never goes back in time or distance', () => {
  for (const [i, row] of rows.slice(1).entries()) {
    assert.ok(row.time > rows[i].time && row.distance > rows[i].distance);
  }
});
