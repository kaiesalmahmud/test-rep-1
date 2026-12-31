import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDirectionsLink, LinkError, MissingStartError } from '../site/js/link.js';

const copied = 'https://www.google.com/maps/dir/Austin,+Texas/Waco,+Texas/Dallas,+Texas/@31.5154454,-98.588818,8z/data=!3m1!4b1!4m20!4m19!1m5!1m1!1s0x8644b599a0cc032f:0x5d9b464bd469d57a!2m2!1d-97.7430608!2d30.267153!1m5!1m1!1s0x864f82f1230151d3:0xfbd74b03d6d1aa10!2m2!1d-97.1289922!2d31.5575916!1m5!1m1!1s0x864c19f77b45974b:0xb9ec9ba4f647678f!2m2!1d-96.7969879!2d32.7766642!3e0?entry=ttu';

test('reads every stop and its position from a copied address', () => {
  assert.deepEqual(parseDirectionsLink(copied), {
    mode: 'driving',
    avoid: [],
    stops: [
      { name: 'Austin, Texas', lat: 30.267153, lon: -97.7430608 },
      { name: 'Waco, Texas', lat: 31.5575916, lon: -97.1289922 },
      { name: 'Dallas, Texas', lat: 32.7766642, lon: -96.7969879 },
    ],
  });
});

test('keeps positions with the right stop when one was typed as coordinates', () => {
  const link = 'https://www.google.com/maps/dir/30.5,-97.5/Dallas/@31,-97,8z/data=!4m8!4m7!1m0!1m5!1m1!1s0x1:0x2!2m2!1d-96.79!2d32.77';
  assert.deepEqual(parseDirectionsLink(link).stops, [
    { name: '30.5,-97.5', lat: 30.5, lon: -97.5 },
    { name: 'Dallas', lat: 32.77, lon: -96.79 },
  ]);
});

test('reads names alone when the link carries no positions', () => {
  assert.deepEqual(parseDirectionsLink('google.com/maps/dir/S%C3%A3o+Paulo/Rio/').stops, [{ name: 'São Paulo' }, { name: 'Rio' }]);
});

test('reads the documented api=1 form with waypoints', () => {
  const link = parseDirectionsLink('https://www.google.com/maps/dir/?api=1&origin=Austin,TX&destination=Dallas,TX&waypoints=Waco,TX%7CHillsboro,TX&travelmode=walking');
  assert.deepEqual(link.stops.map((stop) => stop.name), ['Austin,TX', 'Waco,TX', 'Hillsboro,TX', 'Dallas,TX']);
  assert.equal(link.mode, 'walking');
});

test('refuses a link with more places than anyone would drive to', () => {
  const towns = (count) => Array.from({ length: count }, (_, i) => `Town${i}`);
  const waypoints = (count) => towns(count).join('%7C');
  assert.equal(parseDirectionsLink(`https://www.google.com/maps/dir/${towns(20).join('/')}`).stops.length, 20);
  const tooLong = [
    `https://www.google.com/maps/dir/${towns(21).join('/')}`,
    `https://www.google.com/maps/dir/?api=1&origin=A&destination=B&waypoints=${waypoints(19)}`,
    `https://maps.google.com/maps?saddr=A&daddr=${towns(20).join('+to:')}`,
    // Said before asking for the viewer's position.
    `https://www.google.com/maps/dir/?api=1&destination=B&waypoints=${waypoints(19)}`,
  ];
  for (const link of tooLong) {
    assert.throws(() => parseDirectionsLink(link), (error) => error instanceof LinkError && !(error instanceof MissingStartError) && /^Plan the trip in shorter parts\..*21 places.*at most 20/.test(error.message), link);
  }
});

test('finds the link inside shared text, on other Google domains', () => {
  assert.equal(parseDirectionsLink('My trip https://www.google.co.uk/maps/dir/Leeds/York/').stops.length, 2);
});

