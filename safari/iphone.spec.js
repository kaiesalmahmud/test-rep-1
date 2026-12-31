import { test as base, expect } from '@playwright/test';
import { standIn, forecast, drive, encodeLine, NOW, SHORT_LINK, FULL_LINK, WAFFLE_HOUSE } from './services.js';

// Each test starts on the app's first page, and fails if a script does.
const test = base.extend({
  // The first picture that a new browser draws can take 15 seconds on GitHub's computers. It
  // is drawn here, and not in the time of whichever test happens to come first.
  drawnOnce: [async ({ browser }, use, { project }) => {
    const context = await browser.newContext(project.use);
    await standIn(context);
    const page = await context.newPage();
    await page.goto('./');
    await page.reload();
    await page.getByRole('tab', { name: 'Google Maps link' }).tap();
    await context.close();
    await use();
  }, { scope: 'worker', auto: true, timeout: 60000 }],
  // The copy of the app for use without a connection has its own test.
  serviceWorkers: 'block',
  page: async ({ page, context }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await standIn(context);
    await page.clock.setFixedTime(NOW);
    await page.goto('./');
    await use(page);
    expect(errors, 'errors in the scripts').toEqual([]);
  },
});

// The link of the route on show makes room for another one first.
async function typeLink(page, link) {
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  const remove = page.getByRole('button', { name: 'Remove this route' });
  if (await remove.isVisible()) await remove.tap();
  await page.getByLabel('Link to your route').fill(link);
}

// Puts a link where the browser keeps what was copied, and pastes it.
async function pasteRoute(page, link) {
  await page.evaluate((text) => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => text } });
  }, link);
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await page.getByRole('button', { name: 'Paste', exact: true }).tap();
}

// Types the start of a name and takes the suggestion.
async function openTowns(page) {
  await page.getByRole('tab', { name: 'Select towns' }).tap();
}

async function pickTown(page, field, text, name) {
  await openTowns(page);
  await page.getByRole('combobox', { name: field }).fill(text);
  await page.getByRole('option', { name }).tap();
}

async function expectRain(page) {
  await expect(page.locator('#verdict')).toHaveText(/^Rain/);
  await expect(page.locator('#worst-at')).toHaveText(/^Take care, Mon\s\d+:\d\d\s[AP]M, \d+ mi in$/);
}

async function showTrip(page) {
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expectRain(page);
}

async function showWaffles(page) {
  await page.getByRole('button', { name: /^Stops/ }).tap();
  await page.getByText('Waffle Houses', { exact: true }).tap();
}

// The weather at both ends is within the map.
async function expectWholeRoute(map) {
  await expect.poll(() => map.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const pins = [...element.querySelectorAll('.leaflet-marker-icon')].map((pin) => pin.getBoundingClientRect());
    return pins.length > 1 && pins.every(({ left, right, top, bottom }) => left >= box.left && right <= box.right && top >= box.top && bottom <= box.bottom);
  }), 'the whole route is on the map').toBe(true);
}

async function expectNoSidewaysScroll(page) {
  // The width of the window is no measure, since it grows with a page that is too wide.
  expect(await page.evaluate(() => document.documentElement.scrollWidth) - page.viewportSize().width, 'pixels too wide').toBeLessThanOrEqual(0);
}

test('shows the weather for a short link that was copied as a link', async ({ page }) => {
  // As an iPhone hands it over: a link without any text. Tests cannot answer the
  // question that iOS asks first.
  await page.addInitScript((link) => {
    const item = { types: ['text/uri-list'], getType: async () => new Blob([link], { type: 'text/uri-list' }) };
    Object.defineProperty(navigator, 'clipboard', { value: { read: async () => [item] } });
  }, SHORT_LINK);
  await page.reload();
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await page.getByRole('button', { name: 'Paste', exact: true }).tap();
  // It shows where the route leads, and waits.
  await expect(page.locator('#found-from')).toHaveText('38.50, -99.00');
  await expect(page.locator('#found-to')).toHaveText('38.50, -95.40');
  await expect(page.locator('#result')).toBeHidden();
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expectRain(page);
  await expect(page.locator('#totals')).toHaveText('3 h of driving, 200 mi');
  await expect(page.locator('#road > .weather')).toHaveCount(4);
});

test('fits the screen, before and after there is a trip', async ({ page }) => {
  await expect(page.locator('#example-road > li').first()).toBeVisible();
  await expectNoSidewaysScroll(page);
  await showTrip(page);
  await showWaffles(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await expect(page.locator('#leave-table')).toBeVisible();
  await expect(page.locator('#road > .waffle')).toContainText('+5 min detour'.replaceAll(' ', '\u00a0'));
  await expectNoSidewaysScroll(page);
});

test('tells the same weather once, and unfolds to each forecast', async ({ page }) => {
  await showTrip(page);
  const rain = page.locator('#road > .weather').nth(2);
  await expect(rain).toContainText('Take care, near');
  await expect(rain.locator('.temperature')).toHaveText('46 to 50°F');
  await expect(rain.locator('.detail')).toBeHidden();
  await expect(rain.locator('li').first()).toBeHidden();
  await expect(rain.locator('summary')).toHaveText(/^Until\s\d+:\d\d\s[AP]M$/);
  await rain.locator('summary').tap();
  await expect(rain.locator('.detail')).toContainText('At worst 60% chance');
  await expect(rain.locator('.detail')).toBeVisible();
  await expect(rain.locator('li')).toHaveCount(3);
  await expect(rain.locator('li').first()).toContainText('46°F');
  await expectNoSidewaysScroll(page);
});

test('has the time and the place first in each row of the road', async ({ page }) => {
  await showTrip(page);
  const rows = page.locator('#road > .weather');
  await expect(rows.first().locator('.place')).toHaveText(/Great Bend$/);
  // A single place holds only its chance of rain, and does not last.
  await expect(rows.first().locator('summary')).toHaveText('Rain or snow chance');
  await expect(rows.nth(1).locator('summary')).toHaveText(/^Until\s10:00\sAM$/);
  for (const row of await rows.all()) {
    const [time, place, weather, label] = await Promise.all(['.when .time', '.place', '.weather-line', '.weather-line .label'].map((part) => row.locator(part).boundingBox()));
    // The day stands above the first time.
    if (!await row.locator('.day').count()) expect(Math.abs(time.y - place.y), 'time and place on one line').toBeLessThan(4);
    expect(place.y + place.height).toBeLessThanOrEqual(weather.y + 1);
    const weight = (part) => row.locator(part).evaluate((element) => Number(getComputedStyle(element).fontWeight));
    expect(await weight('.when .time')).toBeGreaterThan(await weight('.weather-line .label'));
    expect(await weight('.place')).toBeGreaterThan(await weight('.weather-line .label'));
    expect(label.y).toBeGreaterThan(place.y);
    expect(await weight('.place')).toBeGreaterThan(await weight('.temperature'));
  }
  // The sign of danger is level with them, and on the road where that begins.
  await rows.first().evaluate((row) => row.querySelector('.lane').append(row.parentElement.querySelector('.mark.level').cloneNode(true)));
  for (const row of [rows.first(), rows.nth(2)]) {
    const [mark, place, lane] = await Promise.all(['.mark.level', '.place', '.lane'].map((part) => row.locator(part).boundingBox()));
    const middle = mark.y + mark.height / 2;
    expect(Math.abs(middle - place.y - place.height / 2)).toBeLessThan(4);
    // A sign on its corner reaches 18.4 pixels up from its middle.
    const top = await row.locator('.lane').evaluate((part) => parseFloat(getComputedStyle(part, '::before').top) || 0);
    expect(middle - 18.4 - lane.y).toBeGreaterThanOrEqual(top);
  }
  await expectNoSidewaysScroll(page);
});

test('says until when it lasts, though the clock goes back on the way', async ({ page, context }) => {
  // The rain ends an hour to the west, when it is 10:30 AM again.
  await context.route(isForecast, (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const place of places.slice(-2)) Object.assign(place, { timezone: 'America/Denver', utc_offset_seconds: -7 * 3600 });
    return route.fulfill({ json: places });
  });
  await showTrip(page);
  await expect(page.locator('#road > .weather').nth(2).locator('summary')).toHaveText(/^Until 10:30\sAM MST$/);
});

test('starts with the link, has the towns beside it, and pastes a route only when asked', async ({ page }) => {
  await page.addInitScript(() => {
    window.reads = 0;
    Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => { window.reads += 1; return ''; } } });
  });
  await page.reload();
  const [towns, route] = ['Select towns', 'Google Maps link'].map((name) => page.getByRole('tab', { name }));
  const [link, leaving, show] = [page.getByLabel('Link to your route'), page.getByLabel('Leaving', { exact: true }), page.getByRole('button', { name: 'Show weather', exact: true })];
  await expect(route).toHaveAttribute('aria-selected', 'true');
  await expect(link).toBeVisible();
  await expect(leaving).toBeHidden();
  // Both ways are in sight for who has no link yet, side by side and equally bright.
  const [first, second] = [await route.boundingBox(), await towns.boundingBox()];
  expect(second.y).toBe(first.y);
  expect(second.x).toBeGreaterThanOrEqual(first.x + first.width);
  const letters = (tab) => tab.evaluate((element) => [getComputedStyle(element).color, getComputedStyle(element).fontSize]);
  expect(await letters(towns)).toEqual(await letters(route));
  const before = await show.boundingBox();
  await towns.tap();
  await expect(page.getByRole('combobox', { name: 'From' })).toBeVisible();
  await expect(link).toBeHidden();
  expect(await show.boundingBox()).toEqual(before);
  await route.tap();
  await expect(link).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'From' })).toBeHidden();
  expect(await page.evaluate(() => window.reads)).toBe(0);
  // Nothing moves for a finger that is on its way to the button.
  expect(await show.boundingBox()).toEqual(before);
  await page.getByRole('button', { name: 'Leaving now' }).tap();
  await expect(leaving).toBeFocused();
  // On the narrowest screen the date takes a line of its own.
  if (page.viewportSize().width > 352) expect(await show.boundingBox()).toEqual(before);
  await expectNoSidewaysScroll(page);
  // Pasting by hand needs the field.
  await page.getByRole('button', { name: 'Paste', exact: true }).tap();
  await expect(link).toBeFocused();
  await expect(page.locator('#plan-status')).toContainText('Nothing was pasted');
  expect(await page.evaluate(() => window.reads)).toBe(1);
});

test('leaves now again once the time is emptied', async ({ page }) => {
  await page.getByRole('button', { name: 'Leaving now' }).tap();
  const leaving = page.getByLabel('Leaving', { exact: true });
  await leaving.fill('2027-01-12T08:00');
  await leaving.fill('');
  await leaving.blur();
  await expect(leaving).toBeHidden();
  await expect(page.getByRole('button', { name: 'Leaving now' })).toBeVisible();
  await showTrip(page);
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  // The same goes for a trip that is changed, also with the keyboard.
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await leaving.fill('');
  await leaving.press('Enter');
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await leaving.fill('2027-01-12T08:00');
  await leaving.fill('');
  await leaving.blur();
  await expect(leaving).toBeHidden();
  await expect(page.getByRole('button', { name: 'Leaving now' })).toBeVisible();
});

test('leaves now again when a changed trip gets a link that does not work', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await expect(page.getByLabel('Leaving', { exact: true })).toBeVisible();
  await typeLink(page, 'https://example.com/');
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#status')).toContainText(/link/i);
  await expect(page.getByLabel('Leaving', { exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Leaving now' })).toBeVisible();
});

test('shows the weather between two towns that were typed', async ({ page, context }) => {
  const asked = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  const show = page.getByRole('button', { name: 'Show weather', exact: true });
  await expect(page.locator('#road')).toBeEmpty();
  expect(asked).not.toContain('/data/us-towns.json');
  await pickTown(page, 'From', 'nashv', 'Nashville Tennessee');
  // On to the other field, and no weather before it is asked for.
  await expect(page.getByRole('combobox', { name: 'To' })).toBeFocused();
  await pickTown(page, 'To', 'ashev', 'Asheville North Carolina');
  await expect(page.getByRole('combobox', { name: 'To' })).toHaveValue('Asheville, NC');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expectNoSidewaysScroll(page);
  expect(asked).not.toContain('/route');
  let route;
  await context.route((url) => url.pathname === '/route', (question) => { route = question.request(); return question.fallback(); });
  await show.tap();
  await expectRain(page);
  await expect(page.locator('#places')).toHaveText('Nashville to Asheville');
  expect(decodeURIComponent(route.url()) + (route.postData() ?? '')).toContain('36.17');
  expect(asked.filter((path) => path === '/data/us-towns.json')).toHaveLength(1);
  // The towns are there again to change one of them, also after the page has loaded again.
  await page.reload();
  await expect(page.locator('#places')).toHaveText('Nashville to Asheville');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await expect(page.getByRole('combobox', { name: 'From' })).toHaveValue('Nashville, TN');
  await page.getByRole('button', { name: 'Swap start and destination' }).tap();
  await show.tap();
  await expect(page.locator('#places')).toHaveText('Asheville to Nashville');
  await page.getByRole('button', { name: 'New trip' }).tap();
  await expect(page.getByRole('combobox', { name: 'From' })).toHaveValue('');
});

test('opens again with the side that was used last', async ({ page }) => {
  const from = page.getByRole('combobox', { name: 'From' });
  await openTowns(page);
  await page.reload();
  await expect(from).toBeVisible();
  // A link has its own side, but does not change what the reader likes.
  await page.getByRole('link', { name: 'Miami to Key West' }).tap();
  await expect(page.locator('#places')).toHaveText('Miami to Key West');
  await page.getByRole('button', { name: 'New trip' }).tap();
  await expect(from).toBeVisible();
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await page.reload();
  await expect(page.getByLabel('Link to your route')).toBeVisible();
  await expect(from).toBeHidden();
});

test('changes between the sides in a browser that keeps nothing', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('No storage.'); } }));
  await page.reload();
  await expect(page.getByLabel('Link to your route')).toBeVisible();
  await openTowns(page);
  await expect(page.getByRole('combobox', { name: 'From' })).toBeVisible();
});

test('says which town is missing, and goes there', async ({ page }) => {
  await openTowns(page);
  const [from, to] = ['From', 'To'].map((name) => page.getByRole('combobox', { name }));
  const show = page.getByRole('button', { name: 'Show weather', exact: true });
  const says = page.locator('#plan-status');
  await show.tap();
  await expect(says).toHaveText('Type where you start and where you are going.');
  await expect(from).toBeFocused();
  await from.fill('Macon');
  await expect(page.getByRole('listbox').getByRole('option').first()).toHaveText('Macon Georgia');
  await from.press('Escape');
  await show.tap();
  // A whole name needs no tap on the suggestion.
  await expect(from).toHaveValue('Macon, GA');
  await expect(says).toHaveText('Type where you are going, in “To”.');
  await expect(to).toBeFocused();
  await to.fill('Savan');
  await expect(page.getByRole('listbox').getByRole('option').first()).toHaveText(/^Savannah Georgia$/);
  await to.press('Escape');
  await show.tap();
  await expect(says).toHaveText('Pick a town from the suggestions in “To”.');
  await to.fill('10 Made-up Street');
  await expect(page.locator('#towns .none')).toHaveText('No US town with that name. For any other place, use “Google Maps link”.');
  await to.press('Escape');
  await show.tap();
  await expect(says).toHaveText('No US town has the name in “To”.');
  await pickTown(page, 'To', 'macon', 'Macon Georgia');
  await show.tap();
  await expect(says).toHaveText('Pick another town in “To”. It is the same as the start.');
  await expect(page.locator('#result')).toBeHidden();
  // The other side has its own word.
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await expect(says).toBeEmpty();
  await show.tap();
  await expect(says).toHaveText('Paste the link to your route first, or select towns.');
  await expect(page.getByLabel('Link to your route')).toBeFocused();
  await expectNoSidewaysScroll(page);
});

test('takes the towns with the keyboard alone', async ({ page }) => {
  await openTowns(page);
  const [from, to] = ['From', 'To'].map((name) => page.getByRole('combobox', { name }));
  await from.focus();
  await page.keyboard.type('portland');
  await expect(page.getByRole('listbox').getByRole('option', { selected: true })).toHaveText('Portland Oregon');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox').getByRole('option', { selected: true })).toHaveText('Portland Maine');
  await expect(from).toHaveAttribute('aria-activedescendant', await page.getByRole('listbox').getByRole('option', { selected: true }).getAttribute('id'));
  await page.keyboard.press('Enter');
  await expect(from).toHaveValue('Portland, ME');
  await expect(to).toBeFocused();
  await page.keyboard.type('boston');
  await expect(page.getByRole('listbox').getByRole('option', { selected: true })).toHaveText('Boston Massachusetts');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Show weather', exact: true })).toBeFocused();
  await expect(page.locator('#result')).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(page.locator('#places')).toHaveText('Portland to Boston');
});

test('takes the town that the arrows went to, or a whole name, without a tap on it', async ({ page }) => {
  await openTowns(page);
  const [from, to] = ['From', 'To'].map((name) => page.getByRole('combobox', { name }));
  await from.focus();
  await page.keyboard.type('portland');
  await expect(page.getByRole('listbox').getByRole('option', { selected: true })).toHaveText('Portland Oregon');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(from).toHaveValue('Portland, ME');
  await to.focus();
  await page.keyboard.type('boston');
  await expect(page.getByRole('listbox').getByRole('option').first()).toHaveText('Boston Massachusetts');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await expect(page.locator('#places')).toHaveText('Portland to Boston');
});

test('forgets what was wrong with a link on the other side, and a lookup for another trip', async ({ page, context }) => {
  const link = page.getByLabel('Link to your route');
  const help = 'In Google Maps, tap Share, then Copy.';
  await pasteRoute(page, 'https://www.google.com/search?q=Austin');
  await expect(link).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('tab', { name: 'Select towns' }).tap();
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await expect(link).not.toHaveAttribute('aria-invalid');
  await expect(link).toHaveAccessibleDescription(help);
  // A short link whose answer never comes.
  await context.route((url) => url.hostname.startsWith('route-weather-links.'), () => {});
  await pasteRoute(page, SHORT_LINK);
  await expect(page.locator('#link-help')).toHaveText('Looking up the route…');
  await page.getByRole('link', { name: 'Miami to Key West' }).tap();
  await expect(page.locator('#places')).toHaveText('Miami to Key West');
  await page.getByRole('button', { name: 'New trip' }).tap();
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await expect(link).toHaveAccessibleDescription(help);
});

test('changes between the sides with the arrows', async ({ page }) => {
  const [towns, route] = ['Select towns', 'Google Maps link'].map((name) => page.getByRole('tab', { name }));
  await route.focus();
  await page.keyboard.press('ArrowRight');
  await expect(towns).toBeFocused();
  await expect(towns).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('combobox', { name: 'From' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(route).toBeFocused();
  await expect(page.getByLabel('Link to your route')).toBeVisible();
});

test('starts from the own position when that is picked, and asks for it only with the weather', async ({ page }) => {
  await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = (found, refuse) => { Object.assign(window, { found, refuse }); }; });
  await page.reload();
  const from = page.getByRole('combobox', { name: 'From' });
  await openTowns(page);
  await from.tap();
  await page.getByRole('option', { name: 'Your location' }).tap();
  await pickTown(page, 'To', 'ashev', 'Asheville North Carolina');
  expect(await page.evaluate(() => typeof window.refuse)).toBe('undefined');
  const show = page.getByRole('button', { name: 'Show weather', exact: true });
  await show.tap();
  await expect(page.locator('#status')).toHaveText('Finding your position…');
  // The answer is about what was asked, though the other side is open by now.
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await page.evaluate(() => window.refuse());
  await page.getByRole('tab', { name: 'Select towns' }).tap();
  await expect(page.locator('#status')).toHaveText('Your position is not available. Type a town in “From” instead.');
  await show.tap();
  // Nor does the other side take the place of the trip that was asked for.
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await page.evaluate(() => window.found({ coords: { latitude: 38.5, longitude: -99 } }));
  await expectRain(page);
  await expect(page.locator('#places')).toHaveText('Your location to Asheville');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await expect(from).toHaveValue('Your location');
  // It has no name as the end of a drive.
  await page.getByRole('button', { name: 'Swap start and destination' }).tap();
  await expect(from).toHaveValue('Asheville, NC');
  await expect(page.getByRole('combobox', { name: 'To' })).toHaveValue('');
  await expect(page.locator('#plan-status')).toContainText('can only be the start');
});

test('does not take the start of somebody else for the position of the reader', async ({ page }) => {
  const link = 'https://www.google.com/maps/dir//Ottawa,+KS/data=!4m7!4m6!1m0!1m3!2m2!1d-95.4!2d38.5!3e0';
  await page.goto('about:blank');
  await page.goto(`./#${new URLSearchParams({ link, leave: NOW / 1000, from: '38.5,-99', units: 'imperial' })}`);
  await expect(page.locator('#places')).toHaveText('Near Great Bend to Ottawa');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await expect(page.locator('#found-from')).toHaveText('Shared start');
  await expect(page.locator('#found-to')).toHaveText('Ottawa, KS');
});

test('says when the list of towns does not load, and tries it again', async ({ page, context }) => {
  const fail = (route) => route.abort();
  await context.route('**/data/us-towns.json', fail);
  const from = page.getByRole('combobox', { name: 'From' });
  await openTowns(page);
  await from.fill('Macon');
  await expect(page.locator('#plan-status')).toContainText('The list of towns did not load.');
  await context.unroute('**/data/us-towns.json', fail);
  await from.fill('Maco');
  await expect(page.getByRole('option', { name: 'Macon Georgia' })).toBeVisible();
  await expect(page.locator('#plan-status')).toBeEmpty();
});

test('names the ends of a pasted route, with its stops, and removes it', async ({ page }) => {
  await pasteRoute(page, 'https://www.google.com/maps/dir/Macon,+GA/Dublin,+GA/Savannah,+GA/');
  await expect(page.locator('#found-from')).toHaveText('Macon, GA');
  await expect(page.locator('#found-to')).toHaveText('Savannah, GA');
  await expect(page.locator('#found-between')).toHaveText(', after 1 stop');
  await expect(page.getByRole('button', { name: 'Show weather', exact: true })).toBeFocused();
  await expect(page.locator('#result')).toBeHidden();
  // The other side keeps it for later.
  await page.getByRole('tab', { name: 'Select towns' }).tap();
  await page.getByRole('tab', { name: 'Google Maps link' }).tap();
  await expect(page.locator('#found-to')).toBeVisible();
  await page.getByRole('button', { name: 'Remove this route' }).tap();
  await expect(page.getByLabel('Link to your route')).toBeFocused();
  await expect(page.getByLabel('Link to your route')).toHaveValue('');
});

for (const [width, height] of [[393, 659], [320, 568]]) {
  test(`has the sun and the button on the first screen of a phone, ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('button', { name: 'Show weather', exact: true })).toBeInViewport({ ratio: 1 });
    if (height > 600) for (const part of ['.sun', '.hills', '.narrow .pin-far g']) await expect(page.locator(`#scene ${part}`)).toBeInViewport({ ratio: part === '.hills' ? 0.3 : 1 });
    await expectNoSidewaysScroll(page);
  });
}

test('goes down to the example drive from its name in the picture', async ({ page }) => {
  const example = page.getByRole('link', { name: 'Example drive' });
  // As tall as a finger, though it looks small.
  expect(await example.evaluate((element) => parseFloat(getComputedStyle(element, '::after').height))).toBeGreaterThanOrEqual(44);
  await example.tap();
  await expect.poll(async () => Math.abs((await page.locator('#example').boundingBox()).y)).toBeLessThan(2);
  await expect(page.locator('#example-road > li').first()).toBeInViewport();
  // The keyboard and a screen reader go along.
  await expect(page.getByRole('list', { name: 'Example drive' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#how summary').first()).toBeFocused();
  expect(new URL(page.url()).hash).toBe('');
});

test('leads the road of the first page into the example drive', async ({ page }) => {
  for (const [width, picture] of [[320, '.narrow'], [390, '.narrow'], [700, '.narrow'], [1280, '.broad']]) {
    await page.setViewportSize({ width, height: 800 });
    // The road leaves the picture at its bottom left, where the lane begins. The form above
    // may still be fitting itself to the window.
    const [road, start] = [page.locator(`#scene ${picture} path`).first(), page.locator('#example-road .lane').first()];
    await expect.poll(async () => {
      const scene = await road.boundingBox();
      return Math.abs(scene.y + scene.height - (await start.boundingBox()).y);
    }, `gap at ${width}`).toBeLessThan(1.5);
    const lane = await start.boundingBox();
    const end = await page.locator(`#scene ${picture} path`).first().evaluate((path) => {
      const { bottom } = path.getBoundingClientRect();
      const { x, width: size } = path.getBBox();
      const { left } = path.ownerSVGElement.getBoundingClientRect();
      const inside = Array.from({ length: Math.ceil(size) }, (_, i) => x + i).filter((at) => path.isPointInFill(new DOMPoint(at, path.getBBox().height - 1)));
      return { bottom, middle: left + (inside[0] + inside.at(-1)) / 2 };
    });
    expect(Math.abs(end.middle - (lane.x + lane.width / 2)), `beside the lane at ${width}`).toBeLessThan(2);
  }
  await expect(page.locator('#scene .broad .pin-near text')).toHaveText(['34°F', '40 mi']);
});

test('has the sky of the drive behind the page, whatever the theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await showTrip(page);
  const colors = () => page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.getElementById('open-times')).color]);
  await expect(page.locator('body')).toHaveAttribute('data-start', 'day');
  expect((await colors())[1]).toBe('rgb(14, 26, 34)');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await expect(page.locator('#scene .hills')).toBeHidden();
  await page.getByLabel('Leaving', { exact: true }).fill('2027-01-12T01:00');
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('body')).toHaveAttribute('data-start', 'night');
  await expect(page.locator('#trip')).toBeHidden();
  expect(await colors()).toEqual(['rgb(16, 20, 47)', 'rgb(255, 255, 255)']);
});

