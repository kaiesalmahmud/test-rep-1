import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDirectionsLink, LinkError, MissingStartError } from '../site/js/link.js';

const copied = 'https://www.google.com/maps/dir/Austin,+Texas/Waco,+Texas/Dallas,+Texas/@31.5154454,-98.588818,8z/data=!3m1!4b1!4m20!4m19!1m5!1m1!1s0x8644b599a0cc032f:0x5d9b464bd469d57a!2m2!1d-97.7430608!2d30.267153!1m5!1m1!1s0x864f82f1230151d3:0xfbd74b03d6d1aa10!2m2!1d-97.1289922!2d31.5575916!1m5!1m1!1s0x864c19f77b45974b:0xb9ec9ba4f647678f!2m2!1d-96.7969879!2d32.7766642!3e0?entry=ttu';

test('reads every stop and its position from a copied address', () => {
  assert.deepEqual(parseDirectionsLink(copied), {
    mode: 'driving',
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

test('finds the link inside shared text, on other Google domains', () => {
  assert.equal(parseDirectionsLink('My trip https://www.google.co.uk/maps/dir/Leeds/York/').stops.length, 2);
});

test('explains links it cannot use', () => {
  const cases = [
    ['https://maps.app.goo.gl/abc123', /Short links/],
    ['https://www.google.com/maps/place/Austin', /not a Google Maps directions link/],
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