test('explains links it cannot use', () => {
  const cases = [
    // Only when the helper did not take it, such as with something after it.
    ['https://maps.app.goo.gl/abc123', /^Open the link in a browser, wait for the map, then copy the full address.* This short link could not be read here\.$/],
    ['https://maps.app.goo.gl/abc123/', /^Open the link in a browser/],
    ['https://goo.gl/maps/abc', /Short links of another kind do not\.$/],
    ['https://www.google.com/maps/place/', /not a Google Maps directions link/],
    ['https://www.google.com/maps/place/@31.5,-97.2,12z', /not a Google Maps directions link/],
    ['https://www.google.com/maps/place/data=!3m1!4b1', /not a Google Maps directions link/],
    ['https://maps.google.com/?q=', /not a Google Maps directions link/],
    ['https://www.google.com/search?q=Austin', /not a Google Maps directions link/],
    ['https://maps.google.com.evil.example/?q=Austin', /not a Google Maps directions link/],
    ['https://www.google.com/search?daddr=Waco', /not a Google Maps directions link/],
    ['https://maps.google.com/url?saddr=Austin&daddr=Waco', /not a Google Maps directions link/],
    ['https://maps.google.com.evil.example/?saddr=Austin&daddr=Waco', /not a Google Maps directions link/],
    ['https://maps.google.com/?saddr=Austin&daddr=', /no fixed start or destination/],
    ['https://maps.google.com/?saddr=Austin&daddr=Current+Location', /no fixed start or destination/],
    ['https://google.com.evil.example/maps/dir/A/B', /not a Google Maps directions link/],
    ['https://www.google.com/maps/dir/Austin//@32,-96,8z', /no fixed start or destination/],
    ['https://www.google.com/maps/dir///@32,-96,8z', /no fixed start or destination/],
    ['https://www.google.com/maps/dir//My+Location/', /no fixed start or destination/],
    ['https://www.google.com/maps/dir/My+Location/Your+Location/', /no fixed start or destination/],
    ['https://www.google.com/maps/dir/Austin/Your+Location/', /no fixed start or destination/],
    ['https://www.google.com/maps/dir/?api=1&origin=&destination=Current+Location', /no fixed start or destination/],
    ['https://www.google.com/maps/dir//Waco//@32,-96,8z', /no fixed start or destination/],
    ['https://www.google.com/maps/dir/?api=1&origin=Austin&destination=', /no fixed start or destination/],
    ['hello there', /not a link/],
    // What to do comes first, and the link that the app of Google Maps gives is fine.
    ...['hello there', 'https://goo.gl/maps/abc', 'https://www.google.com/search?q=Austin'].map((link) => [link, /^In Google Maps, open Directions, then tap Share, then Copy link\. .*maps\.app\.goo\.gl works\./]),
    ['https://www.google.com/maps/dir/Austin/Your+Location/', /^In Google Maps, open Directions and type a start and a destination.*then Copy link\. .*maps\.app\.goo\.gl works\./],
  ];
  for (const [link, message] of cases) {
    assert.throws(() => parseDirectionsLink(link), (error) => error instanceof LinkError && !(error instanceof MissingStartError) && message.test(error.message), link);
  }
});

const fromHere = 'https://www.google.com/maps/dir//Dallas,+Texas/@33.9542016,-83.3683456,13z/data=!4m8!4m7!1m0!1m5!1m1!1s0x864c19f77b45974b:0xb9ec9ba4f647678f!2m2!1d-96.7969879!2d32.7766642?entry=ttu';

test('says when only the start is missing', () => {
  const links = [
    fromHere,
    'https://www.google.com/maps/dir//Dallas/',
    'https://www.google.com/maps/dir/My+Location/Waco/Dallas/',
    'https://www.google.com/maps/dir/?api=1&destination=Dallas',
    'https://maps.google.com/?daddr=Dallas',
    'https://maps.google.com/?saddr=Current+Location&daddr=Dallas',
  ];
  for (const link of links) {
    assert.throws(() => parseDirectionsLink(link), (error) => error instanceof MissingStartError && /Your location/.test(error.message), link);
  }
});

test('starts from the given position only when the link has no start', () => {
  const position = { lat: 33.95, lon: -83.37 };
  assert.deepEqual(parseDirectionsLink(fromHere, position).stops, [
    { name: 'Your location', lat: 33.95, lon: -83.37 },
    { name: 'Dallas, Texas', lat: 32.7766642, lon: -96.7969879 },
  ]);
  assert.deepEqual(parseDirectionsLink(copied, position), parseDirectionsLink(copied));

  const planned = 'https://www.google.com/maps/dir/My+Location/Dallas/@31,-97,8z/data=!4m13!4m12!1m5!1m1!1s0x1:0x2!2m2!1d-97.74!2d30.26!1m5!1m1!1s0x3:0x4!2m2!1d-96.79!2d32.77';
  const own = { name: 'Your location', lat: 30.26, lon: -97.74 };
  assert.deepEqual(parseDirectionsLink(planned).stops[0], own);
  assert.deepEqual(parseDirectionsLink(planned, position).stops[0], own);
});

