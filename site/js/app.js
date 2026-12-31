import { parseDirectionsLink, LinkError, MissingStartError } from './link.js';
import { LookupError } from './short-link.js';
import { locateStops, getRoutes, samplePoints } from './route.js';
import { getForecasts, forecastsAt, FORECAST_DAYS, UNSURE } from './weather.js';
import { leaveTable, slideRange, fitsSlide, closestSlide, slideLevels, slideSigns, slideTicks } from './leave.js';
import { getAlerts, describeAlerts, isTooEarly } from './alerts.js';
import { worstOf, nameWorst, nameDangers, nameUnknown, nameGaps, nameAge, nameHazards, nameDetails, nameFold, gravestOf, advise, nameBetter, nameShorter, nameChange } from './advice.js';
import { asksForMore, expandLink, focusRoute, markLink, routeLink, showField, showRoute, startsHere } from './route-form.js';
import { STAYS, USUAL_STAY, isPositionOnly, nameStop, nameTrip, shift, withPauses } from './stops.js';
import { alertsFor, steadyAlerts, betterFor, chosenOn, clockOf, countStops, driveOf, goodTimes, stopImpact, leaveAt, leaveOn, leavingFor, timeDrive } from './plan.js';
import { lightAlong } from './sun.js';
import { loadStates, stateLines, rulesChanged } from './states.js';
import { isFarDay, markZones, nameZone } from './zones.js';
import { nameTowns } from './towns.js';
import { makeShareLink, tripId, readShareLink, chooseDeparture } from './share.js';
import { listTrips, saveTrip, updateTrip, removeTrip, tripToGo, lastTrip, keepLast, dropLast, leftTrip, keepLeft, snapshotOf } from './saved.js';
import { loadWaffleHouses, placesNear, choosePlaces, measureDetours, extraDriving, planLink, MAX_STOPS } from './waffles.js';
import { loadScenic, scenicNear, pickScenic, lightAt } from './scenic.js';
import { visibleMarkers, lineStretches, lineKey, COLORS, MARKER_SIZE } from './markers.js';
import { roadRows, skiesOf } from './road.js';
import { worstValues, nameTemperatures } from './stretches.js';
import { stripOf } from './strip.js';
import { example } from './example.js';
import { drawIcon, weatherIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
const OLD = 3600; // Seconds after which a forecast is worth another look.
const FRESH = 600; // Seconds in which another look would bring nothing new.
const LOOKING = 'Looking for scenic stops…';
const RISK = { 0: 'Fine', [UNSURE]: 'Wind or visibility not known', 1: 'Take care', 2: 'Hazardous' };
// Calm weather alone does not make a drive fine.
const riskOf = (level, { official }) => {
  if (level >= 1 || !official.isPending) return RISK[level];
  return level === UNSURE ? `${RISK[level]}, alerts not checked yet` : 'Alerts not checked yet';
};
const KEY = { fine: RISK[0], unsure: RISK[UNSURE], care: RISK[1], hazard: RISK[2], other: 'Other routes', glare: 'Low sun ahead', night: 'Dark' };
const metric = { temperature: (c) => `${Math.round(c)}°C`, speed: (k) => `${Math.round(k)} km/h`, distance: (m) => `${Math.round(m / 1000)} km`, view: (m) => (m < 1000 ? `${Math.round(m / 100) * 100 || 50} m` : `${(m / 1000).toFixed(1)} km`), snow: (cm) => `${Math.round(cm)} cm` };
const imperial = { temperature: (c) => `${Math.round(c * 1.8 + 32)}°F`, speed: (k) => `${Math.round(k / 1.609)} mph`, distance: (m) => `${Math.round(m / 1609)} mi`, view: (m) => `${Math.max(0.1, m / 1609).toFixed(1)} mi`, snow: (cm) => `${(cm / 2.54).toFixed(1)} in` };

// Where the map can be moved by hand. On a phone, a small one is a picture that opens it.
const isWide = matchMedia('(min-width: 60rem)');
// Room for the map beside the road.
const isRoomy = matchMedia('(min-width: 80rem)');
const offerButtons = [$('leave-later'), $('leave-other')];
const mapPlace = $('way').previousElementSibling;
let mapOpener;
let map;
let layer;
let markerLayer;
let markers = [];
// The trip on show: its `plan`, `answers` and `drive`, as in plan.js. The first two change
// only as a whole, together with the drive that follows from them.
let trip;
let lastFound;
// The answers for each route that was looked at, for as long as the page is open.
const answersOn = new WeakMap();
// The trip on show while another route or time for it is looked up, in case that fails.
let held;
// The route that could not be shown.
let failedRoute;
let opened;
let fitted;
// The lines on the road that are filled in later, by forecast point or Waffle House.
let placeLines = new Map();
let pointLines = new Map();
let detourLines = new Map();
let request = 0;
// The trip that is getting new weather.
let updating = null;
let waffleRequest = 0;
let scenicRequest = 0;
let shareRequest = 0;
// The times on the slider, and the timer that ends a move of it.
let slides = [];
// The time to leave from before the times were compared, with the one to arrive if that was asked for.
let compared;
let newsTimer;
let freshTimer;
let impactTimer;
// The last change at a stop, with the trip as it was before: `shown`, `place`, `was`, `key`, `plan` and `drive`.
let impact = null;
let slideTimer;
// Whether a time to leave was asked for on the first page.
let isTiming = false;
// A trip that is changed shows its time, until that is emptied.
let isEmptied = false;

$('units').value = navigator.language === 'en-US' ? 'imperial' : 'metric';
$('units').addEventListener('change', () => {
  drawExample();
  // While another route or time is looked up, whatever comes of it shows them.
  clearShare();
  if (trip) show(trip);
});
$('trip').addEventListener('submit', (event) => {
  event.preventDefault();
  if (asksForMore()) return;
  const link = routeLink();
  // The same link keeps its route for a new start time, while stops are chosen
  // on it, or while it is on show, unless it starts from where the viewer is.
  // Otherwise asking again looks everything up again.
  const onShow = trip ?? held;
  const isPlanned = lastFound?.link === link
    && (lastFound.departure !== $('departure').value || [...lastFound.stops, ...lastFound.route.waffles ?? [], ...lastFound.route.scenic ?? []].some(({ chosen, stay }) => chosen || stay)
      || (onShow && !isOwnStart(onShow.plan.stops[0])));
  // Only after that, since a later minute is no other start time.
  leaveNow();
  // The page now shows more than the shared link it was opened with.
  forgetLink();
  const from = opened?.link === link ? opened.from : undefined;
  if (!isPlanned && !from && startsHere()) usePosition();
  else check(isPlanned ? lastFound : null, from);
});
for (const button of offerButtons) button.addEventListener('click', () => {
  $('arrival-status').textContent = '';
  pick(Number(button.value), trip.plan.isByArrival ? trip.plan.arriveBy : null);
  // The button may be gone now.
  $('places').focus({ preventScroll: true });
});
$('slide').addEventListener('input', slide);
$('slide').addEventListener('change', endSlide);
$('arrival').addEventListener('submit', (event) => {
  event.preventDefault();
  arriveBy();
});

$('use-position').addEventListener('click', usePosition);
$('share').addEventListener('click', () => {
  // Said before the link leaves, since it cannot be taken back.
  if (trip.plan.stops[0].name !== 'Your location') {
    share();
    return;
  }
  ask('This link holds the exact place where the trip starts. Anyone who has it can see that.', 'share-anyway');
});
$('share-anyway').addEventListener('click', () => {
  clearShare();
  $('share').focus({ preventScroll: true });
  share();
});
$('update').addEventListener('click', () => {
  if (trip.isOffline) {
    $('places').focus({ preventScroll: true });
    open(readShareLink(trip.entry.hash), trip.entry);
  } else if (ageOf(trip.answers) >= FRESH || isLacking(trip.answers)) update();
  else sayFresh();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !trip) return;
  showAge();
  if (!trip.isOffline && ageOf(trip.answers) >= OLD) update();
});
setInterval(() => {
  if (!trip) return;
  showAge();
  showRoutes({ isReminder: true });
}, 60000);
$('show-worst').addEventListener('click', showWorst);
// The room for longer words was measured at another width.
let width = innerWidth;
addEventListener('resize', () => {
  // On a phone the height alone changes each time the address bar hides.
  if (innerWidth !== width || isWide.matches) dropRoom();
  width = innerWidth;
});
// Without an address of its own, since the page's holds the trip.
$('skip').addEventListener('click', () => goTo($('road-title')));
$('alert-first').addEventListener('click', () => {
  endSlide();
  goToAlert(otherAlerts(viewOf(trip))[0]);
});
$('open-times').addEventListener('click', () => showWeek($('times-to-leave').hidden));
$('strip').addEventListener('click', goAlong);
// For the keyboard only: a time that moves away under a finger would miss the tap.
$('leave-table').addEventListener('focusin', ({ target }) => { if (target.matches(':focus-visible')) showTime(target); });
$('save').addEventListener('click', toggleSaved);
$('undo-time').addEventListener('click', () => {
  const { departure, wanted, isUnderWay, name } = compared;
  keepWeek(() => {
    const isShown = pick(departure, wanted, isUnderWay || hasStarted(departure));
    $('arrival-status').textContent = isShown ? '' : `There is no forecast for ${name} any more.`;
    if (isShown) return;
    compared = null;
    showCompared(viewOf(trip));
  });
  newsOfChoice();
  // The button is gone now. The week may not have the time it went back to.
  const button = focusTime(departure);
  if (button) showTime(button);
  else $('leave-table').focus({ preventScroll: true });
});
$('replace-saved').addEventListener('click', () => {
  $('save').focus({ preventScroll: true });
  save($('replace-saved').value);
});
$('share-link').addEventListener('focus', ({ target }) => target.select());
// Safari puts the cursor where the field was tapped, only after the click.
$('share-link').addEventListener('click', ({ target }) => setTimeout(() => target.select()));
$('close-link').addEventListener('click', () => {
  clearShare();
  // Safari does not focus a button that is tapped.
  $('share').focus({ preventScroll: true });
});
$('try-again').addEventListener('click', () => takeRoute(failedRoute));
$('open-map').addEventListener('click', openMap);
$('peek').addEventListener('click', openMap);
$('change').addEventListener('click', () => {
  showSaved();
  // Its start may be another one since the route was filled in.
  showRoute(trip.plan.link, trip.plan.stops[0].isShared);
  document.body.classList.add('is-changing');
  isEmptied = false;
  fitForm();
  $('trip').focus();
  scrollTo(0, 0);
});

// The first page says “Leaving now” until another time is asked for.
function fitForm() {
  const hasTime = isTiming || (document.body.classList.contains('is-changing') && !isEmptied);
  $('leaving-part').hidden = !hasTime;
  $('set-leaving').hidden = hasTime;
}
$('departure').addEventListener('input', () => { isTiming = true; });
// Without a time, it is now again.
$('departure').addEventListener('blur', () => {
  if ($('departure').value) return;
  // A date that is half emptied would hold back the form, unseen.
  setUpDeparture();
  isTiming = false;
  isEmptied = true;
  fitForm();
});
// It may have had the focus all along.
for (const use of ['focus', 'pointerdown', 'keydown']) $('departure').addEventListener(use, moveLatest);
$('set-leaving').addEventListener('click', () => {
  leaveNow();
  isTiming = true;
  fitForm();
  $('departure').focus();
});
fitForm();
$('open-stops').addEventListener('click', () => showStopKinds($('stop-kinds').hidden));
$('stop-kinds').addEventListener('change', nameStopsButton);
for (const [id, addPlaces, list] of [['show-waffles', addWaffles, 'waffles'], ['show-scenic', addScenic, 'scenic']]) {
  $(id).addEventListener('change', () => {
    if (!trip) return;
    // The list can take a while, and the page can load again before it is there. With the
    // list here, what is on show changes with the switch, and is kept as a whole.
    dropImpact();
    trip.plan = { ...trip.plan, kinds: chosenKinds() };
    if ($(id).checked && !trip.plan.route[list]) keepSaved(trip);
    forgetLink();
    addPlaces(trip);
  });
}

// The departure field holds the viewer's own clock time.
// How far that clock is from UTC at a moment, in seconds.
const readerClock = (seconds) => -60 * new Date(seconds * 1000).getTimezoneOffset();
const toInput = (date) => new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function setUpDeparture() {
  $('departure').value = toInput(new Date());
  $('departure').max = '';
  moveLatest();
}

// The page may have been open for a while, so the time that it opened is not “now”.
function leaveNow() {
  if (!$('departure').value) isTiming = false;
  if (!$('set-leaving').hidden || !$('departure').value) setUpDeparture();
}

// Never back, since a time beyond it can be known to be good.
function moveLatest() {
  const latest = toInput(new Date(Date.now() + FORECAST_DAYS * 86400000));
  if (latest > $('departure').max) $('departure').max = latest;
}
setUpDeparture();

function setDeparture(seconds) {
  const value = toInput(new Date(seconds * 1000));
  // This time is known to be good, so the form must accept it too.
  if (value > $('departure').max) $('departure').max = value;
  $('departure').value = value;
  // The first page may only say “Leaving now” when it is so.
  isTiming = Math.abs(seconds - Date.now() / 1000) > 120;
}

// Shows the trip in the page's own address, if it holds a shared one.
function openShared() {
  const shared = readShareLink(location.hash);
  if (shared) open(shared);
  return Boolean(shared);
}

// Phones load a page again after a while in another app, which must not lose the trip.
function openLast() {
  const last = lastTrip(tabStorage);
  const shared = last && readShareLink(last.hash);
  if (shared) open(shared, last);
}

function open(shared, saved) {
  showRoute(shared.link, Boolean(shared.from) && (!saved || saved.isShared));
  if (shared.units) $('units').value = shared.units;
  drawExample();
  setDeparture(shared.leave ?? Date.now() / 1000);
  $('show-waffles').checked = shared.waffles;
  $('show-scenic').checked = shared.scenic;
  // A trip that was kept here can still start where somebody else was.
  opened = { ...shared, isShared: !saved || saved.isShared, departure: $('departure').value };
  check(null, shared.from, shared, saved);
}
window.addEventListener('hashchange', openShared);

// Loading the page again opens the link in its address first, which must not undo
// what was chosen since.
function forgetLink() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

// Opens a trip from the first page, instead of the one that the address may hold.
function openKept(entry) {
  forgetLink();
  // Before its weather is in, since the page may load again by then.
  keepForReload(entry);
  open(readShareLink(entry.hash), entry);
}
// Going back from a sample leads to the first page, where its link was.
window.addEventListener('popstate', () => { if (!location.hash) startOver(); });
$('samples').addEventListener('click', ({ target }) => {
  // The same address again is no change, but may be another try.
  const hash = target.closest('a')?.hash;
  if (hash && hash === location.hash) openShared();
});
$('new-trip').addEventListener('click', startOver);
$('go-back').addEventListener('click', () => openKept(left));

