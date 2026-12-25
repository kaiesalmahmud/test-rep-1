import { parseDirectionsLink, MissingStartError } from './link.js';
import { expandShortLink } from './short-link.js';
import { locateStops, getRoutes, samplePoints } from './route.js';
import { getForecasts, FORECAST_DAYS } from './weather.js';
import { nameTowns } from './towns.js';
import { visibleMarkers, MARKER_SIZE } from './markers.js';

const $ = (id) => document.getElementById(id);
const RISK = ['Fine', 'Take care', 'Hazardous'];
const metric = { temperature: (c) => `${Math.round(c)}°C`, speed: (k) => `${Math.round(k)} km/h`, distance: (m) => `${Math.round(m / 1000)} km` };
const imperial = { temperature: (c) => `${Math.round(c * 1.8 + 32)}°F`, speed: (k) => `${Math.round(k / 1.609)} mph`, distance: (m) => `${Math.round(m / 1609)} mi` };

let map;
let layer;
let markerLayer;
let markers = [];
let trip;
let request = 0;

$('units').value = navigator.language === 'en-US' ? 'imperial' : 'metric';
$('units').addEventListener('change', () => trip && show(trip));
$('trip').addEventListener('submit', (event) => {
  event.preventDefault();
  check();
});
$('leave-later').addEventListener('click', () => {
  const later = toInput(new Date(trip.better.departure * 1000));
  // The suggestion has a forecast, so the form must accept it too.
  if (later > $('departure').max) $('departure').max = later;
  $('departure').value = later;
  check(trip);
});

$('use-position').addEventListener('click', usePosition);

// The departure field holds the viewer's own clock time.
const toInput = (date) => new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function setUpDeparture() {
  $('departure').value = toInput(new Date());
  $('departure').max = toInput(new Date(Date.now() + FORECAST_DAYS * 86400000));
}
setUpDeparture();

// Checks the link in the form, or a route that was already found. `position` is
// the viewer's own, for a link that starts from “Your location”.
async function check(found, position) {
  const id = ++request;
  const say = (text, isError = false) => {
    if (id !== request) return;
    $('status').textContent = text;
    $('status').classList.toggle('error', isError);
  };
  $('result').hidden = true;
  $('use-position').hidden = true;
  trip = null;
  try {
    // Whole minutes, like the field, so a suggested time is checked unchanged.
    const anHourAgo = Math.floor(Date.now() / 60000) * 60 - 3600;
    const departure = Math.max(new Date($('departure').value) / 1000, anHourAgo);
    const { stops, routes, route, mode } = found ?? await findRoutes(say, position);
    say('Getting the forecast…');
    const { forecasts, better, hoursCompared } = await getForecasts(samplePoints(route.points, route.duration), departure);
    if (id !== request) return;
    say(explainRoute(mode, route));
    trip = { stops, routes, route, mode, forecasts, better, hoursCompared };
    show(trip);
    addTowns(trip, () => id === request);
  } catch (error) {
    if (error instanceof MissingStartError) {
      say(error.message);
      $('use-position').hidden = false;
      return;
    }
    say(error instanceof TypeError ? 'Could not reach the map or weather service. Check your connection and try again.' : error.message, true);
  }
}

// The browser asks for permission here, so only a click may lead to it.
function usePosition() {
  const id = ++request;
  $('use-position').hidden = true;
  $('status').textContent = 'Finding your position…';
  const explain = () => {
    $('status').textContent = 'Your position is not available. In Google Maps, type a place instead of “Your location” as the start, then copy the link again.';
    $('status').classList.add('error');
  };
  // Browsers leave this out on pages without a secure connection.
  if (!navigator.geolocation) {
    explain();
    return;
  }
  // A newer check wins over a slow or late answer.
  const unlessReplaced = (action) => (answer) => id === request && action(answer);
  navigator.geolocation.getCurrentPosition(
    unlessReplaced(({ coords }) => check(null, { lat: coords.latitude, lon: coords.longitude })),
    unlessReplaced(explain),
    { timeout: 15000, maximumAge: 300000 },
  );
}

async function findRoutes(say, position) {
  say('Finding the route…');
  const { stops: named, mode, avoid } = parseDirectionsLink(await expandShortLink($('link').value), position);
  const stops = await locateStops(named);
  const routes = await getRoutes(stops, avoid);
  return { stops, routes, route: routes[0], mode };
}

// Says where the route differs from what the link asks for.
function explainRoute(mode, { unavoided }) {
  const notes = [];
  if (mode !== 'driving') notes.push(`The link is for ${mode}, but only driving is supported, so this shows the drive.`);
  if (unavoided.length > 0) notes.push(`Your link avoids ${unavoided.join(' and ')}, but this route may still use them.`);
  return notes.join(' ');
}

// Fills in town names as they arrive, first for the point the summary is about.
function addTowns({ forecasts }, isShown) {
  const worst = worstOf(forecasts);
  const order = [worst, ...forecasts.filter((point) => point !== worst)];
  nameTowns(order, (point, town) => {
    point.town = town;
    const units = chosenUnits();
    $('timeline').children[forecasts.indexOf(point)].querySelector('.distance').textContent = place(point, units);
    if (point === worst) showVerdict(worst, units);
  }, isShown);
}

