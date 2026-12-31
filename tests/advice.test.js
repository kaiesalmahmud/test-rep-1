import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { worstOf, nameRisk, nameWorst, nameDetails, nameFold, gravestOf, advise, nameBetter, nameShorter, nameChange, nameDangers, nameUnknown, nameGaps, nameAge } from '../site/js/advice.js';
import { skyAt } from '../site/js/road.js';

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
  const say = (dark, moreDark) => nameBetter(point(1), { ...later(at(0), at(4)), dark, moreDark }, units);
  assert.equal(say(4, 4), 'No rough weather, all in the dark');
  assert.equal(say(2.5, 2), 'No rough weather, mostly in the dark');
  assert.equal(say(1, 1), 'No rough weather, more in the dark');
  assert.equal(say(4, 0), 'No rough weather', 'no darker than now');
  const withStop = { ...later({ ...at(0), drive: 0 }, { ...at(10), drive: 2 * 3600 }), dark: 2, moreDark: 2 };
  assert.match(nameBetter(point(1), withStop, units), /all in the dark/, 'the time at a stop is no driving');
});

test('says what to expect at a better time to leave', () => {
  const say = (worst, better) => nameBetter(worst, better, units);
  assert.equal(say(point(1), later(point(0))), 'No rough weather');
  assert.equal(say(point(2, 'Heavy snow'), later(point(0), point(1))), 'Fog at worst');
  // The same kind of weather as now would not sound like an improvement.
  assert.equal(say(point(1), later(point(0), point(1))), 'Less rough weather');
});

test('never sounds carefree while an official alert covers the drive', () => {
  assert.equal(advise(point(0), 12, true), 'Read the official alerts before you leave.');
  const [advisory, watch, warning] = [{ event: 'Wind Advisory', level: 1 }, { event: 'Flood Watch', level: 1 }, { event: 'Ice Storm Warning', level: 2 }];
  const say = (more, then = point(0)) => nameBetter(point(1, 'Rain'), later(then), units, more);
  assert.equal(say({ alerts: [advisory] }), 'No rough weather, but with Wind Advisory');
  assert.equal(say({ alerts: [advisory, watch] }), 'No rough weather, but with Wind Advisory and Flood Watch');
  assert.equal(say({ alerts: [warning], alertsNow: [warning] }), 'No rough weather, but with Ice Storm Warning, still hazardous');
  assert.equal(say({ isUnknown: true }), 'No rough weather, official alerts not known');
  assert.equal(say({}), 'No rough weather');
  assert.equal(nameBetter(point(2, 'Snow'), later(point(2, 'Snow')), units), 'Less rough weather, still hazardous');
});

test('names the alert that a better time to leave misses', () => {
  const alertsNow = [{ event: 'Ice Storm Warning', level: 2 }];
  assert.equal(nameBetter(point(0), later(point(0)), units, { alertsNow }), 'No rough weather, misses the Ice Storm Warning');
  // The weather is no less rough here, so that must not be the reason.
  assert.equal(nameBetter(point(1, 'Rain'), later(point(1, 'Rain')), units, { alertsNow }), 'Rain at worst, misses the Ice Storm Warning');
  // One of the same name can be less severe.
  assert.equal(nameBetter(point(1, 'Rain'), later(point(1, 'Rain')), units, { alertsNow, alerts: [{ event: 'Ice Storm Warning', level: 1 }] }), 'Rain at worst, but with a milder Ice Storm Warning');
});