// Shows the first page as it was, with a way back to the trip. A sample needs none.
function startOver() {
  // An older forecast keeps the time that it is from.
  const onShow = trip ?? held;
  const shown = onShow && !onShow.isOffline ? tabEntryOf(onShow) : lastTrip(tabStorage);
  request += 1;
  dropErrands();
  waffleRequest += 1;
  scenicRequest += 1;
  dropSlide();
  dropImpact();
  if (map) resizeMap(false);
  [trip, lastFound, opened] = [];
  if (shown && !isSample(shown)) left = shown;
  // First, since it may take up the room that the other needs.
  if (tabStorage) dropLast(tabStorage);
  noteLeft();
  forgetLink();
  showRoute('');
  isTiming = false;
  setUpDeparture();
  $('show-waffles').checked = false;
  $('show-scenic').checked = false;
  nameStopsButton();
  showStopKinds(false);
  hideResult();
  $('status').textContent = '';
  $('progress').textContent = '';
  $('use-position').hidden = true;
  showSaved();
  $('trip').focus({ preventScroll: true });
  scrollTo(0, 0);
}

function isSample({ id }) {
  return [...$('samples').querySelectorAll('a')].some(({ hash }) => tripId(readShareLink(hash).link) === id);
}

// Storage is not there at all in some private windows.
function storageNamed(name) {
  try {
    return window[name];
  } catch {
    return null;
  }
}
const storage = storageNamed('localStorage');
const tabStorage = storageNamed('sessionStorage'); // Ends with the browser tab.
// The trip that was left for the first page.
let left = leftTrip(tabStorage);

function noteLeft() {
  try {
    keepLeft(tabStorage, left);
  } catch {
    // It is still here until the page loads again.
  }
}

// Where the viewer is, and not the one who shared the trip.
const isOwnStart = ({ name, isShared }) => name === 'Your location' && !isShared;
// The alerts of a trip that still waits for them. A copy that is kept says that they
// could not be checked.
const NOT_YET = { alerts: [], missing: 1, outside: 0, isPending: true };

// What each check still asks the services, so that it can stop once nobody needs it.
const errands = new Set();

function dropErrands(kept) {
  for (const errand of errands) {
    if (errand === kept) continue;
    errands.delete(errand);
    errand.abort();
  }
}

// Asks until the errand is dropped, or its own time is up. Older browsers know only the time.
function askFor({ signal }) {
  return async (url, options) => {
    signal.throwIfAborted();
    return fetch(url, { ...options, signal: AbortSignal.any?.([signal, options.signal]) ?? options.signal });
  };
}

function nameFailure(error) {
  if (error instanceof TypeError) return 'Could not reach the map or weather service. Check your connection and try again.';
  // Browsers do not agree on the name.
  if (['TimeoutError', 'AbortError'].includes(error.name)) return 'The map or weather service takes too long to answer. Try again in a minute.';
  return error.message;
}

// The kinds that are switched on. The road has nothing of the others.
function addStops(shown) {
  if (shown.plan.kinds.waffles) addWaffles(shown);
  if (shown.plan.kinds.scenic) addScenic(shown);
}

// The link and its start are what makes it the same trip.
const idOf = ({ link, stops: [start] }) => tripId(link, start.name === 'Your location' ? start : undefined);
const isSaved = ({ plan }) => listTrips(storage).some(({ id }) => id === idOf(plan));

function entryOf(kept) {
  const shown = viewOf(kept);
  return {
    id: idOf(shown),
    name: nameTrip(shown.stops),
    isShared: shown.stops[0].isShared,
    hash: new URL(linkTo(shown)).hash,
    when: formatTime(shown.forecasts[0]),
    checked: shown.checked,
    snapshot: snapshotOf(shown, shown.kinds.waffles, shown.kinds.scenic),
  };
}

function toggleSaved() {
  if (!isSaved(trip)) {
    save();
    return;
  }
  try {
    removeTrip(storage, idOf(trip.plan));
    noteShare('Removed from this device.');
  } catch {
    noteShare('This browser does not let the app save trips.');
  }
  showSaveButton();
}

// With no room left, the trip that would go is named first. It only goes if it is
// the one that was agreed to, since another tab may have changed the list.
function save(agreed) {
  const old = tripToGo(storage, idOf(trip.plan));
  if (old && old.id !== agreed) {
    $('replace-saved').value = old.id;
    ask(`There is room for ten saved trips. Saving this one removes the oldest: ${old.name}, leaving ${old.when}.`, 'replace-saved');
    return;
  }
  try {
    saveTrip(storage, entryOf(trip));
    noteShare('Saved on this device. It opens from the first page, also without a signal.');
  } catch (error) {
    noteShare(error.name === 'QuotaExceededError' ? 'This browser has no room left for this trip, so nothing was saved or removed.' : 'This browser does not let the app save trips.');
  }
  showSaveButton();
}

function showSaveButton() {
  const isOn = isSaved(trip);
  $('save').setAttribute('aria-pressed', isOn);
  $('save-label').textContent = isOn ? 'Saved' : 'Save';
}

function keepForReload(entry) {
  try {
    keepLast(tabStorage, entry);
  } catch {
    // Loading the page again then starts from the first page.
  }
}

// Chosen places are known only once their list has loaded, and their time once the detour
// is measured. Null means that it cannot be.
const isWaiting = (plan) => (plan.kinds.waffles && !plan.route.waffles) || (plan.kinds.scenic && !plan.route.scenic) || chosenOn(plan).some(({ detour }) => detour === undefined);

// The trip for this browser tab. Until all is known that is compared with the last look at
// it, that one stays in there, or loading the page again would lose what changed.
function tabEntryOf(shown) {
  const entry = entryOf(shown);
  const { last } = shown;
  const isKnown = !isWaiting(shown.plan) && !shown.answers.official.isPending;
  return isKnown || last?.hash !== entry.hash ? entry : { ...entry, checked: last.checked, snapshot: last.snapshot };
}

// What changed since is kept too. Nothing is said if there is no more room.
function keepSaved(shown) {
  if (shown.isOffline) return;
  keepForReload(tabEntryOf(shown));
  // The older copy may have alerts, which count more than a newer forecast.
  if (isWaiting(shown.plan) || shown.answers.official.isPending || !isSaved(shown)) return;
  try {
    updateTrip(storage, entryOf(shown));
  } catch {
    // The older copy stays.
  }
}

function showSaved() {
  const trips = listTrips(storage);
  $('saved').hidden = trips.length === 0;
  // A saved one is in the list already.
  $('go-back').hidden = !left || trips.some(({ id }) => id === left.id);
  if (left) $('go-back').querySelector('strong').textContent = left.name;
  $('saved-list').replaceChildren(...trips.map((entry) => {
    const item = add(null, 'li');
    const button = add(item, 'button', 'open');
    button.type = 'button';
    add(button, 'strong', '', entry.name);
    add(button, 'span', '', `Leave ${entry.when}`);
    button.addEventListener('click', () => openKept(entry));
    const remove = add(item, 'button', 'remove', 'Remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${entry.name}`);
    remove.addEventListener('click', () => {
      removeTrip(storage, entry.id);
      if (left?.id === entry.id) {
        left = null;
        noteLeft();
      }
      showSaved();
      const next = $('saved-list').querySelector('.remove');
      if (next) next.focus();
      else focusRoute();
    });
    return item;
  }));
}

// Shows a saved trip as it was, when there is no way to get a new forecast.
function showOffline(entry) {
  const { snapshot, checked } = entry;
  dropSlide();
  const { link, stops, route, mode, avoid, isUnderWay, pauses, forecasts, fetched, official } = snapshot;
  // The road shows what the places and pauses hold, so they must be the same ones.
  const own = [...stops, ...route.waffles, ...route.scenic ?? []];
  const same = ({ name, address, lat, lon }) => own.find((place) => place.name === name && place.address === address && place.lat === lat && place.lon === lon);
  for (const pause of pauses) pause.place = same(pause.place);
  $('show-waffles').checked = route.waffles.length > 0;
  $('show-scenic').checked = route.scenic?.length > 0;
  trip = {
    plan: { link, stops, routes: [route], route, mode, avoid, kinds: chosenKinds(), departure: forecasts[0].arrival, isUnderWay },
    answers: { fetched, official },
    drive: { pauses, road: withPauses(route.points, pauses), forecasts, better: null, hoursCompared: 0 },
    checked,
    isOffline: true,
    entry,
  };
  $('status').classList.remove('error');
  const at = new Date((fetched ?? checked) * 1000).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  // Copies from before this app kept `fetched` only know when they were saved.
  $('status').textContent = `No new forecast could be loaded. ${fetched ? `This one is from ${at}.` : `This trip was saved ${at}, and its forecast may be older.`}`;
  $('result').hidden = false;
  showTripPage();
  show(trip);
  $('places').focus();
}

// A link that opens the trip just as it is shown.
function linkTo({ link, stops, route, kinds, forecasts }) {
  const [start] = stops;
  return makeShareLink(location.href, {
    link,
    leave: forecasts[0].arrival,
    units: $('units').value,
    length: route.distance,
    from: start.name === 'Your location' ? start : undefined,
    stays: stops.slice(1, -1).map(({ stay = 0 }) => stay),
    waffles: kinds.waffles,
    // Before the list has loaded, the stops are still those of the shared link.
    picks: route.waffles?.filter((place) => place.chosen) ?? route.picks,
    scenic: kinds.scenic,
    scenicPicks: route.scenic?.filter((place) => place.chosen) ?? route.scenicPicks,
  });
}

async function share() {
  clearShare();
  const url = linkTo(viewOf(trip));
  const { stops } = trip.plan;
  const [start, end] = [stops[0], nameStop(stops.at(-1))];
  // “Your location” would be that of the reader.
  const title = isOwnStart(start) ? `Weather on the drive to ${end}` : `Weather from ${nameStop(start)} to ${end}`;
  const warning = 'Anyone who has it can see the places in your trip.';
  let id = shareRequest;
  // Phones have a share menu worth using. Elsewhere, copying is quicker.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    noteShare(warning.replace('it', 'the link'));
    id = shareRequest;
    try {
      await navigator.share({ title, url });
      return;
    } catch (error) {
      // Closing the menu is a choice, not a problem.
      if (error.name === 'AbortError' || id !== shareRequest) return;
    }
  }
  const isCopied = await copy(url);
  // Something else was said here in the meantime, or the trip was left.
  if (id !== shareRequest) return;
  if (isCopied) {
    noteShare(`Link copied. ${warning}`);
    return;
  }
  // Stays until it is closed, unlike a note.
  clearShare();
  // On a small phone the bar would cover too much of the page with both.
  showStopKinds(false);
  $('share-status').textContent = `Copy this link. ${warning}`;
  $('by-hand').hidden = false;
  $('share-link').value = url;
  $('share-link').focus({ preventScroll: true });
  showBar();
}

