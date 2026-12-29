// Line icons, drawn here so that they look the same on every phone and computer.

const CLOUD = '<path d="M7 16.5a4 4 0 0 1 .4-8 5 5 0 0 1 9.5 1.2 3.4 3.4 0 0 1-.4 6.8z"/>';
const RAIN_CLOUD = '<path d="M7 13.5a4 4 0 0 1 .4-8 5 5 0 0 1 9.5 1.2 3.4 3.4 0 0 1-.4 6.8z"/>';
const SHAPES = {
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  moon: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>',
  partly: '<path d="M9 3v1.5M3.5 9H5M5 5l1 1M13 5l-1 1M6.6 11.5a3.2 3.2 0 1 1 5.6-2.8"/><path d="M9.5 19.5a3.2 3.2 0 0 1 .3-6.4 4.2 4.2 0 0 1 8 1 2.8 2.8 0 0 1-.3 5.4z"/>',
  cloud: CLOUD,
  fog: '<path d="M4 7h12M8 11h12M4 15h13M9 19h9"/>',
  drizzle: `${RAIN_CLOUD}<path d="M9 17v2M14 17v2"/>`,
  rain: `${RAIN_CLOUD}<path d="m8 17-1.5 4M12.5 17 11 21M17 17l-1.5 4"/>`,
  ice: `${RAIN_CLOUD}<path d="m8 16.5-1 2.5M12 16.5 11 19M16 16.5l-1 2.5M5 22h14"/>`,
  snow: `${RAIN_CLOUD}<path d="M8 17v.1M12 17v.1M16 17v.1M10 20.5v.1M14 20.5v.1" stroke-width="2.6"/>`,
  storm: `${RAIN_CLOUD}<path d="m12.5 14.5-2.5 4h4l-2.5 4"/>`,
  unknown: '<path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 18v.1"/>',
  view: '<path d="M2.5 19 9 7.5l4 7 2.5-4L21.5 19z"/><circle cx="17.5" cy="5.5" r="1.8"/>',
  food: '<path d="M7 3v18M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M16.5 21v-7M16.5 14c-2 0-2.5-2-2.5-5s1-6 2.5-6z"/>',
};
const WEATHER = { '☀️': 'sun', '🌤️': 'partly', '⛅': 'partly', '🌙': 'moon', '☁️': 'cloud', '🌫️': 'fog', '🌦️': 'drizzle', '🌧️': 'rain', '🧊': 'ice', '🌨️': 'snow', '❄️': 'snow', '⛈️': 'storm' };

export function drawIcon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${SHAPES[name]}</svg>`;
}

// `icon` is the character that the forecast describes its weather with.
export function weatherIcon(icon) {
  return drawIcon(WEATHER[icon] ?? 'unknown');
}