test('says when a better time to leave only has less road under the same alert', () => {
  const miles = { ...units, distance: (m) => `${Math.round(m / 1609)} mi` };
  const flood = (...lengths) => ({ event: 'Flood Warning', level: 1, stretches: lengths.map((length) => ({ from: { distance: 1000 }, to: { distance: 1000 + length * 1609 } })) });
  const say = (alertsNow, alerts, { now = [point(0)], then = [point(0)], ...rest } = {}) => nameShorter(now, { ...later(...then), ...rest }, miles, { alerts, alertsNow });
  assert.deepEqual(say([flood(13, 4, 1)], [flood(4, 1)]), { event: 'Flood Warning', text: 'On 5 mi of the drive instead of 18 mi' });
  // The one that shrinks most is named, of the kinds that both drives meet.
  const wind = (length) => ({ ...flood(length), event: 'Wind Advisory' });
  assert.equal(say([flood(5), wind(30)], [wind(10), flood(4)]).event, 'Wind Advisory');
  assert.equal(say([{ ...flood(9), level: 2 }], [{ ...flood(3), level: 2 }]).text, 'On 3 mi of the drive instead of 9 mi, still hazardous');
  // There is more to say, or no length to tell.
  assert.equal(say([flood(9)], []), null, 'the alert is missed');
  assert.equal(say([], []), null);
  assert.equal(say([{ ...flood(9), level: 2 }], [flood(3)]), null, 'it is milder');
  assert.equal(say([flood(9)], [flood(3)], { now: [point(1)] }), null, 'the weather is better too');
  assert.equal(say([flood(9)], [flood(3)], { now: [point(1, 'Rain')], then: [point(1, 'Fog')] }), null, 'the weather is another');
  assert.equal(say([flood(9)], [flood(3)], { then: [{ ...point(0.5), unknown: ['gusts'] }] }), null, 'less is known');
  assert.equal(say([flood(18), wind(5)], [flood(10), wind(40)]), null, 'another alert gets longer');
  assert.equal(say([flood(9)], [flood(9)]), null);
  assert.equal(say([flood(9)], [flood(0)]), null, 'known at one point only');
});

test('says when waiting does not help', () => {
  assert.equal(advise(point(0), 12), '');
  assert.equal(advise(point(1), 5), 'Waiting up to 5 h would not help.');
  assert.equal(advise(point(1), 0), 'There is no forecast yet for leaving later.');
});

test('names what the weather’s name does not tell', () => {
  const all = { ...units, view: (m) => `${m} m`, snow: (cm) => `${cm} cm` };
  assert.equal(nameRisk({ ...point(1, 'Clear'), sideGusts: 52, visibility: 900, newSnow: 3 }, all), 'clear, gusts of 52 km/h from the side, visibility 900 m, about 3 cm of new snow');
});

test('tells the rain and the wind only where they matter', () => {
  assert.equal(nameDetails({ rainChance: 10, wind: 20, gusts: 39 }, units), '');
  assert.equal(nameDetails({ rainChance: null, wind: 20, gusts: null }, units), '');
  assert.equal(nameDetails({ rainChance: null, wind: null, gusts: 45 }, units), 'gusts 45 km/h');
  assert.equal(nameDetails({ rainChance: 20, wind: 25, gusts: 40 }, units), '20% chance of rain or snow, wind 25 km/h, gusts 40 km/h');
  // A fold is called for what it holds.
  assert.equal(nameFold({ rainChance: 10, wind: 20, gusts: 39 }), '');
  assert.equal(nameFold({ rainChance: null, wind: null, gusts: 45 }), 'Wind');
  assert.equal(nameFold({ rainChance: 20, wind: 25, gusts: null }), 'Rain or snow chance');
  assert.equal(nameFold({ rainChance: 20, wind: 25, gusts: 40 }), 'Rain or snow chance, wind');
});

test('looks at leaving earlier for a trip planned by its arrival', () => {
  const say = (worst, hours) => advise(worst, hours, false, true);
  assert.equal(say(point(0), 12), '');
  assert.equal(say(point(1), 5), 'Leaving up to 5 h earlier would not help.');
  assert.equal(say(point(1), 0), 'It is too late to leave earlier.');
});