test('shows a danger without a tap, and folds the rest', async ({ page, context }) => {
  await context.route((url) => url.hostname === 'api.open-meteo.com', (route) => {
    const places = forecast(new URL(route.request().url()).searchParams, 0);
    // A gale along the road, from behind, at the end only.
    for (const { hourly } of places.slice(-1)) hourly.wind_gusts_10m = hourly.wind_gusts_10m.map(() => 95);
    return route.fulfill({ json: places });
  });
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  const last = page.locator('#road > .weather').last();
  await expect(last.locator('.hazards')).toHaveText('Gusts to 59 mph');
  await expect(last.locator('.hazards')).toBeVisible();
  await expect(last.locator('.detail')).toBeHidden();
  await expect(last.locator('summary')).toHaveText('Rain or snow chance, wind');
  await last.locator('summary').tap();
  await expect(last.locator('.detail')).toBeVisible();
  // The two kinds of signs differ in more than color.
  const mark = (level) => page.evaluate((value) => {
    const sign = Object.assign(document.createElement('span'), { className: 'mark level' });
    sign.dataset.level = value;
    document.body.append(sign);
    const { content } = getComputedStyle(sign, '::before');
    sign.remove();
    return content;
  }, level);
  expect([await mark(1), await mark(2)]).toEqual(['"!"', '"!!"']);
});

test('folds the rules of a state, and keeps two times into one state apart', async ({ page, context }) => {
  // Made-up outlines: the drive goes into Colorado twice.
  const strip = (west, east) => [[west, 38], [east, 38], [east, 39], [west, 39], [west, 38]];
  await context.route('**/data/states.json', (route) => route.fulfill({ json: {
    Kansas: [strip(-100, -98.5), strip(-97.5, -96.5)],
    Colorado: [strip(-98.5, -97.5), strip(-96.5, -95)],
  } }));
  await showTrip(page);
  const lines = page.locator('#road > li', { hasText: 'Into Colorado' });
  await expect(lines).toHaveCount(2);
  await expect(lines.first().locator('.rules')).toBeHidden();
  await expect(lines.last().locator('.rules')).toBeHidden();
  await lines.first().locator('summary').tap();
  await expect(lines.first().locator('.rules')).toBeVisible();
  // The road is drawn again with a stop on it.
  await showWaffles(page);
  await expect(page.locator('#road')).toContainText('Waffle House');
  await expect(lines.first().locator('.rules')).toBeVisible();
  await expect(lines.last().locator('.rules')).toBeHidden();
});

test('asks before a saved trip is pushed out', async ({ page }) => {
  await showTrip(page);
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const replace = page.getByRole('button', { name: 'Replace it' });
  const ids = () => page.evaluate(() => JSON.parse(localStorage.getItem('trips')).map(({ id }) => id));
  await save.tap();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  await page.evaluate(() => {
    const [entry] = JSON.parse(localStorage.getItem('trips'));
    localStorage.setItem('trips', JSON.stringify([...Array(10)].map((_, i) => ({ ...entry, id: `other-${i}`, name: `Town ${i} to Boston` }))));
  });
  await page.reload();
  await save.tap();
  await expect(page.locator('#share-status')).toContainText('Town 9 to Boston');
  await expectNoSidewaysScroll(page);
  await expect(replace).toHaveAccessibleDescription(/Town 9 to Boston/);
  // Sharing asks nothing about it, also when the link cannot be copied.
  await page.evaluate(() => {
    navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error(); } } });
  });
  await page.getByRole('button', { name: 'Share', exact: true }).tap();
  await expect(page.locator('#share-status')).toContainText('Copy this link');
  await expect(replace).toBeHidden();
  // Without room for it, nothing goes.
  await page.evaluate(() => {
    window.setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('', 'QuotaExceededError'); };
  });
  await save.tap();
  await replace.tap();
  await expect(page.locator('#share-status')).toHaveText('This browser has no room left for this trip, so nothing was saved or removed.');
  await page.evaluate(() => { Storage.prototype.setItem = window.setItem; });
  expect(await ids()).toContain('other-9');
  await save.tap();
  // Pressing the same button again is no answer, and neither is doing something else.
  await save.tap();
  await page.getByRole('button', { name: 'Share', exact: true }).tap();
  await expect(replace).toBeHidden();
  expect(await ids()).toHaveLength(10);
  expect(await ids()).toContain('other-9');
  await save.tap();
  // Another tab made another one the oldest.
  await page.evaluate(() => { localStorage.setItem('trips', JSON.stringify(JSON.parse(localStorage.getItem('trips')).reverse())); });
  await replace.tap();
  await expect(page.locator('#share-status')).toContainText('Town 0 to Boston');
  expect(await ids()).toContain('other-0');
  await replace.tap();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeFocused();
  await expect(replace).toBeHidden();
  expect(await ids()).toHaveLength(10);
  expect(await ids()).not.toContain('other-0');
  expect(await ids()).toContain('other-9');
});

test('starts over with an empty form, though it was in use', async ({ page }) => {
  await showTrip(page);
  await page.locator('#change').tap();
  await page.getByRole('button', { name: 'Remove this route' }).focus();
  // Safari leaves the focus there when a button is tapped.
  await page.locator('#new-trip').evaluate((button) => button.click());
  await expect(page.getByLabel('Link to your route')).toBeVisible();
  await expect(page.getByLabel('Link to your route')).toHaveValue('');
  await expect(page.locator('#trip')).toBeFocused();
  // It stays for who clears a link there.
  await typeLink(page, FULL_LINK);
  await typeLink(page, '');
  await expect(page.getByLabel('Link to your route')).toBeVisible();
});

test('says what the app does, and that the drive in the picture is an example', async ({ page }) => {
  await expect(page.locator('header')).toContainText('The weather at each mile, as you reach it.');
  // Lowercase is only the look of the logo.
  await expect(page.locator('header h1')).toHaveText(/^Weathermile/);
  expect(await page.locator('header h1').evaluate((element) => element.innerText)).toMatch(/^weathermile\s+The weather/);
  const at = (part) => part.boundingBox();
  // Real large text makes the letters larger, but not the picture.
  for (const letters of ['', '24px']) {
    await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, letters);
    for (const [width, height] of [[196, 500], [274, 500], [320, 568], [393, 852], [820, 1180], [1366, 768], [1920, 1080], [2560, 1440]]) {
      // The narrow layouts for large text go by the setting itself, which a test cannot change.
      if (letters && width < 800) continue;
      await page.setViewportSize({ width, height });
      const name = `at ${width}${letters && ' with large text'}`;
      const title = await at(page.getByRole('heading', { name: 'Example drive' }));
      const isOver = (box) => box.x < title.x + title.width && box.x + box.width > title.x && box.y < title.y + title.height && box.y + box.height > title.y;
      const far = page.locator('#scene .pin-far:visible');
      const pin = await at(far.locator('g'));
      // Close to the pin that is farthest up the road, and over nothing else.
      expect(Math.min(Math.abs(pin.x - title.x - title.width), Math.abs(pin.y - title.y - title.height)), `close to the pin ${name}`).toBeLessThan(30);
      for (const part of [far.locator('g'), ...await far.locator('text:visible').all(), page.locator('#scene .pin-near:visible').first(), page.locator('#samples')]) expect(isOver(await at(part)), `over something ${name}`).toBe(false);
      expect(title.x, `the start of the title ${name}`).toBeGreaterThanOrEqual(0);
      if (width > 272) expect(isOver(await at(page.locator('#scene .sun'))), `over the sun ${name}`).toBe(false);
      const hills = await page.locator('#scene .hills path').evaluateAll((paths) => paths.map((path) => path.getBoundingClientRect()).map(({ left, right }) => [left, right]));
      expect(Math.max(...hills.map(([left]) => left)), `the hills from the left ${name}`).toBeLessThanOrEqual(0);
      expect(Math.min(...hills.map(([, right]) => right)), `the hills to the right ${name}`).toBeGreaterThanOrEqual(width);
      await expectNoSidewaysScroll(page);
    }
  }
});

test('goes on to the empty form when the last saved trip is removed', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  await page.evaluate(() => { sessionStorage.clear(); });
  await page.goto('about:blank');
  await page.goto('./');
  await page.locator('#saved-list .remove').tap();
  await expect(page.getByLabel('Link to your route')).toBeFocused();
});

test('goes on to the route in sight when the last saved trip is removed during a change', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await page.locator('#saved-list .remove').tap();
  await expect(page.getByRole('button', { name: 'Remove this route' })).toBeFocused();
});

test('keeps the time in sight after a link that does not work', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await page.getByLabel('Leaving', { exact: true }).fill('2027-01-12T08:00');
  await typeLink(page, 'https://example.com/');
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#status')).toHaveClass('error');
  await expect(page.locator('#scene .hills')).toBeVisible();
  await expect(page.getByLabel('Leaving', { exact: true })).toHaveValue('2027-01-12T08:00');
  await expect(page.getByLabel('Leaving', { exact: true })).toBeVisible();
  // A shared link sets the time too.
  await page.goto('about:blank');
  await page.goto(`./#${new URLSearchParams({ link: 'https://example.com/', leave: Date.parse('2027-01-12T16:00:00Z') / 1000 })}`);
  await expect(page.locator('#status')).toHaveClass('error');
  await expect(page.getByRole('button', { name: 'Leaving now' })).toBeHidden();
});

test('leads back to the field when the link does not work, and says how to get one that does', async ({ page }) => {
  await page.getByRole('button', { name: 'Leaving now' }).tap();
  await page.getByLabel('Leaving', { exact: true }).fill('2027-01-12T08:00');
  await typeLink(page, 'https://www.google.com/search?q=Austin');
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  const field = page.getByLabel('Link to your route');
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(/^In Google Maps, open Directions, then tap Share, then Copy link\. .*maps\.app\.goo\.gl works\./);
  await expect(page.locator('#status')).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel('Leaving', { exact: true })).toHaveValue('2027-01-12T08:00');
  await expectNoSidewaysScroll(page);
  // Typing goes over the wrong link, which no longer counts.
  expect(await field.evaluate((input) => input.selectionEnd - input.selectionStart)).toBeGreaterThan(10);
  await page.keyboard.type(SHORT_LINK);
  await expect(field).toHaveValue(SHORT_LINK);
  await expect(field).not.toHaveAttribute('aria-invalid');
  await expect(field).toHaveAccessibleDescription('In Google Maps, tap Share, then Copy.');
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#leave')).toContainText('Leave Tue 8:00 AM');
});

for (const way of ['pasted', 'shared']) {
  test(`keeps the field of a ${way} link that does not work while it is cleared`, async ({ page }) => {
    const wrong = 'https://www.google.com/search?q=Austin';
    if (way === 'pasted') {
      await pasteRoute(page, wrong);
      await expect(page.getByLabel('Link to your route')).toHaveAccessibleDescription(/This is not a Google Maps directions link\.$/);
      await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    } else {
      await page.goto('about:blank');
      await page.goto(`./#link=${encodeURIComponent(wrong)}`);
    }
    const field = page.getByLabel('Link to your route');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toBeFocused();
    await page.keyboard.press('Backspace');
    await expect(field).toHaveValue('');
    await expect(field).toBeFocused();
    await page.keyboard.type(FULL_LINK);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expectRain(page);
  });
}

test('does not blame a short link that could not be looked up', async ({ page, context }) => {
  await context.route((url) => url.hostname.startsWith('route-weather-links.'), (route) => route.fulfill({ status: 502 }));
  await typeLink(page, SHORT_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#status')).toHaveText(/^Try the short link again\./);
  await expect(page.getByLabel('Link to your route')).not.toHaveAttribute('aria-invalid');
});

for (const [name, act] of [
  ['a newer link', async (page) => { await page.getByLabel('Link to your route').fill(FULL_LINK); }],
  ['the time to leave', async (page) => { await page.getByLabel('Leaving', { exact: true }).focus(); }],
]) {
  test(`leaves ${name} alone when an earlier link turns out wrong`, async ({ page, context }) => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await context.route((url) => url.hostname.startsWith('route-weather-links.'), async (route) => {
      await gate;
      await route.fulfill({ body: 'https://www.google.com/search?q=Austin', headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    await page.getByRole('button', { name: 'Leaving now' }).tap();
    await typeLink(page, SHORT_LINK);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await act(page);
    const focused = await page.evaluate(() => document.activeElement.id);
    release();
    await expect(page.locator('#status')).toContainText('In Google Maps, open Directions');
    expect(await page.evaluate(() => document.activeElement.id)).toBe(focused);
    const field = page.getByLabel('Link to your route');
    if (name === 'a newer link') {
      await expect(field).not.toHaveAttribute('aria-invalid');
      expect(await field.evaluate((input) => input.selectionEnd - input.selectionStart)).toBe(0);
    } else {
      await expect(field).toHaveAttribute('aria-invalid', 'true');
    }
  });
}

test('says that a service failed without blaming the link', async ({ page, context }) => {
  await context.route(isForecast, (route) => route.abort());
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#status')).toHaveText(/^Could not reach/);
  await expect(page.getByLabel('Link to your route')).not.toHaveAttribute('aria-invalid');
});

test('groups the kinds of stops, and shows that one is on when folded', async ({ page }) => {
  await showTrip(page);
  const button = page.getByRole('button', { name: /^Stops/ });
  const waffles = page.getByRole('switch', { name: /Waffle Houses/ });
  const color = () => button.evaluate((item) => getComputedStyle(item).backgroundColor);
  await expect(waffles).toBeHidden();
  const off = await color();
  await showWaffles(page);
  await expect(waffles).toBeChecked();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expectNoSidewaysScroll(page);
  await button.tap();
  await expect(waffles).toBeHidden();
  expect(await color()).not.toBe(off);
  await expect(button).toHaveAccessibleName('Stops, 1 on');
  await expect(page.locator('#road > .waffle')).toHaveCount(1);
});

test('says that a kind of stop is on, also when its list does not load', async ({ page, context }) => {
  await context.route('**/data/waffle-houses.json', (route) => route.abort());
  await showTrip(page);
  await showWaffles(page);
  await expect(page.locator('#waffle-status')).toContainText('did not load');
  await expect(page.locator('#open-stops')).toHaveAccessibleName('Stops, 1 on');
});

test('has fields large enough that an iPhone does not zoom in on them', async ({ page }) => {
  await showTrip(page);
  // A stop brings a field of its own.
  await showWaffles(page);
  await page.locator('#road').getByRole('checkbox').tap();
  await expect(page.getByLabel('Time here')).toBeVisible();
  const sizes = await page.evaluate(() => [...document.querySelectorAll('input:not([type="checkbox"]), select, textarea')]
    .map((field) => [field.id || field.outerHTML, parseFloat(getComputedStyle(field).fontSize)]));
  expect(sizes.length).toBeGreaterThan(3);
  expect(sizes.filter(([, size]) => size < 16)).toEqual([]);
});

test('unfolds the other times to leave, and folds them again', async ({ page }) => {
  await showTrip(page);
  const times = page.getByRole('button', { name: 'Compare times or set arrival' });
  await expect(page.locator('#leave-table')).toBeHidden();
  await times.tap();
  await expect(times).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#leave-table')).toBeVisible();
  await times.tap();
  await expect(page.locator('#leave-table')).toBeHidden();
  // Another trip starts folded.
  await times.tap();
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await typeLink(page, `${FULL_LINK}?entry=ttu`);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(times).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#routes')).toBeHidden();
});

test('has the routes right at the map, with the others on it', async ({ page, context }) => {
  // The second one goes far around, to the south.
  const around = drive();
  around.trip.legs[0].shape = encodeLine([{ lat: 38.5, lon: -99 }, { lat: 36.5, lon: -97.2 }, { lat: 38.5, lon: -95.4 }]);
  around.trip.summary.time += 1800;
  await context.route((url) => url.hostname === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('/route'), (route) => route.fulfill({ json: { ...drive(), alternates: [around] } }));
  await showTrip(page);
  const buttons = page.locator('#route-list button');
  await expect(buttons).toHaveCount(2);
  const boxOf = (id) => page.locator(id).boundingBox();
  const [map, list, road] = [await boxOf('#map-space'), await boxOf('#route-list'), await boxOf('#road')];
  expect(list.y - map.y - map.height).toBeGreaterThanOrEqual(0);
  expect(list.y - map.y - map.height).toBeLessThan(20);
  expect(road.y).toBeGreaterThan(list.y);
  expect((await buttons.first().boundingBox()).y, 'side by side').toBe((await buttons.last().boundingBox()).y);
  // A white edge, a line and room for a finger.
  const grey = page.locator('#map path[stroke="#66727b"]');
  await expect(grey).toHaveCount(1);
  const shape = await grey.getAttribute('d');
  await buttons.last().tap();
  await expect(buttons.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(grey).toHaveCount(1);
  await expect(grey).not.toHaveAttribute('d', shape);
  await expectNoSidewaysScroll(page);
  // On a computer, a tap on the line itself takes it.
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.locator('#map-key')).toContainText('Other routes');
  const below = await page.evaluate(() => document.getElementById('route-list').getBoundingClientRect().bottom <= document.getElementById('map').getBoundingClientRect().top);
  expect(below, 'above the map there').toBe(true);
  const line = await grey.boundingBox();
  await page.mouse.click(line.x + line.width / 2, line.y + line.height / 2);
  await expect(buttons.first()).toHaveAttribute('aria-pressed', 'true');
});

test('keeps the tools at the bottom of the screen of a phone', async ({ page }) => {
  await showTrip(page);
  const { height } = page.viewportSize();
  const bar = page.locator('#bar');
  const isAtBottom = async () => { const box = await bar.boundingBox(); return Math.round(box.y + box.height) === height && box.height; };
  expect(await isAtBottom()).toBeLessThan(80);
  // Nothing at the end of the page is lost below them.
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  const footer = await page.locator('footer').boundingBox();
  expect(footer.y + footer.height).toBeLessThanOrEqual((await bar.boundingBox()).y + 1);
  await page.getByRole('button', { name: 'Save', exact: true }).tap();
  await expect(page.locator('#share-status')).toContainText('Saved');
  // What they say comes above them, so that they stay under the finger.
  const { y } = await page.locator('#tools').boundingBox();
  expect((await page.locator('#share-status').boundingBox()).y).toBeLessThan(y);
  await page.getByRole('button', { name: /^Stops/ }).tap();
  expect((await page.locator('#tools').boundingBox()).y).toBe(y);
  await expect(page.locator('#stop-kinds')).toBeInViewport({ ratio: 1 });
  // The form needs the room.
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await expect(bar).toHaveCSS('position', 'static');
});

test('says an alert once that every time to leave meets, and compares the weather', async ({ page, context }) => {
  // A river that stays high, without an end, and rain only until the evening.
  const flood = { properties: { ...STORM.properties, id: '9', event: 'Flood Warning', onset: '2027-01-11T12:00:00Z', ends: null, expires: '2027-01-12T12:00:00Z', parameters: { VTEC: ['/O.CON.KXXX.FL.W.0001.000000T0000Z-000000T0000Z/'] } } };
  const dry = Date.parse('2027-01-12T00:00:00Z') / 1000;
  await context.route(isForecast, (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) hourly.weather_code = hourly.weather_code.map((code, i) => (hourly.time[i] >= dry ? 1 : code));
    return route.fulfill({ json: places });
  });
  await standInStorm(context, [flood]);
  await typeLink(page, FULL_LINK);
  await showWeather(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await expect(page.locator('#leave-alert')).toHaveText('Flood Warning at all of these times. The boxes show the weather.');
  await expect(page.getByRole('button', { name: /^Leave Mon\s9:00\sAM: Take care$/ })).toHaveText('!');
  await expect(page.getByRole('button', { name: /^Leave Mon\s9:00\sPM: No rough weather$/ })).toHaveText('✓');
  await expect(page.locator('#slider .levels span')).toHaveCount(2);
  // A dry time still has the alert in the answer.
  await page.getByRole('button', { name: /^Leave Mon\s9:00\sPM/ }).tap();
  await expect(page.locator('#verdict')).toHaveText('Flood Warning');
  await expect(page.locator('#answer')).toHaveAttribute('data-level', '1');
});

test('keeps an alert in the week that only some times meet, or that is hazardous', async ({ page, context }) => {
  await changeForecast(context, { weather_code: 1 });
  await standInStorm(context, [{ properties: { ...STORM.properties, id: '9', event: 'Flood Warning', onset: '2027-01-11T12:00:00Z', ends: '2027-01-12T12:00:00Z' } }]);
  await typeLink(page, FULL_LINK);
  await showWeather(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await expect(page.locator('#leave-alert')).toBeHidden();
  await expect(page.getByRole('button', { name: /^Leave Mon\s9:00\sPM: Take care$/ })).toHaveText('!');
  await expect(page.getByRole('button', { name: /^Leave Tue\s12:00\sPM: Fine$/ })).toHaveText('✓');
  // It holds for the next days, and gets hazardous only after those.
  const warning = (id, severity, onset, ends) => ({ properties: { ...STORM.properties, id, severity, onset, ends } });
  await standInStorm(context, [warning('1', 'Moderate', '2027-01-11T12:00:00Z', '2027-01-15T18:00:00Z'), warning('2', 'Severe', '2027-01-15T18:00:00Z', '2027-01-17T12:00:00Z')]);
  await page.reload();
  await expect(page.locator('#verdict')).toHaveText(/^Rain/);
  await expect(page.locator('#alerts-status')).toBeEmpty();
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await expect(page.locator('#leave-alert')).toBeHidden();
  await expect(page.locator('#leave-table')).toHaveAttribute('aria-describedby', 'leave-clock');
  await expect(page.getByRole('button', { name: /^Leave Fri\s9:00\sPM: Hazardous, less certain$/ })).toHaveText('!!');
  // One that ends after those days is told for as long as it is sure.
  await standInStorm(context, [warning('1', 'Moderate', '2027-01-11T12:00:00Z', '2027-01-15T18:00:00Z')]);
  await page.reload();
  await expect(page.locator('#verdict')).toHaveText(/^Rain/);
  await expect(page.locator('#alerts-status')).toBeEmpty();
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await expect(page.locator('#leave-alert')).toHaveText('Winter Storm Warning for at least the next 3 days. The boxes show the weather.');
  await expect(page.locator('#leave-table')).toHaveAttribute('aria-describedby', 'leave-clock leave-alert');
  await standInStorm(context, [{ properties: { ...STORM.properties, onset: '2027-01-11T12:00:00Z', ends: '2027-02-12T12:00:00Z' } }]);
  await page.reload();
  await expect(page.locator('#verdict')).toHaveText('Winter Storm Warning');
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await expect(page.locator('#leave-alert')).toBeHidden();
  await expect(page.getByRole('button', { name: /^Leave Tue\s12:00\sPM: Hazardous$/ })).toHaveText('!!');
});

test('says what to expect at a better time to leave', async ({ page, context }) => {
  const dryFrom = Date.parse('2027-01-12T05:00:00Z') / 1000;
  await context.route((url) => url.hostname === 'api.open-meteo.com', (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) hourly.weather_code = hourly.weather_code.map((code, i) => (hourly.time[i] >= dryFrom ? 1 : code));
    return route.fulfill({ json: places });
  });
  await showTrip(page);
  const later = page.getByRole('button', { name: /^Leave between Mon\s9:30\sPM and Tue\s9:00\sAM instead Best at 9:30\sPM, to arrive Tue\s12:30\sAM\. No rough weather, all in the dark$/ });
  await later.tap();
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:30 PM');
  await expect(page.locator('#verdict')).toHaveText('No rough weather expected');
});

// A road as the services give it, with a corner every few hundred metres.
function winding() {
  const line = Array.from({ length: 1001 }, (_, i) => ({ lat: 38.5 + Math.sin(i / 7) / 200, lon: -99 + (3.6 * i) / 1000 }));
  return { trip: { ...drive().trip, legs: [{ shape: encodeLine(line), maneuvers: [{ begin_shape_index: 0, end_shape_index: 1000, time: 10800, length: 322, street_names: ['Example Highway'] }] }] } };
}

for (const reader of ['America/Chicago', 'America/New_York']) {
  test.describe(`read in ${reader}`, () => {
    test.use({ timezoneId: reader });

    test('shows a detailed route through two time zones by the clock of each place', async ({ page, context }) => {
      await context.route((url) => url.hostname === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('/route'), (route) => route.fulfill({ json: winding() }));
      const asked = [];
      await context.route(isForecast, (route) => {
        const query = new URL(route.request().url()).searchParams;
        asked.push(...query.get('longitude').split(',').map(Number));
        const places = forecast(query);
        // The west of the drive is an hour behind.
        places.forEach((place, i) => { if (asked[i] < -98) Object.assign(place, { timezone: 'America/Denver', utc_offset_seconds: -7 * 3600 }); });
        return route.fulfill({ json: places });
      });
      await typeLink(page, FULL_LINK);
      await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
      await expect(page.locator('#leave')).toContainText('Leave Mon 8:00 AM');
      await expect(page.locator('#arrive')).toContainText('Arrive Mon 12:00 PM');
      await expect(page.locator('#times .zone')).toHaveText(['MST', 'CST']);
      await expect(page.locator('#road')).toContainText('goes forward 1 h');
      await expect(page.locator('#worst-at')).toHaveText(/^Take care, Mon\s10:30\sAM, 100 mi in$/);
      // Every half hour, to the corner of the road.
      expect(asked.map((lon) => Math.round((lon + 99) * 10) / 10)).toEqual([0, 0.6, 1.2, 1.8, 2.4, 3, 3.6]);
      await expect(page.locator('#road > .weather').first()).toContainText('8:00 AM');
      await expectNoSidewaysScroll(page);
    });
  });
}

test('leaves the zone and the date out where they are clear', async ({ page }) => {
  await showTrip(page);
  await expect(page.locator('#leave')).toHaveText(/^Leave Mon 9:00\sAM $/);
  await expect(page.locator('#arrive')).toHaveText(/^Arrive Mon 12:00\sPM $/);
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await expect(page.getByLabel('Leaving', { exact: true })).toBeVisible();
});

test.describe('read in New York', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('says whose clock is meant for a trip in Kansas', async ({ page }) => {
    await page.getByRole('button', { name: 'Leaving now' }).tap();
    // The trip is not known yet.
    await page.getByLabel('Leaving', { exact: true }).fill('2027-01-12T12:00');
    await typeLink(page, FULL_LINK);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expect(page.locator('#leave')).toHaveText(/^Leave Tue 11:00\sAM CST$/);
    await expect(page.locator('#arrive')).toHaveText(/^Arrive Tue 2:00\sPM CST$/);
    await page.getByRole('button', { name: 'Edit trip' }).tap();
    await expect(page.getByLabel('Leaving, by your clock (EST)', { exact: true })).toHaveValue('2027-01-12T12:00');
    await expectNoSidewaysScroll(page);
    // Neither a link that does not work nor a new trip has a clock.
    await typeLink(page, 'https://www.google.com/search?q=Austin');
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expect(page.locator('#status')).toContainText('This is not a Google Maps directions link.');
    await expect(page.getByLabel('Leaving', { exact: true })).toBeVisible();
    await typeLink(page, FULL_LINK);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expect(page.locator('#leave')).toContainText('CST');
    await page.getByRole('button', { name: 'New trip' }).tap();
    await page.getByRole('button', { name: 'Leaving now' }).tap();
    await expect(page.getByLabel('Leaving', { exact: true })).toBeVisible();
  });
});

test('counts the days by the clock of the day, when it changes in between', async ({ page, context }) => {
  // Saturday, 11:30 PM. In Kansas the clock goes forward that night.
  const now = Date.parse('2027-03-14T05:30:00Z');
  const later = Math.floor((now - NOW) / 86400000) * 86400;
  await context.route(isForecast, (route) => route.fulfill({ json: forecast(new URL(route.request().url()).searchParams)
    .map((place) => ({ ...place, hourly: { ...place.hourly, time: place.hourly.time.map((time) => time + later) } })) }));
  await page.clock.setFixedTime(now);
  await page.reload();
  await page.getByRole('button', { name: 'Leaving now' }).tap();
  await page.getByLabel('Leaving', { exact: true }).fill('2027-03-20T10:00');
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#leave')).toHaveText(/^Leave Sat, Mar\s20 10:00\sAM $/);
});

test('gives a time beyond six days its date', async ({ page }) => {
  await page.getByRole('button', { name: 'Leaving now' }).tap();
  // Late in the evening, so that the drive goes on into the day after.
  await page.getByLabel('Leaving', { exact: true }).fill('2027-01-17T22:30');
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#leave')).toHaveText(/^Leave Sun 10:30\sPM $/);
  await expect(page.locator('#arrive')).toHaveText(/^Arrive Mon, Jan\s18 1:30\sAM $/);
  await expect(page.locator('#worst-at')).toHaveText(/^Take care, Mon, Jan 18, 12:00\sAM, /);
  await expect(page.locator('#road .day')).toHaveText(['Sun', 'Mon, Jan 18']);
  // Within its column, also on the narrowest phone.
  expect(await page.locator('#road .day').last().evaluate((day) => day.scrollWidth - day.clientWidth)).toBeLessThanOrEqual(0);
  await expectNoSidewaysScroll(page);
});

// Rain halfway until 11 AM, and a warning at the finish from 1:30 to 5 PM.
async function standInStorm(context, features) {
  const dryFrom = Date.parse('2027-01-11T17:00:00Z') / 1000;
  await context.route((url) => url.hostname === 'api.open-meteo.com', (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) hourly.weather_code = hourly.weather_code.map((code, i) => (hourly.time[i] >= dryFrom ? 1 : code));
    return route.fulfill({ json: places });
  });
  await context.route((url) => url.hostname === 'api.weather.gov', (route) => route.fulfill({ json: { features: new URL(route.request().url()).searchParams.get('point') === '38.5000,-95.4000' ? features : [] } }));
}
const STORM = { properties: { id: '1', event: 'Winter Storm Warning', messageType: 'Alert', severity: 'Severe', senderName: 'NWS Example', onset: '2027-01-11T19:30:00Z', ends: '2027-01-11T23:00:00Z', description: 'Made up.' } };

test('offers at most two windows of good times, and takes the best one of each', async ({ page, context }) => {
  // It rains until 1 PM, from 6 to 8 PM and from midnight to 2 AM there: three dry times are left.
  const from = Date.parse('2027-01-11T06:00:00Z') / 1000;
  const wet = [[0, 13], [18, 20], [24, 26]];
  await context.route(isForecast, (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) hourly.weather_code = hourly.time.map((time) => (wet.some(([a, b]) => time >= from + a * 3600 && time < from + b * 3600) ? 63 : 1));
    return route.fulfill({ json: places });
  });
  await showTrip(page);
  const [first, second] = [page.locator('#leave-later'), page.locator('#leave-other')];
  await expect(first).toHaveText(/^Leave between Mon\s1:00\sPM and 2:30\sPM instead Best at 1:00\sPM, to arrive 4:00\sPM\. No rough weather$/);
  await expect(second).toHaveText(/^Or between Mon\s8:00\sPM and 8:30\sPM Best at 8:00\sPM, to arrive 11:00\sPM\. No rough weather, all in the dark$/);
  await expect(page.locator('#advice')).toBeEmpty();
  // They stand for the times on the slider, and go while that is moved.
  await page.locator('#slide').evaluate((slider) => { slider.value = Number(slider.value) + 1; slider.dispatchEvent(new Event('input')); });
  await expect(first).toBeHidden();
  await expect(second).toBeHidden();
  await page.locator('#slide').evaluate((slider) => slider.dispatchEvent(new Event('change')));
  await second.tap();
  await expect(page.locator('#leave')).toContainText('Leave Mon 8:00 PM');
  await expect(page.locator('#verdict')).toHaveText('No rough weather expected');
  // And none are needed any more.
  await expect(first).toBeHidden();
  await expect(second).toBeHidden();
});

test('names both clocks for a better time where the drive ends by another one', async ({ page, context }) => {
  const dryFrom = Date.parse('2027-01-11T17:00:00Z') / 1000;
  await context.route(isForecast, (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) hourly.weather_code = hourly.time.map((time) => (time >= dryFrom ? 1 : 63));
    for (const place of places.slice(-2)) Object.assign(place, { timezone: 'America/Denver', utc_offset_seconds: -7 * 3600 });
    return route.fulfill({ json: places });
  });
  await showTrip(page);
  await expect(page.locator('#leave-later')).toHaveText(/^Leave between Mon\s11:00\sAM and Tue\s9:00\sAM CST instead Best at 11:00\sAM, to arrive 1:00\sPM MST\. No rough weather$/);
});