function showVerdict(worst, units) {
  $('verdict').textContent = worst.level === 0
    ? 'No rough weather expected along the way.'
    : `${RISK[worst.level]}: ${nameRisk(worst, units)} around ${formatTime(worst)}, ${units.distance(worst.distance)} in${nearTown(worst)}.`;
  $('verdict').dataset.level = worst.level;
}

function place(point, units) {
  return units.distance(point.distance) + nearTown(point);
}

function nearTown({ town }) {
  return town ? `, near ${town}` : '';
}

function chosenUnits() {
  return $('units').value === 'imperial' ? imperial : metric;
}

function show({ stops, routes, route, forecasts, better, hoursCompared }) {
  const units = chosenUnits();
  $('result').hidden = false;
  $('places').textContent = stops.map((stop) => stop.name).join(' → ');
  $('totals').textContent = `${units.distance(route.distance)}, about ${formatDuration(route.duration)} of driving${route.tolls ? ', with tolls' : ''}`;
  $('routes').hidden = routes.length < 2;
  $('route-list').replaceChildren(...routes.map((option) => routeButton(option, option === route, units)));
  const worst = worstOf(forecasts);
  showVerdict(worst, units);
  $('advice').textContent = advise(worst, better, hoursCompared, units);
  $('leave-later').hidden = !better;
  if (better) $('leave-later').textContent = `Leave ${formatTime(better.forecasts[0])} instead`;
  $('timeline').replaceChildren(...forecasts.map((point) => row(point, units)));
  draw(route.points, forecasts, units);
}

function routeButton(option, chosen, units) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', chosen);
  const name = document.createElement('strong');
  name.textContent = option.name ? `Via ${option.name}` : 'Other route';
  button.append(name, ` ${units.distance(option.distance)}, ${formatDuration(option.duration)}${option.tolls ? ', tolls' : ''}`);
  button.addEventListener('click', () => chosen || check({ ...trip, route: option }));
  return button;
}

function worstOf(forecasts) {
  return forecasts.reduce((a, b) => (b.level > a.level ? b : a));
}

function nameRisk({ label, gusts }, units) {
  return label.toLowerCase() + (gusts >= 60 ? `, gusts to ${units.speed(gusts)}` : '');
}

function advise(worst, better, hoursCompared, units) {
  if (better) {
    const then = worstOf(better.forecasts);
    return `Leaving ${better.hours} h later looks better, with ${then.level ? `${nameRisk(then, units)} at worst` : 'no rough weather'}.`;
  }
  if (worst.level === 0) return 'This is a good time to leave.';
  if (hoursCompared === 0) return 'There is no forecast yet for leaving later.';
  return `Waiting up to ${hoursCompared} h would not improve the weather.`;
}

function row(point, units) {
  const item = document.createElement('li');
  item.dataset.level = point.level;
  const add = (className, text) => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    item.append(span);
  };
  add('time', formatTime(point));
  add('distance', place(point, units));
  add('icon', point.icon);
  item.lastChild.setAttribute('aria-hidden', 'true');
  add('label', point.level ? `${point.label} · ${RISK[point.level]}` : point.label);
  add('temperature', units.temperature(point.temperature));
  add('detail', `${point.rainChance ?? 0}% rain or snow · wind ${units.speed(point.wind)}, gusts ${units.speed(point.gusts)}`);
  return item;
}

function draw(points, forecasts, units) {
  if (!map) {
    map = L.map('map', { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    layer = L.featureGroup().addTo(map);
    markerLayer = L.layerGroup().addTo(map);
    map.on('zoomend', updateMarkers);
  }
  map.invalidateSize();
  layer.clearLayers();
  markerLayer.clearLayers();
  const colors = ['--fine', '--care', '--hazard'].map((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim());
  for (let i = 0; i < forecasts.length - 1; i++) {
    const [from, to] = [forecasts[i], forecasts[i + 1]];
    const line = points.filter((point) => point.time >= from.time && point.time <= to.time).map((point) => [point.lat, point.lon]);
    L.polyline(line, { color: colors[Math.max(from.level, to.level)], weight: 6 }).addTo(layer);
  }
  markers = forecasts.map((point) => {
    const name = `${formatTime(point)}: ${point.label}, ${units.temperature(point.temperature)}`;
    const marker = L.marker([point.lat, point.lon], {
      title: name,
      alt: name,
      zIndexOffset: point.level * 1000,
      icon: L.divIcon({ className: 'pin', html: point.icon, iconSize: [MARKER_SIZE, MARKER_SIZE] }),
    }).bindPopup(name);
    return { point, marker };
  });
  const bounds = layer.getBounds();
  for (const point of forecasts) bounds.extend([point.lat, point.lon]);
  map.fitBounds(bounds, { padding: [24, 24] });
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

function formatTime({ arrival, offset }) {
  return new Date((arrival + offset) * 1000).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
}

function formatDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
