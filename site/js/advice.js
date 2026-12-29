// Puts the forecast for a whole trip into a sentence.

import { SIDE, POOR_VIEW, SNOWY } from './weather.js';

export function worstOf(forecasts) {
  return forecasts.reduce((a, b) => (b.level > a.level ? b : a));
}

// How rough the whole trip is, with the first of its worst points, and the alert
// if an official one is graver. The alerts come gravest first.
export function gravestOf(forecasts, [alert]) {
  const worst = worstOf(forecasts);
  return alert && alert.level > worst.level ? { level: alert.level, worst, alert } : { level: worst.level, worst, alert: null };
}

export function nameRisk(point, units) {
  const { label, gusts } = point;
  return [label.toLowerCase(), ...(gusts >= 60 ? [`gusts to ${units.speed(gusts)}`] : []), ...nameHazards(point, units)].join(', ');
}

// What the weather's own name and its gusts do not tell.
export function nameHazards({ sideGusts, visibility, newSnow }, units) {
  return [
    sideGusts >= SIDE && `gusts of ${units.speed(sideGusts)} from the side`,
    visibility < POOR_VIEW && `visibility ${units.view(visibility)}`,
    newSnow >= SNOWY && `about ${units.snow(newSnow)} of new snow`,
  ].filter(Boolean);
}

// The chance of rain and the wind, where they are worth a word.
export function nameDetails({ rainChance, wind, gusts }, units) {
  return [
    rainChance >= 20 && `${rainChance}% chance of rain or snow`,
    gusts >= 40 && `wind ${units.speed(wind)}, gusts ${units.speed(gusts)}`,
  ].filter(Boolean).join(', ');
}

// Whether to wait, or to leave earlier if `isEarlier`, for a trip planned by its
// arrival. `better` is such a departure with less risk, if there is one.
// `alerts` says if official alerts cover the drive `now`, and the `later` one.
export function advise(worst, better, hoursCompared, units, alerts = {}, isEarlier = false) {
  if (better) {
    const forecast = compare(worst, better, units);
    return alerts.later ? `${forecast} Official alerts cover that drive${alerts.now ? ' too' : ''}.` : forecast;
  }
  if (worst.level === 0) return alerts.now ? 'Read the official alerts before you leave.' : isEarlier ? 'The forecast gives no reason to leave earlier.' : 'The forecast gives no reason to wait.';
  if (isEarlier) return hoursCompared === 0 ? 'It is too late to leave earlier.' : `Leaving up to ${hoursCompared} h earlier would not improve the weather.`;
  if (hoursCompared === 0) return 'There is no forecast yet for leaving later.';
  return `Waiting up to ${hoursCompared} h would not improve the weather.`;
}

function compare(worst, better, units) {
  const then = worstOf(better.forecasts);
  const start = `Leaving ${better.hours} h ${better.isEarlier ? 'earlier' : 'later'} looks better, with`;
  if (then.level === 0) return `${start} no rough weather.`;
  if (then.level === worst.level) return `${start} less rough weather on the way.`;
  return `${start} ${nameRisk(then, units)} at worst.`;
}