// Where the tools do not stay on the screen, what they unfold can be past its end.
function showBar() {
  const { top, bottom } = $('bar').getBoundingClientRect();
  if (top >= 0 && top < innerHeight && bottom > innerHeight) $('bar').scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

function clearShare() {
  shareRequest += 1;
  if ($('by-hand').contains(document.activeElement)) $('share').focus({ preventScroll: true });
  $('share-status').textContent = '';
  $('share-anyway').hidden = true;
  $('replace-saved').hidden = true;
  $('by-hand').hidden = true;
}

// The question stays until it is answered or something else is said here.
function ask(text, button) {
  clearShare();
  $('share-status').textContent = text;
  $(button).hidden = false;
  showBar();
}

// The bar it stands in covers the road, so it leaves once it has been read.
function noteShare(text) {
  clearShare();
  $('share-status').textContent = text;
  showBar();
  setTimeout(() => {
    if ($('share-status').textContent === text) $('share-status').textContent = '';
  }, 10000);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// `wanted` is the time to arrive that was asked for, as in the field, if there is one.
function pick(departure, wanted = null, isUnderWay = false) {
  // The page now shows more than the shared link it was opened with.
  forgetLink();
  dropImpact();
  return showPlan(leaveAt(trip.plan, departure, { arriveBy: wanted, isByArrival: Boolean(wanted), isUnderWay }));
}

// The forecast for another departure of the trip, with the towns that are known.
function forecastsFor(departure) {
  const forecasts = forecastsAt(trip.drive.samples, trip.answers.places, departure);
  if (forecasts) keepTowns(forecasts);
  return forecasts;
}

function keepTowns(forecasts) {
  forecasts.forEach((point, i) => { point.town = trip.drive.forecasts[i].town; });
}

// Shows the trip by another plan or other answers. Changes nothing and gives false if the
// forecast does not reach that far.
function showPlan(plan, answers = trip.answers) {
  dropSlide();
  const drive = driveOf(plan, answers, Date.now() / 1000);
  if (!drive) return false;
  const { forecasts } = drive;
  keepTowns(forecasts);
  Object.assign(trip, { plan, answers, drive });
  clearShare();
  setDeparture(plan.departure);
  lastFound.departure = $('departure').value;
  noteRoute(plan.isRouteLate ? nameLate(plan.arriveBy, forecasts.at(-1)) : '');
  show(trip);
  const shown = trip;
  addTowns(shown, () => trip === shown && shown.drive.forecasts === forecasts);
  return true;
}

// The kinds of stops that are switched on.
const chosenKinds = () => ({ waffles: $('show-waffles').checked, scenic: $('show-scenic').checked });
// All that there is to draw of a trip.
const viewOf = ({ plan, answers, drive, ...rest }) => ({ ...rest, ...plan, ...answers, ...drive });

const thisMinute = () => Math.floor(Date.now() / 60000) * 60;
const hasStarted = (departure) => departure < Date.now() / 1000 - OLD;
const ageOf = ({ fetched }) => Date.now() / 1000 - fetched;

function showAge() {
  if (!trip) return;
  // Copies from earlier versions of the app do not know it.
  $('checked').querySelector('span').textContent = trip.answers.fetched ? `Checked ${nameAge(ageOf(trip.answers))}` : '';
  $('checked').classList.toggle('is-updating', trip === updating);
}

// Whether alerts are missing that are no longer on their way.
const isLacking = ({ official }) => official.missing > 0 && !official.isPending;

// Asking again so soon would only use up what the free services can answer in a day.
function sayFresh() {
  if (trip === updating) return;
  const text = 'Already up to date.';
  $('update-status').textContent = text;
  clearTimeout(freshTimer);
  freshTimer = setTimeout(() => {
    if ($('update-status').textContent === text) $('update-status').textContent = '';
  }, 5000);
}

// Gets new weather and alerts for the trip on show, and changes nothing else about it.
async function update() {
  const shown = trip;
  if (shown === updating) return;
  updating = shown;
  $('update-status').textContent = 'Updating…';
  showAge();
  const { plan: { route, departure }, drive: { samples }, errand } = shown;
  let isGivenUp = false;
  const answers = await Promise.all([
    getForecasts(samples, departure, askFor(errand)),
    askAlerts(route, errand, () => !isGivenUp),
  ]).catch(() => null);
  isGivenUp = true;
  if (updating === shown) updating = null;
  if (trip !== shown) return;
  // Known alerts stay until every question is answered, since the open one may be theirs.
  // They can have come in the meantime.
  const { official } = shown.answers;
  const isKnown = answers && (!answers[1].missing || official.isPending || (!official.alerts.length && answers[1].missing <= official.missing));
  const isDone = isKnown && showUpdate(...answers);
  $('update-status').textContent = isDone ? '' : 'Could not update.';
  showAge();
}

// False if the new forecast does not reach the time to leave, which may be another by now.
function showUpdate({ places, fetched }, official) {
  endSlide();
  // It compares with the weather that was known then.
  dropImpact();
  const { plan, last } = trip;
  trip.last = null;
  // By now the drive may have begun, even more than a day ago.
  const next = leaveAt(plan, plan.departure, { isByArrival: plan.isByArrival, isUnderWay: hasStarted(plan.departure) });
  let isShown;
  keepScroll(() => { isShown = showPlan(next, { places, fetched, official }); });
  if (!isShown) trip.last = last;
  return isShown;
}

// Counts the time at the stops again. False if the forecast is too short for it.
function recount() {
  const { plan, isLate } = countStops(trip.plan, trip.drive, thisMinute(), hasStarted(trip.plan.departure));
  if (!showPlan(plan)) return false;
  if (plan.arriveBy) $('arrive-by').value = plan.arriveBy;
  $('arrival-status').textContent = '';
  if (isLate && !plan.isRouteLate) noteShare('With your stops, you would arrive later than you asked for.');
  return true;
}

// True whether the road or a stop on it takes too long.
function nameLate(wanted, last) {
  return `On this route you would not arrive by ${formatTime({ arrival: Date.parse(`${wanted}Z`) / 1000 - last.offset, offset: last.offset, zone: last.zone })}, but at about ${formatTime(last)}.`;
}

function arriveBy() {
  const { forecasts } = trip.drive;
  const last = forecasts.at(-1);
  const wanted = $('arrive-by').value;
  const departure = leavingFor(wanted, forecasts, last.time);
  if (departure === null) return;
  const now = thisMinute();
  if (departure < now) $('arrival-status').textContent = `That is too soon. Leaving now gets you there at about ${formatTime({ arrival: now + last.time, offset: clockOf(last)(now + last.time), zone: last.zone })}.`;
  else if (!pick(departure, wanted)) $('arrival-status').textContent = 'There is no forecast that far ahead. Pick an earlier arrival.';
  else $('arrival-status').textContent = `Leave ${formatTime(trip.drive.forecasts[0])} to arrive by then, without traffic.`;
}

// How rough the drive is for another departure, or null without a forecast. The alerts named
// in `steady` are left out, since they are the same at every time.
function rateOf(shown, steady = []) {
  const { samples, places } = shown;
  return (departure) => {
    const then = forecastsAt(samples, places, departure);
    return then && gravestOf(then, alertsFor(shown, then).filter(({ event }) => !steady.includes(event))).level;
  };
}

// The alerts met at every time to leave of the next days, and whether that goes for the
// whole week. Nobody can tell the times apart by those.
function findSteady(shown) {
  const { samples, places, forecasts: [start] } = shown;
  const now = Date.now() / 1000;
  const metAt = (departure) => {
    const then = forecastsAt(samples, places, departure);
    return then && alertsFor(shown, then);
  };
  const times = leaveTable({ now, offsetAt: clockOf(start), rate: metAt }).flatMap((day) => day.times).filter(({ level }) => level);
  const soon = times.filter(({ departure }) => !isTooEarly(departure, now));
  // A later time can still be the hazardous one.
  const isHazard = (event) => times.some(({ level: met }) => met.some((alert) => alert.event === event && alert.level === 2));
  const events = steadyAlerts(soon.map(({ level }) => level)).filter((event) => !isHazard(event));
  return { events, isAllWeek: times.every(({ level: met }) => events.every((event) => met.some((alert) => alert.event === event))) };
}

function showSlider(kept, steady) {
  const shown = viewOf(kept);
  const [start] = shown.forecasts;
  const [now, departure] = [Math.floor(Date.now() / 60000) * 60, start.arrival];
  if (!fitsSlide(kept.range ?? [], departure, now)) kept.range = slideRange({ now, departure, offsetAt: clockOf(start) });
  const rate = rateOf(shown);
  const all = kept.range.map((time) => ({ departure: time, level: rate(time) }));
  // As far as the forecast reaches.
  const end = all.findIndex(({ level }) => level === null);
  const times = end < 0 ? all : all.slice(0, end);
  slides = times;
  const rateWeather = rateOf(shown, steady);
  $('slider').hidden = times.length < 2;
  if (times.length < 2) return;
  $('slide').max = times.length - 1;
  $('slide').value = closestSlide(times, departure);
  const nameEnd = ({ departure }) => (departure <= Date.now() / 1000 ? 'Now' : formatTime({ arrival: departure, offset: clockOf(start)(departure), zone: start.zone }));
  const ends = $('slider').querySelectorAll('.ends span');
  [times[0], times.at(-1)].forEach((time, i) => { ends[i].textContent = nameEnd(time); });
  const levels = slideLevels(steady.length ? times.map(({ departure: time }) => ({ level: rateWeather(time) })) : times);
  $('slider').querySelector('.levels').replaceChildren(...bands(levels, 'level'));
  $('slider').querySelector('.signs').replaceChildren(...slideSigns(levels).map(({ level, at }) => {
    const sign = add(null, 'span', 'mark level');
    sign.dataset.level = level;
    sign.style.left = `${at}%`;
    return sign;
  }));
  $('slider').querySelector('.hours').replaceChildren(...slideTicks(times, clockOf(start)).map((at) => {
    const tick = add(null, 'span');
    tick.style.left = `${at}%`;
    return tick;
  }));
  saySlide(shown);
}

function saySlide(shown) {
  const { level } = gravestOf(shown.forecasts, alertsFor(shown, shown.forecasts));
  $('slide-title').querySelector('strong').textContent = formatTime(shown.forecasts[0]);
  $('slide').setAttribute('aria-valuetext', `${formatTime(shown.forecasts[0])}, ${riskOf(level, shown)}`);
}

// Shows the drive for the time under the finger. The map and what takes longer
// follow once the slider rests, or is let go. What loads in between ends the move
// first, so that it does not bring back the time before.
function slide() {
  dropImpact();
  const forecasts = forecastsFor(slides[$('slide').value].departure);
  const shown = { ...viewOf(trip), forecasts };
  const units = chosenUnits();
  keepSlider(() => {
    showTimes(shown);
    showVerdict(shown, units);
    showAlerts(shown, units);
    // These are about the time before.
    $('advice').textContent = '';
    $('since').textContent = '';
    for (const button of offerButtons) button.hidden = true;
    saySlide(shown);
  });
  const { waffles, scenic } = placesOn(shown);
  drawRoad(shown, waffles, scenic, units);
  clearTimeout(slideTimer);
  slideTimer = setTimeout(endSlide, 300);
}

// The slider stays under the finger when the words above it take more or less room.
function keepSlider(change) {
  const top = () => $('slide').getBoundingClientRect().top;
  const before = top();
  // Only a map in the panel would give and take room, instead of letting the panel scroll.
  const hasMap = isWide.matches && $('panel').contains($('way'));
  for (const id of ['sign', 'answer', 'slide-title', ...(hasMap ? ['way'] : [])]) $(id).style.minHeight = `${$(id).getBoundingClientRect().height}px`;
  if (hasMap) $('way').style.flex = 'none';
  change();
  const scroll = () => (isWide.matches ? $('panel') : window).scrollBy({ top: top() - before, behavior: 'instant' });
  scroll();
  const rest = top() - before;
  if (!isWide.matches || rest < 1) return;
  // The panel is too short to scroll that far. The room below its last part counts too.
  const last = [...$('panel').children].findLast((part) => part.offsetHeight);
  $('panel').style.paddingBottom = `${Math.max($('panel').getBoundingClientRect().bottom - last.getBoundingClientRect().bottom, 0) + rest}px`;
  scroll();
}

function dropRoom() {
  for (const id of ['sign', 'answer', 'slide-title', 'way']) $(id).style.minHeight = '';
  $('way').style.flex = '';
  $('panel').style.paddingBottom = '';
}

function endSlide() {
  // It can have rested before it was let go, or a new check can have started since.
  if (!slideTimer || !trip) return;
  $('arrival-status').textContent = '';
  pick(slides[$('slide').value].departure);
}

function dropSlide() {
  clearTimeout(slideTimer);
  slideTimer = null;
}

// How rough the drive is for other times to leave, one row for each day. What is the same at
// each of them stands above.
function showLeaveTable(shown, { events, isAllWeek }) {
  const { forecasts, official } = shown;
  const [start] = forecasts;
  const chosen = start.arrival;
  const clock = clockOf(start);
  const local = (arrival) => ({ arrival, offset: clock(arrival), zone: start.zone });
  const now = Date.now() / 1000;
  const days = leaveTable({ now, offsetAt: clock, rate: rateOf(shown, events) });
  const used = document.activeElement?.dataset.leave;
  $('leave-choice').hidden = days.length === 0;
  $('leave-alert').hidden = events.length === 0;
  $('leave-table').setAttribute('aria-describedby', events.length ? 'leave-clock leave-alert' : 'leave-clock');
  const names = events.join(' and ');
  if (events.length) $('leave-alert').querySelector('strong').textContent = `${names} ${isAllWeek ? 'at all of these times' : 'for at least the next 3 days'}.`;
  if (days.length === 0) return;
  const head = add(null, 'tr');
  add(head, 'td');
  // By the clock, though it may skip one of these hours on a day.
  days[0].times.forEach((_, i, { length }) => { add(head, 'th', '', formatHour({ arrival: (i * 24 * 3600) / length, offset: 0 })).scope = 'col'; });
  const rows = days.map(({ start: day, times }) => {
    const row = add(null, 'tr');
    add(row, 'th', '', formatDay(local(day))).scope = 'row';
    for (const { departure, level } of times) {
      const cell = add(row, 'td');
      if (level === null) continue;
      const button = add(cell, 'button', '', { 0: official.isPending ? '?' : '✓', [UNSURE]: '?', 1: '!', 2: '!!' }[level]);
      button.type = 'button';
      button.dataset.level = level;
      button.dataset.leave = departure;
      const isEarly = isTooEarly(departure, now);
      button.classList.toggle('far', isEarly);
      button.setAttribute('aria-label', `Leave ${formatTime(local(departure))}: ${events.length && level === 0 ? 'No rough weather' : riskOf(level, shown)}${isEarly ? ', less certain' : ''}`);
      button.setAttribute('aria-pressed', departure === chosen);
      button.addEventListener('click', () => {
        keepWeek(() => {
          $('arrival-status').textContent = '';
          pick(departure);
        });
        newsOfChoice();
      });
    }
    return row;
  });
  $('leave-table').replaceChildren(head, ...rows);
  $('leave-unsure').hidden = !$('leave-table').querySelector(`[data-level="${UNSURE}"]`);
  $('leave-far').hidden = !$('leave-table').querySelector('.far');
  if (used) focusTime(used);
}

// The week stays under the finger when the words above it take more or less room.
function keepWeek(change) {
  const top = () => $('leave-table').getBoundingClientRect().top;
  const before = top();
  change();
  (isWide.matches ? $('panel') : window).scrollBy({ top: top() - before, behavior: 'instant' });
}

function focusTime(departure) {
  const button = $('leave-table').querySelector(`[data-leave="${departure}"]`);
  button?.focus({ preventScroll: true });
  return button;
}

// Checks the link in the form, or a route that was already found. `position` is
// the viewer's own, for a link that starts from “Your location”. `shared` is
// what a shared link says about the trip, and `saved` the copy on this device.
// `submitted` is the link that was asked about, since the form can change meanwhile.
async function check(found, position, shared, saved, isUpdate = Boolean(found), submitted = routeLink()) {
  const id = ++request;
  const errand = new AbortController();
  waffleRequest += 1;
  scenicRequest += 1;
  const say = (text, isError = false) => {
    if (id !== request) return;
    $('progress').textContent = '';
    $('status').textContent = text;
    $('status').classList.toggle('error', isError);
  };
  dropSlide();
  dropImpact();
  markLink(false);
  // While it can still be measured.
  if (map) resizeMap(false);
  // The same trip stays in place, out of use, until its new forecast is in.
  const used = document.activeElement;
  isUpdate &&= !$('result').hidden;
  if (!isUpdate) hideResult();
  else held = trip ?? held;
  // The trip that stays on show may still wait for its alerts.
  dropErrands(held?.errand);
  errands.add(errand);
  noteRoute('');
  $('result').inert = isUpdate;
  $('use-position').hidden = true;
  trip = null;
  try {
    const typed = new Date($('departure').value) / 1000;
    // Not from the start that the viewer chose instead.
    const isOpened = opened?.link === submitted && opened.from === position;
    const isShared = isOpened && opened.departure === $('departure').value;
    // Another route is for the same drive, which may have started by now.
    const known = found?.forecasts?.[0].arrival ?? (isShared ? opened.leave : undefined);
    const chosen = chooseDeparture(typed, known, Date.now() / 1000);
    const { isUnderWay, isOld } = chosen;
    let { departure } = chosen;
    if (isOld && !isUpdate) setDeparture(departure);
    const { link, stops, routes, route, mode, avoid } = found ?? await findRoutes(say, submitted, position, shared, askFor(errand), isOpened && opened.isShared);
    if (id !== request) return;
    const kinds = chosenKinds();
    // On another route, the time to arrive that was asked for stays, if it still can.
    const wanted = isUnderWay || isOld ? null : found?.arriveBy;
    const { timed, isByArrival, ...then } = leaveOn({ stops, route, kinds }, wanted, found?.forecasts, departure, thisMinute());
    departure = then.departure;
    const kept = isUpdate && found && route !== held?.plan.route ? newAnswersOn(route) : null;
    const keptForecasts = kept && forecastsAt(timed.samples, kept.places, departure);
    // Until it is on show, the one that is stays the last.
    if (!isUpdate) lastFound = { link, stops, routes, route, mode, avoid, departure: $('departure').value };
    if (isUpdate && found) $('progress').textContent = 'Getting the forecast…';
    else say('Getting the forecast…');
    // Alerts keep to the driving times, since the stops can change.
    let official = keptForecasts ? kept.official : NOT_YET;
    const asked = !keptForecasts && askAlerts(route, errand).then((answer) => (official = answer));
    const { forecasts, places, fetched } = keptForecasts ? { ...kept, forecasts: keptForecasts } : await getForecasts(timed.samples, departure, askFor(errand));
    if (id !== request) return;
    say([isOld ? 'The trip was planned for more than a day ago, so this shows leaving now.' : '', mode === 'driving' ? '' : `The link is for ${mode}, but only driving is supported, so this shows the drive.`].join(' ').trim());
    const plan = { link, stops, routes, route, mode, avoid, kinds, departure, isUnderWay, isByArrival, arriveBy: wanted, isRouteLate: Boolean(wanted) && !isByArrival };
    const answers = { places, fetched, official };
    trip = { plan, answers, drive: { ...timed, forecasts, ...betterFor(plan, answers, timed, Date.now() / 1000) }, errand };
    // As it was when it was last looked at.
    if (saved?.snapshot?.official) trip.last = saved;
    dropErrands(errand);
    held = null;
    if (isUpdate) forgetLink();
    // It is no longer the trip that was shared.
    if (isUpdate && !found) opened = undefined;
    if (found?.forecasts || isOld) setDeparture(departure);
    lastFound = { link, stops, routes, route, mode, avoid, departure: $('departure').value };
    if (wanted) $('arrive-by').value = wanted;
    if (plan.isRouteLate) noteRoute(nameLate(wanted, forecasts.at(-1)));
    $('arrival-status').textContent = '';
    $('update-status').textContent = '';
    $('alerts-news').textContent = '';
    $('result').hidden = false;
    $('result').inert = false;
    const [wasFormOpen, isRoute] = [isFormOpen(), $('routes').contains(used)];
    showTripPage();
    if (!isUpdate || wasFormOpen) compared = null;
    clearShare();
    show(trip);
    keepFocus(used, { isUpdate, isRoute, wasFormOpen });
    if (isRoute && plan.isRouteLate) $('route-status').scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const shown = trip;
    addTowns(shown, () => id === request && shown.drive.forecasts === forecasts).then(() => trip === shown && keepSaved(shown));
    addStates(trip);
    addStops(trip);
    if (official.isPending) addAlerts(trip, asked);
  } catch (error) {
    if (id !== request) return;
    dropErrands(held?.errand);
    const text = nameFailure(error);
    if (isUpdate) {
      const isRoute = found && found.route !== held.plan.route;
      say(isRoute ? '' : text, !isRoute);
      goBack(used);
      if (isRoute) noteRoute(text, found.route);
      if (!found) $('use-position').focus({ preventScroll: true });
      if (used === $('try-again')) used.focus({ preventScroll: true });
      // Only as far as it takes, if at all.
      if (isRoute) $('try-again').scrollIntoView({ block: 'nearest', behavior: 'instant' });
      return;
    }
    hideResult();
    if (saved) {
      showOffline(saved);
      return;
    }
    if (error instanceof MissingStartError) {
      say(error.message);
      $('use-position').hidden = false;
      return;
    }
    say(text, true);
    if (!(error instanceof LinkError) || error instanceof LookupError || routeLink() !== submitted) return;
    showField();
    markLink(true);
    // Looking up a short link takes a while, and the viewer may have gone on.
    if (![used, document.body].includes(document.activeElement)) return;
    $('link').focus();
    $('link').select();
  }
}

// Shows the trip again that was there before a failed update.
function goBack(used) {
  const place = [...$('route-list').children].indexOf(used);
  [trip, held] = [held, null];
  $('result').inert = false;
  if (updating !== trip) $('update-status').textContent = '';
  const { forecasts } = trip.drive;
  const shown = trip;
  keepScroll(() => show(shown));
  if (place >= 0) $('route-list').children[place].focus({ preventScroll: true });
  if (shown.isOffline) return;
  addTowns(shown, () => trip === shown && shown.drive.forecasts === forecasts);
  addStops(shown);
}

// Says beside the routes what is wrong with one, and offers another try if it failed.
function noteRoute(text, failed) {
  failedRoute = failed;
  $('route-status').textContent = text;
  $('route-status').classList.toggle('error', Boolean(failed));
  $('try-again').hidden = !failed;
}

// The answers for a route that was looked at, while they are new and none is missing.
function newAnswersOn(route) {
  const answers = answersOn.get(route);
  const isNew = answers && ageOf(answers) < OLD && !answers.official.isPending && !answers.official.missing;
  return isNew ? answers : null;
}

// The worst of the weather on a route that was looked at, for the time to leave on it now.
function weatherOn(route) {
  const answers = answersOn.get(route);
  if (!answers || answers.official.isPending) return null;
  const { plan, drive } = trip;
  // As `check` would leave on it, which may be another time than now on show.
  const { departure: start, isUnderWay, isOld } = chooseDeparture(plan.departure, plan.departure, Date.now() / 1000);
  const { timed, ...then } = leaveOn({ ...plan, route }, isUnderWay || isOld ? null : plan.arriveBy, drive.forecasts, start, thisMinute());
  const departure = route === plan.route ? plan.departure : then.departure;
  const forecasts = forecastsAt(timed.samples, answers.places, departure);
  const { official } = answers;
  return forecasts && {
    ...gravestOf(forecasts, alertsFor({ official, pauses: timed.pauses }, forecasts)),
    leaving: departure === plan.departure ? null : forecasts[0],
    gaps: nameGaps(forecasts),
    isUnknown: official.missing > 0 && official.outside < forecasts.length,
    age: ageOf(answers),
  };
}

function takeRoute(route) {
  check({ ...trip.plan, route, forecasts: trip.drive.forecasts });
}

// The control that was used may be gone: the form folds away on a phone, and
// the route buttons are new.
function keepFocus(used, { isUpdate, isRoute, wasFormOpen }) {
  const hasFolded = wasFormOpen && !isFormOpen();
  if (!isUpdate || hasFolded) $('places').focus();
  else if (isRoute) $('route-list').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  else if (!$('trip').contains(used)) $('places').focus({ preventScroll: true });
}

function isFormOpen() {
  return $('trip').offsetParent !== null;
}

function hideResult() {
  if (map) resizeMap(false);
  held = null;
  clearShare();
  $('update-status').textContent = '';
  $('alerts-news').textContent = '';
  $('chosen-news').textContent = '';
  compared = null;
  $('field-clock').textContent = '';
  $('result').hidden = true;
  $('result').inert = false;
  showWeek(false);
  document.body.classList.remove('has-trip', 'is-changing');
  fitForm();
  paintPage(example.rows);
}

function showTripPage() {
  document.body.classList.add('has-trip');
  dropRoom();
  document.body.classList.remove('is-changing');
  fitForm();
}

// The page above the road has the sky of its start, and the page below that of its end.
function paintPage(rows) {
  const [first, last] = [rows[0], rows.at(-1)];
  const { dataset, style } = document.body;
  dataset.start = first.isDay ? 'day' : 'night';
  dataset.end = last.isDay ? 'day' : 'night';
  style.setProperty('--start-sky', first.sky);
  style.setProperty('--end-sky', last.skyAfter);
  document.querySelector('meta[name="theme-color"]').content = first.sky;
}

// The browser asks for permission here, so only a click may lead to it.
function usePosition() {
  leaveNow();
  const id = ++request;
  dropErrands((trip ?? held)?.errand);
  $('use-position').hidden = true;
  $('status').textContent = 'Finding your position…';
  $('status').classList.remove('error');
  // The other side of the form may be open by the time of the answer.
  const [link, isFromTowns] = [routeLink(), startsHere()];
  const explain = () => {
    $('status').textContent = `Your position is not available. ${isFromTowns ? 'Type a town in “From” instead.' : 'In Google Maps, type a place instead of “Your location” as the start, then copy the link again.'}`;
    $('status').classList.add('error');
    if (!trip) return;
    $('use-position').hidden = !trip.plan.stops[0].isShared;
    $('use-position').focus({ preventScroll: true });
  };
  // Browsers leave this out on pages without a secure connection.
  if (!navigator.geolocation) {
    explain();
    return;
  }
  // A newer check wins over a slow or late answer.
  const unlessReplaced = (action) => (answer) => id === request && action(answer);
  navigator.geolocation.getCurrentPosition(
    // A trip on show stays until there is one from here.
    unlessReplaced(({ coords }) => check(null, { lat: coords.latitude, lon: coords.longitude }, undefined, undefined, true, link)),
    unlessReplaced(explain),
    { timeout: 15000, maximumAge: 300000 },
  );
}

async function findRoutes(say, link, position, shared, ask, isStartShared) {
  say('Finding the route…');
  const { stops: named, mode, avoid } = parseDirectionsLink(await expandLink(link, ask), position);
  // Google can put the place where a link was made into it, but one that was chosen since
  // comes first.
  if (named[0].name === 'Your location') Object.assign(named[0], position, isStartShared && { isShared: true });
  const stops = await locateStops(named, ask);
  const routes = await getRoutes(stops, avoid, ask);
  // The routes have no lasting name, but their lengths tell them apart.
  const isCloser = (a, b) => Math.abs(a.distance - shared.length) < Math.abs(b.distance - shared.length);
  const route = shared?.length ? routes.reduce((best, option) => (isCloser(option, best) ? option : best)) : routes[0];
  route.picks = shared?.picks;
  route.scenicPicks = shared?.scenicPicks;
  stops.slice(1, -1).forEach((stop, i) => { stop.stay = shared?.stays[i]; });
  return { link, stops, routes, route, mode, avoid };
}

// Shows the alerts once they are known, which can be long after the forecast.
// A page that is left sees its questions fail, which says nothing about their answers. If
// it comes back as it was, what has failed is asked again while it `isWanted`.
let leavings = 0;
let comeBack;
let isBack;
addEventListener('pagehide', () => {
  leavings += 1;
  isBack = new Promise((resolve) => { comeBack = resolve; });
});
addEventListener('pageshow', () => comeBack?.());
async function askAgain(ask, hasFailed, isWanted) {
  const before = leavings;
  const answer = await ask();
  if (!hasFailed(answer) || !isWanted()) return answer;
  // Safari lets them fail a moment before the page knows that it is left.
  await new Promise((resolve) => { setTimeout(resolve, 300); });
  if (leavings === before) return answer;
  await isBack;
  return isWanted() ? askAgain(ask, hasFailed, isWanted) : answer;
}

const askAlerts = (route, errand, isWanted = () => true) => askAgain(
  () => getAlerts(route.points, samplePoints(route.points, route.duration), askFor(errand)),
  ({ missing }) => missing > 0,
  () => isWanted() && !errand.signal.aborted,
);

// Calls `found` with each detour, and at the end with null for those that cannot be measured.
async function askDetours({ plan: { route, avoid }, errand }, places, found, isShown) {
  let left = places;
  await askAgain(async () => {
    const missed = [];
    await measureDetours(route.points, left, avoid, (place, seconds) => (seconds === null ? missed.push(place) : found(place, seconds)), isShown, askFor(errand));
    left = missed;
    return missed;
  }, (missed) => missed.length > 0, isShown);
  if (isShown()) for (const place of left) found(place, null);
}

async function addAlerts(shown, asked) {
  const official = await asked;
  // An update can have asked again, and been faster.
  if (!shown.answers.official.isPending) return;
  const { route } = shown.plan;
  const isKept = answersOn.get(route) === shown.answers;
  shown.answers = { ...shown.answers, official };
  // Also when another route is on show by now.
  if (isKept) answersOn.set(route, shown.answers);
  shown.drive = { ...shown.drive, ...betterFor(shown.plan, shown.answers, shown.drive, Date.now() / 1000) };
  if (trip !== shown) {
    if (trip && isKept) showRoutes({ isReminder: true });
    return;
  }
  endSlide();
  keepScroll(() => show(shown));
  const [first] = alertsFor(viewOf(shown), shown.drive.forecasts);
  $('alerts-news').textContent = first ? `Official alert: ${first.event}` : $('alerts-status').textContent;
}

// Fills in town names once the list around each point has loaded.
function addTowns(kept, isShown) {
  const { plan: { stops }, drive: { forecasts } } = kept;
  const worst = worstOf(forecasts);
  const naming = nameTowns(stops.filter(isPositionOnly), (stop, town) => {
    stop.town = town;
    $('places').textContent = nameTrip(stops, true);
    // Only the stops on the way have a row.
    if (placeLines.has(stop)) placeLines.get(stop).textContent = `Stop: ${nameStop(stop)}`;
    // The stops stay the same for another time to leave.
  }, () => trip?.plan.stops === stops);
  return Promise.all([naming, nameTowns(forecasts, (point, town) => {
    point.town = town;
    // The road is that of another time now, and gets the names when the slider rests.
    if (slideTimer) return;
    const units = chosenUnits();
    namePoint(point, units);
    if (point !== worst) return;
    showVerdict(viewOf(kept), units);
  }, isShown)]);
}

// Adds the state lines once their outlines are here. Without them, the drive is
// still worth showing.
async function addStates(shown) {
  const { route } = shown.plan;
  const isInAmerica = route.points.some(({ lat, lon }) => lat > 18 && lat < 72 && lon < -66);
  if (route.lines || !isInAmerica) return;
  const states = await loadStates().catch(() => null);
  if (!states) return;
  route.lines = stateLines(route.points, states);
  if (!route.lines.length || trip !== shown) return;
  endSlide();
  show(shown);
}

// The state lines and the clock changes, with the stops worked in. A clock that
// changes at a state line is told there.
function linesOf({ route, pauses, forecasts }) {
  const lines = (route.lines ?? []).map((line) => shift(line, pauses));
  const zones = markZones(forecasts, lines, pauses);
  return {
    lines: lines.map((line) => ({ ...line, zone: zones.find(({ isExact, time }) => isExact && time === line.time) })),
    zones: zones.filter(({ isExact }) => !isExact),
  };
}

function nameClock({ change, isExact }) {
  return `clock goes ${change < 0 ? 'back' : 'forward'} ${formatDuration(Math.abs(change))}${isExact ? '' : ' around here'}`;
}

// An official alert speaks first when it is graver than the forecast.
function showVerdict(shown, units) {
  const { level, worst, alert } = gravestOf(shown.forecasts, alertsFor(shown, shown.forecasts));
  const weather = nameWorst(worst, units);
  if (level < 1) $('verdict').textContent = shown.official.isPending || level === UNSURE ? 'No rough weather in the forecast' : 'No rough weather expected';
  else if (alert) $('verdict').textContent = alert.event;
  else $('verdict').textContent = `${weather.charAt(0).toUpperCase()}${weather.slice(1)}${worst.town ? ` near ${worst.town}` : ''}`;
  if (level < 1) $('worst-at').textContent = nameGaps(shown.forecasts);
  else $('worst-at').textContent = alert ? `${RISK[level]}, ${nameWhere(alert, shown.forecasts, units)}` : `${RISK[level]}, ${formatTime(worst)}, ${units.distance(worst.distance)} in`;
  $('answer').dataset.level = level;
  $('verdict-sign').dataset.level = level;
  // Where the card points at the small picture of the drive.
  const [from, to] = alert ? [alert.stretches[0].from, alert.stretches[0].to] : [worst, worst];
  $('answer').style.setProperty('--at', `${(50 * (from.distance + to.distance)) / (shown.forecasts.at(-1).distance || 1)}%`);
  $('show-worst').hidden = level < 1;
  $('show-worst').setAttribute('aria-label', `Go to it on the road: ${$('verdict').textContent}`);
}

// When the driver passes a point, by the clock there.
function localTime({ time }, forecasts) {
  const { offset, zone } = forecasts.findLast(({ since = 0 }) => since <= time) ?? forecasts[0];
  return { arrival: forecasts[0].arrival + time, offset, zone };
}

// Goes to the row of what the verdict names.
function showWorst() {
  // The road already shows the time under the finger.
  endSlide();
  const { forecasts } = trip.drive;
  const { alert } = gravestOf(forecasts, alertsFor(viewOf(trip), forecasts));
  if (alert) goToAlert(alert);
  else goTo(placeLines.get(worstOf(trip.drive.forecasts)).line.closest('li'));
}

function goToAlert({ event }) {
  goTo([...$('road').querySelectorAll('.alert summary')].find(({ dataset }) => dataset.key === `alert ${event}`).closest('li'));
}

// Unfolds the other times to leave, or folds them.
function showWeek(isOpen) {
  clearTimeout(newsTimer);
  $('times-to-leave').hidden = !isOpen;
  $('open-times').setAttribute('aria-expanded', isOpen);
  if (!isOpen || !trip) return;
  // Each time the week is opened, it compares with the time on show then.
  compared = null;
  showCompared(viewOf(trip));
  // With large text, the table is wider than its box. It opens at the time chosen now.
  const chosen = $('leave-table').querySelector('[aria-pressed="true"]');
  if (chosen) showTime(chosen);
}

// Offers the time from before the week was opened, and says whose clocks count where that
// is not clear.
function showCompared({ forecasts, isByArrival, arriveBy, isUnderWay }) {
  const [start, end] = [forecasts[0], forecasts.at(-1)];
  compared ??= { departure: start.arrival, wanted: isByArrival ? arriveBy : null, isUnderWay, name: formatTime(start) };
  $('undo-time').hidden = compared.departure === start.arrival;
  $('undo-time').textContent = `Back to ${compared.name}`;
  const [leaving, arriving] = [start, end].map((point) => nameZone(point, 'short') || 'local time');
  $('leave-clock').textContent = !isOneClock([start, end]) ? `Times to leave are in ${leaving}, and to arrive in ${arriving}.`
    : start.offset !== readerClock(start.arrival) ? `Times are in ${leaving}.` : '';
}

// What the drive on show is like, in one line.
function describeChosen({ forecasts, official }) {
  const [start, end] = [forecasts[0], forecasts.at(-1)];
  const level = Number($('answer').dataset.level);
  // Which clock, if the drive ends by another.
  const zoneOf = (point) => (start.offset === end.offset ? '' : ` ${nameZone(point, 'short')}`.trimEnd());
  // The day once, unless it is another one there.
  const time = `Leave ${formatTime(start)}${zoneOf(start)}, arrive ${formatDay(start) === formatDay(end) ? formatClock(end) : formatTime(end)}${zoneOf(end)}`;
  return `${time}. ${level === 0 && !official.isPending ? '' : `${riskOf(level, { official })}: `}${$('verdict').textContent}`;
}

// Read out once, for the last of several choices in a row.
function newsOfChoice() {
  clearTimeout(newsTimer);
  $('chosen-news').textContent = '';
  newsTimer = setTimeout(() => { $('chosen-news').textContent = describeChosen(viewOf(trip)); }, 600);
}

// Moves the week sideways until a time shows whole, with the ring around it.
function showTime(button) {
  // The table itself takes the focus when it has no such time.
  if (!button.dataset.leave) return;
  const box = $('leave-scroll');
  const room = parseFloat(getComputedStyle(box).paddingRight);
  const time = button.getBoundingClientRect();
  const past = time.right + room - box.getBoundingClientRect().right;
  // The day stays at the left, on top of the times.
  const under = button.closest('tr').querySelector('th').getBoundingClientRect().right + room - time.left;
  if (past > 0) box.scrollLeft += past;
  else if (under > 0) box.scrollLeft -= under;
}

// Goes to the weather closest to where the small picture of the drive was tapped.
function goAlong({ clientX }) {
  endSlide();
  const { left, width } = $('strip').getBoundingClientRect();
  const distance = ((clientX - left) / width) * trip.plan.route.distance;
  const closest = trip.drive.forecasts.reduce((a, b) => (Math.abs(b.distance - distance) < Math.abs(a.distance - distance) ? b : a));
  goTo(placeLines.get(closest).line.closest('li'));
}

function goTo(row) {
  // The unfolded choice of stops would cover the row.
  showStopKinds(false);
  row.tabIndex = -1;
  row.focus({ preventScroll: true });
  row.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

// The official alerts that the verdict does not name.
function otherAlerts(shown) {
  const alerts = alertsFor(shown, shown.forecasts);
  return gravestOf(shown.forecasts, alerts).alert ? alerts.slice(1) : alerts;
}

// Where an alert holds on this drive, and when.
function nameWhere({ stretches }, forecasts, units) {
  const whole = nameStretch({ from: stretches[0].from, to: stretches.map(({ to }) => to).reduce((a, b) => (b.time > a.time ? b : a)) }, forecasts, units);
  return stretches.length === 1 ? whole : `${stretches.length} stretches from ${whole}`;
}

// The gravest of the other alerts, which leads to its place on the road, and what is not known.
function showAlerts(shown, units) {
  const { official, forecasts, isOffline } = shown;
  const [first, ...others] = otherAlerts(shown);
  $('alert-first').hidden = !first;
  if (first) {
    $('alert-first').dataset.level = first.level;
    const [name, where, more] = $('alert-first').querySelectorAll('span > *');
    name.textContent = first.event;
    where.textContent = nameWhere(first, forecasts, units);
    more.textContent = others.length ? `Also ${others.map(({ event }) => event).join(', ')}` : '';
  }
  $('result').classList.toggle('is-checking', Boolean(official.isPending));
  $('alerts-status').textContent = describeAlerts(alertsFor(shown, forecasts), { ...official, isAbroad: official.outside === forecasts.length, isOffline, isEarly: isTooEarly(forecasts[0].arrival, Date.now() / 1000) });
}

function alertItem({ event, level, stretches, notices }, forecasts, units) {
  const item = document.createElement('details');
  item.className = 'alert-box';
  item.dataset.level = level;
  const summary = add(item, 'summary');
  summary.dataset.key = `alert ${event}`;
  add(summary, 'strong', '', event);
  add(summary, 'span', '', `${RISK[level]}. ${stretches.map((stretch) => nameStretch(stretch, forecasts, units)).join('; ')}`);
  for (const { sender, start, end, text, at } of notices) {
    const { offset, zone } = localTime(at, forecasts);
    const notice = add(item, 'div');
    add(notice, 'h4', '', `${sender}, ${formatTime({ arrival: start, offset, zone })} ${end === Infinity ? 'until further notice' : `to ${formatTime({ arrival: end, offset, zone })}`}`);
    add(notice, 'p', '', text);
  }
  return item;
}

function nameStretch({ from, to }, forecasts, units) {
  const range = (...names) => [...new Set(names)].join(' to ');
  const [start, end] = [from, to].map((point) => localTime(point, forecasts));
  // The day once, unless it changes on the way.
  const [first, last] = [start, end].map(formatTime);
  const times = first === last || formatDay(start) !== formatDay(end) ? range(first, last) : `${first} to ${formatClock(end)}`;
  return `${range(units.distance(from.distance), units.distance(to.distance))}, ${times}`;
}

// The town of a point, in its row and in the list that the row may hold.
function namePoint(point, units) {
  const { points, line } = placeLines.get(point);
  fillPlace(line, points);
  if (pointLines.has(point)) pointLines.get(point).textContent = pointText(point, units);
}

// Says where the weather is, once the towns are known. How serious it is shows on its
// sign, which a screen reader does not tell.
function fillPlace(line, points) {
  const { level } = points[0];
  const towns = points.map(({ town }) => town).filter(Boolean);
  const [from, to] = [towns[0], towns.at(-1)];
  const hidden = [level >= 1 ? RISK[level] : '', from ? 'near ' : ''].filter(Boolean).join(', ');
  line.replaceChildren(add(null, 'span', 'unseen', hidden.charAt(0).toUpperCase() + hidden.slice(1)), from ? `${from}${to === from ? '' : ` to ${to}`}` : '');
}

function chosenUnits() {
  return $('units').value === 'imperial' ? imperial : metric;
}

// Lists the Waffle Houses if the option is on. They are kept with the route, so
// the chosen stops survive a new departure time.
async function addWaffles(shown) {
  if (shown.isOffline) return;
  const id = ++waffleRequest;
  const { route } = shown.plan;
  const isShown = () => id === waffleRequest;
  if (shown.plan.kinds.waffles && !route.waffles) {
    $('waffle-note').textContent = '';
    $('waffle-status').textContent = 'Looking for Waffle Houses…';
    try {
      const places = await loadWaffleHouses();
      if (!route.waffles) {
        route.waffles = placesNear(route.points, places);
        choosePlaces(route.waffles, route.picks ?? []);
      }
    } catch {
      if (isShown()) $('waffle-status').textContent = 'The list of Waffle Houses did not load. Switch the option off and on to try again.';
      return;
    }
    if (!isShown()) return;
  }
  // Chosen ones are stops, so they come and go with their time.
  if (!countChanged(shown)) {
    showPlaces(shown);
    showSince(shown);
    keepSaved(shown);
  }
  if (!shown.plan.kinds.waffles) return;
  // Null means it was tried and cannot be measured.
  const unknown = route.waffles.filter((place) => place.detour === undefined);
  if (!unknown.length) return;
  await askDetours(shown, unknown, (place, seconds) => {
    place.detour = seconds;
    if (place.chosen && countChanged(shown)) return;
    detourLines.get(place).textContent = nameDetour(place);
    showStopPlan(shown.plan);
  }, isShown);
  if (!isShown() || countChanged(shown)) return;
  showSince(shown);
  keepSaved(shown);
}

// Suggests scenic stops if the option is on. Which ones are best depends on their
// detours, so they show once those are measured.
async function addScenic(shown) {
  if (shown.isOffline) return;
  const id = ++scenicRequest;
  const { route } = shown.plan;
  const isShown = () => id === scenicRequest;
  if (shown.plan.kinds.scenic && !route.scenic) {
    $('scenic-note').textContent = '';
    $('scenic-status').textContent = LOOKING;
    try {
      const places = await loadScenic();
      if (!route.scenic) {
        const picks = route.scenicPicks ?? [];
        route.scenic = scenicNear(route.points, places, picks);
        choosePlaces(route.scenic, picks);
      }
    } catch {
      if (isShown()) $('scenic-status').textContent = 'The list of scenic stops did not load. Switch the option off and on to try again.';
      return;
    }
    if (!isShown()) return;
  }
  if (!countChanged(shown)) {
    showPlaces(shown);
    showSince(shown);
    keepSaved(shown);
  }
  if (!shown.plan.kinds.scenic) return;
  const unknown = route.scenic.filter((place) => place.detour === undefined);
  if (!unknown.length) return;
  await askDetours(shown, unknown, (place, seconds) => { place.detour = seconds; }, isShown);
  if (!isShown() || countChanged(shown)) return;
  showPlaces(shown);
  showSince(shown);
  keepSaved(shown);
}

// Counts the stops again if they take a different time than what is shown. If the
// forecast is too short for them, the places chosen here are no longer stops.
function countChanged(shown) {
  endSlide();
  const { pauses } = timeDrive(shown.plan);
  const list = (all) => all.map(({ time, seconds }) => `${time} ${seconds}`).join();
  if (list(pauses) === list(shown.drive.pauses)) return false;
  // A detour that is known late belongs to the last change only if that added the stop.
  const others = (all) => list(all.filter(({ place }) => place !== impact?.place));
  const isAdded = impact?.place.chosen && 'chosen' in impact.was;
  if (!isAdded || others(pauses) !== others(shown.drive.pauses)) dropImpact();
  if (recount()) {
    sayImpact();
    return true;
  }
  dropImpact();
  for (const place of chosenOn(shown.plan)) place.chosen = false;
  recount();
  noteShare('There is no forecast that far ahead, so the places you ticked are no longer counted as stops.');
  return true;
}

// Changes the time at a stop, unless the forecast is too short for it.
function changeStop(place, change, key) {
  const before = Object.fromEntries(Object.keys(change).map((name) => [name, place[name]]));
  impact = { shown: trip, place, was: before, key, plan: trip.plan, drive: trip.drive };
  Object.assign(place, change);
  if (recount()) {
    forgetLink();
    sayImpact();
    return;
  }
  dropImpact();
  Object.assign(place, before);
  show(trip);
  noteShare('There is no forecast that far ahead, so this stop stays as it was.');
}

// Neither shows nor says any more what a stop changed.
function dropImpact() {
  impact = null;
  $('road').querySelector('.impact')?.remove();
  clearTimeout(impactTimer);
}

// Brings back the trip as it was before the last change at a stop.
function undoStop() {
  const { place, was, key, plan } = impact;
  dropImpact();
  Object.assign(place, was);
  showPlan(leaveAt(plan, plan.departure, { isByArrival: plan.isByArrival, isUnderWay: plan.isUnderWay || hasStarted(plan.departure) }));
  // Unless the drive has begun by now.
  if (trip.plan.arriveBy) $('arrive-by').value = trip.plan.arriveBy;
  $('arrival-status').textContent = '';
  [...$('road').querySelectorAll('[data-key]')].find((item) => item.dataset.key === key)?.focus({ preventScroll: true });
  say('The trip is as it was.');
}

// What the last change at a stop did, in parts: how long, how late, and what is new.
function impactParts() {
  const units = chosenUnits();
  const { forecasts } = trip.drive;
  const { longer, isMoved, late, alert, worst } = stopImpact(impact, trip, trip.answers.official);
  const [start, end] = [forecasts[0], forecasts.at(-1)];
  // The day too, where it is not the same one all along.
  const isOneDay = [impact.drive.forecasts[0], end, worst ?? end].every((point) => formatDay(point) === formatDay(start));
  const when = isOneDay ? formatClock : formatTime;
  const isSame = Math.abs(longer) < 30;
  return {
    time: isSame ? 'As long as before' : `${formatDuration(Math.abs(longer))} ${longer > 0 ? 'longer' : 'shorter'}`,
    rest: isMoved ? `, so you leave at ${when(start)} to arrive at ${when(end)}.` : `, so you arrive at ${when(end)}.`,
    late: late >= 60 ? `That is ${formatDuration(late)} after the time you asked for.` : '',
    news: alert ? `New on the way: ${alert.event}` : worst ? `New on the way: ${nameWorst(worst, units)}${worst.town ? ` near ${worst.town}` : ''}, ${when(worst)}` : '',
  };
}

const hasImpact = (place) => impact?.shown === trip && impact.place === place;

// Stands beside the stop, since the sign with the times is out of sight there.
function impactItem() {
  const { time, rest, late, news } = impactParts();
  const item = add(null, 'div', 'impact');
  const text = add(item, 'div');
  const line = add(text, 'p');
  add(line, 'strong', '', time);
  line.append([rest, late].filter(Boolean).join(' '));
  if (news) add(text, 'p', 'news', news);
  const button = add(item, 'button', '', 'Undo');
  button.type = 'button';
  button.dataset.key = 'undo stop';
  button.addEventListener('click', undoStop);
  return item;
}

function say(text) {
  clearTimeout(impactTimer);
  $('stop-news').textContent = '';
  impactTimer = setTimeout(() => { $('stop-news').textContent = text; }, 600);
}

// Read out once for several changes in a row.
function sayImpact() {
  if (impact?.shown !== trip) return;
  const { time, rest, late, news } = impactParts();
  say([`${time}${rest}`, late, news].filter(Boolean).join(' '));
}

// Unfolds the kinds of stops to choose from, or folds them.
function showStopKinds(isOpen) {
  $('stop-kinds').hidden = !isOpen;
  $('open-stops').setAttribute('aria-expanded', isOpen);
  if (isOpen) showBar();
}

// Says how many kinds are on, as the color of the button does.
function nameStopsButton() {
  const kinds = $('stop-kinds').querySelectorAll(':checked').length;
  $('open-stops').setAttribute('aria-label', kinds ? `Stops, ${kinds} on` : 'Stops');
}

// Draws the road again, with or without the Waffle Houses and scenic stops.
// The stops to show, of the kinds that are switched on.
function placesOn(shown) {
  const { route: { waffles = [], scenic = [] }, kinds } = shown;
  return {
    waffles: kinds.waffles ? waffles : [],
    scenic: kinds.scenic ? pickScenic(scenic, (place) => visitTo(place, shown), hasImpact) : [],
  };
}

function showPlaces(kept) {
  const shown = viewOf(kept);
  const { route, forecasts } = shown;
  const units = chosenUnits();
  const hasWaffles = shown.kinds.waffles;
  const { waffles, scenic } = placesOn(shown);
  // Until the list is there, this says that it is loading or did not load.
  if (route.waffles || !hasWaffles) $('waffle-status').textContent = hasWaffles && !waffles.length ? 'There are no Waffle Houses close to this route.' : '';
  $('waffle-note').textContent = waffles.length
    ? `${waffles.length} Waffle ${waffles.length === 1 ? 'House' : 'Houses'} within ${units === imperial ? '3 miles' : '5 km'} of the road, open 24 hours unless noted. Tick the ones to stop at.`
    : '';
  const hasScenic = shown.kinds.scenic;
  const isMeasuring = route.scenic?.some(({ detour }) => detour === undefined) && !shown.isOffline;
  if (route.scenic || !hasScenic) $('scenic-status').textContent = !hasScenic ? '' : isMeasuring ? LOOKING : scenic.length ? '' : 'No scenic stops stand out close to this route. The list covers the United States without Alaska and Hawaii.';
  $('scenic-note').textContent = scenic.length ? 'Scenic stops are well-known parks, or viewpoints with an open view. Check for closures, fees and reservations before you go. Tick the ones to stop at.' : '';
  nameStopsButton();
  drawRoad(shown, waffles, scenic, units);
  showStopPlan(shown);
  drawMarkers(forecasts, waffles, scenic, units);
}

// The weather and the light when the driver gets to a place, halfway its detour.
function visitTo(place, { pauses, forecasts }) {
  const { time } = shift(place, pauses);
  const forecast = forecasts.reduce((a, b) => (Math.abs(b.time - time) < Math.abs(a.time - time) ? b : a));
  return { forecast, ...lightAt(place, forecasts[0].arrival + time + (place.detour ?? 0) / 2, forecast.code) };
}

function drawRoad(shown, waffles, scenic, units) {
  const { stops, route, road, pauses, forecasts } = shown;
  const alerts = alertsFor(shown, forecasts);
  const rows = roadRows({
    forecasts,
    light: lightAlong(road, forecasts),
    alerts,
    ...linesOf(shown),
    waffles: waffles.map((place) => ({ ...shift(place, pauses), place })),
    scenic: scenic.map(({ place, ...visit }) => ({ ...shift(place, pauses), place, visit })),
    stops: stops.slice(1, -1).map((place, i) => ({ ...shift(route.via[i], pauses), place })),
  });
  placeLines = new Map();
  pointLines = new Map();
  detourLines = new Map();
  let day;
  const items = rows.map((row, i) => {
    const item = roadItem(row, forecasts, units);
    // The day is said once, and again after midnight.
    const rowDay = formatDay(localTime(row, forecasts));
    if (rowDay !== day) {
      day = rowDay;
      item.querySelector('.when').prepend(add(null, 'span', 'day', day));
    }
    fillRow(item.querySelector('.what'), row, forecasts, units, shown);
    if (i === rows.length - 1) item.classList.add('end');
    return item;
  });
  paintPage(rows);
  keepScroll(() => keepOpen(() => $('road').replaceChildren(...items)));
  drawStrip(stripOf(rows, lineStretches(forecasts, alerts)), forecasts, units);
}

function drawStrip({ sky, road, levels, icons }, forecasts, units) {
  const [skyBand, surfaceBand, levelBand] = ['.sky', '.surface', '.levels'].map((name) => $('strip').querySelector(name));
  skyBand.style.background = `linear-gradient(90deg, ${sky.map(([color, at]) => `${color} ${at}%`).join(', ')})`;
  skyBand.replaceChildren(...icons.map(({ icon, isDay, at }) => {
    const item = add(null, 'span');
    item.dataset.tone = isDay ? 'day' : 'night';
    item.innerHTML = weatherIcon(icon);
    // Whole, also at the two ends.
    item.style.left = `clamp(.875rem, ${at}%, 100% - .875rem)`;
    return item;
  }));
  surfaceBand.replaceChildren(...bands(road, 'surface'));
  levelBand.replaceChildren(...bands(levels, 'level'));
  [forecasts[0], forecasts.at(-1)].forEach((point, i) => { $('strip').querySelectorAll('.ends span')[i].textContent = [units.distance(point.distance), nameTemperatures([point], units)].filter(Boolean).join(', '); });
}

// Parts of a line, each from and to a percent of its length.
function bands(parts, name) {
  return parts.map((part) => {
    const item = add(null, 'span');
    item.dataset[name] = part[name];
    item.style.left = `${part.from}%`;
    item.style.width = `${part.to - part.from}%`;
    return item;
  });
}

// One row of the road, with nothing said yet about what is there.
function roadItem(row, forecasts, units) {
  const item = add(null, 'li', row.kind);
  item.dataset.tone = row.isDay ? 'day' : 'night';
  item.dataset.surface = row.surface;
  item.dataset.distance = row.distance;
  item.style.setProperty('--skies', skiesOf(row));
  if (row.kind === 'turn') {
    item.classList.add(row.name.toLowerCase());
    item.style.setProperty('--night-sky', row.night);
  }
  const when = add(item, 'div', 'when');
  add(when, 'span', 'time', formatClock(localTime(row, forecasts)));
  add(when, 'span', 'distance', units.distance(row.distance));
  const lane = add(item, 'div', 'lane');
  lane.setAttribute('aria-hidden', 'true');
  const level = (row.forecast ?? row.alert)?.level;
  const mark = level ? 'level' : { glare: 'sun', scenic: 'view', waffle: 'food', waffles: 'food' }[row.kind];
  if (mark) {
    const sign = add(lane, 'span', `mark ${mark}`);
    if (mark === 'level') sign.dataset.level = level;
    else sign.innerHTML = drawIcon(mark);
  }
  add(item, 'div', 'what');
  return item;
}

// The made-up drive, with less to read than a real one.
function drawExample() {
  const { forecasts, rows } = example;
  const units = chosenUnits();
  const items = rows.map((row) => {
    const item = roadItem(row, forecasts, units);
    const what = item.querySelector('.what');
    if (row.kind === 'weather') {
      addWeather(what, row.forecast, units);
      add(what, 'p', 'detail', row.forecast.note);
    } else if (row.kind === 'waffle') {
      add(what, 'strong', 'label', 'Waffle House');
      add(what, 'p', 'detail', nameDetour(row.waffle));
    } else fillRow(what, row, forecasts, units);
    return item;
  });
  items.at(-1).classList.add('end');
  $('example-road').replaceChildren(...items);
  // The road in the picture leads to the same places.
  for (const [name, forecast] of [['near', forecasts[1]], ['far', forecasts[2]]]) {
    for (const pin of document.querySelectorAll(`#scene .pin-${name}`)) {
      // A drawing within a drawing has no size of its own in every browser, so only its lines go in.
      pin.querySelector('g').innerHTML = weatherIcon(forecast.icon).replace(/<\/?svg[^>]*>/g, '');
      [units.temperature(forecast.temperature), units.distance(forecast.distance)].forEach((text, i) => { pin.querySelectorAll('text')[i].textContent = text; });
    }
  }
  if ($('result').hidden) paintPage(rows);
}

function addWeather(what, forecast, units, points = [forecast]) {
  const line = add(what, 'p', 'weather-line');
  line.innerHTML = weatherIcon(forecast.icon);
  add(line, 'strong', 'temperature', nameTemperatures(points, units));
  add(line, 'strong', 'label', forecast.label);
}

function fillRow(what, row, forecasts, units, shown) {
  const until = (point) => `${units.distance(point.distance)}, ${formatClock(localTime(point, forecasts))}`;
  const last = forecasts.at(-1);
  if (row.kind === 'weather') {
    const { points } = row;
    const line = add(what, 'p', 'place');
    fillPlace(line, points);
    addWeather(what, row.forecast, units, points);
    for (const point of points) placeLines.set(point, { points, line });
    const forecast = worstValues(points);
    const tell = (parent, name, className) => {
      const text = name(forecast, units);
      const isSame = points.every((point) => [].concat(name(point, units)).join() === [].concat(text).join());
      const words = `${isSame ? '' : 'at worst '}${[].concat(text).join(', ')}`;
      if (text.length) add(parent, 'p', className, words.charAt(0).toUpperCase() + words.slice(1));
    };
    tell(what, nameDangers, 'hazards');
    if (nameUnknown(forecast)) add(what, 'p', 'detail', nameUnknown(forecast));
    const isLong = points.length > 1;
    if (!isLong && !nameDetails(forecast, units)) return;
    const more = add(what, 'details', 'more');
    const [start, end] = [points[0], points.at(-1)].map((point) => localTime(point, forecasts));
    let name = nameFold(forecast);
    // The clock can show the same time again: in another zone, or a day later.
    if (isLong && formatClock(start) === formatClock(end)) name = `Until ${start.offset === end.offset ? formatTime(end) : `${formatClock(end)} ${nameZone(end, 'short')}`}`;
    else if (isLong) name = `Until ${formatClock(end)}`;
    add(more, 'summary', '', name).dataset.key = `weather ${Math.round(row.distance)}`;
    tell(more, nameDetails, 'detail');
    if (isLong) {
      const list = add(more, 'ul');
      for (const point of points) pointLines.set(point, add(list, 'li', '', pointText(point, units)));
    }
  } else if (row.kind === 'turn') {
    add(what, 'strong', 'label', row.name);
  } else if (row.kind === 'dark') {
    add(what, 'strong', '', row.to.time === last.time ? 'Dark until you arrive' : `Dark until ${until(row.to)}`);
  } else if (row.kind === 'glare') {
    add(what, 'strong', 'label', 'Low sun ahead');
    add(what, 'p', 'detail', `In your eyes until ${until(row.to)}`);
  } else if (row.kind === 'alert') {
    what.append(alertItem(row.alert, forecasts, units));
  } else if (row.kind === 'state') {
    add(what, 'strong', 'label', `Into ${row.line.to}`);
    const { from, to, zone } = row.line;
    if (zone) add(what, 'p', 'detail', `${nameZone(zone, 'longGeneric') || 'New time zone'}: ${nameClock(zone)}`);
    const rules = rulesChanged(from, to, units);
    if (rules.length) {
      const more = add(what, 'details', 'more');
      add(more, 'summary', '', rules.length === 1 ? '1 rule changes' : `${rules.length} rules change`).dataset.key = `state ${row.line.to} ${Math.round(row.distance)}`;
      const list = add(more, 'ul', 'rules');
      for (const rule of rules) add(list, 'li', '', rule);
    }
  } else if (row.kind === 'zone') {
    add(what, 'strong', 'label', nameZone(row.zone, 'longGeneric') || 'New time zone');
    add(what, 'p', 'detail', `The ${nameClock(row.zone)}`);
  } else if (row.kind === 'stop') {
    placeLines.set(row.stop.place, add(what, 'strong', 'label', `Stop: ${nameStop(row.stop.place)}`));
    what.append(stayField(row.stop, 0, forecasts));
    if (hasImpact(row.stop.place)) what.append(impactItem());
  } else if (row.kind === 'scenic') {
    what.append(...scenicRow(row.stop, forecasts, units));
  } else if (row.kind === 'waffle') {
    what.append(...waffleRow(row.waffle, forecasts));
  } else {
    const group = add(what, 'details', 'group');
    group.open = row.waffles.some(({ place }) => place.chosen || hasImpact(place));
    const summary = add(group, 'summary', '', `${row.waffles.length} Waffle Houses until ${units.distance(row.to.distance).replace(' ', '\u00a0')}`);
    summary.dataset.key = `group ${row.waffles[0].place.address}`;
    for (const place of row.waffles) group.append(...waffleRow(place, forecasts, `${units.distance(place.distance)}, ${formatClock(localTime(place, forecasts))}. `));
  }
}

// The weather and the temperature, if that is known.
function nameWeather(point, units) {
  return [point.label, nameTemperatures([point], units)].filter(Boolean).join(', ');
}

// One of the forecasts that a row stands for.
function pointText(point, units) {
  const about = [nameTemperatures([point], units), ...(point.town ? [`near ${point.town}`] : []), ...nameHazards(point, units), nameDetails(point, units)];
  return `${formatClock(point)}, ${units.distance(point.distance)}: ${about.filter(Boolean).join(', ')}`;
}

function add(parent, tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent?.append(element);
  return element;
}

// What was unfolded stays so, and the control in use keeps the focus.
function keepOpen(change) {
  const keyed = () => [...$('road').querySelectorAll('[data-key]')];
  const open = new Set(keyed().filter((item) => item.parentElement.open).map((item) => item.dataset.key));
  const used = $('road').contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  change();
  for (const item of keyed()) {
    if (open.has(item.dataset.key)) item.parentElement.open = true;
    if (used === item.dataset.key) item.focus({ preventScroll: true });
  }
}

// Rows come and go above the one being read, so the page moves along with it.
function keepScroll(change) {
  const all = () => [...$('road').querySelectorAll('.weather')];
  const topOf = (item) => item?.getBoundingClientRect().top;
  const read = $('road').getBoundingClientRect().top < 0 ? all().find((item) => item.getBoundingClientRect().bottom > 0) : undefined;
  const before = topOf(read);
  change();
  // Another time to leave can join other forecasts into a row.
  const after = read && topOf(all().findLast(({ dataset }) => Number(dataset.distance) <= Number(read.dataset.distance)));
  if (before !== undefined && after !== undefined) window.scrollBy({ top: after - before, behavior: 'instant' });
}

function waffleRow(stop, forecasts, prefix = '') {
  const { place } = stop;
  const text = add(null, 'span');
  add(text, 'strong', '', `Waffle House, ${place.city}`);
  const line = add(text, 'span', 'detail', `${prefix}${place.address}${nameHours(place)}, `);
  detourLines.set(place, add(line, 'span', '', nameDetour(place)));
  return tickRow(stop, text, `${place.address}, ${place.city}`, forecasts);
}

function scenicRow(stop, forecasts, units) {
  const { place, visit: { forecast, sun, isDark } } = stop;
  const text = add(null, 'span');
  add(text, 'strong', '', place.name);
  if (sun) add(text, 'span', 'detail sun-note', nameSun(sun, forecast));
  if (place.detail) add(text, 'span', 'detail', place.detail);
  const weather = `${nameWeather(forecast, units)}${isDark ? ', and dark' : ''} around then`;
  add(text, 'span', 'detail', `${weather}, ${nameDetour(place)}`);
  return tickRow(stop, text, `${place.name} ${place.lat},${place.lon}`, forecasts);
}

function nameSun({ name, wait }, { label }) {
  return `Open to the ${name}: you’d arrive ${wait < 60 ? 'just in time' : `about ${formatDuration(wait)} before it`}, with a ${label.toLowerCase()} sky in the forecast`;
}

// A place with a box to tick, and the time to spend there once it is.
function tickRow(stop, text, key, forecasts) {
  const { place } = stop;
  const label = add(null, 'label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.dataset.key = `stop ${key}`;
  box.checked = Boolean(place.chosen);
  box.addEventListener('change', () => changeStop(place, { chosen: box.checked }, box.dataset.key));
  label.append(text, box);
  return [label, ...(place.chosen ? [stayField(stop, USUAL_STAY, forecasts)] : []), ...(hasImpact(place) ? [impactItem()] : [])];
}

// Sets the time spent at a stop, and says when the drive goes on.
function stayField({ distance, place }, usual, forecasts) {
  const line = add(null, 'div', 'stay');
  const label = add(line, 'label', '', 'Time here');
  const select = add(label, 'select');
  select.dataset.key = `stay ${place.address ?? place.name} ${Math.round(distance)}`;
  const stay = place.stay ?? usual;
  for (const minutes of new Set([...STAYS, stay].sort((a, b) => a - b))) add(select, 'option', '', minutes ? formatDuration(minutes * 60) : 'Not counted').value = minutes;
  select.value = stay;
  select.addEventListener('change', () => changeStop(place, { stay: Number(select.value) }, select.dataset.key));
  const pause = trip.drive.pauses.find((other) => other.place === place);
  if (pause) add(line, 'span', '', `Go on at ${formatClock(localTime({ time: pause.ends }, forecasts))}`);
  return line;
}

// The usual 24 hours are said once, above the list.
function nameHours({ hours }) {
  if (hours === '24 hours') return '';
  return hours ? `, open ${hours}` : ', hours not known';
}

function nameDetour({ detour }) {
  if (detour === undefined && !trip?.isOffline) return 'measuring the detour…';
  return !Number.isFinite(detour) ? 'detour not known' : `${formatExtra(detour, '+')} detour`.replaceAll(' ', '\u00a0');
}

function formatExtra(seconds, sign = '') {
  return seconds < 30 ? 'under 1 min' : sign + formatDuration(seconds);
}

function showStopPlan({ stops, route, avoid, kinds, isOffline }) {
  const chosen = chosenOn({ route, kinds });
  $('stop-plan').hidden = chosen.length === 0;
  if (chosen.length === 0) return;
  const { seconds, unknown } = extraDriving(chosen);
  const count = `${chosen.length} ${chosen.length === 1 ? 'stop' : 'stops'}`;
  const waypoints = chosen.length + stops.length - 2;
  const notes = [unknown === chosen.length ? `${count}, extra driving not known.` : `${count}, ${formatExtra(seconds)} of extra driving${unknown ? `, not counting ${unknown} without a time` : ''}.`];
  if (waypoints > MAX_STOPS) notes.push(`Google Maps takes at most ${MAX_STOPS} stops on the way, so choose fewer.`);
  else if (waypoints > 3) notes.push('A phone’s browser may keep only the first 3 stops.');
  $('stop-total').textContent = notes.join(' ');
  $('stop-link').hidden = isOffline || waypoints > MAX_STOPS;
  $('stop-link').href = planLink(stops, route.points, chosen, avoid);
}

// If not, the times need the name of their clock: there are two, or the reader has another.
function isOneClock(points) {
  return points.every(({ arrival, offset }) => offset === points[0].offset && offset === readerClock(arrival));
}

// When the trip starts and ends, on the sign.
function showTimes({ forecasts }) {
  const [start, end] = [forecasts[0], forecasts.at(-1)];
  const zoneOf = (point) => (isOneClock([start, end]) ? '' : nameZone(point, 'short'));
  const fillTime = (id, name, point) => $(id).replaceChildren(add(null, 'small', '', `${name} ${formatDay(point)}`), ' ', add(null, 'strong', '', formatClock(point)), ' ', add(null, 'small', 'zone', zoneOf(point)));
  fillTime('leave', 'Leave', start);
  fillTime('arrive', 'Arrive', end);
  // The field keeps the reader's own clock, which the start may not have.
  const { timeZone: zone } = new Intl.DateTimeFormat().resolvedOptions();
  const name = nameZone({ zone, arrival: start.arrival }, 'short');
  $('field-clock').textContent = start.offset === readerClock(start.arrival) ? '' : `, by your clock${name && ` (${name})`}`;
}

// The times that are better than the one on show, each with what it costs. A tap takes
// the best time of a window.
function showOffers(offers, shown, units) {
  const [start] = shown.forecasts;
  const at = (departure) => ({ arrival: departure, offset: clockOf(start)(departure), zone: start.zone });
  // The day once, unless it is another one there.
  const after = (first, then) => (formatDay(first) === formatDay(then) ? formatClock(then) : formatTime(then));
  offerButtons.forEach((button, i) => {
    const offer = offers[i];
    button.hidden = !offer;
    if (!offer) return;
    button.value = offer.departure;
    const { window, forecasts } = offer;
    const [alerts, alertsNow] = [alertsFor(shown, forecasts), alertsFor(shown, shown.forecasts)];
    const isUnknown = shown.official.missing > 0 && shown.official.outside < shown.forecasts.length;
    const shorter = isUnknown ? null : nameShorter(shown.forecasts, offer, units, { alerts, alertsNow });
    const about = shorter?.text ?? nameBetter(worstOf(shown.forecasts), offer, units, { alerts, alertsNow, isUnknown });
    const [from, to] = window ? [at(window.from), at(window.to)] : [forecasts[0], forecasts[0]];
    const [leaving, arriving] = [forecasts[0], forecasts.at(-1)];
    const zoneOf = (point) => (isOneClock([from, to, leaving, arriving]) ? '' : ` ${nameZone(point, 'short')}`.trimEnd());
    // The clock at the start is named once, unless it changes in between.
    const zoneAgain = (point) => (from.offset === to.offset ? '' : zoneOf(point));
    const time = window ? `between ${formatTime(from)}${zoneAgain(from)} and ${after(from, to)}${zoneOf(to)}` : `${formatTime(from)}${zoneOf(from)}`;
    button.textContent = shorter ? `Shorter ${shorter.event} ${time} ` : i === 0 ? `Leave ${time} instead ` : `Or ${time} `;
    // When that is, for a window.
    const best = window && `Best at ${after(from, leaving)}${zoneAgain(leaving)}, to arrive ${after(from, arriving)}${zoneOf(arriving)}. `;
    add(button, 'span', '', `${best ?? ''}${about}`);
  });
}

// What changed on a trip that was kept, for the same time to leave and the same stops, once
// all is known.
function nameSince({ plan, answers: { official }, drive, last }, units) {
  if (!last || official.isPending || isWaiting(plan)) return '';
  const { snapshot } = last;
  const isSamePause = ({ time, seconds }, i) => Math.abs(time - snapshot.pauses[i].time) < 60 && Math.abs(seconds - snapshot.pauses[i].seconds) < 60;
  const isSame = snapshot.forecasts[0].arrival === drive.forecasts[0].arrival && snapshot.pauses.length === drive.pauses.length && drive.pauses.every(isSamePause);
  if (!isSame) return '';
  const [was, is] = [snapshot, { ...drive, official }].map((one) => ({ forecasts: one.forecasts, alerts: alertsFor(one, one.forecasts) }));
  const [wasUnknown, isUnknown] = [snapshot, { ...drive, official }].map((one) => one.official.missing > 0 && one.official.outside < one.forecasts.length);
  return nameChange(was, is, units, { ago: nameAge(Math.max(Date.now() / 1000 - (snapshot.fetched ?? last.checked), 60)), isUnknown, wasUnknown });
}

const showSince = (shown) => { $('since').textContent = nameSince(shown, chosenUnits()); };

function show(kept) {
  const { plan, answers, drive } = kept;
  const shown = viewOf(kept);
  const { stops, routes, route, forecasts, road, pauses, hoursCompared, isUnderWay, isByArrival, arriveBy: wanted, isOffline } = shown;
  const units = chosenUnits();
  const { lines } = linesOf(shown);
  $('rules-note').hidden = lines.length === 0;
  // Another choice for a trip that starts where somebody else was.
  $('use-position').hidden = !stops[0].isShared;
  $('places').textContent = nameTrip(stops, true);
  showTimes(shown);
  $('totals').replaceChildren(add(null, 'span', '', formatDuration(route.duration)), add(null, 'span', 'unseen', ' of driving, '), add(null, 'span', '', units.distance(route.distance)));
  const extras = [
    route.name && `Via ${route.name}`,
    pauses.length && `${formatDuration(pauses.reduce((total, { seconds }) => total + seconds, 0))} more for stops`,
    route.tolls && !route.unavoided?.includes('tolls') && 'has tolls',
    route.unavoided?.length && `may use ${route.unavoided.join(' and ')}, which your link avoids`,
  ].filter(Boolean).join(', ');
  $('extras').textContent = extras.charAt(0).toUpperCase() + extras.slice(1);
  $('routes').hidden = routes.length < 2;
  $('way').hidden = routes.length < 2 && !window.L;
  if (!isOffline) answersOn.set(route, answers);
  showRoutes();
  const worst = worstOf(forecasts);
  showVerdict(shown, units);
  const alerts = alertsFor(shown, forecasts);
  showAlerts(shown, units);
  const steady = isOffline ? null : findSteady(shown);
  if (!isOffline) showSlider(kept, steady.events);
  const offers = isOffline ? [] : goodTimes(plan, answers, drive, slides);
  showOffers(offers, shown, units);
  $('advice').textContent = isOffline || offers.length ? '' : isUnderWay ? 'This trip has already started.' : shown.official.isPending ? '' : advise(worst, hoursCompared, alerts.length > 0, isByArrival);
  showSince(kept);
  // What was asked for stays, though the drive can end a minute before it.
  if (!wanted) $('arrive-by').value = toField(forecasts.at(-1));
  $('open-times').hidden = isOffline;
  if (isOffline && !$('times-to-leave').hidden) showWeek(false);
  $('open-stops').hidden = isOffline;
  if (isOffline) showStopKinds(false);
  $('slider').hidden = isOffline;
  if (!isOffline) {
    showCompared(shown);
    showLeaveTable(shown, steady);
  }
  const light = lightAlong(road, forecasts);
  $('light').textContent = light.turns.length || light.dark.length ? '' : `${light.startsLight ? 'Daylight' : 'Twilight'} all the way.`;
  draw(road, forecasts, light, route, lineStretches(forecasts, alerts));
  showPlaces(kept);
  // Changing a stop takes the forecast of other hours.
  if (isOffline) $('road').querySelectorAll('select, input').forEach((control) => { control.disabled = true; });
  showAge();
  showSaveButton();
  keepSaved(kept);
}

// A reminder leaves the buttons alone that still say the same, since one may be in use.
function showRoutes({ isReminder = false } = {}) {
  const { routes, route } = trip.plan;
  const list = $('route-list');
  const place = [...list.children].indexOf(document.activeElement);
  const buttons = routes.map((option) => routeButton(option, option === route, chosenUnits()));
  if (isReminder && buttons.every(({ textContent }, i) => textContent === list.children[i]?.textContent)) return;
  list.replaceChildren(...buttons);
  if (place >= 0) list.children[place]?.focus({ preventScroll: true });
}

function routeButton(option, chosen, units) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', chosen);
  add(button, 'strong', '', formatDuration(option.duration));
  button.append(' ');
  add(button, 'span', '', `${units.distance(option.distance)}${option.tolls ? ', tolls' : ''}`);
  button.append(' ');
  add(button, 'span', '', option.name ? option.name.replaceAll('Parkway', 'Pkwy') : 'Other route');
  // The page tells it of the one on show, so it only helps beside that of another one.
  const looked = trip.plan.routes.filter((other) => weatherOn(other)).length > 1 && weatherOn(option);
  if (looked) {
    const { level, worst, alert, leaving, gaps, isUnknown, age } = looked;
    button.append(' ');
    const line = add(button, 'span', 'looked');
    const mark = add(line, 'span', 'mark level');
    mark.dataset.level = level;
    mark.setAttribute('aria-hidden', true);
    const weather = nameWorst(worst, units);
    add(line, 'span', '', [
      level < 1 ? 'No rough weather' : `${RISK[level]}: ${alert ? alert.event : weather.charAt(0).toUpperCase() + weather.slice(1)}`,
      leaving && `leaving ${formatTime(leaving)}`,
      level < 1 && gaps.toLowerCase(),
      isUnknown && 'alerts not checked',
      age >= OLD && nameAge(age),
    ].filter(Boolean).join(', '));
  }
  button.addEventListener('click', () => chosen || takeRoute(option));
  return button;
}

function draw(points, forecasts, light, route, pieces) {
  // The library may not have loaded. The road says it all without the map.
  $('open-map').hidden = !window.L;
  $('map-space').hidden = !window.L;
  if (!window.L) return;
  if (!map) {
    placeMap();
    for (const size of [isWide, isRoomy]) size.addEventListener('change', placeMap);
    map = L.map('map', { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    layer = L.featureGroup().addTo(map);
    markerLayer = L.layerGroup().addTo(map);
    map.on('zoomend', updateMarkers);
    addSizeButton();
    addKey();
    // The box around it gives way to the text above.
    new ResizeObserver(() => refitMap()).observe($('map'));
  }
  map.invalidateSize();
  layer.clearLayers();
  const colors = Object.fromEntries(Object.keys(KEY).map((name) => [name, getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()]));
  const others = trip.plan.routes.filter((other) => other !== route);
  for (const other of others) {
    const line = other.points.map(({ lat, lon }) => [lat, lon]);
    for (const [color, weight] of [['#fff', 7], [colors.other, 4]]) L.polyline(line, { color, weight, interactive: false }).addTo(layer);
    // As wide as a finger.
    L.polyline(line, { opacity: 0, weight: 24 }).addTo(layer).on('click', () => takeRoute(other));
  }
  // Drawn first, so they show as an edge around the line of the route.
  for (const [stretches, color] of [[light.dark, colors.night], [light.glare, colors.glare]]) {
    for (const { from, to } of stretches) {
      const between = points.filter(({ time }) => time > from.time && time < to.time);
      L.polyline([from, ...between, to].map(({ lat, lon }) => [lat, lon]), { color, weight: 14, lineCap: 'butt' }).addTo(layer);
    }
  }
  pieces.forEach(({ from, to, level }) => {
    const between = points.filter(({ time }) => time > from.time && time < to.time);
    L.polyline([from, ...between, to].map(({ lat, lon }) => [lat, lon]), { color: colors[COLORS.get(level)], weight: 6 }).addTo(layer);
  });
  // The button of the small map keeps away from the end of the route that is farthest up.
  const top = points.reduce((a, b) => (b.lat > a.lat ? b : a));
  const [west, east] = [Math.min(...points.map(({ lon }) => lon)), Math.max(...points.map(({ lon }) => lon))];
  $('peek').classList.toggle('is-left', top.lon > (west + east) / 2);
  showKey([...lineKey(pieces, light), ...(others.length ? ['other'] : [])], colors);
  const bounds = layer.getBounds();
  for (const point of forecasts) bounds.extend([point.lat, point.lon]);
  // The same route keeps the view that the viewer chose.
  const isKept = fitted?.route === route && !isRouteFitted();
  fitted = { ...fitted, bounds, route };
  if (!isKept) fitMap();
}

function fitMap() {
  // Without `reset`, the map does nothing in the middle of a zoom.
  const now = { animate: false, reset: true };
  if ($('map').inert) map.fitBounds(fitted.bounds, { paddingTopLeft: [28, 24], paddingBottomRight: [28, 36], ...now });
  // The buttons of the large one lie along the top and the key along the bottom, so
  // the route is fitted between them, with room for its round signs.
  else {
    const around = $('map').getBoundingClientRect();
    const boxes = (side) => [...$('map').querySelectorAll(`.leaflet-${side} > *`)].map((part) => part.getBoundingClientRect());
    const room = MARKER_SIZE / 2 + 8;
    const top = Math.max(...boxes('top').map((box) => box.bottom)) - around.top + room;
    const bottom = around.bottom - Math.min(...boxes('bottom').map((box) => box.top)) + room;
    // A very low map would have nothing left between them.
    const part = Math.min(1, (.8 * around.height) / (top + bottom));
    map.fitBounds(fitted.bounds, { paddingTopLeft: [room, top * part], paddingBottomRight: [room, bottom * part], ...now });
  }
  Object.assign(fitted, { center: map.getCenter(), zoom: map.getZoom() });
}

function isRouteFitted() {
  // A new size moves the middle by up to a pixel.
  return map.getZoom() === fitted.zoom && map.project(map.getCenter()).distanceTo(map.project(fitted.center)) < 2;
}

// A view the viewer chose stays. The whole route is fitted to the new size.
function refitMap(isWhole = isRouteFitted()) {
  map.invalidateSize({ animate: false });
  if (isWhole || $('map').inert) fitMap();
}

// iPhones have no full screen for a part of a page, so the map covers the page. It moves
// into a dialog for that, which keeps the page behind it out of reach.
function addSizeButton() {
  const control = L.control({ position: 'topright' });
  control.onAdd = () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'map-size';
    L.DomEvent.disableClickPropagation(button);
    button.addEventListener('click', () => resizeMap(!$('map').classList.contains('full')));
    return button;
  };
  control.addTo(map);
  // Before the browser closes it, so that the page is never without its map.
  $('large-map').addEventListener('cancel', () => resizeMap(false));
  // It may also close without asking.
  $('large-map').addEventListener('close', () => $('large-map').open || resizeMap(false));
  // What the page behind it says cannot be heard, so the dialog says it too.
  const said = new Map([...document.querySelectorAll('main [role="status"]')].map((status) => [status, status.textContent]));
  const news = new MutationObserver(() => {
    // Drawing the trip again writes the same words again, which is no news.
    const fresh = [...said].filter(([status, text]) => status.textContent !== text).map(([status]) => status);
    for (const status of fresh) said.set(status, status.textContent);
    const texts = fresh.map((status) => status.textContent).filter(Boolean);
    if ($('large-map').open && texts.length) $('map-news').replaceChildren(...texts.map((text) => add(null, 'p', '', text)));
  });
  for (const status of said.keys()) news.observe(status, { childList: true });
  resizeMap(false);
}

function addKey() {
  const control = L.control({ position: 'bottomleft' });
  control.onAdd = () => {
    const list = document.createElement('ul');
    list.id = 'map-key';
    list.setAttribute('aria-label', 'Colors of the route');
    return list;
  };
  control.addTo(map);
}

// Low sun and darkness are edges, so they are drawn around a piece of the line.
function showKey(names, colors) {
  $('map-key').replaceChildren(...names.map((name) => {
    const item = add(null, 'li', '', KEY[name]);
    const isEdge = name === 'glare' || name === 'night';
    item.style.setProperty('--line-color', colors[isEdge ? names[0] : name]);
    item.style.setProperty('--edge-color', isEdge ? colors[name] : 'transparent');
    return item;
  }));
}

function placeMap() {
  const [way, space] = [$('way'), $('map-space')];
  const used = document.activeElement;
  dropRoom();
  // The keyboard goes from left to right.
  if (isRoomy.matches) $('drive').after(way);
  else mapPlace.after(way);
  lockMap();
  // Moving an element takes the focus from what is in it.
  if (!way.contains(used)) return;
  used.focus({ preventScroll: true });
  if (space.contains(used) && document.activeElement !== used) $('peek').focus({ preventScroll: true });
}

// The small map is only a picture that opens the large one, so that a finger that
// scrolls the page does not move it.
function lockMap() {
  $('map').inert = !isWide.matches && !$('map').classList.contains('full');
  // Its label would cover the small map, and could not be closed there.
  if ($('map').inert) map?.closePopup();
}

function openMap({ currentTarget }) {
  mapOpener = currentTarget;
  resizeMap(true);
}

function resizeMap(isFull) {
  $('map-size').textContent = isFull ? 'Close map' : 'Full screen';
  if ($('map').classList.contains('full') === isFull) return;
  const isWhole = isRouteFitted();
  $('map').classList.toggle('full', isFull);
  if (isFull) {
    $('large-map').append($('map'));
    $('large-map').showModal();
  } else {
    $('large-map').close();
    $('map-news').textContent = '';
    $('map-space').prepend($('map'));
  }
  lockMap();
  refitMap(isWhole);
  // A zoom in progress ends only now, and would leave the small map with a part.
  if (!isFull) setTimeout(refitMap, 400);
  // Moving it took the focus from its buttons.
  if (isFull || isWide.matches) $('map-size').focus({ preventScroll: true });
  else (mapOpener ?? $('peek')).focus({ preventScroll: true });
  if (!isFull) mapOpener = null;
  map.scrollWheelZoom[isFull ? 'enable' : 'disable']();
}

function drawMarkers(forecasts, waffles, scenic, units) {
  if (!map) return;
  markerLayer.clearLayers();
  const weather = forecasts.map((point) => {
    const name = `${formatTime(point)}: ${nameWeather(point, units)}`;
    const marker = L.marker([point.lat, point.lon], {
      title: name,
      alt: name,
      zIndexOffset: point.level * 1000,
      icon: L.divIcon({ className: `pin level-${point.level}`, html: weatherIcon(point.icon), iconSize: [MARKER_SIZE, MARKER_SIZE] }),
    }).bindPopup(name);
    return { point, marker };
  });
  const stops = waffles.map((place) => {
    const name = `Waffle House, ${place.city}, ${place.state}`;
    const address = `${place.address}, ${place.city}, ${place.state}`;
    const marker = L.marker([place.lat, place.lon], {
      title: name,
      alt: name,
      icon: L.divIcon({ className: 'pin stop', html: drawIcon('food'), iconSize: [MARKER_SIZE, MARKER_SIZE] }),
    });
    const note = document.createElement('p');
    note.setAttribute('role', 'status');
    marker.bindPopup(() => {
      const text = document.createElement('div');
      const line = document.createElement('p');
      line.textContent = `Waffle House, ${address}${Number.isFinite(place.detour) ? ` (${nameDetour(place)})` : ''}`;
      text.append(line, note);
      return text;
    });
    const copyAddress = async () => {
      note.textContent = '';
      note.textContent = await copy(address) ? 'Address copied' : 'Copying is not allowed here';
    };
    marker.on('click', copyAddress);
    // Enter opens the popup too, without a click.
    marker.on('keypress', ({ originalEvent }) => originalEvent.key === 'Enter' && copyAddress());
    // Weather comes first where there is no room for both, unless this is a chosen stop.
    return { point: { lat: place.lat, lon: place.lon, get level() { return place.chosen ? 3 : -1; } }, marker };
  });
  for (const { place, sun, forecast } of scenic) {
    const marker = L.marker([place.lat, place.lon], {
      title: place.name,
      alt: place.name,
      icon: L.divIcon({ className: 'pin stop', html: drawIcon('view'), iconSize: [MARKER_SIZE, MARKER_SIZE] }),
    }).bindPopup(add(null, 'p', '', [place.name, place.detail, nameDetour(place), sun && nameSun(sun, forecast)].filter(Boolean).join('. ')));
    // These are few, so they show even where fine weather would take the room.
    stops.unshift({ point: { lat: place.lat, lon: place.lon, get level() { return place.chosen ? 3 : 0; } }, marker });
  }
  // The trip's start and end stay first and last, since those are kept longest.
  markers = [weather[0], ...stops, ...weather.slice(1)];
  updateMarkers();
}

function updateMarkers() {
  if (!map || !markers.length || map.getZoom() === undefined) return;
  const zoom = map.getZoom();
  const keep = visibleMarkers(
    markers.map((item) => item.point),
    (point) => map.project([point.lat, point.lon], zoom),
  );
  markers.forEach(({ marker }, i) => {
    const shown = markerLayer.hasLayer(marker);
    if (keep.has(i) && !shown) markerLayer.addLayer(marker);
    else if (!keep.has(i) && shown) markerLayer.removeLayer(marker);
  });
}

// Keeps AM or PM on the line of its hour.
const join = (time) => time.replace(/\s(?=[AP]M)/, '\u00a0');
// A weekday alone could be of the next week, or of the last.
const dayParts = (point) => ({ weekday: 'short', ...(isFarDay(point, Date.now() / 1000) && { month: 'short', day: 'numeric' }) });
const formatTime = ({ arrival, offset, zone }) => join(new Date((arrival + offset) * 1000).toLocaleString(undefined, { ...dayParts({ arrival, offset, zone }), hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }));

// Breaks only after the weekday.
const formatDay = ({ arrival, offset, zone }) => new Date((arrival + offset) * 1000).toLocaleDateString(undefined, { ...dayParts({ arrival, offset, zone }), timeZone: 'UTC' }).replace(/\s(?=\S+$)/, '\u00a0');
const formatClock = ({ arrival, offset }) => join(new Date((arrival + offset) * 1000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }));

const formatHour = ({ arrival, offset }) => new Date((arrival + offset) * 1000).toLocaleTimeString(undefined, { hour: 'numeric', timeZone: 'UTC' });
// For a field that holds the clock time at that place.
const toField = ({ arrival, offset }) => new Date((arrival + offset) * 1000).toISOString().slice(0, 16);

function formatDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
}

// Last, once everything it is written with is there.
drawExample();
showSaved();
if (!openShared()) openLast();
navigator.serviceWorker?.register('sw.js').catch(() => {});
