// Turns a short Google Maps link into the full one, with the helper in `worker/`.

import { LinkError } from './link.js';

// Where `worker/` is published. While empty, short links get instructions instead.
export const HELPER = '';

const HOW_TO_COPY = 'Open it in a browser, wait for the map, then copy the full address from the address bar.';

// Text without a short link comes back unchanged and is sent nowhere.
export async function expandShortLink(text, helper = HELPER, fetchFn = fetch) {
  const short = text.match(/(?:https?:\/\/)?(maps\.app\.goo\.gl\/[\w-]+)/i)?.[1];
  if (!short || !helper) return text;
  let response;
  try {
    // A plain text body needs no extra permission request from the browser.
    response = await fetchFn(helper, { method: 'POST', body: short.replace(/^[^/]+/, 'https://maps.app.goo.gl') });
  } catch {
    throw new LinkError(`The short link could not be looked up. Check your connection, or do this: ${HOW_TO_COPY}`);
  }
  if (!response.ok) throw new LinkError(`The short link could not be looked up. ${HOW_TO_COPY}`);
  return response.text();
}
