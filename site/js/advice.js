// Puts the forecast for a whole trip into a sentence.

export function worstOf(forecasts) {
  return forecasts.reduce((a, b) => (b.level > a.level ? b : a));
}

export function nameRisk({ label, gusts }, units) {
  return label.toLowerCase() + (gusts >= 60 ? `, gusts to ${units.speed(gusts)}` : '');
}

// Whether to wait. `better` is a later departure with less risk, if there is one.
export function advise(worst, better, hoursCompared, units) {
  if (better) {
    const then = worstOf(better.forecasts);
    const start = `Leaving ${better.hours} h later looks better, with`;
    if (then.level === 0) return `${start} no rough weather.`;
    if (then.level === worst.level) return `${start} less rough weather on the way.`;
    return `${start} ${nameRisk(then, units)} at worst.`;
  }
  if (worst.level === 0) return 'This is a good time to leave.';
  if (hoursCompared === 0) return 'There is no forecast yet for leaving later.';
  return `Waiting up to ${hoursCompared} h would not improve the weather.`;
}
