import test from 'node:test';
import assert from 'node:assert/strict';
import { drawIcon, weatherIcon } from '../site/js/icons.js';
import { describe } from '../site/js/weather.js';

test('draws every kind of weather in the forecast', () => {
  const codes = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99];
  for (const code of codes) {
    for (const isDay of [true, false]) assert.notEqual(weatherIcon(describe(code, isDay).icon), drawIcon('unknown'), `code ${code}`);
  }
  assert.equal(weatherIcon(describe(12).icon), drawIcon('unknown'));
  assert.notEqual(weatherIcon(describe(0, true).icon), weatherIcon(describe(0, false).icon));
});