test('does not suggest a dry drive that ends in an official warning', async ({ page, context }) => {
  await standInStorm(context, [STORM]);
  await showTrip(page);
  // Leaving at 10 AM would miss the rain and arrive half an hour before the warning.
  await page.getByRole('button', { name: /^Leave between Mon\s3:30\sPM and Tue\s9:00\sAM instead Best at 3:30\sPM, to arrive 6:30\sPM\. No rough weather, more in the dark$/ }).tap();
  await expect(page.locator('#leave')).toContainText('Leave Mon 3:30 PM');
  await expect(page.locator('#verdict')).toHaveText('No rough weather expected');
});

test('looks for a better time again after another time was chosen', async ({ page, context }) => {
  await standInStorm(context, [STORM]);
  await showTrip(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await page.getByRole('button', { name: /^Leave Mon\s12:00\sPM: Hazardous$/ }).tap();
  await expect(page.locator('#verdict')).toHaveText('Winter Storm Warning');
  await expect(page.locator('#leave-later')).toHaveText(/^Leave between Mon\s3:30\sPM and Tue\s9:00\sAM instead Best at 3:30\sPM, to arrive 6:30\sPM\. No rough weather, misses the Winter Storm Warning, more in the dark$/);
  // The same goes for a trip planned by its arrival, which can only leave earlier.
  await page.locator('#arrive-by').fill('2027-01-11T14:00');
  await page.getByRole('button', { name: 'Set', exact: true }).tap();
  await expect(page.locator('#leave')).toContainText('Leave Mon 11:00 AM');
  await expect(page.locator('#leave-later')).toHaveText(/^Leave Mon\s9:00\sAM instead Rain at worst, misses the Winter Storm Warning$/);
});

// 35 minutes there move the arrival into the warning, and at 3 PM out of it again.
const AFTER_STOP = /^Leave between Mon\s2:30\sPM and Tue\s9:00\sAM instead Best at 2:30\sPM, to arrive 6:05\sPM\. No rough weather, misses the Winter Storm Warning$/;

test('counts the time at a stop that is added when it looks for a better time', async ({ page, context }) => {
  await standInStorm(context, [STORM]);
  await showTrip(page);
  await showWaffles(page);
  await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
  await expect(page.locator('#arrive')).toContainText('12:35 PM');
  await expect(page.locator('#leave-later')).toHaveText(AFTER_STOP);
});

test('counts the time at a stop of the link in the first suggestion', async ({ page, context }) => {
  await standInStorm(context, [STORM]);
  await context.route((url) => url.href.startsWith('https://valhalla1.openstreetmap.de/route'), (route) => route.fulfill({ json: drive(true) }));
  const link = FULL_LINK.replace('/38.5,-95.4', '/38.5,-97.2/38.5,-95.4');
  await page.goto(`./#${new URLSearchParams({ link, leave: NOW / 1000, stays: 35, units: 'imperial' })}`);
  await expect(page.locator('#arrive')).toContainText('12:35 PM');
  await expect(page.locator('#leave-later')).toHaveText(AFTER_STOP);
});

test('does not call alerts unknown where there are none to know', async ({ page, context }) => {
  await standInStorm(context, []);
  // Outside the United States, and the one question about storms gets no answer.
  await context.route((url) => url.hostname === 'api.weather.gov', (route) => (new URL(route.request().url()).searchParams.has('point')
    ? route.fulfill({ status: 400, json: { detail: 'point is out of bounds' } })
    : route.abort()));
  await showTrip(page);
  await expect(page.locator('#alerts-status')).toHaveText('Official alerts cover the United States only.');
  await expect(page.locator('#leave-later')).toHaveText(/^Leave between Mon\s9:30\sAM and Tue\s9:00\sAM instead Best at 9:30\sAM, to arrive 12:30\sPM\. No rough weather$/);
});

const isAlerts = (url) => url.hostname === 'api.weather.gov';
const TORNADO = { properties: { id: 'a', event: 'Tornado Warning', severity: 'Extreme', messageType: 'Alert', senderName: 'NWS', onset: '2027-01-11T14:00:00Z', ends: '2027-01-11T23:00:00Z', description: 'Take cover.' }, geometry: null };

// The service answers with these alerts for each point, once the returned function is called.
async function holdAlerts(context, features = []) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await context.route(isAlerts, async (route) => {
    await held;
    await route.fulfill({ json: { features: route.request().url().includes('point=') ? features : [] } }).catch(() => {});
  });
  return release;
}

test('shows the forecast while the alerts are still being checked', async ({ page, context }) => {
  await context.route(isForecast, (route) => route.fulfill({ json: forecast(new URL(route.request().url()).searchParams, 1) }));
  const release = await holdAlerts(context, [TORNADO]);
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
  await expect(page.locator('#verdict')).toHaveText('No rough weather in the forecast');
  const mark = () => page.locator('#verdict-sign').evaluate((sign) => getComputedStyle(sign, '::before').content);
  expect(await mark()).not.toContain('✓');
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await expect(page.locator('#leave-table')).not.toContainText('✓');
  await expect(page.locator('#leave-later')).toBeHidden();
  await expectNoSidewaysScroll(page);
  // Another time is no reason to know them either.
  await page.locator('#leave-table button[aria-pressed="false"]').first().tap();
  await expect(page.locator('#chosen-news')).toContainText('PM. Alerts not checked yet: No rough weather in the forecast');
  await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
  release();
  await expect(page.locator('#alerts-status')).not.toContainText('Checking');
  await expect(page.locator('#leave-table')).toContainText('✓');
});

test('shows an alert that comes after the forecast', async ({ page, context }) => {
  const release = await holdAlerts(context, [TORNADO]);
  await showTrip(page);
  await expect(page.locator('#advice')).toBeHidden();
  await page.getByRole('button', { name: 'Share', exact: true }).focus();
  release();
  await expect(page.locator('#verdict')).toHaveText('Tornado Warning');
  await expect(page.locator('#alerts-news')).toHaveText('Official alert: Tornado Warning');
  await expect(page.locator('#leave-later')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeFocused();
});

test('keeps a question on show when the alerts come in', async ({ page, context }) => {
  const release = await holdAlerts(context);
  await page.goto(SHARED_START);
  await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
  await page.getByRole('button', { name: 'Share', exact: true }).tap();
  release();
  await expect(page.locator('#alerts-status')).toHaveText('No official alerts for now.');
  await expect(page.getByRole('button', { name: 'Share it anyway' })).toBeVisible();
});

test('says that the alerts were not checked when their service never answers', async ({ page, context }) => {
  await holdAlerts(context);
  await showTrip(page);
  await expect(page.locator('#alerts-status')).toContainText('Official alerts could not be checked.', { timeout: 12000 });
});

test('waits for the alerts of the trip that stays when another route fails', async ({ page, context }) => {
  await offerSlowRoute(context);
  const release = await holdAlerts(context, [TORNADO]);
  await showTrip(page);
  await context.route(isForecast, (route) => route.abort());
  await page.locator('#route-list button').nth(1).tap();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
  release();
  await expect(page.locator('#verdict')).toHaveText('Tornado Warning');
});

test('stops asking for a trip that was left', async ({ page, context }) => {
  await holdAlerts(context);
  const dropped = [];
  page.on('requestfailed', (request) => { if (isAlerts(new URL(request.url()))) dropped.push(request); });
  await showTrip(page);
  await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
  expect(dropped).toEqual([]);
  await page.getByRole('button', { name: 'New trip' }).tap();
  await expect.poll(() => dropped.length).toBeGreaterThan(1);
  // It comes back whole, and says what is not known until it is.
  await page.locator('#go-back').tap();
  await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
});

test('keeps the alerts of a saved trip until newer ones are in', async ({ page, context }) => {
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('trips'))[0].snapshot.official.alerts.length);
  let release = await holdAlerts(context, [TORNADO]);
  release();
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#verdict')).toHaveText('Tornado Warning');
  await page.getByRole('button', { name: 'Save', exact: true }).tap();
  expect(await kept()).toBe(1);
  await context.unroute(isAlerts);
  release = await holdAlerts(context);
  await page.reload();
  await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
  expect(await kept()).toBe(1);
  release();
  await expect.poll(kept).toBe(0);
});

test('says what to do when the forecast never comes', async ({ page, context }) => {
  await page.evaluate(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms / 50);
  });
  await context.route(isForecast, () => {});
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#status')).toHaveText('The map or weather service takes too long to answer. Try again in a minute.');
});

test('keeps the alerts that came while an update was on its way, and failed', async ({ page, context }) => {
  const release = await holdAlerts(context, [TORNADO]);
  await showTrip(page);
  await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
  // The update gets no alerts, and its forecast only after the first alerts are in.
  await context.route(isAlerts, (route) => route.abort());
  let answer;
  const held = new Promise((resolve) => { answer = resolve; });
  await context.route(isForecast, async (route) => {
    await held;
    await route.fulfill({ json: forecast(new URL(route.request().url()).searchParams) });
  });
  await waitMinutes(page, 90);
  await comeBack(page);
  await expect(page.locator('#update-status')).toHaveText('Updating…');
  release();
  await expect(page.locator('#verdict')).toHaveText('Tornado Warning');
  answer();
  await expect(page.locator('#update-status')).toHaveText('Could not update.');
  await expect(page.locator('#verdict')).toHaveText('Tornado Warning');
});

for (const isAnswered of [true, false]) {
  test(`asks nothing more for a trip that was left while its route ${isAnswered ? 'was on its way' : 'failed'}`, async ({ page, context }) => {
    // As in a browser that cannot drop a request that is under way.
    await page.evaluate(() => { AbortSignal.any = undefined; });
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    const isRoute = (url) => url.href.startsWith('https://valhalla1.openstreetmap.de/route');
    await context.route(isRoute, async (route) => {
      await held;
      await (isAnswered ? route.fulfill({ json: drive() }) : route.abort());
    });
    await typeLink(page, FULL_LINK);
    const asked = page.waitForRequest((request) => isRoute(new URL(request.url())));
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await asked;
    const later = [];
    page.on('request', (request) => { if (!request.url().startsWith('http://localhost')) later.push(request.url()); });
    await page.evaluate(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    release();
    await page.waitForTimeout(300);
    expect(later).toEqual([]);
    await expect(page.locator('#status')).toBeEmpty();
  });
}

// How often the road was drawn, and the kept trip written.
async function countWork(page) {
  await page.addInitScript(() => {
    window.work = { drawn: 0, written: 0 };
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function keep(key, value) {
      if (key === 'last') window.work.written += 1;
      setItem.call(this, key, value);
    };
    document.addEventListener('DOMContentLoaded', () => {
      const road = document.getElementById('road');
      if (road) new MutationObserver((changes) => { window.work.drawn += changes.length; }).observe(road, { childList: true });
    });
  });
  await page.goto('about:blank');
  await page.goto('./');
  return () => page.evaluate(() => window.work);
}

test('draws and keeps a trip only when it changed', async ({ page, context }) => {
  const release = await holdAlerts(context);
  const count = await countWork(page);
  await showTrip(page);
  await expect(page.locator('#road > .weather').last()).toContainText('Ottawa');
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.last).snapshot.forecasts.at(-1).town)).toBe('Ottawa');
  // The drive stays in one state, and its towns are filled in without another road.
  expect(await count()).toEqual({ drawn: 1, written: 2 });
  release();
  await expect(page.locator('#alerts-status')).toHaveText('No official alerts for now.');
  expect(await count()).toEqual({ drawn: 2, written: 3 });
  await showWaffles(page);
  await expect(page.locator('#road > .waffle')).toContainText('+5');
  const { drawn, written } = await count();
  // Off again is one change, on the road and on the map.
  await page.getByRole('switch', { name: /Waffle Houses/ }).tap();
  await expect(page.locator('#road > .waffle')).toHaveCount(0);
  await expect(page.locator('.pin.stop')).toHaveCount(0);
  expect(await count()).toEqual({ drawn: drawn + 1, written: written + 1 });
});

test('says when the official alerts of a better time are not known', async ({ page, context }) => {
  await standInStorm(context, []);
  await context.route((url) => url.hostname === 'api.weather.gov', (route) => route.abort());
  await showTrip(page);
  await expect(page.locator('#leave-later')).toContainText('No rough weather, official alerts not known');
});

test('keeps a long range of temperatures beside the icon', async ({ page }) => {
  await showTrip(page);
  const line = page.locator('#road > .weather .weather-line').nth(1);
  for (const width of [320, 327, 352, 353, 355, 360, 375, 390]) {
    await page.setViewportSize({ width, height: 700 });
    for (const range of ['100 to 108°F', '-25 to -10°C']) {
      await line.locator('.temperature').evaluate((item, text) => { item.textContent = text; }, range);
      const [icon, temperature] = [await line.locator('.icon').boundingBox(), await line.locator('.temperature').boundingBox()];
      expect(temperature.x, `${range} at ${width}`).toBeGreaterThan(icon.x + icon.width);
    }
  }
});

test('shows the drive for the time on the slider, which stays in place', async ({ page, context }) => {
  const dryFrom = Date.parse('2027-01-12T06:00:00Z') / 1000;
  await context.route((url) => url.hostname === 'api.open-meteo.com', (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) hourly.weather_code = hourly.weather_code.map((code, i) => (hourly.time[i] >= dryFrom ? 1 : code));
    return route.fulfill({ json: places });
  });
  // An alert that is over by midnight.
  const properties = { id: '1', event: 'Wind Advisory', messageType: 'Alert', severity: 'Moderate', senderName: 'NWS Example', onset: '2027-01-11T12:00:00Z', ends: '2027-01-11T23:00:00Z', description: 'Made up.' };
  await context.route((url) => url.hostname === 'api.weather.gov', (route) => route.fulfill({ json: { features: new URL(route.request().url()).searchParams.has('point') ? [{ properties }] : [] } }));
  await showTrip(page);
  await expect(page.locator('#alert-first')).toContainText('Wind Advisory');
  await expect(page.locator('#strip .levels [data-level="1"]').first()).toBeVisible();
  const slider = page.getByRole('slider', { name: 'When to leave' });
  await expect(slider).toHaveValue('0');
  await expect(slider).toHaveAttribute('aria-valuetext', /^Mon\s9:00\sAM, Take care$/);
  await expect(page.locator('#slider .levels span')).toHaveCount(2);
  // The road is in miles, and the slider in time, with a sign on its worst part.
  await expect(page.locator('#strip .ends')).toHaveText(/^0\smi, 46°F\s+200\smi, 46°F$/);
  await expect(page.locator('#slide-title')).toHaveText(/^When to leave\sMon\s9:00\sAM$/);
  await expect(page.locator('#slider .signs .mark')).toHaveCount(1);
  await expect(page.locator('#slider .signs .mark')).toHaveAttribute('data-level', '1');
  await expect(page.locator('#slider .hours span')).toHaveCount(9);
  // While the finger moves, 15 hours on.
  const moved = await slider.evaluate((input) => {
    const top = () => input.getBoundingClientRect().top;
    const before = top();
    input.value = 30;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const text = (id) => document.getElementById(id).textContent;
    return { by: top() - before, leave: text('leave'), verdict: text('verdict'), road: text('road'), isLaterHidden: document.getElementById('leave-later').hidden, isAlertHidden: document.getElementById('alert-first').hidden, rough: document.querySelectorAll('#strip .levels [data-level="1"]').length };
  });
  expect(moved.by).toBe(0);
  expect(moved.leave).toMatch(/Leave Tue 12:00\sAM/);
  await expect(page.locator('#slide-title')).toHaveText(/^When to leave\sTue\s12:00\sAM$/);
  expect(moved.verdict).toBe('No rough weather expected');
  expect(moved.road).toContain('12:00');
  expect(moved.isLaterHidden).toBe(true);
  expect(moved.isAlertHidden).toBe(true);
  expect(moved.rough).toBe(0);
  await expect(slider).toHaveAttribute('aria-valuetext', /^Tue\s12:00\sAM, Fine$/);
  // Once it rests, everything else follows.
  await expect(page.locator('#leave-table [aria-pressed="true"]')).toHaveAttribute('aria-label', /^Leave Tue\s12:00\sAM: Fine$/);
  await expect(slider).toHaveValue('30');
  await expectNoSidewaysScroll(page);
});

