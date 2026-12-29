// Cloudflare Worker that says where a short Google Maps link leads. Google does
// not let a web page find out by itself. It keeps and logs nothing.

const MAX_LENGTH = 200;

export default {
  async fetch(request, env) {
    const allowed = env.ALLOWED_ORIGINS.split(' ');
    const origin = allowed.find((one) => one === request.headers.get('Origin'));
    const reply = (status, text) => answer(origin ?? allowed[0], status, text);
    if (!origin) return reply(403, 'Not allowed');
    if (request.method !== 'POST') return reply(405, 'Use POST');

    // Only the code is used, so no other address can ever be fetched.
    const text = await readStart(request.body);
    const code = text.length <= MAX_LENGTH && text.match(/^https:\/\/maps\.app\.goo\.gl\/([\w-]+)(?:\?\S*)?$/)?.[1];
    if (!code) return reply(400, 'Not a short Google Maps link');

    let target;
    try {
      const response = await fetch(`https://maps.app.goo.gl/${code}`, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
      if (response.status === 429 || response.status >= 500) return reply(502, 'Google is not answering');
      target = response.headers.get('Location');
    } catch {
      return reply(502, 'Google is not answering');
    }
    return isGoogleMaps(target) ? reply(200, target) : reply(404, 'The link does not lead to Google Maps');
  },
};

// Reads no further than needed to see that a body is too long.
async function readStart(body) {
  const decoder = new TextDecoder();
  let text = '';
  for await (const chunk of body ?? []) {
    text += decoder.decode(chunk, { stream: true });
    if (text.length > MAX_LENGTH) break;
  }
  return text;
}

function isGoogleMaps(address) {
  if (!address || !URL.canParse(address)) return false;
  const { protocol, hostname, pathname } = new URL(address);
  return protocol === 'https:' && /^((www|maps)\.)?google(\.[a-z]{2,3}){1,2}$/.test(hostname)
    && (/^\/maps(\/|$)/.test(pathname) || (hostname.startsWith('maps.') && pathname === '/'));
}

function answer(origin, status, text) {
  return new Response(text, {
    status,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
