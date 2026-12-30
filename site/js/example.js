// A made-up drive that shows what the page does before there is a real one.

import { roadRows } from './road.js';

const START = Date.UTC(2027, 0, 11, 12, 10) / 1000;
const MILE = 1609;
const SECONDS_PER_MILE = 53.3;
const OFFSET = -6 * 3600; // Of local time.

// On a straight line from Kansas City, Missouri, towards Memphis, Tennessee.
const at = (miles) => ({
  time: miles * SECONDS_PER_MILE,
  arrival: START + miles * SECONDS_PER_MILE,
  distance: miles * MILE,
  lat: 39.1 - miles * 0.0107,
  lon: -94.58 + miles * 0.0122,
  offset: OFFSET,
});

const forecasts = [
  { ...at(0), code: 0, icon: '🌙', label: 'Clear', temperature: 1, level: 0, note: 'You leave' },
  { ...at(40), code: 51, icon: '🌦️', label: 'Drizzle', temperature: 1, level: 1, note: 'Take care' },
  { ...at(66), code: 66, icon: '🧊', label: 'Freezing rain', temperature: -1, level: 2, note: 'Hazardous. Leaving later would miss it' },
  { ...at(108), code: 2, icon: '⛅', label: 'Partly cloudy', temperature: 3, level: 0, note: 'The road is dry again' },
  { ...at(287), code: 0, icon: '☀️', label: 'Clear', temperature: 6, level: 0, note: 'You arrive' },
];

export const example = {
  forecasts,
  rows: roadRows({
    forecasts,
    light: { startsLight: false, dark: [], glare: [{ from: at(126), to: at(190) }], turns: [{ name: 'Sunrise', at: at(91) }] },
    alerts: [],
    waffles: [{ ...at(176), detour: 540 }],
  }),
};