test('keeps the knob in place on a later day, also when a list loads while it moves', async ({ page, context }) => {
  // Made-up outlines, which come late.
  let load;
  const isAsked = new Promise((resolve) => { load = resolve; });
  const strip = (west, east) => [[west, 38], [east, 38], [east, 39], [west, 39], [west, 38]];
  await context.route('**/data/states.json', (route) => load(() => route.fulfill({ json: { Kansas: [strip(-100, -97)], Colorado: [strip(-97, -95)] } })));
  await page.getByRole('button', { name: 'Leaving now' }).tap();
  await page.getByLabel('Leaving').fill('2027-01-12T11:00');
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  const slider = page.getByRole('slider', { name: 'When to leave' });
  await expect(slider).toHaveValue('22');
  // Within a day from now, though the slider is for tomorrow.
  await slider.press('ArrowLeft');
  await expect(slider).toHaveValue('21');
  await expect(page.locator('#leave')).toContainText('Leave Tue 10:30 AM');
  await slider.evaluate((input) => {
    input.value = 16;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  (await isAsked)();
  await expect(page.locator('#road')).toContainText('Into Colorado');
  await expect(page.locator('#leave')).toContainText('Leave Tue 8:00 AM');
  await expect(slider).toHaveValue('16');
});

// The made-up forecast with some of its numbers changed.
async function changeForecast(context, change) {
  await context.route('https://api.open-meteo.com/**', (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) for (const [name, value] of Object.entries(change)) hourly[name] = hourly.time.map(() => value);
    return route.fulfill({ json: places });
  });
}

// The clock moves on while the page stays open.
const waitMinutes = (page, minutes) => page.clock.setFixedTime(NOW.getTime() + minutes * 60000);

// The page comes back into view, as after some time in another app.
const comeBack = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

// Counts what is asked of the weather services from now on. Each answer waits for `gate`.
async function countRequests(context, midway, gate) {
  const asked = { weather: 0, alerts: 0 };
  await context.route('https://api.open-meteo.com/**', async (route) => {
    asked.weather += 1;
    await gate;
    return midway === null ? route.abort() : route.fulfill({ json: forecast(new URL(route.request().url()).searchParams, midway) });
  });
  await context.route('https://api.weather.gov/**', (route) => {
    asked.alerts += 1;
    return route.fulfill({ json: { features: [] } });
  });
  return asked;
}

test('checks the weather again after ten minutes, and not while the alerts are on their way', async ({ page, context }) => {
  let answer;
  const isReady = new Promise((resolve) => { answer = resolve; });
  await context.route('https://api.weather.gov/**', async (route) => {
    await isReady;
    return route.fallback();
  });
  await showTrip(page);
  const asked = await countRequests(context, 75);
  const again = page.getByRole('button', { name: 'Check the weather again' });
  await again.tap();
  await expect(page.locator('#update-status')).toHaveText('Already up to date.');
  // Beside “New trip”, not on it.
  const [trip, checked] = await Promise.all(['#new-trip', '#checked'].map((id) => page.locator(id).boundingBox()));
  expect(checked.x).toBeGreaterThanOrEqual(trip.x + trip.width);
  expect(checked.y + checked.height).toBeLessThanOrEqual((await page.locator('#sign').boundingBox()).y);
  answer();
  await expect(page.locator('#alerts-status')).not.toContainText('Checking');
  expect(asked.weather).toBe(0);
  await waitMinutes(page, 11);
  await again.tap();
  await expect.poll(() => asked.weather).toBe(1);
});

test('updates a forecast of more than an hour ago once when the page comes back', async ({ page, context }) => {
  await showTrip(page);
  await showWaffles(page);
  await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
  await expect(page.locator('#arrive')).toContainText('12:35 PM');
  await expect(page.locator('#checked')).toContainText('Checked just now');
  const asked = await countRequests(context, 75);
  // Too soon for another look.
  await page.getByRole('button', { name: 'Check the weather again' }).tap();
  await expect(page.locator('#update-status')).toHaveText('Already up to date.');
  await expect(page.locator('#update-status')).toBeEmpty({ timeout: 7000 });
  await waitMinutes(page, 59);
  await comeBack(page);
  await expect(page.locator('#checked')).toContainText('Checked 59 min ago');
  expect(asked.weather).toBe(0);
  await waitMinutes(page, 61);
  // The row that is read, at the top of the screen.
  const row = page.locator('#road > .weather').nth(1);
  await row.evaluate((item) => item.scrollIntoView({ behavior: 'instant' }));
  const { y } = await row.boundingBox();
  await comeBack(page);
  await comeBack(page);
  await expect(page.locator('#verdict')).toHaveText(/^Heavy snow/);
  await expect(page.locator('#checked')).toContainText('Checked just now');
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  await expect(page.locator('#arrive')).toContainText('12:35 PM');
  await expect(page.getByRole('checkbox', { name: /Waffle House, Midway/ })).toBeChecked();
  expect(Math.abs((await row.boundingBox()).y - y), 'pixels moved').toBeLessThanOrEqual(2);
  await comeBack(page);
  expect(asked).toEqual({ weather: 1, alerts: expect.any(Number) });
  expect(asked.alerts).toBeGreaterThan(0);
});

test('updates with the button, and keeps a time to leave that is chosen meanwhile', async ({ page, context }) => {
  await showTrip(page);
  let open;
  const asked = await countRequests(context, 75, new Promise((resolve) => { open = resolve; }));
  await waitMinutes(page, 200);
  // The page was in view all the time.
  await page.locator('#slide').press('End');
  await expect(page.locator('#leave')).toContainText('Leave Tue 9:00 AM');
  await expect(page.locator('#checked')).toContainText('Checked 3 h ago');
  await page.getByRole('button', { name: 'Check the weather again' }).tap();
  await expect(page.locator('#update-status')).toHaveText('Updating…');
  await page.locator('#slide').press('ArrowLeft');
  await expect(page.locator('#leave')).toContainText('Leave Tue 8:30 AM');
  open();
  await expect(page.locator('#verdict')).toHaveText(/^Heavy snow/);
  await expect(page.locator('#leave')).toContainText('Leave Tue 8:30 AM');
  await expect(page.locator('#checked')).not.toHaveClass(/is-updating/);
  expect(asked.weather).toBe(1);
});

test('keeps the old forecast with its time when an update fails', async ({ page, context }) => {
  await showTrip(page);
  const asked = await countRequests(context, null);
  await waitMinutes(page, 90);
  await comeBack(page);
  await expect(page.locator('#update-status')).toHaveText('Could not update.');
  await expect(page.locator('#checked')).toContainText('Checked 1 h ago');
  await expect(page.locator('#verdict')).toHaveText(/^Rain/);
  await expect(page.locator('#road > .weather')).toHaveCount(4);
  // Not over and over by itself, but once each time that the page comes back, since there
  // may be a signal by then.
  expect(asked.weather).toBe(1);
  await comeBack(page);
  await expect.poll(() => asked.weather).toBe(2);
  await expect(page.locator('#update-status')).toHaveText('Could not update.');
  await countRequests(context, 75);
  await page.getByRole('button', { name: 'Check the weather again' }).tap();
  await expect(page.locator('#verdict')).toHaveText(/^Heavy snow/);
  await expect(page.locator('#update-status')).toBeEmpty();
});

test('keeps known alerts when they cannot be checked again', async ({ page, context }) => {
  await standInStorm(context, [{ properties: { ...STORM.properties, onset: '2027-01-11T15:00:00Z' } }]);
  await typeLink(page, FULL_LINK);
  await showWeather(page);
  await expect(page.locator('#verdict')).toHaveText('Winter Storm Warning');
  await waitMinutes(page, 90);
  await context.route('https://api.weather.gov/**', (route) => route.abort());
  await comeBack(page);
  await expect(page.locator('#update-status')).toHaveText('Could not update.');
  await expect(page.locator('#verdict')).toHaveText('Winter Storm Warning');
});

test('keeps known alerts when another question than before gets no answer', async ({ page, context }) => {
  const storm = { properties: { ...STORM.properties, onset: '2027-01-11T15:00:00Z' } };
  const answer = (isMissing, features) => context.route('https://api.weather.gov/**', (route) => {
    const isStart = new URL(route.request().url()).searchParams.get('point') === '38.5000,-99.0000';
    const isArea = !new URL(route.request().url()).searchParams.has('point');
    return isMissing({ isStart, isArea }) ? route.abort() : route.fulfill({ json: { features: isStart ? [] : features } });
  });
  await answer(({ isStart }) => isStart, [storm]);
  await typeLink(page, FULL_LINK);
  await showWeather(page);
  await expect(page.locator('#verdict')).toHaveText('Winter Storm Warning');
  await waitMinutes(page, 90);
  await answer(({ isArea }) => isArea, []);
  await comeBack(page);
  await expect(page.locator('#update-status')).toHaveText('Could not update.');
  await expect(page.locator('#verdict')).toHaveText('Winter Storm Warning');
});

test('says nothing about the update of another trip', async ({ page, context }) => {
  await showTrip(page);
  const fail = (route) => route.abort();
  await context.route('https://api.open-meteo.com/**', fail);
  await waitMinutes(page, 90);
  await comeBack(page);
  await expect(page.locator('#update-status')).toHaveText('Could not update.');
  await context.unroute('https://api.open-meteo.com/**', fail);
  await page.getByRole('button', { name: 'New trip' }).tap();
  await page.getByRole('link', { name: 'Miami to Key West' }).tap();
  await expect(page.locator('#checked')).toContainText('Checked just now');
  await expect(page.locator('#update-status')).toBeEmpty();
});

test('still knows a day later that the trip has started', async ({ page }) => {
  await showTrip(page);
  for (const hours of [2, 25]) {
    await waitMinutes(page, hours * 60);
    await comeBack(page);
    await expect(page.locator('#checked')).toContainText('Checked just now');
    await expect(page.locator('#advice')).toHaveText('This trip has already started.');
    await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  }
});

for (const canKeep of [true, false]) test(`updates a trip that opened without a signal once there is one${canKeep ? '' : ', where the browser keeps nothing for the tab'}`, async ({ page, context }) => {
  if (!canKeep) {
    await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('Not here'); } }));
    await page.reload();
  }
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  const fail = (route) => route.abort();
  await context.route('https://api.open-meteo.com/**', fail);
  await waitMinutes(page, 90);
  await page.getByRole('button', { name: 'New trip' }).tap();
  await page.locator('#saved-list .open').tap();
  await expect(page.locator('#status')).toContainText('No new forecast could be loaded');
  await expect(page.locator('#checked')).toContainText('Checked 1 h ago');
  await context.unroute('https://api.open-meteo.com/**', fail);
  await page.getByRole('button', { name: 'Check the weather again' }).tap();
  await expect(page.locator('#checked')).toContainText('Checked just now');
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  await expect(page.locator('#slider')).toBeVisible();
});

test('leaves out a temperature that is missing, instead of showing 32°F', async ({ page, context }) => {
  await context.route('**/data/scenic.json', (route) => route.fulfill({ json: [[38.5, -97.2, 'Made-up Overlook', 12, 0, 0, '']] }));
  await changeForecast(context, { temperature_2m: null });
  await showTrip(page);
  await expect(page.locator('#strip .ends')).toHaveText(/^0\smi\s+200\smi$/);
  const pins = page.locator('#map .pin[class*="level-"]');
  await expect(pins.first()).toHaveAttribute('title', /^Mon\s9:00\sAM: Mostly clear$/);
  await page.getByRole('button', { name: /^Stops/ }).tap();
  await page.locator('label', { has: page.locator('#show-scenic') }).tap();
  await expect(page.locator('#road > .scenic')).toContainText(/Rain around then/);
  await expect(page.locator('#result')).not.toContainText(/null|NaN|undefined/);
  await expect(page.locator('#result')).not.toContainText('32°F');
});

test('keeps the trip in sight while the week is compared, and goes back to the time from before', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await showTrip(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  // One clock for all, which is also the reader's.
  await expect(page.locator('#leave-clock')).toBeEmpty();
  const chosen = page.locator('#slide-title');
  const back = page.getByRole('button', { name: /^Back to Mon\s9:00\sAM$/ });
  await expect(back).toBeHidden();
  const late = page.getByRole('button', { name: /^Leave Mon\s9:00\sPM/ });
  await page.locator('#leave-table').evaluate((table) => table.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const before = await late.boundingBox();
  await late.tap();
  await expect(chosen).toContainText(/Mon\s9:00\sPM/);
  await expect(page.locator('#arrive-by')).toHaveValue('2027-01-12T00:00');
  // All of it is in sight at once, and the table stayed under the finger.
  for (const part of [page.locator('#arrive-by'), page.locator('#leave-table'), back]) await expect(part).toBeInViewport({ ratio: 1 });
  expect(Math.abs((await late.boundingBox()).y - before.y)).toBeLessThanOrEqual(1);
  await expect(late).toHaveAttribute('aria-pressed', 'true');
  // Read out once it has settled, and only the last of two.
  const news = page.locator('#chosen-news');
  const said = await news.evaluate(async (status) => {
    const texts = [];
    new MutationObserver(() => status.textContent && texts.push(status.textContent)).observe(status, { childList: true });
    const press = (name) => [...document.querySelectorAll('#leave-table button')].find((button) => name.test(button.getAttribute('aria-label'))).click();
    press(/^Leave Tue\s3:00\sAM/);
    press(/^Leave Tue\s6:00\sAM/);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return texts;
  });
  expect(said).toHaveLength(1);
  expect(said[0]).toMatch(/^Leave Tue\s6:00\sAM, arrive 9:00\sAM\. Take care: Rain/);
  await expectNoSidewaysScroll(page);
  await back.tap();
  await expect(page.locator('#leave')).toContainText('9:00 AM');
  await expect(back).toBeHidden();
  await expect(page.getByRole('button', { name: /^Leave Mon\s9:00\sAM/ })).toBeFocused();
});

test('keeps the week in place when a suggestion above it comes and goes', async ({ page, context }) => {
  // Rain until the evening.
  const dry = Date.parse('2027-01-12T00:00:00Z') / 1000;
  await context.route(isForecast, (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) {
      for (const key of ['precipitation_probability', 'weather_code']) hourly[key] = hourly[key].map((now, i) => (hourly.time[i] >= dry ? 0 : now));
    }
    return route.fulfill({ json: places });
  });
  await showTrip(page);
  const better = page.locator('#leave-later');
  await expect(better).toBeVisible();
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  const table = page.locator('#leave-table');
  await table.evaluate((week) => week.scrollIntoView({ block: 'center', behavior: 'instant' }));
  // As in Safari, which does not keep the place by itself.
  await page.addStyleTag({ content: '* { overflow-anchor: none; }' });
  const { y } = await table.boundingBox();
  await page.getByRole('button', { name: /^Leave Mon\s9:00\sPM/ }).tap();
  await expect(better).toBeHidden();
  expect(Math.abs((await table.boundingBox()).y - y)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: /^Back to Mon/ }).tap();
  await expect(better).toBeVisible();
  expect(Math.abs((await table.boundingBox()).y - y)).toBeLessThanOrEqual(1);
});

test('goes back to a drive that has started since the week was opened', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await page.getByRole('button', { name: /^Leave Mon\s9:00\sPM/ }).tap();
  await waitMinutes(page, 120);
  await page.getByRole('button', { name: /^Back to Mon\s9:00\sAM$/ }).tap();
  await expect(page.locator('#leave')).toContainText('9:00 AM');
  await expect(page.locator('#advice')).toHaveText('This trip has already started.');
});

test('says so when the forecast no longer has the time to go back to', async ({ page, context }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await page.getByRole('button', { name: /^Leave Fri\s9:00\sAM/ }).tap();
  await waitMinutes(page, 3 * 24 * 60);
  // It starts a day before the day it is asked on.
  await context.route(isForecast, (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) for (const key in hourly) hourly[key] = hourly[key].slice(3 * 24);
    return route.fulfill({ json: places });
  });
  const asked = page.waitForResponse((response) => isForecast(new URL(response.url())));
  await comeBack(page);
  await asked;
  await expect(page.locator('#checked')).toContainText('Checked just now');
  const back = page.getByRole('button', { name: /^Back to Mon/ });
  await back.tap();
  await expect(page.locator('#arrival-status')).toHaveText(/^There is no forecast for Mon.*9:00\sAM any more\.$/);
  await expect(back).toBeHidden();
  await expect(page.locator('#leave')).toContainText('Leave Fri');
  // From now on it compares with the time on show.
  await page.getByRole('button', { name: /^Leave Fri\s12:00\sPM/ }).tap();
  await expect(page.getByRole('button', { name: /^Back to Fri.*9:00\sAM$/ })).toBeVisible();
  await expect(back).toBeHidden();
});

test('does not read out a time of a trip that was left', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  const said = await page.evaluate(async () => {
    const news = document.getElementById('chosen-news');
    document.querySelector('#leave-table button[aria-pressed="false"]').click();
    document.getElementById('new-trip').click();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return news.textContent;
  });
  expect(said).toBe('');
});

test('goes back to a trip that was planned by its arrival', async ({ page }) => {
  await showTrip(page);
  await arriveBy(page, '2027-01-11T18:20');
  await expect(page.locator('#leave')).toContainText('3:20 PM');
  // Opened again, it compares with this one.
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await page.locator('#leave-table button[aria-pressed="false"]').last().tap();
  await expect(page.locator('#leave')).not.toContainText('3:20 PM');
  // With the keyboard. The week has no 3:20 PM to go to.
  await page.getByRole('button', { name: /^Back to Mon\s3:20\sPM$/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#leave')).toContainText('3:20 PM');
  await expect(page.locator('#leave-table')).toBeFocused();
  // Later stops still count toward the arrival.
  await showWaffles(page);
  await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
  await expect(page.locator('#leave')).toContainText('2:45 PM');
});

test('says where it is too far ahead to be sure', async ({ page }) => {
  await showTrip(page);
  await expect(page.locator('#alerts-status')).toHaveText('No official alerts for now.');
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  const at = (day, time) => page.getByRole('button', { name: new RegExp(`^Leave ${day}\\s${time}: Take care`) });
  await expect(at('Thu', '9:00\\sAM')).toHaveAttribute('aria-label', /Take care$/);
  await expect(at('Thu', '12:00\\sPM')).toHaveAttribute('aria-label', /Take care, less certain$/);
  await expect(at('Thu', '12:00\\sPM')).toHaveCSS('border-style', 'dashed');
  await expect(page.locator('#leave-far')).toContainText('More than 3 days ahead, less certain');
  await expectNoSidewaysScroll(page);
  await at('Fri', '9:00\\sAM').tap();
  await expect(page.locator('#alerts-status')).toHaveText('Too early for official alerts. This far ahead, the forecast can still change.');
});

test('names the gusts alone where the wind is missing', async ({ page, context }) => {
  await changeForecast(context, { wind_speed_10m: null, wind_gusts_10m: 45 });
  await showTrip(page);
  const row = page.locator('#road > .weather').first();
  await row.locator('summary').tap();
  await expect(row).toContainText('chance of rain or snow, gusts 28 mph');
  await expect(row).not.toContainText(/at worst|wind 0/i);
});

test('shows a real 0°C in both units', async ({ page, context }) => {
  await changeForecast(context, { temperature_2m: 0 });
  await showTrip(page);
  await expect(page.locator('#strip .ends')).toHaveText(/^0\smi, 32°F\s+200\smi, 32°F$/);
  await expect(page.locator('#road > .weather').first()).toContainText('32°F');
  await page.locator('#units').selectOption('metric', { force: true });
  await expect(page.locator('#strip .ends')).toHaveText(/^0\skm, 0°C\s+322\skm, 0°C$/);
});

test('says where the wind and the visibility are not known', async ({ page, context }) => {
  await changeForecast(context, { visibility: null, wind_gusts_10m: null });
  await showTrip(page);
  const rows = page.locator('#road > .weather');
  await expect(rows.first()).toContainText('Wind gusts and visibility not known');
  // Rain needs care either way.
  await expect(rows.nth(2)).toContainText('Rain');
  await expect(rows.nth(2)).not.toContainText('not known');
});

const showWeather = (page) => page.getByRole('button', { name: 'Show weather', exact: true }).tap();

test('does not show a drive as fine whose wind and visibility are not known', async ({ page, context }) => {
  await changeForecast(context, { weather_code: 1, visibility: null, wind_gusts_10m: null });
  await context.route((url) => url.hostname === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('/route'), (route) => route.fulfill({ json: { ...drive(), alternates: [drive()] } }));
  const release = await holdAlerts(context);
  await typeLink(page, FULL_LINK);
  await showWeather(page);
  await expect(page.locator('#verdict')).toHaveText('No rough weather in the forecast');
  await expect(page.locator('#worst-at')).toHaveText('Wind gusts and visibility not known');
  const signOf = (sign) => sign.evaluate((element) => getComputedStyle(element, '::before').content);
  expect(await signOf(page.locator('#verdict-sign'))).toBe('"?"');
  await expect(page.locator('#show-worst')).toBeHidden();
  await expect(page.locator('#slide')).toHaveAttribute('aria-valuetext', /, Wind or visibility not known, alerts not checked yet$/);
  release();
  await expect(page.locator('#slide')).toHaveAttribute('aria-valuetext', /, Wind or visibility not known$/);
  for (const line of ['#slider', '#strip']) await expect(page.locator(`${line} .levels span`)).toHaveCSS('background-color', 'rgb(86, 99, 109)');
  await expect(page.locator('#map-key')).toHaveText('Wind or visibility not knownOther routes');
  await page.locator('#open-times').tap();
  const times = page.locator('#leave-table button');
  await expect(times.first()).toHaveText('?');
  await expect(times.first()).toHaveAttribute('aria-label', /: Wind or visibility not known/);
  await expect(page.locator('#leave-table button', { hasText: '✓' })).toHaveCount(0);
  await expect(page.locator('#leave-unsure')).toBeVisible();
  await page.locator('#route-list button').last().tap();
  const looked = page.locator('#route-list .looked').first();
  await expect(looked).toHaveText('No rough weather, wind gusts and visibility not known');
  expect(await signOf(looked.locator('.mark'))).toBe('"?"');
});

test('keeps to fine where all is known', async ({ page, context }) => {
  await changeForecast(context, { weather_code: 1 });
  await typeLink(page, FULL_LINK);
  await showWeather(page);
  await expect(page.locator('#verdict')).toHaveText('No rough weather expected');
  await expect(page.locator('#worst-at')).toBeEmpty();
  await page.locator('#open-times').tap();
  await expect(page.locator('#leave-table button').first()).toHaveText('✓');
  await expect(page.locator('#leave-unsure')).toBeHidden();
});

for (const [wait, time] of [[45, '9:45 AM'], [180, '12:00 PM']]) {
  test(`leaves now, also when the page was opened ${wait} minutes ago`, async ({ page }) => {
    await waitMinutes(page, wait);
    await typeLink(page, FULL_LINK);
    await expect(page.getByRole('button', { name: 'Leaving now' })).toBeVisible();
    await showWeather(page);
    await expect(page.locator('#leave')).toContainText(`Leave Mon ${time}`);
  });
}

test('leaves now when a link is pasted into a page that was open for a while', async ({ page }) => {
  await waitMinutes(page, 45);
  await pasteRoute(page, FULL_LINK);
  await showWeather(page);
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:45 AM');
});

test('leaves now when the position came after a wait', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 38.5, longitude: -99 });
  await typeLink(page, 'https://www.google.com/maps/dir//38.5,-95.4/');
  await showWeather(page);
  await expect(page.locator('#use-position')).toBeVisible();
  await waitMinutes(page, 45);
  await page.locator('#use-position').tap();
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:45 AM');
});

const NO_START = 'https://www.google.com/maps/dir//38.5,-95.4/';
const SHARED_START = `./#${new URLSearchParams({ link: NO_START, leave: NOW / 1000, from: '38.5,-99', units: 'imperial' })}`;

test('names the start of a shared trip for the reader, and asks for no position', async ({ page, context }) => {
  await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = () => { window.wasAsked = true; }; });
  await page.goto(SHARED_START);
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  await expect(page.locator('#use-position')).toBeHidden();
  // It stays so in this tab and on this device.
  await page.getByRole('button', { name: 'Save' }).tap();
  await page.getByRole('button', { name: 'New trip' }).tap();
  await expect(page.locator('#saved-list')).toContainText('Near Great Bend');
  await page.locator('#saved-list .open').tap();
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  await page.reload();
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  expect(await page.evaluate(() => window.wasAsked)).toBeUndefined();
  // Without a town, it is still not the reader's own.
  await context.route('**/data/towns/**', (route) => route.abort());
  await page.goto('about:blank');
  await page.goto(SHARED_START);
  await expect(page.locator('#places')).toHaveText(/^Shared start to/);
});

test('starts a shared trip from the reader’s own position when asked to', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 38.5, longitude: -98 });
  await page.addInitScript(() => { navigator.share = async ({ title }) => { window.title = title; }; });
  await page.goto('about:blank');
  await page.goto(SHARED_START);
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await page.getByRole('button', { name: 'Start from my position' }).tap();
  await expect(page.locator('#places')).toHaveText('Your location to near Ottawa');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await expect(page.locator('#use-position')).toBeHidden();
  await page.reload();
  await expect(page.locator('#places')).toHaveText('Your location to near Ottawa');
  // Whoever gets it is somewhere else.
  await page.getByRole('button', { name: 'Share', exact: true }).tap();
  await expect(page.locator('#share-status')).toContainText('the exact place where the trip starts');
  expect(await page.evaluate(() => window.title)).toBeUndefined();
  await page.getByRole('button', { name: 'Share it anyway' }).tap();
  await expect.poll(() => page.evaluate(() => window.title)).toBe('Weather on the drive to near Ottawa');
});

test('keeps a shared trip when starting from the reader’s position does not work', async ({ page, context }) => {
  await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = (found, refuse) => { Object.assign(window, { found, refuse }); }; });
  await page.goto('about:blank');
  await page.goto(SHARED_START);
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  const start = page.getByRole('button', { name: 'Start from my position' });
  await start.tap();
  await page.evaluate(() => window.refuse());
  await expect(page.locator('#status')).toHaveClass('error');
  await expect(start).toBeFocused();
  // Another try is no error yet.
  await start.tap();
  await expect(page.locator('#status')).toHaveText('Finding your position…');
  await expect(page.locator('#status')).not.toHaveClass('error');
  await context.route(isForecast, (route) => route.abort());
  await page.evaluate(() => window.found({ coords: { latitude: 38.5, longitude: -98 } }));
  await expect(page.locator('#status')).toContainText('Could not reach');
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  await expect(page.locator('#result')).not.toHaveAttribute('inert');
  await expect(start).toBeFocused();
  expect(new URL(page.url()).hash).toContain('from=');
  await context.unroute(isForecast);
  await start.tap();
  await page.evaluate(() => window.found({ coords: { latitude: 38.5, longitude: -98 } }));
  await expect(page.locator('#places')).toHaveText('Your location to near Ottawa');
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.locator('#status')).toHaveText('');
  await expect(page.locator('#progress')).toHaveText('');
});

