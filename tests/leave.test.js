import test from 'node:test';
import assert from 'node:assert/strict';
import { leaveTable, departureFor } from '../site/js/leave.js';

const at = (text) => Date.parse(text) / 1000;

test('lists times to leave by the clock at the start, from now on', () => {
  const days = leaveTable({ now: at('2026-12-29T14:30:00Z'), offset: -5 * 3600, rate: () => 0 });
  assert.equal(days.length, 7);
  assert.equal(days[0].start, at('2026-12-29T05:00:00Z'));
  // It is 9:30 there, so noon is the first time left.
  assert.deepEqual(days[0].times.map(({ level }) => level), [null, null, null, null, 0, 0, 0, 0]);
  assert.equal(days[0].times[4].departure, at('2026-12-29T17:00:00Z'));
  assert.equal(days[1].times[0].departure, at('2026-12-30T05:00:00Z'));
});

test('leaves out days that are over or have no forecast', () => {
  const lateEvening = at('2026-12-29T23:00:00Z');
  const days = leaveTable({ now: lateEvening, offset: 0, rate: (departure) => (departure < at('2026-12-31T09:00:00Z') ? 2 : null) });
  assert.deepEqual(days.map(({ start }) => start), [at('2026-12-30T00:00:00Z'), at('2026-12-31T00:00:00Z')]);
  assert.deepEqual(days[1].times.map(({ level }) => level), [2, 2, 2, null, null, null, null, null]);
});

test('works back from an arrival by the clock at the end', () => {
  assert.equal(departureFor('2026-12-30T18:00', -6 * 3600, 4 * 3600), at('2026-12-30T20:00:00Z'));
  assert.equal(departureFor('', 0, 0), null);
});
