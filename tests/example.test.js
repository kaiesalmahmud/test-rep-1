import test from 'node:test';
import assert from 'node:assert/strict';
import { example } from '../site/js/example.js';

const { rows } = example;

test('the example drive shows each kind of thing a trip can have', () => {
  assert.deepEqual(rows.map(({ kind }) => kind), ['weather', 'weather', 'weather', 'glare', 'weather', 'waffle', 'turn', 'weather']);
  assert.deepEqual([...new Set(rows.map(({ surface }) => surface))].sort(), ['dry', 'wet', 'white']);
  assert.deepEqual([...new Set(example.forecasts.map(({ level }) => level))].sort(), [0, 1, 2]);
});

test('the example drive starts by day and ends in the dark', () => {
  assert.ok(rows.slice(0, -1).every(({ isDay }) => isDay));
  assert.equal(rows.at(-1).isDay, false);
});

test('the example drive never goes back in time or distance', () => {
  for (const [i, row] of rows.slice(1).entries()) {
    assert.ok(row.time > rows[i].time && row.distance > rows[i].distance);
  }
});