// Google puts the position that the link was made at into some links.
const PLANNED_AT = 'https://www.google.com/maps/dir/My+Location/Ottawa/@38.5,-97,8z/data=!4m13!4m12!1m5!1m1!1s0x1:0x2!2m2!1d-99!2d38.5!1m5!1m1!1s0x3:0x4!2m2!1d-95.4!2d38.5';

test('knows the start in a shared Google link as that of somebody else', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 38.5, longitude: -98 });
  await page.goto(`./#${new URLSearchParams({ link: PLANNED_AT, leave: NOW / 1000 })}`);
  await expect(page.locator('#places')).toHaveText('Near Great Bend to Ottawa');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await page.getByRole('button', { name: 'Start from my position' }).tap();
  await expect(page.locator('#places')).toHaveText('Your location to Ottawa');
  await page.reload();
  await expect(page.locator('#places')).toHaveText('Your location to Ottawa');
  expect(await page.evaluate(() => sessionStorage.last)).toContain('from=38.5%2C-98');
});

test('keeps “Your location” for a trip that was saved before', async ({ page }) => {
  await page.goto(SHARED_START);
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  await page.getByRole('button', { name: 'Save', exact: true }).tap();
  await page.evaluate(() => {
    const [{ isShared, ...entry }] = JSON.parse(localStorage.getItem('trips'));
    localStorage.setItem('trips', JSON.stringify([entry]));
  });
  await page.getByRole('button', { name: 'New trip' }).tap();
  await page.locator('#saved-list .open').tap();
  await expect(page.locator('#places')).toHaveText('Your location to near Ottawa');
});

test('keeps the shared start for the same time and for another in the form', async ({ page, context }) => {
  await page.goto(SHARED_START);
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  let lookups = 0;
  await context.route((url) => url.pathname === '/route', (route) => { lookups += 1; return route.fallback(); });
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  const again = page.waitForRequest((request) => isForecast(new URL(request.url())));
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await again;
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  expect(lookups).toBe(0);
  for (const hour of ['10', '11']) {
    await page.getByRole('button', { name: 'Edit trip' }).tap();
    await page.getByLabel('Leaving', { exact: true }).fill(`2027-01-11T${hour}:00`);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expect(page.locator('#leave')).toContainText(`Leave Mon ${hour}:00 AM`);
    await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  }
});

test('says that a link holds the exact start before it is shared', async ({ page }) => {
  await page.addInitScript(() => {
    window.shared = [];
    navigator.share = async ({ url }) => { window.shared.push(url); };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (url) => { window.shared.push(url); } } });
  });
  const count = () => page.evaluate(() => window.shared.length);
  await page.goto('about:blank');
  await page.goto(SHARED_START);
  await expect(page.locator('#places')).toHaveText('Near Great Bend to near Ottawa');
  await page.getByRole('button', { name: 'Share', exact: true }).tap();
  await expect(page.locator('#share-status')).toHaveText('This link holds the exact place where the trip starts. Anyone who has it can see that.');
  expect(await count()).toBe(0);
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Share it anyway' }).tap();
  await expect.poll(count).toBe(1);
  expect(await page.evaluate(() => window.shared[0])).toContain('from=38.5');
  await expect(page.getByRole('button', { name: 'Share it anyway' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeFocused();
});

test('keeps a time that was chosen, and offers the days that there are by now', async ({ page }) => {
  await waitMinutes(page, 45);
  await page.getByRole('button', { name: 'Leaving now' }).tap();
  const leaving = page.getByLabel('Leaving', { exact: true });
  await expect(leaving).toHaveValue('2027-01-11T09:45');
  await expect(leaving).toHaveAttribute('max', '2027-01-25T09:45');
  await leaving.fill('2027-01-11T10:30');
  await waitMinutes(page, 24 * 60);
  // The field was never left, so it does not get the focus again.
  await expect(leaving).toBeFocused();
  await leaving.press('Shift');
  await expect(leaving).toHaveAttribute('max', '2027-01-26T09:00');
  await waitMinutes(page, 80);
  await typeLink(page, FULL_LINK);
  await showWeather(page);
  await expect(page.locator('#leave')).toContainText('Leave Mon 10:30 AM');
});

test('says what changed on a saved trip since it was last looked at', async ({ page, context }) => {
  let code = 63;
  await context.route(isForecast, (route) => route.fulfill({ json: forecast(new URL(route.request().url()).searchParams, code) }));
  const since = page.locator('#since');
  const reopen = async () => {
    await page.getByRole('button', { name: 'New trip' }).tap();
    await page.locator('#saved-list .open').tap();
    await expect(page.locator('#leave')).toBeVisible();
    await expect(page.locator('#alerts-status')).toContainText('No official alerts');
  };
  await showTrip(page);
  await expect(since).toBeEmpty();
  // For the evening, so that it is ahead for a while.
  await page.locator('#slide').evaluate((slider) => { slider.value = 20; slider.dispatchEvent(new Event('input')); slider.dispatchEvent(new Event('change')); });
  await expect(page.locator('#leave')).toContainText('Leave Mon 7:00 PM');
  await page.getByRole('button', { name: 'Save', exact: true }).tap();
  await reopen();
  await expect(since).toBeEmpty();
  await waitMinutes(page, 180);
  code = 75;
  await reopen();
  await expect(since).toHaveText('Worse than 3 h ago: heavy snow, was rain.');
  // For another time to leave, there is nothing to compare.
  await page.locator('#slide').evaluate((slider) => { slider.value = 0; slider.dispatchEvent(new Event('input')); });
  await expect(since).toBeEmpty();
  await page.locator('#slide').evaluate((slider) => { slider.dispatchEvent(new Event('change')); });
  await expect(page.locator('#leave')).toContainText('Leave Mon 12:00 PM');
  await expect(since).toBeEmpty();
  // It was looked at now, so the same weather is no news.
  await reopen();
  await expect(page.locator('#verdict')).toHaveText(/^Heavy snow/);
  await expect(since).toBeEmpty();
  code = 1;
  await reopen();
  await expect(since).toHaveText('Better than 1 min ago: no rough weather, was heavy snow.');
});

test.describe('a saved trip whose weather got worse', () => {
  let code;
  test.beforeEach(async ({ page, context }) => {
    code = 63;
    await context.route(isForecast, (route) => route.fulfill({ json: forecast(new URL(route.request().url()).searchParams, code) }));
    await showTrip(page);
    await page.locator('#slide').evaluate((slider) => { slider.value = 20; slider.dispatchEvent(new Event('input')); slider.dispatchEvent(new Event('change')); });
    await expect(page.locator('#leave')).toContainText('Leave Mon 7:00 PM');
  });
  const saveAndLeave = async (page) => {
    await page.getByRole('button', { name: 'Save', exact: true }).tap();
    await page.getByRole('button', { name: 'New trip' }).tap();
    await waitMinutes(page, 180);
    code = 75;
  };
  const WORSE = 'Worse than 3 h ago: heavy snow, was rain.';

  test('says so when its list of stops comes last', async ({ page, context }) => {
    await showWaffles(page);
    await saveAndLeave(page);
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.reload();
    await context.route(/waffle-houses\.json/, async (route) => { await gate; await route.fallback(); });
    await page.locator('#saved-list .open').tap();
    await expect(page.locator('#alerts-status')).toContainText('No official alerts');
    await expect(page.locator('#since')).toBeEmpty();
    release();
    await expect(page.locator('#since')).toHaveText(WORSE);
  });

  test('says so after the page loaded again before the alerts were checked', async ({ page, context }) => {
    await saveAndLeave(page);
    const release = await holdAlerts(context);
    await page.locator('#saved-list .open').tap();
    await expect(page.locator('#verdict')).toHaveText(/^Heavy snow/);
    await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
    await page.reload();
    release();
    await expect(page.locator('#since')).toHaveText(WORSE);
    // Once it was said, it is no news.
    await page.getByRole('button', { name: 'New trip' }).tap();
    await page.locator('#saved-list .open').tap();
    await expect(page.locator('#alerts-status')).toContainText('No official alerts');
    await expect(page.locator('#since')).toBeEmpty();
  });

  test('asks for the alerts again when the page comes back as it was', async ({ page, context }) => {
    await saveAndLeave(page);
    const alerts = [];
    await context.route(isAlerts, (route) => { alerts.push(route); });
    await page.locator('#saved-list .open').tap();
    await expect(page.locator('#verdict')).toHaveText(/^Heavy snow/);
    const [first] = [alerts.splice(0)];
    // Its questions fail just before it is left, while it is away, or just after.
    const turn = (name) => page.evaluate((type) => { dispatchEvent(new PageTransitionEvent(type, { persisted: true })); }, name);
    await first[1].abort();
    await turn('pagehide');
    for (const route of first.slice(2)) await route.abort();
    await turn('pageshow');
    await first[0].abort();
    await expect.poll(() => alerts.length).toBe(first.length);
    await expect(page.locator('#alerts-status')).toHaveText('Checking official alerts…');
    await expect(page.locator('#since')).toBeEmpty();
    for (const route of alerts) await route.fallback();
    await expect(page.locator('#since')).toHaveText(WORSE);
  });

  for (const [kind, id, list, name] of [['Waffle House', '#show-waffles', 'waffle-houses', /Midway/], ['scenic stop', '#show-scenic', 'scenic', /./]]) test(`says so with a ${kind} whose detour is known late`, async ({ page, context }) => {
    await page.getByRole('button', { name: 'Stops', exact: true }).tap();
    await page.locator('label', { has: page.locator(id) }).tap();
    await page.locator('#road').getByRole('checkbox', { name }).first().tap();
    await expect(page.locator('#road')).toContainText('+5\u00a0min\u00a0detour');
    await saveAndLeave(page);
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await context.route((url) => url.pathname === '/sources_to_targets', async (route) => { await gate; await route.fallback().catch(() => {}); });
    const reopened = async () => {
      await expect(page.locator('#alerts-status')).toContainText('No official alerts');
      await expect(page.locator('#road').getByRole('checkbox', { name }).first()).toBeChecked();
      await expect(page.locator('#since')).toBeEmpty();
    };
    await page.locator('#saved-list .open').tap();
    await reopened();
    await page.reload();
    await reopened();
    release();
    await expect(page.locator('#since')).toHaveText(WORSE);
  });

  for (const [kind, id, name] of [['Waffle House', '#show-waffles', /Midway/], ['scenic stop', '#show-scenic', /./]]) test(`measures the detour to a ${kind} again when the page comes back as it was`, async ({ page, context }) => {
    await page.getByRole('button', { name: 'Stops', exact: true }).tap();
    await page.locator('label', { has: page.locator(id) }).tap();
    await page.locator('#road').getByRole('checkbox', { name }).first().tap();
    await expect(page.locator('#road')).toContainText('+5\u00a0min\u00a0detour');
    await saveAndLeave(page);
    const kept = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).includes('Heavy snow'));
    const held = [];
    await context.route((url) => url.pathname === '/sources_to_targets', (route) => { held.push(route); });
    await page.locator('#saved-list .open').tap();
    await expect.poll(() => held.length).toBe(1);
    await expect(page.locator('#alerts-status')).toContainText('No official alerts');
    const turn = (type) => page.evaluate((one) => { dispatchEvent(new PageTransitionEvent(one, { persisted: true })); }, type);
    await held[0].abort();
    await turn('pagehide');
    await page.waitForTimeout(600);
    expect(await kept()).toBe(false);
    await turn('pageshow');
    await expect.poll(() => held.length).toBe(2);
    await held[1].fallback();
    await expect(page.locator('#since')).toHaveText(WORSE);
    expect(await kept()).toBe(true);
  });

  test('asks for no alerts again for an update that was given up', async ({ page, context }) => {
    await saveAndLeave(page);
    await page.locator('#saved-list .open').tap();
    await expect(page.locator('#since')).toHaveText(WORSE);
    await waitMinutes(page, 245);
    const [alerts, forecasts] = [[], []];
    await context.route(isAlerts, (route) => { alerts.push(route); });
    await context.route(isForecast, (route) => { forecasts.push(route); });
    await comeBack(page);
    await expect.poll(() => forecasts.length).toBe(1);
    const asked = 8;
    await expect.poll(() => alerts.length).toBe(asked);
    await page.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
    for (const route of [...forecasts, ...alerts]) await route.abort();
    await expect(page.locator('#update-status')).toHaveText('Could not update.');
    await page.evaluate(() => { dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    await page.waitForTimeout(600);
    expect(alerts.length).toBe(asked);
  });

  test('says so only for the same stops, and until it is updated', async ({ page }) => {
    await showWaffles(page);
    await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
    await saveAndLeave(page);
    await page.locator('#saved-list .open').tap();
    await expect(page.locator('#since')).toHaveText(WORSE);
    const stay = page.getByLabel('Time here');
    await stay.selectOption('60');
    await expect(page.locator('#since')).toBeEmpty();
    await stay.selectOption('30');
    await expect(page.locator('#since')).toHaveText(WORSE);
    await waitMinutes(page, 245);
    code = 1;
    await comeBack(page);
    await expect(page.locator('#verdict')).toHaveText('No rough weather expected');
    await expect(page.locator('#since')).toBeEmpty();
    // Rendered all the time, or its news may not be read out.
    expect(await page.locator('#since').evaluate((line) => [getComputedStyle(line).display, line.offsetHeight])).toEqual(['block', 0]);
  });
});

test('keeps the time of a saved and of a shared trip', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  const address = page.url();
  await page.getByRole('button', { name: 'New trip' }).tap();
  await waitMinutes(page, 45);
  await page.locator('#saved-list .open').tap();
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  await page.goto(`${address}#link=${encodeURIComponent(FULL_LINK)}&leave=${NOW.getTime() / 1000}`);
  await page.reload();
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
});

test('sets a time to leave and a time to arrive', async ({ page }) => {
  await page.getByRole('button', { name: 'Leaving now' }).tap();
  await page.getByLabel('Leaving').fill('2027-01-12T08:00');
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#leave')).toContainText('Leave Tue 8:00 AM');
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await page.getByLabel('Arrive by, in local time there').fill('2027-01-12T18:00');
  await page.getByRole('button', { name: 'Set', exact: true }).tap();
  await expect(page.locator('#leave')).toContainText('Leave Tue 3:00 PM');
});

const isForecast = (url) => url.hostname === 'api.open-meteo.com';

test('keeps the trip when the forecast for another route fails, and tries again', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  const [fast, slow] = [0, 1].map((i) => page.locator('#route-list button').nth(i));
  const fail = (route) => route.abort();
  await context.route(isForecast, fail);
  await slow.tap();
  const again = page.getByRole('button', { name: 'Try again' });
  await expect(page.locator('#route-status')).toHaveText('Could not reach the map or weather service. Check your connection and try again.');
  for (const shown of [page.locator('#route-status'), again, slow]) await expect(shown).toBeInViewport();
  await expect(slow).toBeFocused();
  await expect(fast).toHaveAttribute('aria-pressed', 'true');
  await expect(slow).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#arrive')).toContainText('12:00 PM');
  await expect(page.locator('#status')).toBeEmpty();
  // Still of use: another time comes from the weather that is already here.
  await expect(page.locator('#result')).toHaveJSProperty('inert', false);
  await again.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => scrollY);
  await again.tap();
  await expect(again).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await context.unroute(isForecast, fail);
  await again.tap();
  await expect(page.locator('#arrive')).toContainText('12:30 PM');
  await expect(slow).toHaveAttribute('aria-pressed', 'true');
  await expect(slow).toBeFocused();
  await expect(page.locator('#route-status')).toBeEmpty();
  await expect(again).toBeHidden();
  await fast.tap();
  await expect(page.locator('#arrive')).toContainText('12:00 PM');
  await expect(fast).toBeFocused();
});

// The minutes pass faster.
async function hurry(page) {
  await page.addInitScript(() => {
    const { setInterval } = window;
    window.setInterval = (run, wait) => setInterval(run, wait / 200);
  });
  await page.reload();
}

test('keeps the weather of the routes that were looked at, and asks for it only once', async ({ page, context }) => {
  await hurry(page);
  await offerSlowRoute(context);
  // The slow route has snow, and tolls.
  await context.route((url) => url.hostname === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('/route'), (route) => {
    const trip = (time, name, toll) => {
      const { trip: one } = drive();
      Object.assign(one.summary, { time, has_toll: toll });
      Object.assign(one.legs[0].maneuvers[0], { time, street_names: [name] });
      return one;
    };
    return route.fulfill({ json: { trip: trip(3 * 3600, 'I 70', false), alternates: [{ trip: trip(3.5 * 3600, 'US 50', true) }] } });
  });
  let asked = 0;
  await context.route(isForecast, (route) => {
    asked += 1;
    return route.fulfill({ json: forecast(new URL(route.request().url()).searchParams, asked === 1 ? 1 : 75) });
  });
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#verdict')).toHaveText('No rough weather expected');
  await expect(page.locator('#extras')).toHaveText('Via I-70');
  const [fast, slow] = [0, 1].map((i) => page.locator('#route-list button').nth(i));
  await expect(fast).toHaveText(/^3 h 200 mi I-70$/);
  await expect(slow).toHaveText(/^3 h 30 min 200 mi, tolls US 50$/);
  await page.waitForTimeout(300);
  expect(asked).toBe(1);
  await slow.tap();
  await expect(slow).toHaveText(/tolls US 50 Hazardous: Heavy snow$/);
  await expect(fast).toHaveText(/^3 h 200 mi .* No rough weather$/);
  await expect(page.locator('#extras')).toHaveText('Via US 50, has tolls');
  await expect(page.locator('#alerts-status')).toContainText('No official alerts');
  // Back and forth, without a question to any service.
  const requests = [];
  page.on('request', (request) => { if (!/localhost|tile/.test(new URL(request.url()).hostname)) requests.push(request.url()); });
  await fast.tap();
  await expect(fast).toHaveAttribute('aria-pressed', 'true');
  await expect(fast).toBeFocused();
  await expect(page.locator('#verdict')).toHaveText('No rough weather expected');
  await expect(slow).toHaveText(/tolls US 50 Hazardous: Heavy snow$/);
  await slow.tap();
  await expect(page.locator('#verdict')).toHaveText(/^Heavy snow/);
  await expect(page.locator('#arrive')).toContainText('12:30 PM');
  expect(requests).toEqual([]);
  // An hour later, the forecast is no longer new.
  await waitMinutes(page, 61);
  await expect(fast).toHaveText(/^3 h 200 mi .* No rough weather, 1 h ago$/);
  await fast.tap();
  await expect.poll(() => asked).toBe(3);
});

test('knows the alerts of a route that came while another one was looked up', async ({ page, context }) => {
  await offerSlowRoute(context);
  const release = await holdAlerts(context, [TORNADO]);
  await showTrip(page);
  const [fast, slow] = [0, 1].map((i) => page.locator('#route-list button').nth(i));
  let letGo;
  const gate = new Promise((resolve) => { letGo = resolve; });
  await context.route(isForecast, async (route) => { await gate; await route.fallback(); });
  const answered = page.waitForResponse((response) => response.url().includes('point='));
  await slow.tap();
  await expect(page.locator('#progress')).toHaveText('Getting the forecast…');
  release();
  await answered;
  await page.waitForTimeout(300);
  letGo();
  await expect(slow).toHaveAttribute('aria-pressed', 'true');
  await expect(fast).toHaveText(/^3 h 200 mi .* Hazardous: Tornado Warning$/);
});

test('says that the alerts of a route were not checked', async ({ page, context }) => {
  await offerSlowRoute(context);
  await holdAlerts(context);
  await showTrip(page);
  await takeRoute(page, 2);
  const [fast, slow] = [0, 1].map((i) => page.locator('#route-list button').nth(i));
  await expect(fast).toHaveText(/, alerts not checked$/);
  await expect(slow).not.toContainText('No rough weather');
});

test('compares the routes for the time that each one would leave', async ({ page, context }) => {
  await hurry(page);
  await offerSlowRoute(context);
  await context.route(isForecast, (route) => route.fulfill({ json: forecast(new URL(route.request().url()).searchParams, 1) }));
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#verdict')).toHaveText('No rough weather expected');
  await arriveBy(page, '2027-01-11T13:00');
  const [fast, slow] = [0, 1].map((i) => page.locator('#route-list button').nth(i));
  await takeRoute(page, 2);
  await expect(page.locator('#leave')).toContainText('9:30 AM');
  await expect(fast).toHaveText(/^3 h 200 mi .* No rough weather, leaving Mon\s10:00\sAM$/);
  await expect(slow).toHaveText(/^3 h 30 min 213 mi .* No rough weather$/);
  await takeRoute(page, 1);
  await expect(slow).toHaveText(/^3 h 30 min 213 mi .* No rough weather, leaving Mon\s9:30\sAM$/);
  // Once the drive has begun, another route is for the same start.
  await waitMinutes(page, 125);
  await expect(slow).toHaveText(/^3 h 30 min 213 mi .* No rough weather, 2 h ago$/);
  await slow.tap();
  await expect(page.locator('#leave')).toContainText('10:00 AM');
});

test('keeps a long road name inside a narrow screen', async ({ page, context }) => {
  const long = 'Donaudampfschifffahrtsgesellschaftskapitänsstraße'.repeat(2);
  await context.route((url) => url.hostname === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('/route'), (route) => {
    const [one, two] = [drive().trip, drive().trip];
    for (const trip of [one, two]) trip.legs[0].maneuvers[0].street_names = [long];
    two.summary.time += 1800;
    return route.fulfill({ json: { trip: one, alternates: [{ trip: two }] } });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await showTrip(page);
  await expect(page.locator('#extras')).toContainText('Donau');
  await expectNoSidewaysScroll(page);
  expect(await page.locator('#route-list button').first().evaluate((button) => button.scrollWidth <= button.clientWidth && button.getBoundingClientRect().right <= innerWidth)).toBe(true);
  expect(await page.locator('#extras').evaluate((line) => line.scrollWidth <= line.clientWidth)).toBe(true);
});

// Holds the next forecast back until it is let go.
async function holdForecast(context) {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await context.route(isForecast, async (route) => {
    await gate;
    await route.abort();
  }, { times: 1 });
  return release;
}

test('takes other units while another route is looked up', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  const release = await holdForecast(context);
  await page.locator('#route-list button').nth(1).tap();
  await expect(page.locator('#progress')).toHaveText('Getting the forecast…');
  await page.locator('#units').selectOption('metric');
  release();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.locator('#totals')).toContainText('km');
});

test('keeps the trip on show when the form is sent while another route is looked up', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await holdForecast(context);
  await page.locator('#route-list button').nth(1).tap();
  await expect(page.locator('#progress')).toHaveText('Getting the forecast…');
  await context.route(isForecast, (route) => route.abort());
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#status')).toHaveText(/^Could not reach/);
  await expect(page.locator('#leave')).toBeVisible();
});

test('leaves the time in the form alone when an old shared trip cannot be updated', async ({ page, context }) => {
  await page.goto(`./#${new URLSearchParams({ link: FULL_LINK, leave: NOW / 1000 - 23 * 3600, units: 'imperial' })}`);
  await expect(page.locator('#leave')).toContainText('Leave Sun 10:00 AM');
  await waitMinutes(page, 120);
  await context.route(isForecast, (route) => route.abort());
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#status')).toHaveText(/^Could not reach/);
  await expect(page.getByLabel('Leaving', { exact: true })).toHaveValue('2027-01-10T10:00');
});

test('can go back to the trip that was on show while another route was looked up', async ({ page, context }) => {
  // So the page itself has to know it.
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('Not here'); } }));
  await page.reload();
  await offerSlowRoute(context);
  await showTrip(page);
  await holdForecast(context);
  await page.locator('#route-list button').nth(1).tap();
  await expect(page.locator('#progress')).toHaveText('Getting the forecast…');
  // As the back button of the browser does.
  await page.evaluate(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByRole('button', { name: 'Back to this trip' })).toBeVisible();
});

test('can still change the time after another route has failed', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  await arriveBy(page, '2027-01-12T18:00');
  await context.route(isForecast, (route) => route.abort());
  await page.locator('#route-list button').nth(1).tap();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.locator('#leave')).toContainText('Leave Tue 3:00 PM');
  // The week stays open meanwhile.
  await expect(page.locator('#arrive-by')).toHaveValue('2027-01-12T18:00');
  await page.getByRole('button', { name: /^Leave Tue\s12:00\sPM/ }).tap();
  await expect(page.locator('#arrive')).toContainText('Tue 3:00 PM');
  await expect(page.locator('#route-status')).toBeEmpty();
});

test('keeps the trip when the forecast for another time in the form fails', async ({ page, context }) => {
  await showTrip(page);
  const fail = (route) => route.abort();
  await context.route(isForecast, fail);
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await page.getByLabel('Leaving').fill('2027-01-12T08:00');
  const show = page.getByRole('button', { name: 'Show weather', exact: true });
  await show.tap();
  await expect(page.locator('#status')).toHaveText(/^Could not reach/);
  await expect(page.locator('#status')).toBeInViewport();
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  await expect(page.locator('#leave')).toBeVisible();
  // What was typed is still there for another try.
  await expect(page.getByLabel('Leaving')).toHaveValue('2027-01-12T08:00');
  await context.unroute(isForecast, fail);
  await show.tap();
  await expect(page.locator('#leave')).toContainText('Leave Tue 8:00 AM');
});

