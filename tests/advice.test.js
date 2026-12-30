import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { worstOf, nameRisk, nameWorst, nameDetails, gravestOf, advise } from '../site/js/advice.js';

const units = { speed: (k) => `${k} km/h` };
const point = (level, label = 'Fog', gusts = 10) => ({ level, label, gusts });
const later = (...forecasts) => ({ hours: 4, forecasts });

test('finds the first of the worst points', () => {
  const [a, b, c] = [point(0), point(2, 'Heavy snow'), point(2, 'Freezing rain')];
  assert.equal(worstOf([a, b, c]), b);
  assert.equal(nameRisk(point(1, 'Clear', 65), units), 'clear, gusts to 65 km/h');
});

test('names the gravest of the points that are equally rough', () => {
  const [rain, snow, more] = [{ level: 2, code: 65 }, { level: 2, code: 75, visibility: 600, newSnow: 14 }, { level: 2, code: 65 }];
  assert.equal(worstOf([rain, snow, more]), snow);
  assert.equal(worstOf([snow, { level: 1, code: 45 }]), snow);
});

test('keeps the headline short when the weather says enough', () => {
  const all = { ...units, view: (m) => `${m} m`, snow: (cm) => `${cm} cm` };
  const more = { gusts: 64, visibility: 600, newSnow: 14 };
  assert.equal(nameWorst({ level: 2, label: 'Heavy snow', code: 75, ...more }, all), 'heavy snow');
  assert.equal(nameWorst({ level: 2, label: 'Cloudy', code: 3, ...more }, all), 'cloudy, gusts to 64 km/h, visibility 600 m, about 14 cm of new snow');
});

test('says when the better drive is in the dark', () => {
  const at = (hours) => ({ ...point(0), arrival: hours * 3600 });
  const say = (dark, moreDark) => advise(point(1), { ...later(at(0), at(4)), dark, moreDark }, 24, units).replace('Leaving 4 h later looks better, with no rough weather.', '').trim();
  assert.equal(say(4, 4), 'All of that drive is in the dark.');
  assert.equal(say(2.5, 2), 'Most of that drive is in the dark.');
  assert.equal(say(1, 1), 'More of that drive is in the dark.');
  assert.equal(say(4, 0), '', 'no darker than now');
  const withStop = { ...later({ ...at(0), drive: 0 }, { ...at(10), drive: 2 * 3600 }), dark: 2, moreDark: 2 };
  assert.match(advise(point(1), withStop, 24, units), /All of that drive/, 'the time at a stop is no driving');
});

test('says what is better about leaving later', () => {
  const say = (worst, better) => advise(worst, better, 12, units);
  assert.equal(say(point(1), later(point(0))), 'Leaving 4 h later looks better, with no rough weather.');
  assert.equal(say(point(2, 'Heavy snow'), later(point(0), point(1))), 'Leaving 4 h later looks better, with fog at worst.');
  // The same kind of weather as now would not sound like an improvement.
  assert.equal(say(point(1), later(point(0), point(1))), 'Leaving 4 h later looks better, with less rough weather on the way.');
});

test('never sounds carefree while an official alert covers the drive', () => {
  assert.equal(advise(point(0), null, 12, units, { now: true }), 'Read the official alerts before you leave.');
  assert.equal(advise(point(1), later(point(0)), 12, units, { now: true, later: true }), 'Leaving 4 h later looks better, with no rough weather. Official alerts cover that drive too.');
  assert.equal(advise(point(1), later(point(0)), 12, units, { now: true, later: false }), 'Leaving 4 h later looks better, with no rough weather.');
  assert.equal(advise(point(1), later(point(0)), 12, units, { now: false, later: true }), 'Leaving 4 h later looks better, with no rough weather. Official alerts cover that drive.');
});

test('says when waiting does not help', () => {
  assert.equal(advise(point(0), null, 12, units), 'The forecast gives no reason to wait.');
  assert.equal(advise(point(1), null, 5, units), 'Waiting up to 5 h would not improve the weather.');
  assert.equal(advise(point(1), null, 0, units), 'There is no forecast yet for leaving later.');
});

test('names what the weather’s name does not tell', () => {
  const all = { ...units, view: (m) => `${m} m`, snow: (cm) => `${cm} cm` };
  assert.equal(nameRisk({ ...point(1, 'Clear'), sideGusts: 52, visibility: 900, newSnow: 3 }, all), 'clear, gusts of 52 km/h from the side, visibility 900 m, about 3 cm of new snow');
});

test('tells the rain and the wind only where they matter', () => {
  assert.equal(nameDetails({ rainChance: 10, wind: 20, gusts: 39 }, units), '');
  assert.equal(nameDetails({ rainChance: null, wind: 20, gusts: null }, units), '');
  assert.equal(nameDetails({ rainChance: 20, wind: 25, gusts: 40 }, units), '20% chance of rain or snow, wind 25 km/h, gusts 40 km/h');
});

test('looks at leaving earlier for a trip planned by its arrival', () => {
  const say = (worst, better, hours) => advise(worst, better, hours, units, {}, true);
  assert.equal(say(point(1), { ...later(point(0)), isEarlier: true }, 12), 'Leaving 4 h earlier looks better, with no rough weather.');
  assert.equal(say(point(0), null, 12), 'The forecast gives no reason to leave earlier.');
  assert.equal(say(point(1), null, 5), 'Leaving up to 5 h earlier would not improve the weather.');
  assert.equal(say(point(1), null, 0), 'It is too late to leave earlier.');
});

test('keeps text readable in both themes', async () => {
  const css = await readFile(new URL('../site/style.css', import.meta.url), 'utf8');
  const [light, dark] = [...css.matchAll(/:root \{([^}]*)\}/g)].map(([, block]) => Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-fA-F]{6})/g)].map(([, name, colour]) => [name, colour])));
  assert.ok(light?.text && dark?.text, 'both themes are found');
  const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = (hex) => linear(hex).reduce((total, c, i) => total + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  for (const theme of [light, { ...light, ...dark }]) {
    for (const ground of ['page', 'card']) {
      assert.ok(contrast(theme.text, theme[ground]) >= 4.5, `text on ${ground}`);
      assert.ok(contrast(theme.quiet, theme[ground]) >= 4.5, `quiet on ${ground}`);
    }
    for (const level of ['fine', 'care', 'hazard']) {
      for (const ground of ['page', 'card']) assert.ok(contrast(theme[level], theme[ground]) >= 4.5, `${level} on ${ground}`);
    }
    assert.ok(contrast('#ffffff', theme.sign) >= 4.5);
    assert.ok(contrast('#ffffff', theme.service) >= 4.5);
    assert.ok(contrast(theme['on-action'], theme.action) >= 4.5);
  }
});

test('puts an official alert first only when it is graver', () => {
  const forecasts = [point(0), point(1)];
  const [warning, watch] = [{ event: 'Tornado Warning', level: 2 }, { event: 'Wind Advisory', level: 1 }];
  assert.deepEqual(gravestOf(forecasts, [warning, watch]), { level: 2, worst: forecasts[1], alert: warning });
  assert.deepEqual(gravestOf(forecasts, [watch]), { level: 1, worst: forecasts[1], alert: null });
  assert.deepEqual(gravestOf([forecasts[0]], []), { level: 0, worst: forecasts[0], alert: null });
});
