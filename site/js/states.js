// Finds where a drive crosses from one US state into another, and tells which
// driving rules change there.

import { fillIn, isWithin } from './alerts.js';

const BRIEF = 180; // Seconds in a state that are not worth a word, as along a river.

// Checked in December 2026. Phones: https://www.ghsa.org/state-laws-issues/distracted-driving
// Speeds: https://www.iihs.org/research-areas/speed/speed-limit-laws
// Lights: the states whose law names rain or wipers, by two published lists that
// agree, or by the law itself for Alabama, Florida, Georgia and Virginia.
const NO_PHONE = 'Alabama, Arizona, California, Colorado, Connecticut, Delaware, District of Columbia, Georgia, Hawaii, Idaho, Illinois, Indiana, Iowa, Louisiana, Maine, Maryland, Massachusetts, Michigan, Minnesota, Missouri, Nevada, New Hampshire, New Jersey, New York, Ohio, Oregon, Pennsylvania, Rhode Island, South Carolina, Tennessee, Vermont, Virginia, Washington, West Virginia'.split(', ');
const NO_PHONE_IN = { Arkansas: 'school and work zones', Florida: 'school and work zones', Oklahoma: 'school and work zones', Texas: 'school zones', Wisconsin: 'work zones' };
const LIGHTS = 'Alabama, Arkansas, California, Delaware, Florida, Georgia, Illinois, Kansas, Louisiana, Maine, Maryland, Massachusetts, Missouri, New Jersey, New York, North Carolina, Ohio, Pennsylvania, Rhode Island, South Carolina, Tennessee, Virginia'.split(', ');
// In miles an hour, on rural interstates.
const SPEEDS = {
  60: 'Hawaii',
  65: 'Alaska, Connecticut, Delaware, Kentucky, Massachusetts, New Hampshire, New Jersey, New York, Oregon, Rhode Island, Vermont',
  70: 'Alabama, California, Florida, Georgia, Illinois, Indiana, Iowa, Maryland, Michigan, Minnesota, Mississippi, North Carolina, Ohio, Pennsylvania, South Carolina, Tennessee, Virginia, Washington, West Virginia, Wisconsin',
  75: 'Arizona, Arkansas, Colorado, Idaho, Kansas, Louisiana, Maine, Missouri, Nebraska, New Mexico, Oklahoma, Texas, Utah, Wyoming',
  80: 'Montana, Nevada, North Dakota, South Dakota',
};

export function rulesOf(state) {
  const speed = Object.keys(SPEEDS).find((limit) => SPEEDS[limit].split(', ').includes(state));
  return {
    phone: NO_PHONE.includes(state) ? 'No phone in your hand while driving' : NO_PHONE_IN[state] ? `No phone in your hand in ${NO_PHONE_IN[state]}` : 'Holding a phone is not banned statewide, but texting may be',
    lights: LIGHTS.includes(state) ? 'Headlights on in the rain' : null,
    speed: speed ? Number(speed) : null,
  };
}

// The rules of one state that differ from the other's, as short lines.
export function rulesChanged(from, to, units) {
  const [before, after] = [rulesOf(from), rulesOf(to)];
  return [
    after.phone !== before.phone && after.phone,
    after.lights !== before.lights && after.lights,
    after.speed !== before.speed && after.speed && `Rural interstates: usually up to ${units.speed(after.speed * 1.609)}`,
  ].filter(Boolean);
}

let list;
// The outlines of the states by name. A failed try is not kept.
export function loadStates(fetchFn = fetch) {
  list ??= fetchFn('data/states.json').then((response) => {
    if (!response.ok) throw new Error('The state lines did not load.');
    return response.json();
  }).catch((error) => {
    list = undefined;
    throw error;
  });
  return list;
}

// The places on the line where the drive enters another state.
export function stateLines(points, states) {
  const areas = Object.entries(states).flatMap(([name, rings]) => rings.map((ring) => {
    const [lons, lats] = [0, 1].map((i) => ring.map((corner) => corner[i]));
    return { name, ring, west: Math.min(...lons), east: Math.max(...lons), south: Math.min(...lats), north: Math.max(...lats) };
  }));
  const has = (area, { lat, lon }) => lon >= area.west && lon <= area.east && lat >= area.south && lat <= area.north && isWithin({ lat, lon }, area.ring);
  let runs = [];
  let area;
  for (const point of fillIn(points)) {
    if (!area || !has(area, point)) area = areas.find((other) => has(other, point));
    if (!area) continue;
    if (runs.at(-1)?.name === area.name) runs.at(-1).to = point;
    else runs.push({ name: area.name, at: point, to: point });
  }
  // The state where the trip ends counts, however close the line is.
  runs = runs.filter(({ at, to }, i) => i === runs.length - 1 || to.time - at.time >= BRIEF);
  return runs.slice(1).flatMap(({ name, at }, i) => (name === runs[i].name ? [] : [{ ...at, from: runs[i].name, to: name }]));
}