for (const isFailure of [false, true]) test(`does not let a late ${isFailure ? 'failure' : 'answer'} replace a newer choice`, async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  // Both the routes and the form can be used then.
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let isDone;
  await context.route(isForecast, async (route) => {
    await gate;
    await (isFailure ? route.abort() : route.fulfill({ json: forecast(new URL(route.request().url()).searchParams) }));
    isDone = true;
  }, { times: 1 });
  await page.locator('#route-list button').nth(1).tap();
  await expect(page.locator('#progress')).toHaveText('Getting the forecast…');
  await page.getByLabel('Leaving').fill('2027-01-12T08:00');
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#leave')).toContainText('Leave Tue 8:00 AM');
  release();
  await expect.poll(() => isDone).toBe(true);
  await page.evaluate(() => new Promise((resolve) => { setTimeout(resolve, 300); }));
  await expect(page.locator('#leave')).toContainText('Leave Tue 8:00 AM');
  await expect(page.locator('#arrive')).toContainText('11:00 AM');
  await expect(page.locator('#route-status')).toBeEmpty();
  await expect(page.locator('#route-list button').first()).toHaveAttribute('aria-pressed', 'true');
});

// A second route that takes half an hour longer.
async function offerSlowRoute(context, hasStop) {
  const slow = drive(hasStop).trip;
  slow.summary.time += 1800;
  slow.summary.length += 20;
  slow.legs[0].maneuvers[0].time += 1800;
  await context.route((url) => url.hostname === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('/route'), (route) => route.fulfill({ json: { ...drive(hasStop), alternates: [{ trip: slow }] } }));
}

async function arriveBy(page, time) {
  if (await page.locator('#arrive-by').isHidden()) await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  await page.locator('#arrive-by').fill(time);
  await page.getByRole('button', { name: 'Set', exact: true }).tap();
}

async function takeRoute(page, number) {
  const route = page.locator('#route-list button').nth(number - 1);
  await route.tap();
  await expect(route).toHaveAttribute('aria-pressed', 'true');
}

const SHARED = `./#${new URLSearchParams({ link: FULL_LINK, leave: NOW / 1000, length: 322000, units: 'imperial' })}`;

test('keeps the route that was chosen when the page loads again', async ({ page, context }) => {
  await offerSlowRoute(context);
  await page.goto(SHARED);
  await takeRoute(page, 2);
  await expect(page.locator('#arrive')).toContainText('12:30 PM');
  expect(new URL(page.url()).hash).toBe('');
  await page.reload();
  await expect(page.locator('#arrive')).toContainText('12:30 PM');
  await expect(page.locator('#route-list button').nth(1)).toHaveAttribute('aria-pressed', 'true');
  // A link that is opened after that still comes first, also in a page that starts anew.
  await page.goto('about:blank');
  await page.goto(SHARED);
  await expect(page.locator('#arrive')).toContainText('12:00 PM');
  await page.reload();
  await expect(page.locator('#arrive')).toContainText('12:00 PM');
});

test('keeps the address of a shared trip while another route fails', async ({ page, context }) => {
  await offerSlowRoute(context);
  await page.goto(SHARED);
  await expect(page.locator('#arrive')).toContainText('12:00 PM');
  await context.route(isForecast, (route) => route.abort());
  await page.locator('#route-list button').nth(1).tap();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect(new URL(page.url()).hash).toContain('link=');
});

for (const [kind, id, list] of [['Waffle Houses', '#show-waffles', 'waffle-houses'], ['Scenic stops', '#show-scenic', 'scenic']]) {
  for (const state of ['loads', 'is still loading', 'fails']) {
    test(`keeps ${kind} switched on when the page loads again and the list ${state}`, async ({ page, context }) => {
      await page.goto(SHARED);
      await expect(page.locator('#arrive')).toContainText('12:00 PM');
      const isList = (url) => url.pathname.endsWith(`/${list}.json`);
      const asked = page.waitForRequest((request) => isList(new URL(request.url())));
      if (state !== 'loads') await context.route(isList, (route) => (state === 'fails' ? route.abort() : undefined));
      await page.getByRole('button', { name: 'Stops' }).tap();
      await page.getByRole('switch', { name: new RegExp(kind) }).tap();
      await expect(page.locator(id)).toBeChecked();
      await asked;
      if (state === 'fails') await expect(page.locator('#bar')).toContainText('did not load');
      expect(new URL(page.url()).hash).toBe('');
      await context.unroute(isList);
      await page.reload();
      await expect(page.locator('#arrive')).toContainText('12:00 PM');
      await expect(page.locator(id)).toBeChecked();
    });
  }
}

test('keeps the time to arrive on another route', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  await arriveBy(page, '2027-01-12T18:00');
  // Not asked for, so it does not count.
  await page.locator('#arrive-by').fill('2027-01-13T10:00');
  for (const [number, time] of [[2, '2:30'], [1, '3:00'], [2, '2:30']]) {
    await takeRoute(page, number);
    await expect(page.locator('#leave')).toContainText(`Leave Tue ${time} PM`);
    await expect(page.locator('#arrive')).toContainText('6:00 PM');
    await expect(page.locator('#arrive-by')).toHaveValue('2027-01-12T18:00');
  }
  // An earlier time, as before.
  await expect(page.locator('#advice')).toContainText('earlier');
  await expect(page.locator('#route-status')).toBeEmpty();
});

test('says when another route is too slow for the time to arrive, and goes back to it', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  await arriveBy(page, '2027-01-11T12:20');
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:20 AM');
  await takeRoute(page, 2);
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  await expect(page.locator('#arrive')).toContainText('12:30 PM');
  await expect(page.locator('#route-status')).toHaveText(/^On this route you would not arrive by Mon\s12:20\sPM, but at about Mon\s12:30\sPM\.$/);
  await expect(page.locator('#arrive-by')).toHaveValue('2027-01-11T12:20');
  await expect(page.locator('#route-status')).toBeInViewport();
  await takeRoute(page, 1);
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:20 AM');
  await expect(page.locator('#route-status')).toBeEmpty();
});

test('still says that a route is late after a stop came and went', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  await arriveBy(page, '2027-01-11T12:20');
  await takeRoute(page, 2);
  await showWaffles(page);
  const stop = page.getByRole('checkbox', { name: /Waffle House, Midway/ });
  for (const time of ['1:05', '12:30']) {
    await stop.tap();
    await expect(page.locator('#arrive')).toContainText(`${time} PM`);
    await expect(page.locator('#route-status')).toHaveText(new RegExp(`^On this route you would not arrive by Mon\\s12:20\\sPM, but at about Mon\\s${time}\\sPM\\.$`));
    await expect(page.locator('#share-status')).toBeEmpty();
    await expect(page.locator('#arrive-by')).toHaveValue('2027-01-11T12:20');
  }
});

test('still says that a route is late after a stop came and went, where the link has a stop too', async ({ page, context }) => {
  await offerSlowRoute(context, true);
  const link = FULL_LINK.replace('/38.5,-95.4', '/38.5,-97.2/38.5,-95.4');
  await page.goto(`./#${new URLSearchParams({ link, leave: NOW / 1000, stays: 35, units: 'imperial' })}`);
  await expect(page.locator('#arrive')).toContainText('12:35 PM');
  // Without the stop of the link, the slow route would be fast enough.
  await arriveBy(page, '2027-01-11T12:40');
  await takeRoute(page, 2);
  const note = page.locator('#route-status');
  await expect(note).toHaveText(/^On this route you would not arrive by Mon\s12:40\sPM,/);
  await showWaffles(page);
  const stop = page.getByRole('checkbox', { name: /Waffle House, Midway/ });
  for (const time of ['1:40', '1:05']) {
    await stop.tap();
    await expect(page.locator('#arrive')).toContainText(`${time} PM`);
    await expect(note).toHaveText(new RegExp(`but at about Mon\\s${time}\\sPM\\.$`));
    await expect(page.locator('#share-status')).toBeEmpty();
  }
});

test('says that a stop makes it late, a minute after leaving on time', async ({ page }) => {
  await showTrip(page);
  await arriveBy(page, '2027-01-11T12:00');
  await waitMinutes(page, 2);
  await showWaffles(page);
  await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
  await expect(page.locator('#arrive')).toContainText('12:35 PM');
  await expect(page.locator('#share-status')).toHaveText('With your stops, you would arrive later than you asked for.');
  await expect(page.locator('#route-status')).toBeEmpty();
});

test('says that a route is late with the stop that was chosen on it before', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  await arriveBy(page, '2027-01-11T12:50');
  await takeRoute(page, 2);
  await showWaffles(page);
  await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
  await expect(page.locator('#share-status')).toHaveText('With your stops, you would arrive later than you asked for.');
  await takeRoute(page, 1);
  await expect(page.locator('#arrive')).toContainText('12:50 PM');
  await takeRoute(page, 2);
  await expect(page.locator('#route-status')).toHaveText(/^On this route you would not arrive by Mon\s12:50\sPM, but at about Mon\s1:05\sPM\.$/);
});

for (const isUpdated of [true, false]) test(`keeps a drive that has started on another route${isUpdated ? ', after an update' : ''}`, async ({ page, context }) => {
  await offerSlowRoute(context);
  // As shared, so that the address knows the time to leave as well.
  await page.goto(`./#${new URLSearchParams({ link: FULL_LINK, leave: NOW / 1000 + 1200, units: 'imperial' })}`);
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:20 AM');
  await arriveBy(page, '2027-01-11T12:20');
  await waitMinutes(page, 120);
  if (isUpdated) {
    await comeBack(page);
    await expect(page.locator('#advice')).toHaveText('This trip has already started.');
  }
  await takeRoute(page, 2);
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:20 AM');
  await expect(page.locator('#arrive')).toContainText('12:50 PM');
  await expect(page.locator('#advice')).toHaveText('This trip has already started.');
  await expect(page.locator('#route-status')).toBeEmpty();
  await expect(page.locator('#arrive-by')).toHaveValue('2027-01-11T12:50');
});

test('forgets the time to arrive once a time to leave is chosen', async ({ page, context }) => {
  await offerSlowRoute(context);
  await showTrip(page);
  await arriveBy(page, '2027-01-12T18:00');
  await page.getByRole('button', { name: /^Leave Tue\s12:00\sPM/ }).tap();
  await takeRoute(page, 2);
  await expect(page.locator('#leave')).toContainText('Leave Tue 12:00 PM');
  await expect(page.locator('#arrive')).toContainText('3:30 PM');
});

test('keeps the time to arrive with a stop and in another time zone', async ({ page, context }) => {
  await offerSlowRoute(context, true);
  // The end of the road is an hour ahead.
  await context.route('https://api.open-meteo.com/**', (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    Object.assign(places.at(-1), { timezone: 'America/New_York', utc_offset_seconds: -5 * 3600 });
    return route.fulfill({ json: places });
  });
  const stop = '38.5,-97.2';
  await page.goto(`./#${new URLSearchParams({ link: FULL_LINK.replace('/38.5,-95.4', `/${stop}/38.5,-95.4`), leave: NOW / 1000, stays: 35, units: 'imperial' })}`);
  await expect(page.locator('#arrive')).toContainText('1:35 PM');
  await arriveBy(page, '2027-01-12T18:00');
  await expect(page.locator('#leave')).toContainText('Leave Tue 1:25 PM');
  // Else it would look like an hour more on the road.
  await expect(page.locator('#leave-clock')).toHaveText('Times to leave are in CST, and to arrive in EST.');
  await expect(page.locator('#arrive-by')).toHaveValue('2027-01-12T18:00');
  await takeRoute(page, 2);
  await expect(page.locator('#leave')).toContainText('Leave Tue 12:55 PM');
  await expect(page.locator('#arrive')).toContainText('6:00 PM');
});

test('says beside a stop what it changes, and takes it back', async ({ page }) => {
  await showTrip(page);
  // Half an hour can be made up for by leaving at once, but not the whole stop.
  await arriveBy(page, '2027-01-11T12:20');
  await showWaffles(page);
  const stop = page.getByRole('checkbox', { name: /Waffle House, Midway/ });
  await stop.tap();
  const impact = page.locator('.impact');
  await expect(impact.locator('p')).toHaveText('35 min longer, so you arrive at 12:55 PM. That is 35 min after the time you asked for.');
  await expect(page.locator('#road > .waffle')).toContainText('35 min longer');
  await expect(page.locator('#stop-news')).toHaveText('35 min longer, so you arrive at 12:55 PM. That is 35 min after the time you asked for.');
  // A longer stay is compared with the one before.
  await page.getByLabel('Time here').selectOption('60');
  await expect(impact.locator('p')).toHaveText(/^30 min longer, so you arrive at 1:25\sPM\./);
  await impact.getByRole('button', { name: 'Undo' }).tap();
  await expect(page.locator('#arrive')).toContainText('12:55 PM');
  await expect(page.getByLabel('Time here')).toHaveValue('30');
  await expect(page.getByLabel('Time here')).toBeFocused();
  await expect(impact).toHaveCount(0);
  await expect(page.locator('#stop-news')).toHaveText('The trip is as it was.');
  // Without the stop, the drive leaves in time again.
  await stop.tap();
  await expect(impact.locator('p')).toHaveText('35 min shorter, so you arrive at 12:20 PM.');
  await impact.getByRole('button', { name: 'Undo' }).tap();
  await expect(stop).toBeChecked();
  await expect(stop).toBeFocused();
  await expect(page.locator('#arrive')).toContainText('12:55 PM');
  await expect(page.locator('#arrive-by')).toHaveValue('2027-01-11T12:20');
  // With enough time, it leaves earlier instead.
  await stop.tap();
  await arriveBy(page, '2027-01-11T15:00');
  await expect(impact).toHaveCount(0);
  await stop.tap();
  await expect(impact.locator('p')).toHaveText('35 min longer, so you leave at 11:25 AM to arrive at 3:00 PM.');
  await impact.getByRole('button', { name: 'Undo' }).tap();
  await expect(page.locator('#leave')).toContainText('Leave Mon 12:00 PM');
});

test('says what a stop of the link changes, on another day too', async ({ page, context }) => {
  await context.route((url) => url.hostname === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('/route'), (route) => route.fulfill({ json: drive(true) }));
  await typeLink(page, FULL_LINK.replace('/38.5,-95.4/', '/38.5,-97.2/38.5,-95.4/'));
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#arrive')).toContainText('12:00 PM');
  // Leaving at a quarter past midnight, so half an hour earlier is the day before.
  await arriveBy(page, '2027-01-12T03:15');
  await expect(page.locator('#leave')).toContainText('Leave Tue 12:15 AM');
  await page.getByLabel('Time here').selectOption('30');
  const impact = page.locator('.impact');
  await expect(impact.locator('p').first()).toHaveText('30 min longer, so you leave at Mon 11:45 PM to arrive at Tue 3:15 AM.');
  // It can be read by day and by night, whenever the trip starts.
  for (const start of ['day', 'night']) {
    for (const tone of ['day', 'night']) {
      const [text, back] = await impact.evaluate((item, [first, own]) => {
        document.body.dataset.start = first;
        item.closest('#road > *').dataset.tone = own;
        const light = (color) => color.match(/\d+/g).slice(0, 3).reduce((sum, part) => sum + Number(part), 0);
        return [light(getComputedStyle(item.querySelector('button')).color), light(getComputedStyle(item).backgroundColor)];
      }, [start, tone]);
      expect(Math.abs(text - back), `${tone} on a trip from the ${start}`).toBeGreaterThan(500);
    }
  }
  await impact.getByRole('button', { name: 'Undo' }).tap();
  await expect(page.locator('#leave')).toContainText('Leave Tue 12:15 AM');
  await expect(page.getByLabel('Time here')).toHaveValue('0');
  await expect(page.getByLabel('Time here')).toBeFocused();
});

test('takes nothing of another stop for what the last one changed', async ({ page, context }) => {
  // Two places, and the detour to the first one is known late.
  await context.route('**/data/waffle-houses.json', (route) => route.fulfill({ json: [[38.5, -98, '1 First St', 'West, KS'], [38.5, -96.5, '2 Second St', 'East, KS']] }));
  const answers = [];
  await context.route((url) => url.pathname === '/sources_to_targets', (route) => new Promise((done) => { answers.push(() => done(route.fulfill({ json: { sources_to_targets: [[{ time: 600 }, { time: 900 }], [{ time: 0 }, { time: 600 }]] } }))); }));
  await showTrip(page);
  await showWaffles(page);
  await page.getByRole('checkbox', { name: /First St/ }).tap();
  await page.getByRole('checkbox', { name: /Second St/ }).tap();
  const impact = page.locator('.impact');
  await expect(impact.locator('p').first()).toHaveText('30 min longer, so you arrive at 1:00 PM.');
  await expect.poll(() => answers.length).toBeGreaterThan(0);
  for (let given = 0; given < answers.length; given += 1) {
    answers[given]();
    await page.waitForTimeout(200);
  }
  await expect(page.locator('#arrive')).toContainText('1:05 PM');
  await expect(impact).toHaveCount(0);
});

for (const isLonger of [false, true]) test(`takes a detour that is known late for ${isLonger ? 'no part of a longer stay' : 'a part of a new stop'}`, async ({ page, context }) => {
  let answer;
  await context.route((url) => url.pathname === '/sources_to_targets', (route) => new Promise((done) => { answer = () => done(route.fulfill({ json: { sources_to_targets: [[{ time: 600 }, { time: 900 }], [{ time: 0 }, { time: 600 }]] } })); }));
  await showTrip(page);
  await showWaffles(page);
  await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
  const impact = page.locator('.impact');
  await expect(impact.locator('p').first()).toHaveText('30 min longer, so you arrive at 12:30 PM.');
  if (isLonger) await page.getByLabel('Time here').selectOption('60');
  await expect.poll(() => Boolean(answer)).toBe(true);
  answer();
  await expect(page.locator('#arrive')).toContainText(isLonger ? '1:05 PM' : '12:35 PM');
  if (isLonger) await expect(impact).toHaveCount(0);
  else await expect(impact.locator('p').first()).toHaveText('35 min longer, so you arrive at 12:35 PM.');
});

test('says nothing more of a stop once another time was chosen', async ({ page }) => {
  await showTrip(page);
  await showWaffles(page);
  await expect(page.locator('#road > .waffle input')).toBeVisible();
  // Both within the moment before it is read out.
  await page.evaluate(() => {
    document.querySelector('#road > .waffle input').click();
    const field = document.getElementById('arrive-by');
    // Too far ahead for a forecast, so the trip stays.
    field.value = '2027-03-01T12:00';
    field.form.requestSubmit();
  });
  await expect(page.locator('#arrival-status')).toContainText('no forecast that far ahead');
  await expect(page.locator('#arrive')).toContainText('12:35 PM');
  await expect(page.locator('.impact')).toHaveCount(0);
  await page.waitForTimeout(900);
  await expect(page.locator('#stop-news')).toBeEmpty();
});

test('says beside a stop that it meets an alert, until something else changes', async ({ page, context }) => {
  await standInStorm(context, [STORM]);
  await showTrip(page);
  // An hour before the warning, a drive counts as meeting it.
  await showWaffles(page);
  await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
  const impact = page.locator('.impact');
  await expect(impact).toContainText('New on the way: Winter Storm Warning');
  await expect(page.locator('#stop-news')).toHaveText(/arrive at 12:35\sPM\. New on the way: Winter Storm Warning$/);
  await expect(page.locator('#verdict')).toHaveText('Winter Storm Warning');
  await page.setViewportSize({ width: 320, height: 700 });
  await expectNoSidewaysScroll(page);
  // The time to spend there keeps inside its row, whatever the width of the letters.
  await expect.poll(() => page.getByLabel('Time here').evaluate((field) => field.getBoundingClientRect().right - field.closest('.what').getBoundingClientRect().right)).toBeLessThanOrEqual(0);
  await impact.getByRole('button', { name: 'Undo' }).tap();
  await expect(page.locator('#verdict')).toHaveText(/^Rain/);
  await expect(page.locator('#arrive')).toContainText('12:00 PM');
  // Another time to leave has nothing to do with the stop.
  await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
  await expect(impact).toBeVisible();
  await page.locator('#leave-later').tap();
  await expect(impact).toHaveCount(0);
});

test('goes back to the time to arrive when the stop that made it too late is gone', async ({ page }) => {
  await showTrip(page);
  await arriveBy(page, '2027-01-11T12:20');
  await showWaffles(page);
  const stop = page.getByRole('checkbox', { name: /Waffle House, Midway/ });
  await stop.tap();
  await expect(page.locator('#arrive')).not.toContainText('12:20 PM');
  await stop.tap();
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:20 AM');
  await expect(page.locator('#arrive')).toContainText('12:20 PM');
  await expect(page.locator('#arrive-by')).toHaveValue('2027-01-11T12:20');
});

test('has a small map of the drive, which opens the large one', async ({ page }) => {
  await showTrip(page);
  const [map, peek] = [page.locator('#map'), page.getByRole('button', { name: 'Open map' })];
  await expect(map.locator('.leaflet-marker-icon').first()).toBeVisible();
  // Only a picture, so that the page scrolls under a finger on it.
  await expect(map).toHaveJSProperty('inert', true);
  await expect(page.locator('#map-size')).toBeHidden();
  await expect(map).toContainText('OpenStreetMap');
  // Above the road, and all of it opens the large one.
  const [road, space, button] = await Promise.all(['#road', '#map-space', '#peek'].map((id) => page.locator(id).boundingBox()));
  expect(space.y + space.height).toBeLessThanOrEqual(road.y);
  expect(button).toEqual(space);
  await expectWholeRoute(map);
  await expectNoSidewaysScroll(page);
  await peek.tap();
  await expect(map).toHaveClass(/full/);
  await expect(map).toHaveJSProperty('inert', false);
  // Closer, which leaves out the ends of the route.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).tap();
  await page.getByRole('button', { name: 'Close map' }).tap();
  await expect(map).not.toHaveClass(/full/);
  await page.waitForTimeout(600); // Longer than the last zoom takes to end.
  await expectWholeRoute(map);
  await expect(peek).toBeFocused();
});

// How many parts of the map lie over the box around all pins, since a route can run
// anywhere in it.
const countCovers = (map) => map.evaluate((element) => {
  const boxes = (what) => [...element.querySelectorAll(what)].map((part) => part.getBoundingClientRect()).filter((box) => box.width);
  const pins = boxes('.leaflet-marker-icon');
  const [left, right, top, bottom] = [Math.min(...pins.map((pin) => pin.left)), Math.max(...pins.map((pin) => pin.right)), Math.min(...pins.map((pin) => pin.top)), Math.max(...pins.map((pin) => pin.bottom))];
  return boxes('.leaflet-control').filter((box) => box.left < right && box.right > left && box.top < bottom && box.bottom > top).length;
});

// To the north, from the dark into the rain, so that the key takes two lines.
async function driveNorth(context, miles) {
  const line = [0, 1, 2].map((i) => ({ lat: 34 + (i * miles) / 138, lon: -97.2 }));
  const north = drive();
  north.trip.legs[0].shape = encodeLine(line);
  await context.route((url) => url.hostname === 'valhalla1.openstreetmap.de' && url.pathname.endsWith('/route'), (route) => route.fulfill({ json: north }));
  const wet = Date.parse('2027-01-12T14:00:00Z') / 1000;
  await context.route(isForecast, (route) => {
    const places = forecast(new URL(route.request().url()).searchParams);
    for (const { hourly } of places) hourly.weather_code = hourly.time.map((time) => (time < wet ? 1 : 63));
    return route.fulfill({ json: places });
  });
}

for (const miles of [200, 330, 520]) {
  test(`fits a route of ${miles} miles to the north between the buttons and the key of the map`, async ({ page, context }) => {
    await driveNorth(context, miles);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Leaving now' }).tap();
    await page.getByLabel('Leaving', { exact: true }).fill('2027-01-12T06:00');
    await typeLink(page, FULL_LINK);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    const map = page.locator('#map');
    await expect(page.locator('#map-key li')).toHaveText(['Fine', 'Take care', 'Dark']);
    // The last ones are windows that are wide, but low or very low.
    for (const [width, height] of [[1280, 800], [1024, 768], [1366, 650], [1920, 1080], [1400, 420], [1280, 200]]) {
      await page.setViewportSize({ width, height });
      await expectWholeRoute(map);
      await expect.poll(() => countCovers(map), `parts of the map over the route at ${width} by ${height}`).toBe(0);
    }
    // With doubled text, the credit of the map takes two lines.
    await page.setViewportSize({ width: 196, height: 500 });
    await page.getByRole('button', { name: 'Open map' }).tap();
    await expectWholeRoute(map);
    await expect.poll(() => countCovers(map), 'parts of the large map over the route').toBe(0);
  });
}

test('keeps the focus and the large map while the window changes between its columns', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await showTrip(page);
  const follows = (first, second) => page.evaluate(([a, b]) => Boolean(document.querySelector(a).compareDocumentPosition(document.querySelector(b)) & Node.DOCUMENT_POSITION_FOLLOWING), [first, second]);
  // The keyboard goes from left to right.
  await expect.poll(() => follows('#road-title', '#map-size')).toBe(true);
  await page.locator('#map-size').focus();
  await page.setViewportSize({ width: 1100, height: 768 });
  // The page learns of its new size a moment later in Safari.
  await expect.poll(() => follows('#map-size', '#road-title')).toBe(true);
  await expect(page.locator('#map-size')).toBeFocused();
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect.poll(() => follows('#road-title', '#map-size')).toBe(true);
  await expect(page.locator('#map-size')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#map')).toHaveClass(/full/);
  await page.setViewportSize({ width: 1100, height: 768 });
  await expect(page.locator('#map')).toHaveClass(/full/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel #map')).toBeVisible();
  await expectWholeRoute(page.locator('#map'));
  // Nothing is left of the room that the slider kept beside the road.
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.locator('#panel #map')).toHaveCount(0);
  await page.getByRole('slider', { name: 'When to leave' }).press('ArrowRight');
  expect(await page.locator('#way').getAttribute('style') ?? '').toBe('');
});

