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

// The chance of rain in percent and the gusts in km/h that are worth a word.
const LIKELY = 20;
const BREEZY = 40;

// The chance of rain and the wind, where they are worth a word.
export function nameDetails({ rainChance, wind, gusts }, units) {
  return [
    rainChance >= LIKELY && `${rainChance}% chance of rain or snow`,
    gusts >= BREEZY && `${Number.isFinite(wind) ? `wind ${units.speed(wind)}, ` : ''}gusts ${units.speed(gusts)}`,
  ].filter(Boolean).join(', ');
}

// What a fold with these details is called.
export function nameFold({ rainChance, gusts }) {
  const text = [rainChance >= LIKELY && 'rain or snow chance', gusts >= BREEZY && 'wind'].filter(Boolean).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// What is missing where the weather would otherwise look fine.
export function nameUnknown({ level, unknown = [] }) {
  if (level >= 1 || !unknown.length) return '';
  const text = `${unknown.map((name) => ({ gusts: 'wind gusts', visibility: 'visibility' })[name]).join(' and ')} not known`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// The same for a whole drive that would otherwise look fine.
export function nameGaps(forecasts) {
  const unknown = ['gusts', 'visibility'].filter((name) => forecasts.some((point) => point.unknown?.includes(name)));
  const text = nameUnknown({ level: worstOf(forecasts).level, unknown });
  return text && forecasts.some((point) => !point.unknown?.length) ? `${text} on part of the way` : text;
}

// How long ago something was, in a few words.
export function nameAge(seconds) {
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  const hours = Math.floor(seconds / 3600);
  return hours < 48 ? `${hours} h ago` : `${Math.floor(hours / 24)} days ago`;
}

// Whether to wait, or to leave earlier if `isEarlier`, for a trip planned by its
// arrival, when no other departure is better. `hasAlerts` says if official alerts
// cover the drive. Nothing is said where there is no reason to change the time.
export function advise(worst, hoursCompared, hasAlerts = false, isEarlier = false) {
  if (worst.level < 1) return hasAlerts ? 'Read the official alerts before you leave.' : '';
  if (isEarlier) return hoursCompared === 0 ? 'It is too late to leave earlier.' : `Leaving up to ${hoursCompared} h earlier would not help.`;
  if (hoursCompared === 0) return 'There is no forecast yet for leaving later.';
  return `Waiting up to ${hoursCompared} h would not help.`;
}

// What to expect at a `better` departure than one with this `worst` point. `alerts` are
// the official ones on that drive, `alertsNow` those on this one, and `isUnknown` says
// if some could not be checked.
export function nameBetter(worst, better, units, { alerts = [], alertsNow = [], isUnknown = false } = {}) {
  const then = worstOf(better.forecasts);
  const missed = alertsNow.find(({ event }) => alerts.every((other) => other.event !== event));
  const isMilder = ({ event, level }) => alertsNow.some((other) => other.event === event && other.level > level);
  // The same weather as now is no reason to change, but an alert that it misses is.
  const weather = then.level < 1 ? 'no rough weather' : then.level === worst.level && !missed && !alerts.some(isMilder) ? 'less rough weather' : `${nameRisk(then, units)} at worst`;
  const text = [
    weather,
    nameGaps(better.forecasts).toLowerCase(),
    missed && `misses the ${missed.event}`,
    nameDark(better),
    alerts.length > 0 && `but with ${alerts.map((alert) => `${isMilder(alert) ? 'a milder ' : ''}${alert.event}`).join(' and ')}`,
    gravestOf(better.forecasts, alerts).level === 2 && 'still hazardous',
    isUnknown && 'official alerts not known',
  ].filter(Boolean).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// The alert that a `better` departure meets on less of the road, if that is all that is better
// about it: its `event`, and what to expect. Null if there is more to say. The alerts are as
// in `nameBetter`.
export function nameShorter(now, better, units, { alerts, alertsNow }) {
  const isSame = alerts.length === alertsNow.length && alerts.every(({ event, level }) => alertsNow.some((other) => other.event === event && other.level === level));
  const rough = (forecasts) => forecasts.filter(({ level }) => level >= 1).map(({ level, label }) => `${level} ${label}`).sort().join();
  if (!isSame || rough(now) !== rough(better.forecasts) || nameGaps(better.forecasts)) return null;
  const lengthOf = ({ stretches }) => stretches.reduce((sum, { from, to }) => sum + to.distance - from.distance, 0);
  const all = alerts.map((alert) => ({ ...alert, then: lengthOf(alert), before: lengthOf(alertsNow.find(({ event }) => event === alert.event)) })).sort((a, b) => (b.before - b.then) - (a.before - a.then));
  if (!all.length || all.some(({ then, before }) => then > before)) return null;
  const [most] = all;
  const [then, before] = [most.then, most.before].map(units.distance);
  // Known at one point only, it has no length.
  if (most.then >= most.before || then === before || parseInt(then, 10) === 0) return null;
  return { event: most.event, text: [`On ${then} of the drive instead of ${before}`, nameDark(better), gravestOf(better.forecasts, alerts).level === 2 && 'still hazardous'].filter(Boolean).join(', ') };
}

// Whether a drive is better or worse than it was when it was last looked at, in one line.
// Both have their `forecasts` for the same time to leave and the `alerts` met on them.
// Empty if nothing that matters changed. `isUnknown` and `wasUnknown` say if some
// alerts could not be checked now or then: one may still be there, or not be new. The
// same goes for gusts and visibility that the forecast leaves out.
export function nameChange(before, after, units, { ago, isUnknown = false, wasUnknown = false }) {
  // Gaps alone make a drive neither better nor worse.
  const [was, is] = [before, after].map(({ forecasts, alerts }) => gravestOf(forecasts, alerts)).map((one) => ({ ...one, level: Math.floor(one.level) }));
  const name = ({ level, worst, alert }) => (alert ? alert.event : level === 0 ? 'no rough weather' : nameWorst(worst, units));
  const sameIn = (all, one) => all.find(({ event }) => event === one?.event);
  const added = after.alerts.find((one) => !sameIn(before.alerts, one));
  const gone = before.alerts.find((one) => !sameIn(after.alerts, one));
  // A number that is missing could have been as bad before, or still be. The official
  // alerts do not hang on it.
  const [hadGaps, hasGaps] = [before, after].map(({ forecasts }) => forecasts.some(({ unknown }) => unknown?.length > 0));
  const isWorse = is.level > was.level && (!hadGaps || is.alert);
  const isBetter = is.level < was.level && !hasGaps;
  // One that cannot be checked now could hide nothing graver than there was.
  if ((gone && isUnknown && is.level <= was.level) || (added && wasUnknown)) return '';
  const [worse, better] = [`Worse than ${ago}: `, `Better than ${ago}: `];
  // The same alert can become graver or milder.
  const [graver, milder] = [`${worse}@ is more severe.`, `${better}@ is less severe.`].map((text) => ({ event }) => text.replace('@', event));
  if (isWorse) return sameIn(before.alerts, is.alert) ? graver(is.alert) : `${worse}${name(is)}${hadGaps && was.level === 0 ? ' is new' : `, was ${name(was)}`}.`;
  if (isBetter) return sameIn(after.alerts, was.alert) ? milder(was.alert) : `${better}${name(is)}, was ${name(was)}.`;
  if (added) return gone ? `Changed since ${ago}: ${added.event}, was ${gone.event}.` : `${is.level < was.level ? `Changed since ${ago}: ` : worse}${added.event} is new.`;
  const raised = after.alerts.find((one) => one.level > sameIn(before.alerts, one).level);
  if (raised) return graver(raised);
  if (hasGaps || is.level > was.level) return '';
  // It was the graver one, if another is over as well.
  const eased = after.alerts.find((one) => one.level < sameIn(before.alerts, one).level);
  if (eased) return milder(eased);
  return gone ? `${better}${gone.event} is over.` : '';
}

// Tired drivers and dark roads are a danger of their own.
function nameDark({ dark = 0, moreDark = 0, forecasts }) {
  if (moreDark < 0.5) return '';
  const whole = hoursDriven(forecasts[0], forecasts.at(-1));
  return `${dark >= whole * 0.95 ? 'all' : dark >= whole / 2 ? 'mostly' : 'more'} in the dark`;
}