test('keeps text readable in both themes', async () => {
  const css = await readFile(new URL('../site/style.css', import.meta.url), 'utf8');
  const [light, dark] = [...css.matchAll(/:root \{([^}]*)\}/g)].map(([, block]) => Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-fA-F]{6})/g)].map(([, name, colour]) => [name, colour])));
  assert.ok(light?.text && dark?.text, 'both themes are found');
  const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = (hex) => linear(hex).reduce((total, c, i) => total + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  // With a trip, the page is any of the colors that the sky can have.
  const over = (start) => Object.fromEntries([...css.match(new RegExp(`\\[data-start="${start}"\\] \\{([^}]*)`))[1].matchAll(/--([\w-]+): (#[0-9a-fA-F]{6})/g)].map(([, name, colour]) => [name, colour]));
  const skies = (isDay) => [...new Set([0, 1, 3, 63].flatMap((code) => Array.from({ length: 50 }, (_, i) => skyAt(isDay ? i : i - 49, code, isDay))))];
  const themes = [true, false].flatMap((isDay) => skies(isDay).map((page) => ({ ...light, ...over(isDay ? 'day' : 'night'), page })));
  // Below the road, the text and the outline of what is in use have the end's colors.
  for (const [isDay, rule] of [[true, /\n#notes, footer \{([^}]*)/], [false, /\n\[data-end="night"\] :is\(#notes, footer\) \{([^}]*)/]]) {
    const [, block] = css.match(rule);
    for (const name of ['--text', ' color']) {
      const color = block.match(new RegExp(`${name}: (#[0-9a-f]+)`))[1].replace('#fff', '#ffffff').slice(0, 7);
      for (const sky of skies(isDay)) assert.ok(contrast(color, sky) >= 4.5, `${name} on ${sky}`);
    }
  }
  for (const theme of [light, { ...light, ...dark }, ...themes]) {
    for (const ground of ['page', 'card']) {
      assert.ok(contrast(theme.text, theme[ground]) >= 4.5, `text on ${ground}`);
      assert.ok(contrast(theme.quiet, theme[ground]) >= 4.5, `quiet on ${ground}`);
    }
    for (const level of ['fine', 'care', 'hazard']) {
      for (const ground of ['page', 'card']) assert.ok(contrast(theme[level], theme[ground]) >= 4.5, `${level} on ${ground}`);
    }
    assert.ok(contrast('#ffffff', theme.sign) >= 4.5);
    assert.ok(contrast('#ffffff', '#b3231a') >= 4.5 && contrast('#0e1a22', '#ffc21a') >= 4.5, 'official alerts');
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

test('names the wind that makes a place rough, once', () => {
  const units = { speed: (value) => `${value} km/h`, view: String, snow: String };
  const calm = { gusts: 20, sideGusts: 0, visibility: 20000, newSnow: 0 };
  assert.deepEqual(nameDangers(calm, units), []);
  assert.deepEqual(nameDangers({ ...calm, gusts: 95 }, units), ['gusts to 95 km/h']);
  assert.deepEqual(nameDangers({ ...calm, gusts: 95, sideGusts: 90 }, units), ['gusts of 90 km/h from the side']);
  assert.deepEqual(nameDangers({ ...calm, gusts: 65, sideGusts: 55 }, units), ['gusts of 55 km/h from the side']);
  assert.deepEqual(nameDangers({ ...calm, gusts: 95, sideGusts: 55 }, units), ['gusts to 95 km/h', 'gusts of 55 km/h from the side']);
});

test('says what is not known only where the weather would look fine', () => {
  assert.equal(nameUnknown({ level: 0, unknown: ['gusts', 'visibility'] }), 'Wind gusts and visibility not known');
  assert.equal(nameUnknown({ level: 0, unknown: ['visibility'] }), 'Visibility not known');
  assert.equal(nameUnknown({ level: 0, unknown: ['gusts'] }), 'Wind gusts not known');
  assert.equal(nameUnknown({ level: 0, unknown: [] }), '');
  assert.equal(nameUnknown({ level: 1, unknown: ['gusts'] }), '');
  // Saved by an earlier version.
  assert.equal(nameUnknown({ level: 0 }), '');
});

test('says how long ago the weather was checked', () => {
  const names = [[-5, 'just now'], [59, 'just now'], [60, '1 min ago'], [3599, '59 min ago'], [3600, '1 h ago'], [47.9 * 3600, '47 h ago'], [48 * 3600, '2 days ago']];
  for (const [seconds, name] of names) assert.equal(nameAge(seconds), name);
});

test('says what changed since a trip was last looked at, if it matters', () => {
  const [storm, wind] = [{ event: 'Winter Storm Warning', level: 2 }, { event: 'Wind Advisory', level: 1 }];
  const drive = (level, label, ...alerts) => ({ forecasts: [{ ...point(0, 'Clear'), code: 1 }, { ...point(level, label), code: [1, 63, 75][level] }], alerts });
  const say = (before, after, more) => nameChange(before, after, units, { ago: '3 h ago', ...more });
  const [clear, rain, snow] = [drive(0, 'Clear'), drive(1, 'Rain'), drive(2, 'Heavy snow')];
  assert.equal(say(rain, snow), 'Worse than 3 h ago: heavy snow, was rain.');
  assert.equal(say(snow, clear), 'Better than 3 h ago: no rough weather, was heavy snow.');
  assert.equal(say(rain, rain), '');
  assert.equal(say(clear, clear), '');
  // Another place or kind of the same danger is no news.
  assert.equal(say(rain, drive(1, 'Fog')), '');
  assert.equal(say(rain, drive(1, 'Rain', storm)), 'Worse than 3 h ago: Winter Storm Warning, was rain.');
  assert.equal(say(rain, drive(1, 'Rain', wind)), 'Worse than 3 h ago: Wind Advisory is new.');
  assert.equal(say(drive(1, 'Rain', wind), rain), 'Better than 3 h ago: Wind Advisory is over.');
  assert.equal(say(drive(1, 'Rain', wind), drive(1, 'Rain', { event: 'Flood Advisory', level: 1 })), 'Changed since 3 h ago: Flood Advisory, was Wind Advisory.');
  // An alert that could not be checked may still be there, or not be new.
  assert.equal(say(drive(1, 'Rain', storm), rain, { isUnknown: true }), '');
  assert.equal(say(rain, drive(1, 'Rain', wind), { wasUnknown: true }), '');
  assert.equal(say(rain, snow, { isUnknown: true, wasUnknown: true }), 'Worse than 3 h ago: heavy snow, was rain.');
  // A mild one that is missing does not hide that the weather is graver.
  assert.equal(say(drive(1, 'Rain', wind), snow, { isUnknown: true }), 'Worse than 3 h ago: heavy snow, was rain.');
  // The same alert, graver or milder than it was, is neither new nor over.
  const mild = { ...storm, level: 1 };
  assert.equal(say(drive(2, 'Heavy snow', storm, wind), drive(2, 'Heavy snow', mild)), 'Better than 3 h ago: Winter Storm Warning is less severe.');
  for (const [level, label] of [[0, 'Clear'], [1, 'Rain'], [2, 'Heavy snow']]) {
    assert.equal(say(drive(level, label, mild), drive(level, label, storm)), 'Worse than 3 h ago: Winter Storm Warning is more severe.');
    assert.equal(say(drive(level, label, storm), drive(level, label, mild)), 'Better than 3 h ago: Winter Storm Warning is less severe.');
  }
});

const gap = (...unknown) => ({ ...point(0.5, 'Clear', null), unknown });
const known = { ...point(0, 'Clear'), unknown: [] };

test('says what is not known on a whole drive that would look fine', () => {
  assert.equal(nameGaps([known, known]), '');
  assert.equal(nameGaps([gap('gusts'), gap('gusts', 'visibility')]), 'Wind gusts and visibility not known');
  assert.equal(nameGaps([known, gap('visibility')]), 'Visibility not known on part of the way');
  assert.equal(nameGaps([gap('gusts'), point(1)]), '');
  assert.equal(advise(gap('gusts'), 5), '');
});

test('says what is not known of a better time', () => {
  assert.equal(nameBetter(point(1, 'Rain'), later(gap('gusts'), gap('gusts')), units), 'No rough weather, wind gusts not known');
  assert.equal(nameBetter(point(1, 'Rain'), later(known), units), 'No rough weather');
});

test('calls a trip neither better nor worse for what the forecast leaves out', () => {
  const say = (before, after, [was, is] = [[], []]) => nameChange({ forecasts: [before], alerts: was }, { forecasts: [after], alerts: is }, units, { ago: '2 h ago' });
  const rain = { ...point(1, 'Rain'), code: 63 };
  const storm = { event: 'Winter Storm Warning', level: 2 };
  assert.equal(say(known, gap('gusts')), '');
  assert.equal(say(gap('gusts'), known), '');
  // A gale could still be there, or have been there before.
  assert.equal(say(rain, gap('gusts')), '');
  assert.equal(say(point(2, 'Snow'), { ...rain, unknown: ['gusts'] }), '');
  assert.equal(say(gap('gusts'), rain), '');
  assert.equal(say(known, rain), 'Worse than 2 h ago: rain, was no rough weather.');
  // An official alert does not hang on the numbers.
  assert.equal(say(gap('gusts'), gap('gusts'), [[], [storm]]), 'Worse than 2 h ago: Winter Storm Warning is new.');
  const snow = { ...point(2, 'Snow'), code: 73 };
  const advisory = { event: 'Flood Advisory', level: 1 };
  assert.equal(say(gap('gusts'), snow, [[], [storm]]), 'Worse than 2 h ago: Winter Storm Warning is new.');
  assert.equal(say({ ...known, unknown: ['gusts'] }, rain, [[], [advisory]]), 'Worse than 2 h ago: Flood Advisory is new.');
  assert.equal(say(snow, gap('gusts'), [[], [advisory]]), 'Changed since 2 h ago: Flood Advisory is new.');
  // An alert that is over says little then.
  assert.equal(say(gap('gusts'), snow, [[advisory], []]), '');
  assert.equal(say(rain, { ...rain, unknown: ['gusts'] }, [[advisory], []]), '');
});