for (const [width, height] of [[1024, 768], [1280, 720], [1366, 768], [1920, 1080]]) {
  test(`keeps the route clear of the buttons and the key of the map on a window of ${width} by ${height}`, async ({ page }) => {
    await showTrip(page);
    const map = page.locator('#map');
    // Between two sizes that lay the page out in other ways.
    for (const size of [{ width, height }, { width: 1000, height: 700 }, { width: 1500, height: 900 }, { width, height }]) {
      await page.setViewportSize(size);
      await expectWholeRoute(map);
      await expect.poll(() => countCovers(map), `parts of the map over the route at ${size.width}`).toBe(0);
    }
    if (width < 1280) return;
    // Everything that answers “is it safe to go” is in sight at once.
    const at = (id) => page.locator(id).boundingBox();
    for (const id of ['#sign', '#answer', '#slider', '#map', '#map-key']) {
      const { y, height: tall } = await at(id);
      expect(y, id).toBeGreaterThanOrEqual(0);
      expect(y + tall, id).toBeLessThanOrEqual(height);
    }
    const [panel, drive, space] = [await at('#panel'), await at('#drive'), await at('#map-space')];
    expect(drive.x).toBeGreaterThanOrEqual(panel.x + panel.width - 1);
    expect(space.x).toBeGreaterThanOrEqual(drive.x + drive.width - 1);
    expect(space.width).toBeGreaterThan(250);
    expect((await at('#road > li:first-child > :last-child')).width, 'the words of the road').toBeGreaterThan(290);
    // The map stays beside the road, however far that goes.
    await page.evaluate(() => {
      document.getElementById('road').style.paddingBottom = '3000px';
      scrollTo(0, 2500);
    });
    await expect(map).toBeInViewport({ ratio: 1 });
    await expectNoSidewaysScroll(page);
  });
}

test('names the controls for what they do, each on one line on a small phone', async ({ page, context }) => {
  await offerSlowRoute(context);
  for (const width of [320, 360, 393]) {
    await page.setViewportSize({ width, height: 568 });
    if (width === 320) await showTrip(page);
    for (const name of ['Compare times or set arrival', 'Map', 'Stops', 'Save', 'Share', 'Edit trip']) {
      const button = page.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      // A line of text has one box.
      expect(await button.evaluate((element) => {
        const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let lines = 0;
        while (texts.nextNode()) {
          range.selectNodeContents(texts.currentNode);
          lines += range.getClientRects().length;
        }
        return lines;
      }), `lines of ${name} at ${width}`).toBe(1);
    }
    await expectNoSidewaysScroll(page);
  }
});

test('has the map within reach along the whole road, and once on a computer', async ({ page }) => {
  await showTrip(page);
  const open = page.getByRole('button', { name: 'Map', exact: true });
  for (const row of [0, 1, -1]) {
    await page.locator('#road > li').nth(row).evaluate((item) => item.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(open).toBeInViewport({ ratio: 1 });
  }
  await open.tap();
  await expect(page.locator('#map')).toHaveClass(/full/);
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  for (const width of [1000, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(open).toBeHidden();
    await expect(page.locator('#map')).toBeVisible();
  }
});

test('has the map above the tools on a wide screen, and the small one again on a narrow one', async ({ page }) => {
  const { width, height } = page.viewportSize();
  await showTrip(page);
  await page.setViewportSize({ width: 1100, height: 800 });
  const map = page.locator('#map');
  await expect(map).toHaveJSProperty('inert', false);
  await expect(page.locator('#peek')).toBeHidden();
  expect(await page.locator('#way ~ #bar').count()).toBe(1);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).tap();
  // The focus stays on the button of the large map, and goes to the small one.
  await page.getByRole('button', { name: 'Full screen' }).tap();
  await page.locator('#map-size').focus();
  await page.setViewportSize({ width, height });
  await expect(page.locator('#times-to-leave + #way')).toHaveCount(1);
  await expect(page.locator('#map-size')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#peek')).toBeFocused();
  await expect(map).toHaveJSProperty('inert', true);
  await expectWholeRoute(map);
});

test('fits the route again when the screen became wide while the map was open', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Open map' }).tap();
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(page.locator('#panel > #way')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#map')).not.toHaveClass(/full/);
  await expectWholeRoute(page.locator('#map'));
});

test('shows the trip without a map when its library does not load', async ({ page, context }) => {
  await context.route(/leaflet.*\.js/, (route) => route.abort());
  await page.reload();
  await showTrip(page);
  await expect(page.locator('#map-space')).toBeHidden();
  await expect(page.locator('#open-map')).toBeHidden();
});

test('opens the map over the whole screen, and copies an address from it', async ({ page }) => {
  await showTrip(page);
  await showWaffles(page);
  // The map leaves out a place that lies close to the weather, unless it is a stop.
  await page.locator('#road').getByRole('checkbox').tap();
  await page.getByRole('button', { name: 'Map', exact: true }).tap();
  const { width, height } = page.viewportSize();
  expect(await page.locator('#map').boundingBox()).toEqual({ x: 0, y: 0, width, height });
  await page.getByRole('button', { name: /^Waffle House, Midway/ }).tap();
  // Said only once the browser has taken it. Safari lets no test read it back.
  await expect(page.locator('.leaflet-popup')).toContainText(WAFFLE_HOUSE);
  await expect(page.locator('.leaflet-popup')).toContainText('Address copied');
  await page.getByRole('button', { name: 'Close map' }).tap();
  await expect(page.locator('#map')).not.toHaveClass(/full/);
  await expect(page.locator('.leaflet-popup')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toBeFocused();
});

for (const [name, isWide] of [['Open map'], ['Map'], ['Full screen', true]]) {
  test(`keeps the keyboard inside the large map, opened with “${name}”`, async ({ page }) => {
    if (isWide) await page.setViewportSize({ width: 1100, height: 800 });
    await showTrip(page);
    const opener = page.getByRole('button', { name, exact: true });
    const dialog = page.getByRole('dialog', { name: 'Map of the drive' });
    await expect(dialog).toHaveCount(0);
    for (const close of ['Escape', 'Enter']) {
      await opener.focus();
      await page.keyboard.press('Enter');
      await expect(dialog).toBeVisible();
      const button = dialog.getByRole('button', { name: 'Close map' });
      await expect(button).toBeFocused();
      // A modal one makes the browser keep all behind it from a finger, a key and a screen reader.
      expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);
      await page.locator('#change').evaluate((element) => element.focus());
      await expect(button).toBeFocused();
      const [forward, back] = [new Set(), new Set()];
      for (const [key, reached] of [['Tab', forward], ['Shift+Tab', back]]) {
        for (let i = 0; i < 20; i++) {
          await page.keyboard.press(key);
          const at = await page.evaluate(() => {
            const used = document.activeElement;
            // Between the last and the first, the keyboard is with the browser itself.
            if (used === document.body) return 'the browser';
            return used.closest('dialog') ? used.getAttribute('aria-label') ?? used.textContent : `behind: ${used.id}`;
          });
          reached.add(at);
        }
        expect([...reached].filter((at) => at.startsWith('behind'))).toEqual([]);
        expect([...reached]).toEqual(expect.arrayContaining(['Zoom in', 'Zoom out', 'OpenStreetMap', 'Close map']));
      }
      // Closer, the ends of the road are farther apart.
      const length = () => dialog.locator('.leaflet-overlay-pane path').first().evaluate((road) => Math.round(road.getBBox().width));
      const before = await length();
      await dialog.getByRole('button', { name: 'Zoom in' }).press('Enter');
      await expect.poll(length).toBeGreaterThan(before);
      await dialog.getByRole('button', { name: 'Zoom out' }).press('Enter');
      await expect.poll(length).toBe(before);
      const credit = dialog.getByRole('link', { name: 'OpenStreetMap' });
      await expect(credit).toBeVisible();
      await expect(credit).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
      if (close === 'Enter') await button.focus();
      await page.keyboard.press(close);
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    }
    // The page can be used again.
    await page.getByRole('button', { name: 'Edit trip', exact: true }).focus();
    await expect(page.getByRole('button', { name: 'Edit trip', exact: true })).toBeFocused();
  });
}

test('shows the page with its map again when the browser closes the large one by itself', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Open map' }).tap();
  await page.getByRole('dialog').evaluate((dialog) => dialog.close());
  await expect(page.getByRole('button', { name: 'Open map' })).toBeFocused();
  await expect(page.locator('#map-space #map')).not.toHaveClass(/full/);
  await expectWholeRoute(page.locator('#map'));
});

test('says over the large map what the page behind it says', async ({ page, context }) => {
  const release = await holdAlerts(context, [TORNADO]);
  await showTrip(page);
  await showWaffles(page);
  await expect(page.locator('#waffle-note')).not.toBeEmpty();
  await page.getByRole('button', { name: 'Open map' }).tap();
  const news = page.getByRole('dialog').getByRole('status');
  await expect(news).toBeEmpty();
  release();
  // Without the note on the stops, which was there before.
  await expect(news).toHaveText('Official alert: Tornado Warning');
  // It stays when another message goes, and makes room for the next.
  const say = (id, text) => page.locator(id).evaluate((status, words) => { status.textContent = words; }, text);
  await say('#waffle-note', '');
  await expect(news).toHaveText('Official alert: Tornado Warning');
  await say('#update-status', 'Could not update.');
  await expect(news).toHaveText('Could not update.');
  await page.getByRole('button', { name: 'Close map' }).tap();
  await expect(page.locator('#map-news')).toBeEmpty();
});

test('closes the large map when the trip goes', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Open map' }).tap();
  // As the back button of the browser does.
  await page.evaluate(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.locator('#map')).toBeHidden();
  await page.getByRole('button', { name: 'Back to this trip' }).tap();
  await expect(page.getByRole('button', { name: 'Open map' })).toBeVisible();
  await expectWholeRoute(page.locator('#map'));
});

test('shares a link that opens the same trip', async ({ page }) => {
  await page.addInitScript(() => {
    // Safari opens its share menu only right after a tap.
    navigator.share = async ({ url }) => { window.shared = { url, isAfterTap: navigator.userActivation.isActive }; };
  });
  await page.reload();
  await showTrip(page);
  await page.getByRole('button', { name: 'Share' }).tap();
  const shared = await page.evaluate(() => window.shared);
  expect(shared.isAfterTap).toBe(true);
  await page.goto('about:blank');
  await page.goto(shared.url);
  await expectRain(page);
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
});

test('keeps the trip when the page loads again, also without a signal', async ({ page, context }) => {
  await showTrip(page);
  // The rain has turned to snow by the time the page loads again.
  await context.route((url) => url.hostname === 'api.open-meteo.com', (route) => route.fulfill({ json: forecast(new URL(route.request().url()).searchParams, 73) }));
  await page.reload();
  await expect(page.locator('#verdict')).toHaveText(/^Snow/);
  await expect(page.locator('#worst-at')).toContainText('Hazardous');
  await expect(page.locator('#leave')).toContainText('Leave Mon 9:00 AM');
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  await page.reload();
  await expect(page.locator('#status')).toContainText('No new forecast could be loaded');
  await expect(page.locator('#open-stops')).toBeHidden();
  await expect(page.locator('#choices')).toBeHidden();
  await expect(page.locator('#stop-kinds')).toBeHidden();
  await expect(page.locator('#road > .weather')).toHaveCount(4);
});

test('shows the whole drive on the first screen, and goes to where it is tapped', async ({ page }) => {
  await showTrip(page);
  const strip = page.locator('#strip');
  await expect(strip).toBeInViewport({ ratio: 1 });
  await expect(strip.locator('.surface [data-surface="wet"]')).toHaveCount(1);
  await expect(strip.locator('.levels [data-level="1"]')).toHaveCount(1);
  const { width, height } = await strip.boundingBox();
  await strip.tap({ position: { x: width / 2, y: height / 3 } });
  await expect(page.locator('#road > .weather:focus')).toContainText('100 mi');
});

const LONG_LINK = 'https://www.google.com/maps/dir/Truth+or+Consequences,+NM/Rancho+Santa+Margarita,+CA/data=!4m10!4m9!1m3!2m2!1d-99!2d38.5!1m3!2m2!1d-95.4!2d38.5!3e0';

// What runs off the page, and which words lie on others. The week scrolls in its own
// box, and the map is a picture.
function findCrowded(page) {
  return page.evaluate((width) => {
    const isSeen = (element) => element.checkVisibility() && !element.closest('.unseen, svg, #map, #skip, #road-title, .has-trip header') && !element.matches('option');
    const all = [...document.querySelectorAll('body *')].filter(isSeen);
    const name = (element) => `${element.tagName}#${element.closest('[id]')?.id} “${element.textContent.trim().slice(0, 30)}”`;
    const words = [];
    for (const element of all) {
      for (const node of element.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.data.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        words.push(...[...range.getClientRects()].map((box) => ({ element, box })));
      }
    }
    const off = [...all.map((element) => ({ element, box: element.getBoundingClientRect() })), ...words]
      .filter(({ element, box }) => box.width && !element.closest('#leave-table, #scene') && (box.left < -1 || box.right > width + 1))
      .map(({ element }) => `off the page: ${name(element)}`);
    // The day of a row stays while its times scroll below it.
    const isDay = ({ element }) => element.matches('#leave-table [scope="row"]');
    const isTime = ({ element }) => element.matches('#leave-table :is(button, [scope="col"])');
    const on = words.flatMap((a, i) => words.slice(i + 1).filter((b) => {
      const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const down = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      // Lines may touch, since a letter does not fill its box.
      return across > 2 && down > 0.35 * Math.min(a.box.height, b.box.height) && !(isDay(a) && isTime(b)) && !(isTime(a) && isDay(b));
    }).map((b) => `on each other: ${name(a.element)} and ${name(b.element)}`));
    return [...off, ...on];
  }, page.viewportSize().width);
}

for (const width of [320, 375, 393]) {
  test(`fits a ${width} pixel screen with everything at twice its size`, async ({ page, context }) => {
    // As Safari does it: the page has half the width for the same letters.
    await page.setViewportSize({ width: Math.floor(width / 2), height: 350 });
    await expect(page.locator('#example-road > li').first()).toBeVisible();
    expect(await findCrowded(page), 'the first page').toEqual([]);
    await expectNoSidewaysScroll(page);

    // Long names, a wide range of temperatures, an alert and stops.
    await context.route((url) => url.hostname === 'api.open-meteo.com', (route) => {
      const places = forecast(new URL(route.request().url()).searchParams);
      places.forEach(({ hourly }, i) => { hourly.temperature_2m = hourly.temperature_2m.map(() => (i === 4 ? 42.2 : 37.8)); });
      return route.fulfill({ json: places });
    });
    await context.route(isAlerts, (route) => route.fulfill({ json: { features: route.request().url().includes('point=') ? [STORM, TORNADO] : [] } }));
    await context.route('**/data/scenic.json', (route) => route.fulfill({ json: [[38.5, -97.4, 'Made-up International Overlook', 12, 0, 0, '']] }));
    await typeLink(page, LONG_LINK);
    expect(await findCrowded(page), 'the form').toEqual([]);
    await expectNoSidewaysScroll(page);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expect(page.locator('#verdict')).toHaveText('Tornado Warning');
    await expect(page.locator('#places')).toHaveText('Truth or Consequences to Rancho Santa Margarita');
    await expect(page.locator('#road')).toContainText(/\d+ to 108°F/);
    await page.getByRole('button', { name: /^Stops/ }).tap();
    await page.locator('label', { has: page.locator('#show-waffles') }).tap();
    await page.locator('label', { has: page.locator('#show-scenic') }).tap();
    await expect(page.locator('#road > .scenic')).toBeVisible();
    await page.getByRole('checkbox', { name: /Waffle House, Midway/ }).tap();
    await expect(page.locator('#stop-plan')).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).tap();
    await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
    await page.evaluate(() => document.querySelectorAll('details').forEach((details) => { details.open = true; }));
    // The bar with the total floats over the road.
    await page.addStyleTag({ content: '#stop-plan { position: static !important }' });
    expect(await findCrowded(page), 'the trip').toEqual([]);
    await expectNoSidewaysScroll(page);
    // Each time below the other.
    const [leave, arrive] = await Promise.all(['#leave', '#arrive'].map((id) => page.locator(id).boundingBox()));
    expect(arrive.y).toBeGreaterThanOrEqual(leave.y + leave.height);
    // The week scrolls in its box, and starts at the chosen time with its day.
    const week = page.locator('#leave-scroll');
    expect(await week.evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)).toBeGreaterThan(0);
    await week.scrollIntoViewIfNeeded();
    await expect(week.locator('[aria-pressed="true"]')).toBeInViewport({ ratio: 0.9 });
    await expect(week.getByRole('rowheader').first()).toBeInViewport({ ratio: 0.9 });

    // In the evening the sun sets on the way.
    await week.getByRole('button', { name: /^Leave Mon\s3:00\sPM/ }).tap();
    await expect(page.locator('#road > .sunset').first()).toBeVisible();
    expect(await findCrowded(page), 'the trip at sunset').toEqual([]);
    await expectNoSidewaysScroll(page);

    await page.getByRole('button', { name: 'New trip' }).tap();
    await expect(page.locator('#saved')).toBeVisible();
    expect(await findCrowded(page), 'the first page with a saved trip').toEqual([]);
    await expectNoSidewaysScroll(page);
    await page.goto('./privacy.html');
    expect(await findCrowded(page), 'the privacy page').toEqual([]);
    await expectNoSidewaysScroll(page);
  });
}

// From a little larger than usual to twice the size.
for (const width of [160, 196, 274, 318]) {
  test(`shows every time of the week whole on a page ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 });
    await showTrip(page);
    await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
    const week = page.locator('#leave-scroll');
    // The ring around a time is up to 5 pixels wide.
    const hidden = (time) => time.evaluate((button) => {
      const box = button.getBoundingClientRect();
      const day = button.closest('tr').querySelector('th').getBoundingClientRect();
      const { left, right } = document.getElementById('leave-scroll').getBoundingClientRect();
      return Math.max(day.right + 5 - box.left, left + 5 - box.left, box.right + 5 - right, 0);
    });
    await expect.poll(() => hidden(week.locator('[aria-pressed="true"]'))).toBeLessThanOrEqual(1);
    // No day or hour runs into the next one.
    expect(await week.locator('th').evaluateAll((heads) => heads.filter((head) => head.scrollWidth > head.clientWidth + 1).map((head) => head.textContent))).toEqual([]);
    const times = week.locator('tr:nth-child(-n+3) button');
    const count = await times.count();
    expect(count).toBeGreaterThan(9);
    await times.first().focus();
    for (let i = 0; i < count; i += 1) {
      if (i) await page.keyboard.press('Tab');
      await expect(times.nth(i)).toBeFocused();
      await expect.poll(() => hidden(times.nth(i)), { message: `time ${i}` }).toBeLessThanOrEqual(1);
    }
    for (let i = count - 2; i >= 0; i -= 1) {
      await page.keyboard.press('Shift+Tab');
      await expect(times.nth(i)).toBeFocused();
      await expect.poll(() => hidden(times.nth(i)), { message: `time ${i} on the way back` }).toBeLessThanOrEqual(1);
    }
    // Chosen and opened again, the first and the last time of a day show whole too.
    for (const time of [week.locator('tr:nth-child(3) td:nth-child(2) button'), week.locator('tr:nth-child(3) td:last-child button')]) {
      await time.tap();
      await expect(time).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
      await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
      await expect.poll(() => hidden(time)).toBeLessThanOrEqual(1);
    }
  });
}

test('keeps the layout of a small phone at the usual size', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await showTrip(page);
  await page.getByRole('button', { name: 'Compare times or set arrival' }).tap();
  const [leave, arrive, tools] = await Promise.all(['#leave', '#arrive', '#tools'].map((id) => page.locator(id).boundingBox()));
  expect(arrive.y).toBe(leave.y);
  expect(tools.height).toBeLessThan(80);
  expect(await page.locator('#leave-scroll').evaluate((week) => [getComputedStyle(week).overflowX, week.scrollWidth - week.clientWidth])).toEqual(['visible', 0]);
});

for (const width of [null, 196, 768, 1100]) {
  test(`leads the keyboard past the controls to the drive${width ? ` in a window ${width} wide` : ''}`, async ({ page }) => {
    if (width) await page.setViewportSize({ width, height: 800 });
    // The address holds the trip.
    await page.goto(`./#link=${encodeURIComponent(FULL_LINK)}`);
    await page.reload();
    await expectRain(page);
    const url = page.url();
    const link = page.getByRole('link', { name: 'Skip to the drive' });
    await expect(page.locator('#places')).toBeFocused();
    const before = await page.locator('#answer').boundingBox();
    // Only for who needs it, and in nobody's way.
    expect((await link.boundingBox()).width).toBe(1);
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = await link.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    // Between “New trip” and the end of the sign, and nothing has moved.
    const [trip, sign] = await Promise.all(['#new-trip', '#sign'].map((id) => page.locator(id).boundingBox()));
    // With the largest text it lies on “New trip” for the moment.
    if (width !== 196) expect(box.x).toBeGreaterThanOrEqual(trip.x + trip.width);
    expect(Math.abs(box.x + box.width - sign.x - sign.width)).toBeLessThanOrEqual(1);
    expect(await page.locator('#answer').boundingBox()).toEqual(before);
    // It has no address that a new tab could open without the trip.
    await expect(link).not.toHaveAttribute('href');
    await expectNoSidewaysScroll(page);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'The drive, from start to finish' })).toBeFocused();
    const first = page.locator('#road > li').first();
    await expect.poll(async () => (await first.boundingBox()).y).toBeGreaterThanOrEqual(-1);
    await expect(first).toBeInViewport();
    expect(page.url()).toBe(url);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.getElementById('drive').contains(document.activeElement))).toBe(true);
  });
}

