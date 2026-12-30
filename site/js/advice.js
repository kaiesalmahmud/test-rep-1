// Puts the forecast for a whole trip into a sentence.

import { WINDY, SIDE, POOR_VIEW, SNOWY, gravity, hoursDriven, riskLevel } from './weather.js';

// The first of the worst points. Among those of the same level, the gravest counts.
export function worstOf(forecasts) {
  return forecasts.reduce((a, b) => (b.level > a.level || (b.level === a.level && gravity(b) > gravity(a)) ? b : a));
}

// How rough the whole trip is, with its worst point, and the alert
// if an official one is graver. The alerts come gravest first.
export function gravestOf(forecasts, [alert]) {
  const worst = worstOf(forecasts);
  return alert && alert.level > worst.level ? { level: alert.level, worst, alert } : { level: worst.level, worst, alert: null };
}

export function nameRisk(point, units) {
  const { label, gusts } = point;
  return [label.toLowerCase(), ...(gusts >= WINDY ? [`gusts to ${units.speed(gusts)}`] : []), ...nameHazards(point, units)].join(', ');
}

// For the headline: the weather alone if that is rough enough by itself, since the
// road tells the rest.
export function nameWorst(point, units) {
  return riskLevel({ code: point.code, gusts: 0 }) >= point.level ? point.label.toLowerCase() : nameRisk(point, units);
}

// What the weather's own name and its gusts do not tell.
export function nameHazards({ sideGusts, visibility, newSnow }, units) {
  return [
    sideGusts >= SIDE && `gusts of ${units.speed(sideGusts)} from the side`,
    visibility < POOR_VIEW && `visibility ${units.view(visibility)}`,
    newSnow >= SNOWY && `about ${units.snow(newSnow)} of new snow`,
  ].filter(Boolean);
}

// What makes a place rough besides its weather, which its row always shows.
export function nameDangers(point, units) {
  // Wind from the side tells enough, unless the gusts as a whole are graver.
  const isTold = point.sideGusts >= SIDE && riskLevel({ code: 0, gusts: point.sideGusts, sideGusts: point.sideGusts }) === riskLevel({ code: 0, gusts: point.gusts });
  return [...(point.gusts >= WINDY && !isTold ? [`gusts to ${units.speed(point.gusts)}`] : []), ...nameHazards(point, units)];
}

// The chance of rain and the wind, where they are worth a word.
export function nameDetails({ rainChance, wind, gusts }, units) {
  return [
    rainChance >= 20 && `${rainChance}% chance of rain or snow`,
    gusts >= 40 && `wind ${units.speed(wind)}, gusts ${units.speed(gusts)}`,
  ].filter(Boolean).join(', ');
}

// Whether to wait, or to leave earlier if `isEarlier`, for a trip planned by its
// arrival, when no other departure is better. `hasAlerts` says if official alerts
// cover the drive. Nothing is said where there is no reason to change the time.
export function advise(worst, hoursCompared, hasAlerts = false, isEarlier = false) {
  if (worst.level === 0) return hasAlerts ? 'Read the official alerts before you leave.' : '';
  if (isEarlier) return hoursCompared === 0 ? 'It is too late to leave earlier.' : `Leaving up to ${hoursCompared} h earlier would not improve the weather.`;
  if (hoursCompared === 0) return 'There is no forecast yet for leaving later.';
  return `Waiting up to ${hoursCompared} h would not improve the weather.`;
}

// What to expect at a `better` departure. `hasAlerts` says if official alerts cover
// that drive.
export function nameBetter(worst, better, units, hasAlerts = false) {
  const then = worstOf(better.forecasts);
  const weather = then.level === 0 ? 'no rough weather' : then.level === worst.level ? 'less rough weather' : `${nameRisk(then, units)} at worst`;
  const text = [weather, nameDark(better), hasAlerts && 'official alerts'].filter(Boolean).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Tired drivers and dark roads are a danger of their own.
function nameDark({ dark = 0, moreDark = 0, forecasts }) {
  if (moreDark < 0.5) return '';
  const whole = hoursDriven(forecasts[0], forecasts.at(-1));
  return `${dark >= whole * 0.95 ? 'all' : dark >= whole / 2 ? 'mostly' : 'more'} in the dark`;
}