// Positions as the iPhone app writes them: marked little-endian millionths of a
// degree, then the place's id.
function geocode(lat, lon) {
  const bytes = Buffer.alloc(28, 0xfb);
  bytes[0] = 0x15;
  bytes.writeInt32LE(Math.round(lat * 1e6), 1);
  bytes[5] = 0x1d;
  bytes.writeInt32LE(Math.round(lon * 1e6), 6);
  return encodeURIComponent(bytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_'));
}

test('reads a link shared from the iPhone app, with its positions', () => {
  const link = `https://maps.google.com/?geocode=${geocode(30.267153, -97.743061)};${geocode(31.557592, -97.128992)}&daddr=Waco,+TX&saddr=Austin,+TX&dirflg=dt&g_st=ic`;
  const trip = {
    mode: 'driving',
    avoid: ['tolls'],
    stops: [{ name: 'Austin, TX', lat: 30.267153, lon: -97.743061 }, { name: 'Waco, TX', lat: 31.557592, lon: -97.128992 }],
  };
  assert.deepEqual(parseDirectionsLink(link), trip);
  assert.deepEqual(parseDirectionsLink(link.replace('maps.google.com/', 'www.google.com/maps')), trip);
});

test('reads stops on the way and the way of travelling from the older form', () => {
  const link = parseDirectionsLink(`https://maps.google.com/maps?saddr=Austin&daddr=Waco+to:Dallas&dirflg=b&geocode=;${geocode(31.5, -97.1)};`);
  assert.deepEqual(link, { mode: 'bicycling', avoid: [], stops: [{ name: 'Austin' }, { name: 'Waco', lat: 31.5, lon: -97.1 }, { name: 'Dallas' }] });
});

test('ignores positions it cannot read or match to a stop', () => {
  const names = [{ name: 'Austin' }, { name: 'Waco' }];
  for (const codes of ['nonsense;%25%25', geocode(31.5, -97.1), `${geocode(95, 0)};AAAA`]) {
    assert.deepEqual(parseDirectionsLink(`https://maps.google.com/?saddr=Austin&daddr=Waco&geocode=${codes}`).stops, names, codes);
  }
});

test('reads what the driver wants to avoid from every form of link', () => {
  const places = '!1m5!1m1!1s0x1:0x2!2m2!1d-97.74!2d30.26!1m5!1m1!1s0x3:0x4!2m2!1d-96.79!2d32.77';
  const cases = [
    [`https://www.google.com/maps/dir/Austin/Dallas/@31,-98,8z/data=!4m16!4m15${places}!2m1!2b1!3e0`, ['tolls']],
    [`https://www.google.com/maps/dir/Austin/Dallas/@31,-98,8z/data=!4m16!4m15${places}!2m1!1b1!3e0`, ['highways']],
    [`https://www.google.com/maps/dir/Austin/Dallas/@31,-98,8z/data=!4m17!4m16${places}!2m2!1b1!2b1!3e0`, ['highways', 'tolls']],
    ['https://maps.google.com/?saddr=Austin&daddr=Dallas&dirflg=dht', ['highways', 'tolls']],
    ['https://maps.google.com/?saddr=Austin&daddr=Dallas&dirflg=d', []],
    ['https://maps.google.com/?saddr=Austin&daddr=Dallas&dirflg=t', ['tolls']],
    ['https://maps.google.com/?saddr=Austin&daddr=Dallas&dirflg=ht', ['highways', 'tolls']],
    ['https://www.google.com/maps/dir/?api=1&origin=Austin&destination=Dallas&avoid=tolls,ferries', ['tolls']],
    ['https://www.google.com/maps/dir/Austin/Dallas/', []],
  ];
  for (const [link, avoid] of cases) assert.deepEqual(parseDirectionsLink(link).avoid, avoid, link);
});

test('takes a link to one place as the destination', () => {
  const links = [
    // From the phone app, which leaves out the slash.
    ['https://maps.google.com?q=Waco,+TX+76701&ftid=0x1:0x2&entry=gps&g_st=ic', { name: 'Waco, TX 76701' }],
    ['https://www.google.com/maps/place/Waco,+Texas/@31.5,-97.2,12z/data=!3m1!4b1!4m6!3m5!1s0x1:0x2!8m2!3d31.549333!4d-97.1466695!16zL20', { name: 'Waco, Texas', lat: 31.549333, lon: -97.1466695 }],
    ['https://www.google.com/maps/search/?api=1&query=31.5,-97.1', { name: '31.5,-97.1', lat: 31.5, lon: -97.1 }],
  ];
  for (const [link, place] of links) {
    assert.throws(() => parseDirectionsLink(link), (error) => error instanceof MissingStartError && error.message.includes(`one place, ${place.name}.`) && /open Directions in Google Maps/.test(error.message));
    const { stops, mode, avoid } = parseDirectionsLink(link, { lat: 30, lon: -98 });
    assert.deepEqual([stops, mode, avoid], [[{ name: 'Your location', lat: 30, lon: -98 }, place], 'driving', []]);
  }
});