test('plans a whole trip with the keyboard alone on a computer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const goTo = async (target, key = 'Tab') => {
    await expect(target).toBeVisible();
    for (let i = 0; i < 120; i++) {
      if (await target.evaluateAll(([element]) => element === document.activeElement)) break;
      await page.keyboard.press(key);
    }
    await expect(target).toBeFocused();
    // What has the focus is on the screen, with a ring around it.
    await expect(target).toBeInViewport();
    expect(await target.evaluate((element) => [element, element.parentElement].some((shown) => getComputedStyle(shown).outlineStyle !== 'none'))).toBe(true);
  };
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await goTo(page.getByRole('tab', { name: 'Google Maps link' }));
  await goTo(page.getByLabel('Link to your route'));
  await page.keyboard.type(FULL_LINK);
  await page.keyboard.press('Enter');
  await expectRain(page);
  // To the rain on the road, and back to the controls.
  await goTo(button('Go to it on the road: Rain near Hillsboro'));
  await page.keyboard.press('Enter');
  await expect(page.locator('#road > .weather:focus')).toContainText('100 mi');
  await goTo(page.getByRole('slider', { name: 'When to leave' }), 'Shift+Tab');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#leave')).toContainText('9:30 AM');
  // Once the slider has rested, the week is there to stay.
  await expect(page.locator('#advice')).not.toBeEmpty();
  await goTo(button('Compare times or set arrival'));
  await page.keyboard.press('Enter');
  await goTo(button(/^Leave Mon\s12:00\sPM/));
  await page.keyboard.press('Space');
  await expect(page.locator('#leave')).toContainText('12:00 PM');
  await goTo(button('Stops'));
  await page.keyboard.press('Enter');
  await goTo(page.getByRole('switch', { name: /^Waffle Houses/ }));
  await page.keyboard.press('Space');
  await goTo(page.getByRole('checkbox', { name: /Waffle House, Midway/ }));
  await page.keyboard.press('Space');
  await expect(page.locator('#stop-plan')).toBeVisible();
  await goTo(button('Save'), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(button('Saved')).toBeFocused();
  await goTo(button('Full screen'));
  await page.keyboard.press('Enter');
  await expect(page.locator('#map')).toHaveClass(/full/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#map')).not.toHaveClass(/full/);
  await goTo(button('New trip'), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await goTo(page.locator('#saved-list .open'));
});

test('names where the arrow beside the answer goes, and says the drive only once', async ({ page }) => {
  await showTrip(page);
  const arrow = page.getByRole('button', { name: 'Go to it on the road: Rain near Hillsboro' });
  await arrow.press('Enter');
  await expect(page.locator('#road > .weather:focus')).toContainText('100 mi');
  // The road below says all that the small picture shows.
  await expect(page.locator('#strip')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#strip :is(a, button, input, [tabindex])')).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [393, 659], [1100, 800]]) {
  test(`offers the link in one line when it cannot be copied, ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      navigator.share = undefined;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error(); } } });
    });
    await typeLink(page, `${LONG_LINK}?notes=${'a'.repeat(1000)}`);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expectRain(page);
    const share = page.getByRole('button', { name: 'Share', exact: true });
    // The choice of stops would take the room.
    await page.getByRole('button', { name: /^Stops/ }).tap();
    await share.tap();
    const field = page.getByRole('textbox', { name: 'Link to this trip' });
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleDescription('Copy this link. Anyone who has it can see the places in your trip.');
    const [link, selected] = await field.evaluate((input) => [input.value, input.value.slice(input.selectionStart, input.selectionEnd)]);
    expect(link.length).toBeGreaterThan(1000);
    expect(selected).toBe(link);
    if (width < 1000) expect((await page.locator('#bar').boundingBox()).height).toBeLessThan(height / 3);
    await expectNoSidewaysScroll(page);
    await expect(field).toBeInViewport({ ratio: 1 });
    // It selects itself again after a tap in the middle, also when the keyboard was there already.
    const countSelected = () => field.evaluate((input) => input.selectionEnd - input.selectionStart);
    await field.tap();
    await expect.poll(countSelected).toBe(link.length);
    await share.focus();
    await field.tap();
    await expect.poll(countSelected).toBe(link.length);
    await page.getByRole('button', { name: 'Close', exact: true }).tap();
    await expect(field).toBeHidden();
    await expect(page.locator('#share-status')).toBeEmpty();
    await expect(share).toBeFocused();
    // Another note takes its place.
    await share.tap();
    await page.getByRole('button', { name: 'Save', exact: true }).tap();
    await expect(page.locator('#share-status')).toContainText('Saved');
    await expect(field).toBeHidden();
    // It opens the same trip.
    await page.goto('about:blank');
    await page.goto(link);
    await expectRain(page);
  });
}

test('leaves the link alone after the share menu is closed, and says when it is copied', async ({ page }) => {
  await page.evaluate(() => {
    window.copied = [];
    navigator.share = async () => { throw new DOMException('', 'AbortError'); };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.copied.push(text); } } });
  });
  await showTrip(page);
  const share = page.getByRole('button', { name: 'Share', exact: true });
  await share.tap();
  await expect(page.locator('#share-status')).toHaveText('Anyone who has the link can see the places in your trip.');
  await expect(page.locator('#by-hand')).toBeHidden();
  expect(await page.evaluate(() => window.copied)).toEqual([]);
  await page.evaluate(() => { navigator.share = undefined; });
  await share.tap();
  await expect(page.locator('#share-status')).toContainText('Link copied.');
  await expect(page.locator('#by-hand')).toBeHidden();
  expect(await page.evaluate(() => window.copied)).toEqual([expect.stringContaining('#link=')]);
});

for (const next of ['Save', 'New trip']) {
  test(`does not offer the link any more after ${next}`, async ({ page }) => {
    await page.evaluate(() => {
      navigator.share = undefined;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => new Promise((_, reject) => { window.refuse = () => reject(new Error()); }) } });
    });
    await showTrip(page);
    await page.getByRole('button', { name: 'Share', exact: true }).tap();
    await page.getByRole('button', { name: next, exact: true }).tap();
    if (next === 'Save') await expect(page.locator('#share-status')).toContainText('Saved');
    else await expect(page.locator('#result')).toBeHidden();
    const focused = await page.evaluate(() => document.activeElement.id);
    await page.evaluate(async () => { window.refuse(); await new Promise((done) => { setTimeout(done, 50); }); });
    expect(await page.locator('#by-hand').evaluate((field) => field.hidden)).toBe(true);
    expect(await page.evaluate(() => document.activeElement.id)).toBe(focused);
    if (next === 'Save') await expect(page.locator('#share-status')).toContainText('Saved');
  });
}

test('keeps the focus near when a new forecast takes the link away', async ({ page }) => {
  await page.evaluate(() => {
    navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error(); } } });
  });
  await showTrip(page);
  const share = page.getByRole('button', { name: 'Share', exact: true });
  await share.tap();
  await expect(page.locator('#share-link')).toBeFocused();
  await page.evaluate(() => {
    const { now } = Date;
    Date.now = () => now() + 2 * 3600 * 1000;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('#by-hand')).toBeHidden();
  await expect(share).toBeFocused();
});

test('goes back to the first page for a new trip, and to the trip from there', async ({ page }) => {
  await showTrip(page);
  await showWaffles(page);
  await page.getByRole('button', { name: 'New trip' }).tap();
  await expect(page.locator('#scene .hills')).toBeVisible();
  await expect(page.locator('#result')).toBeHidden();
  await expect(page.locator('#link')).toHaveValue('');
  const back = page.getByRole('button', { name: 'Back to this trip' });
  await expect(back).toBeVisible();
  await expectNoSidewaysScroll(page);
  // The first page stays when it loads again, and still knows the trip.
  await page.reload();
  await expect(page.locator('#result')).toBeHidden();
  await back.tap();
  await expectRain(page);
  await expect(page.locator('#road > .waffle')).toBeVisible();
  await expect(page.locator('#samples')).toBeHidden();
});

test('lists a trip that was left only once when it is saved, and forgets it when removed', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  await page.getByRole('button', { name: 'New trip' }).tap();
  await expect(page.locator('#saved-list .open')).toBeVisible();
  await expect(page.locator('#go-back')).toBeHidden();
  await page.locator('#saved-list .remove').tap();
  await expect(page.locator('#go-back')).toBeHidden();
  await page.reload();
  await expect(page.locator('#go-back')).toBeHidden();
});

test('keeps the trip on show when the one that was left is removed', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  await page.getByRole('button', { name: 'New trip' }).tap();
  await page.getByRole('link', { name: 'Miami to Key West' }).tap();
  await expect(page.locator('#places')).toHaveText('Miami to Key West');
  // Another time to leave takes the link out of the address, so only the copy in the tab is left.
  await page.locator('#slide').press('ArrowRight');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await page.locator('#saved-list .remove').tap();
  await page.reload();
  await expect(page.locator('#places')).toHaveText('Miami to Key West');
});

test('shows the sample trips as road signs beside each other, unlike the choices above', async ({ page }) => {
  const samples = page.locator('#samples a');
  await expect(samples).toHaveText(['Miami to Key West', 'Denver to Moab', 'New York to Boston']);
  const tops = await samples.evaluateAll((all) => all.map((item) => item.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  await expect(samples.first()).toHaveCSS('background-color', 'rgb(11, 93, 59)');
  await expect(page.locator('#set-leaving')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expectNoSidewaysScroll(page);
});

test('opens a sample trip with one tap, and keeps the way back to an own trip', async ({ page }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'New trip' }).tap();
  await page.getByRole('link', { name: 'Miami to Key West' }).tap();
  await expect(page.locator('#places')).toHaveText('Miami to Key West');
  await expect(page.locator('#leave')).toContainText('9:00 AM');
  await page.getByRole('button', { name: 'New trip' }).tap();
  await expect(page.locator('#go-back')).toContainText('Great Bend');
  // The browser's own way back leads to the first page too.
  await page.getByRole('link', { name: 'Denver to Moab' }).tap();
  await expect(page.locator('#places')).toHaveText('Denver to Moab');
  await page.goBack();
  await expect(page.locator('#result')).toBeHidden();
  await expect(page.locator('#go-back')).toContainText('Great Bend');
});

// The name alone is not enough: it is still there, unseen, while a trip opens.
async function expectOwnTrip(page) {
  await expect(page.locator('#places')).toBeVisible();
  await expect(page.locator('#places')).toContainText('Great Bend');
}

test('keeps the trip that was opened after a sample when the page loads again', async ({ page, context }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'New trip' }).tap();
  const isForecast = (url) => url.hostname === 'api.open-meteo.com';
  const fail = (route) => route.abort();
  await context.route(isForecast, fail);
  await page.getByRole('link', { name: 'Miami to Key West' }).tap();
  await expect(page.locator('#status')).toHaveClass('error');
  await context.unroute(isForecast, fail);
  await page.getByRole('button', { name: 'Back to this trip' }).tap();
  await expectOwnTrip(page);
  await page.reload();
  await expectOwnTrip(page);
  // The same goes for a saved one.
  await page.getByRole('button', { name: 'Save' }).tap();
  await page.getByRole('button', { name: 'New trip' }).tap();
  await page.getByRole('link', { name: 'Miami to Key West' }).tap();
  await expect(page.locator('#places')).toHaveText('Miami to Key West');
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await page.locator('#saved-list .open').tap();
  await expectOwnTrip(page);
  await page.reload();
  await expectOwnTrip(page);
});

for (const [way, button] of [['one that was left', '#go-back'], ['a saved one', '#saved-list .open']]) {
  test(`keeps a trip when the page loads again before it has opened: ${way}`, async ({ page, context }) => {
    await showTrip(page);
    if (way === 'a saved one') await page.getByRole('button', { name: 'Save' }).tap();
    await page.getByRole('button', { name: 'New trip' }).tap();
    // An answer that does not come before the page is gone.
    const isForecast = (url) => url.hostname === 'api.open-meteo.com';
    const wait = () => {};
    await context.route(isForecast, wait);
    const asked = page.waitForRequest((request) => isForecast(new URL(request.url())));
    await page.locator(button).tap();
    await asked;
    await expect(page.locator('#places')).toBeHidden();
    await page.reload();
    await context.unroute(isForecast, wait);
    await page.reload();
    await expectOwnTrip(page);
  });
}

test('tries a sample again after it did not load', async ({ page, context }) => {
  const isForecast = (url) => url.hostname === 'api.open-meteo.com';
  const fail = (route) => route.abort();
  await context.route(isForecast, fail);
  const sample = page.getByRole('link', { name: 'Miami to Key West' });
  await sample.tap();
  await expect(page.locator('#status')).toHaveClass('error');
  await context.unroute(isForecast, fail);
  await sample.locator('b').tap();
  await expect(page.locator('#places')).toHaveText('Miami to Key West');
});

test('opens a shared trip instead of the one that was on show', async ({ page }) => {
  await showTrip(page);
  const leave = Date.parse('2027-01-12T16:00:00Z') / 1000;
  await page.goto('about:blank');
  await page.goto(`./#${new URLSearchParams({ link: FULL_LINK, leave, units: 'imperial' })}`);
  await expect(page.locator('#leave')).toContainText('Leave Tue 10:00 AM');
});

test('makes an official alert stand out, also on the map', async ({ page, context }) => {
  const properties = { id: '1', event: 'Winter Storm Warning', messageType: 'Alert', severity: 'Severe', senderName: 'NWS Example', onset: '2027-01-11T12:00:00Z', ends: '2027-01-12T12:00:00Z', description: 'Made up.' };
  await context.route((url) => url.hostname === 'api.weather.gov', (route) => route.fulfill({ json: { features: new URL(route.request().url()).searchParams.has('point') ? [{ properties }] : [] } }));
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#verdict')).toHaveText('Winter Storm Warning');
  await expect(page.locator('#worst-at')).toHaveText(/^Hazardous, 0\smi to 200\smi, Mon\s9:00\sAM to 12:00\sPM$/);
  await expect(page.locator('#answer')).toHaveCSS('background-color', 'rgb(179, 35, 26)');
  await expect(page.locator('#alerts-status')).toBeEmpty();
  // Named once, with one way to it, which is all of the card.
  await expect(page.locator('#alert-first')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Go to it on the road: Winter Storm Warning' })).toBeVisible();
  await page.locator('#answer').tap({ position: { x: 20, y: 20 } });
  await expect(page.locator('#road > .alert')).toBeFocused();
  await expect(page.locator('#road > .alert')).toBeInViewport();
  await expect(page.locator('#strip .levels > span')).toHaveCount(1);
  await page.getByRole('button', { name: 'Map', exact: true }).tap();
  await expect(page.locator('#map-key li')).toHaveText(['Hazardous']);
});

test('names what else is official beside the alert in the answer', async ({ page, context }) => {
  await context.route(isAlerts, (route) => route.fulfill({ json: { features: route.request().url().includes('point=') ? [{ properties: { ...STORM.properties, id: '9', event: 'Flood Warning', onset: '2027-01-11T12:00:00Z' } }, TORNADO] : [] } }));
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#verdict')).toHaveText('Tornado Warning');
  await expect(page.locator('#alert-first')).toContainText('Flood Warning');
  await page.locator('#alert-first').tap();
  await expect(page.locator('#road > .alert:focus')).toContainText('Flood Warning');
});

for (const isAlert of [true, false]) {
  test(`has the answer below the sign, pointing at its place on the strip, ${isAlert ? 'with' : 'without'} an alert`, async ({ page, context }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    if (isAlert) await context.route(isAlerts, (route) => route.fulfill({ json: { features: route.request().url().includes('point=') ? [TORNADO] : [] } }));
    await typeLink(page, FULL_LINK);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expect(page.locator('#verdict')).toHaveText(isAlert ? 'Tornado Warning' : /^Rain near/);
    await expect(page.locator('#alerts-status')).not.toContainText('Checking');
    const tops = await page.evaluate(() => ['sign', 'answer', 'strip', 'slider', 'map-space', 'road'].map((id) => document.getElementById(id).getBoundingClientRect().top + scrollY));
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    // The map starts on the first screen.
    expect(tops[4]).toBeLessThan(700);
    // The tip of the card is at the rough part of the line below it.
    const { tip, parts } = await page.evaluate(() => {
      const card = document.getElementById('answer').getBoundingClientRect();
      const tip = card.left + parseFloat(getComputedStyle(document.getElementById('answer'), '::after').left);
      const level = document.getElementById('answer').dataset.level;
      return { tip, parts: [...document.querySelectorAll(`#strip .levels [data-level="${level}"]`)].map((part) => { const { left, right } = part.getBoundingClientRect(); return [left, right]; }) };
    });
    expect(parts.some(([left, right]) => tip >= left - 1 && tip <= right + 1), `${tip} in ${parts}`).toBe(true);
  });
}

for (const [name, width, height] of [['on a phone', 320, 568], ['with doubled text', 196, 500], ['on a computer', 1280, 900], ['on a tall computer screen', 1920, 1080]]) {
  test(`keeps the slider in place when the words above it need more or less room, ${name}`, async ({ page, context }) => {
    // Fog in a gale later, which takes more words than rain.
    const late = Date.parse('2027-01-19T22:00:00Z') / 1000;
    await context.route(isForecast, (route) => {
      const places = forecast(new URL(route.request().url()).searchParams);
      for (const { hourly } of places) {
        const change = (key, value) => { hourly[key] = hourly[key].map((now, i) => (hourly.time[i] >= late ? value : now)); };
        change('wind_gusts_10m', 95);
        change('visibility', 150);
      }
      return route.fulfill({ json: places });
    });
    await page.setViewportSize({ width, height });
    // On another day than a weekday can tell, which takes more words too.
    await page.getByRole('button', { name: 'Leaving now' }).tap();
    await page.getByLabel('Leaving').fill('2027-01-19T10:00');
    await typeLink(page, FULL_LINK);
    await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
    await expect(page.locator('#verdict')).toHaveText(/^Rain/);
    const slider = page.getByRole('slider', { name: 'When to leave' });
    // The suggestion, another alert and the map may all leave the panel while it moves.
    for (const start of ['the top of the page', 'the slider', 'a full panel', 'a panel without a map']) {
      await slider.evaluate((input) => {
        input.value = 0;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForTimeout(400); // Until the slider has rested.
      if (start.includes('panel')) {
        await page.evaluate((isFull) => {
          for (const id of ['alert-first', 'leave-later']) document.getElementById(id).hidden = !isFull;
          document.getElementById('leave-later').textContent = 'Leave at another time instead, with less rough weather on the way '.repeat(3);
          document.getElementById('map-space').hidden = !isFull;
        }, start === 'a full panel');
      }
      // On a computer, this gives back the room of the move before.
      if (width >= 960) await page.evaluate(() => { dispatchEvent(new Event('resize')); });
      if (start === 'the slider') await slider.evaluate((input) => input.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const { by, words, map, bar } = await slider.evaluate(async (input) => {
        // A time that needs two lines, before one that needs less.
        document.querySelector('#slide-title strong').textContent = 'Wednesday, January 20, 12:30 PM '.repeat(2);
        const top = () => input.getBoundingClientRect().top;
        const before = top();
        const by = [];
        const words = [];
        const map = document.getElementById('map-space').offsetHeight;
        const bar = document.getElementById('bar').getBoundingClientRect().bottom;
        for (const value of [input.max, 0, input.max / 2, input.max]) {
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          by.push(top() - before);
          words.push(document.getElementById('verdict').textContent);
          // As when a phone hides its address bar.
          if (innerWidth < 960) dispatchEvent(new Event('resize'));
          by.push(top() - before);
        }
        return { by, words, map: [map, document.getElementById('map-space').offsetHeight], bar: document.getElementById('bar').getBoundingClientRect().bottom - bar };
      });
      expect(words[0].length).toBeGreaterThan(words[1].length);
      expect(map[1], 'the height of the map').toBe(map[0]);
      if (width >= 960) expect(Math.abs(bar), 'the tools').toBeLessThanOrEqual(1);
      for (const moved of by) expect(Math.abs(moved), `from ${start}: ${by}`).toBeLessThanOrEqual(1);
    }
  });
}

test('goes to the danger that shows while the slider still moves', async ({ page, context }) => {
  await standInStorm(context, [TORNADO]);
  await typeLink(page, FULL_LINK);
  await page.getByRole('button', { name: 'Show weather', exact: true }).tap();
  await expect(page.locator('#verdict')).toHaveText('Tornado Warning');
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.evaluate(() => {
    const slide = document.getElementById('slide');
    slide.value = slide.max;
    slide.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById(document.getElementById('show-worst').hidden ? 'strip' : 'show-worst').click();
  });
  await expect(page.locator('#road > li:focus')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('has a ring around all of the answer for the keyboard', async ({ page }) => {
  await showTrip(page);
  await page.keyboard.press('Tab');
  await page.locator('#show-worst').focus();
  await expect(page.locator('#answer')).toHaveCSS('outline-style', 'solid');
});

test('shows what unfolds below the tools, but stays where a stop is ticked', async ({ page }) => {
  await page.setViewportSize({ width: 196, height: 350 });
  await showTrip(page);
  await arriveBy(page, '2027-01-11T12:20');
  await showWaffles(page);
  await expect(page.locator('#show-waffles')).toBeInViewport({ ratio: 1 });
  const stop = page.getByRole('checkbox', { name: /Waffle House, Midway/ });
  await expect(stop).toBeAttached();
  // The end of the tools is still on the screen.
  await page.evaluate(() => {
    document.getElementById('tools').scrollIntoView({ block: 'end', behavior: 'instant' });
    scrollBy(0, innerHeight - 20);
  });
  const title = page.locator('#road-title');
  const { y } = await title.boundingBox();
  await stop.evaluate((box) => box.click());
  await expect(page.locator('#share-status')).toHaveText('With your stops, you would arrive later than you asked for.');
  // The note itself takes some room.
  expect((await title.boundingBox()).y - y).toBeLessThan(100);
});

test('names the other alerts, and shows a milder one in yellow', async ({ page, context }) => {
  const alert = (id, event) => ({ properties: { id, event, messageType: 'Alert', severity: 'Moderate', senderName: 'NWS Example', onset: '2027-01-11T12:00:00Z', ends: '2027-01-12T12:00:00Z', description: 'Made up.' } });
  await context.route((url) => url.hostname === 'api.weather.gov', (route) => route.fulfill({ json: { features: new URL(route.request().url()).searchParams.has('point') ? [alert('1', 'Wind Advisory'), alert('2', 'Flood Watch')] : [] } }));
  await showTrip(page);
  const button = page.locator('#alert-first');
  await expect(button).toHaveCSS('background-color', 'rgb(255, 194, 26)');
  await expect(button).toContainText('Also Flood Watch');
  await expect(page.getByRole('button', { name: 'Go to it on the road: Rain near Hillsboro' })).toBeVisible();
});

test('opens a saved trip without a signal', async ({ page, context }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  await page.reload();
  // The trip comes back by itself, and the saved ones are on the first page.
  await expect(page.locator('#road > .weather')).toHaveCount(4);
  await page.getByRole('button', { name: 'Edit trip' }).tap();
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  await page.locator('#saved-list .open').tap();
  await expect(page.locator('#status')).toContainText('No new forecast could be loaded');
  await expect(page.locator('#open-stops')).toBeHidden();
  await expect(page.locator('#slider')).toBeHidden();
  await expect(page.locator('#choices')).toBeHidden();
  await expect(page.locator('#stop-kinds')).toBeHidden();
  await expect(page.locator('#road > .weather')).toHaveCount(4);
});

test('says when the forecast was fetched, also after changes to the trip', async ({ page, context }) => {
  await showTrip(page);
  // Three hours later nothing below asks for a new forecast.
  await page.clock.setFixedTime(NOW.getTime() + 3 * 3600000);
  await context.route('https://api.open-meteo.com/**', (route) => route.abort());
  await showWaffles(page);
  await page.locator('#road > .waffle').getByRole('checkbox').check();
  await page.locator('#units').selectOption('metric', { force: true });
  await page.locator('#slide').press('ArrowRight');
  await page.getByRole('button', { name: 'Save' }).tap();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  await page.reload();
  const fetched = /This one is from Mon, Jan 11, 9:00\s?AM\./;
  await expect(page.locator('#status')).toContainText(fetched);
  // The one in the list of saved trips says the same, also after it was saved again.
  await page.getByRole('button', { name: 'Saved' }).tap();
  await page.getByRole('button', { name: 'Save', exact: true }).tap();
  await page.getByRole('button', { name: 'New trip' }).tap();
  await page.locator('#saved-list .open').tap();
  await expect(page.locator('#status')).toContainText(fetched);
});

test('does not call the time of an older copy that of its forecast', async ({ page, context }) => {
  await showTrip(page);
  await page.getByRole('button', { name: 'Save' }).tap();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  await page.getByRole('button', { name: 'New trip' }).tap();
  // As earlier versions of the app kept it.
  await page.evaluate((checked) => {
    const [{ snapshot: { fetched, ...snapshot }, ...entry }] = JSON.parse(localStorage.getItem('trips'));
    localStorage.setItem('trips', JSON.stringify([{ ...entry, checked, snapshot }]));
  }, NOW.getTime() / 1000);
  await page.reload();
  await context.route('https://api.open-meteo.com/**', (route) => route.abort());
  await page.locator('#saved-list .open').tap();
  await expect(page.locator('#status')).toContainText(/This trip was saved Mon, Jan 11, 9:00\s?AM, and its forecast may be older\./);
  await expect(page.locator('#status')).not.toContainText('is from');
});

test.describe('without a connection', () => {
  test.use({ serviceWorkers: 'allow' });

  test('opens from the copy that the browser keeps', async ({ page, context }) => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    // The page now belongs to the worker, which has kept every file.
    await page.reload();
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#example-road > li').first()).toBeVisible();
    expect(await page.evaluate(() => Boolean(window.L)), 'the map library is kept too').toBe(true);
  });
});

test('explains itself below the example drive, but not on a trip', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Weathermile The weather at each mile, as you reach it.');
  const how = page.locator('#how');
  await expect(how.getByRole('listitem')).toHaveCount(3);
  await expect(how.locator('details')).toHaveCount(4);
  await expect(how.locator('details[open]')).toHaveCount(0);
  const answer = how.getByText('It is free, and has no accounts or ads.');
  await expect(answer).toBeHidden();
  await how.getByText('Do I need to install an app?').tap();
  await expect(answer).toBeVisible();
  const bottomOf = (selector) => page.locator(selector).evaluate((element) => element.getBoundingClientRect().bottom);
  expect(await how.evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThanOrEqual(await bottomOf('#example'));
  await expectNoSidewaysScroll(page);

  await showTrip(page);
  await expect(how).toBeHidden();
  await page.getByRole('button', { name: 'New trip' }).tap();
  await expect(how).toBeVisible();
});

test('explains itself in readable colors, also in dark mode and without the scripts', async ({ page, context }) => {
  const how = page.locator('#how');
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const hasScripts of [true, false]) {
    if (!hasScripts) await context.route(/js\/app\.js/, (route) => route.abort());
    await page.goto('about:blank');
    await page.goto('./');
    if (hasScripts) await expect(page.locator('#example-road > li').first()).toBeAttached();
    await expect(how).toHaveCSS('color', 'rgb(14, 26, 34)');
    await expect(how).toHaveCSS('background-color', 'rgb(191, 224, 242)');
    // The ring around what the keyboard is at has the color of the text.
    expect(await how.evaluate((element) => getComputedStyle(element).getPropertyValue('--text').trim())).toBe('#0e1a22');
  }
});

test('does not move the first page while it starts', async ({ page, context }) => {
  const placeOf = () => page.locator('#check').evaluate((button) => Math.round(button.getBoundingClientRect().top + scrollY));
  for (const width of [1366, 393]) {
    await page.setViewportSize({ width, height: 768 });
    let start;
    const gate = new Promise((resolve) => { start = resolve; });
    await context.route(/js\/app\.js/, async (route) => { await gate; await route.fallback(); });
    await page.goto('about:blank');
    await page.goto('./', { waitUntil: 'commit' });
    // The font is known only once the styles are in.
    await page.waitForFunction(() => [...document.styleSheets].some(({ href }) => href?.includes('/style.css')));
    await page.evaluate(() => document.fonts.load('700 1rem Overpass'));
    const before = await placeOf();
    start();
    await expect(page.locator('#example-road > li').first()).toBeAttached();
    await page.waitForLoadState('load');
    expect(await placeOf()).toBe(before);
    await context.unroute(/js\/app\.js/);
  }
});
