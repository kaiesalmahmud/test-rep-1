// Turns a short Google Maps link into the full one, with the helper in `worker/`.

import { LinkError } from './link.js';

// The link may be right.
export class LookupError extends LinkError {}

// Where `worker/` is published. If empty, short links get instructions instead.
export const HELPER = 'https://route-weather-links.kaies-rmedu03.workers.dev/';

const FAILED = 'Try the short link again. If that does not help, open it in a browser, wait for the map, then copy the full address from the address bar. It could not be looked up just now.';

// Text without a short link comes back unchanged and is sent nowhere.
export async function expandShortLink(text, helper = HELPER, fetchFn = fetch) {
  const short = findShortLink(text);
  if (!short || !helper) return text;
  try {
    // A plain text body needs no extra permission request from the browser.
    const response = await fetchFn(helper, { method: 'POST', body: short, signal: AbortSignal.timeout(10000) });
    const full = response.ok ? await response.text() : '';
    // A sign-in page on public Wi-Fi can answer in the helper's place.
    if (/^https:\/\/\S+$/.test(full) && !findShortLink(full)) return full;
  } catch {
    // Explained below, like any other failure.
  }
  throw new LookupError(FAILED);
}

function findShortLink(text) {
  // The same link that parseDirectionsLink would read.
  const link = text.match(/https?:\/\/\S+/)?.[0] ?? `https://${text.trim()}`;
  if (!URL.canParse(link)) return null;
  const { hostname, pathname } = new URL(link);
  return hostname === 'maps.app.goo.gl' && /^\/[\w-]+$/.test(pathname) ? `https://${hostname}${pathname}` : null;
}
