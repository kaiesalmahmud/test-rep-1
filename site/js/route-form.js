// The box on the first page that takes the route, as two towns or as a Google Maps link.
// Either way the app gets a link from it, and only when somebody asks for the weather.

import { parseDirectionsLink, LinkError, MissingStartError } from './link.js';
import { expandShortLink } from './short-link.js';
import { nameStop } from './stops.js';
import { OWN, endsOf, isNamed, loadTowns, searchTowns, townsLink, townsOf } from './town-search.js';
import { readClipboard } from './paste.js';

const $ = (id) => document.getElementById(id);
const PIN = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';
const HERE = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>';
const NAMES = { from: 'From', to: 'To' };
const HELP = $('link-help').textContent;
const SIDE = 'side';

// The places picked for the two fields. A text alone is not a place yet.
let chosen = { from: null, to: null };
let towns = null;
let byLink = true; // Which side of the box is open.
let isShared = false; // The link starts where somebody else was.
let open = null; // The field that has suggestions.
let shown = [];
let at = -1;
let isPointedAt = false; // Somebody went to a suggestion with the arrows.
let isPasting = false;
// The full links behind the short ones that were looked up.
const full = new Map();

const say = (text) => { $('plan-status').textContent = text; };

// The link of the route in the box, or '' while a part of it is missing.
export function routeLink() {
  if (byLink) return $('link').value;
  return chosen.from && chosen.to ? townsLink(chosen.from, chosen.to) : '';
}

// Whether the trip starts where the viewer is, by their own choice in “From”.
export const startsHere = () => !byLink && chosen.from === OWN;

// Fills the box with the route of a link, or empties it.
export function showRoute(link, isSharedStart = false) {
  close();
  say('');
  const ends = townsOf(link);
  // Where somebody else was is not “Your location”.
  const isTowns = !link || (ends && !(isSharedStart && ends.from === OWN));
  chosen = isTowns && ends ? ends : { from: null, to: null };
  for (const field of ['from', 'to']) $(field).value = chosen[field]?.label ?? '';
  $('link').value = isTowns ? '' : link;
  isShared = isSharedStart;
  resetLink();
  openSide(link ? !isTowns : !prefersTowns());
}

// The side that somebody went to last opens again with the next empty box.
function prefersTowns() {
  try {
    return localStorage.getItem(SIDE) === 'towns';
  } catch {
    return false; // Some private windows have no storage.
  }
}

function keepSide() {
  try {
    localStorage.setItem(SIDE, byLink ? 'link' : 'towns');
  } catch {
    // It starts with the link again.
  }
}

function openSide(isLink) {
  byLink = isLink;
  for (const [tab, side, isOpen] of [['by-towns', 'ends', !isLink], ['by-link', 'pasted', isLink]]) {
    $(tab).setAttribute('aria-selected', String(isOpen));
    $(tab).tabIndex = isOpen ? 0 : -1;
    $(side).hidden = !isOpen;
  }
  showEnds();
}

// Where the link in the field leads, in place of the field, once that is known.
function showEnds() {
  const link = $('link').value;
  const ends = link && endsOf(full.get(link) ?? link);
  const hadFocus = $('link-part').contains(document.activeElement);
  $('found').hidden = !ends;
  $('link-part').hidden = Boolean(ends);
  if (!ends) return;
  const start = ends.from.name === OWN.label && isShared ? { isShared } : ends.from;
  $('found-from').textContent = start.isShared ? 'Shared start' : nameStop(start);
  $('found-to').textContent = nameStop(ends.to);
  $('found-between').textContent = ends.between ? `, after ${ends.between} ${ends.between === 1 ? 'stop' : 'stops'}` : '';
  if (hadFocus) $('check').focus({ preventScroll: true });
}

// Shows the field again, for a link that does not work.
export function showField() {
  if (!byLink) openSide(true);
  $('found').hidden = true;
  $('link-part').hidden = false;
}

// Ties what is wrong with the link to its field.
export function markLink(isWrong, reason = 'status') {
  if (isWrong) $('link').setAttribute('aria-invalid', 'true');
  else $('link').removeAttribute('aria-invalid');
  $('link').setAttribute('aria-describedby', isWrong ? reason : 'link-help');
}

// The field as it is with nothing to say about its link.
function resetLink() {
  markLink(false);
  say('');
  $('link-help').textContent = HELP;
}

export function focusRoute() {
  $(!byLink ? 'from' : $('found').hidden ? 'link' : 'clear-link').focus();
}

// The full form of a link, looked up only once.
export async function expandLink(link, fetchFn) {
  if (!full.has(link)) full.set(link, await expandShortLink(link, undefined, fetchFn));
  if (byLink && $('link').value === link) showEnds();
  return full.get(link);
}

// Says what is missing and goes there. True if anything is.
export function asksForMore() {
  say('');
  for (const field of ['from', 'to']) settle(field);
  close();
  if (byLink) {
    if ($('link').value.trim()) return false;
    say('Paste the link to your route first, or select towns.');
    $('link').focus();
    return true;
  }
  const missing = ['from', 'to'].find((field) => !chosen[field]);
  if (!missing) {
    if (chosen.from.label !== chosen.to.label) return false;
    say('Pick another town in “To”. It is the same as the start.');
    $('to').focus();
    return true;
  }
  const text = $(missing).value.trim();
  if (text && !towns) say('The list of towns has not loaded yet. Try again in a moment.');
  else if (text) say(`${searchTowns(towns, text).length ? 'Pick a town from the suggestions' : 'No US town has the name'} in “${NAMES[missing]}”.`);
  else if (missing === 'from') say($('to').value.trim() ? 'Type where you start, in “From”.' : 'Type where you start and where you are going.');
  else say('Type where you are going, in “To”.');
  $(missing).focus();
  return true;
}

// The suggestions.

function suggest(field) {
  open = field;
  const text = $(field).value.trim();
  shown = text ? searchTowns(towns ?? [], text) : field === 'from' ? [OWN] : [];
  at = text && shown.length ? 0 : -1;
  isPointedAt = false;
  draw(text && towns && !shown.length);
}

function draw(isNone) {
  const list = $('towns');
  list.replaceChildren(...shown.map((place, i) => {
    const row = document.createElement('li');
    row.id = `town-${i}`;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(i === at));
    row.innerHTML = `${place.isOwn ? HERE : PIN}<span><b></b> <small></small></span>`;
    row.querySelector('b').textContent = place.name ?? place.label;
    row.querySelector('small').textContent = place.state ?? '';
    row.addEventListener('click', () => choose(open, place));
    return row;
  }));
  if (isNone) {
    const row = document.createElement('li');
    row.className = 'none';
    row.setAttribute('role', 'option');
    row.setAttribute('aria-disabled', 'true');
    row.textContent = 'No US town with that name. For any other place, use “Google Maps link”.';
    list.append(row);
  }
  const field = $(open);
  list.hidden = !list.children.length;
  list.style.top = `${field.parentElement.offsetTop + field.offsetHeight + 2}px`;
  field.setAttribute('aria-expanded', String(!list.hidden));
  if (at >= 0) field.setAttribute('aria-activedescendant', `town-${at}`);
  else field.removeAttribute('aria-activedescendant');
}
// Or the field would lose the focus, and the list would be gone before the tap ends.
for (const press of ['pointerdown', 'mousedown']) $('towns').addEventListener(press, (event) => event.preventDefault());

function close() {
  if (!open) return;
  $(open).setAttribute('aria-expanded', 'false');
  $(open).removeAttribute('aria-activedescendant');
  open = null;
  $('towns').hidden = true;
}

function choose(field, place) {
  chosen[field] = place;
  $(field).value = place.label;
  say('');
  close();
  if (field === 'from' && !chosen.to) $('to').focus();
  // The keyboard of a phone covers the rest of the form.
  else $('check').focus({ preventScroll: true });
}

// Who went on without a tap meant the suggestion that the arrows went to, or the first one
// if the whole name was typed. The field then shows it.
function settle(field) {
  if (chosen[field]) return;
  const [best] = searchTowns(towns ?? [], $(field).value);
  const place = open === field && isPointedAt ? shown[at] : best && isNamed(best, $(field).value) ? best : null;
  if (!place) return;
  chosen[field] = place;
  $(field).value = place.label;
}

async function load(field) {
  if (towns) return;
  try {
    towns = await loadTowns();
  } catch {
    if (document.activeElement === $(field)) say('The list of towns did not load. Check your connection, then type again.');
    return;
  }
  // For what was typed in the meantime.
  if (document.activeElement === $(field) && !chosen[field]) suggest(field);
}

for (const field of ['from', 'to']) {
  const input = $(field);
  input.addEventListener('focus', () => {
    input.select();
    if (!chosen[field]) suggest(field);
    load(field);
  });
  input.addEventListener('input', () => {
    chosen[field] = null;
    say('');
    suggest(field);
    load(field);
  });
  input.addEventListener('blur', () => {
    settle(field);
    if (open === field) close();
  });
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') close();
    else if (event.key === 'Enter' && open && at >= 0) {
      event.preventDefault();
      choose(field, shown[at]);
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && open && shown.length) {
      event.preventDefault();
      const isDown = event.key === 'ArrowDown';
      at = at < 0 ? (isDown ? 0 : shown.length - 1) : (at + (isDown ? 1 : -1) + shown.length) % shown.length;
      isPointedAt = true;
      draw(false);
    }
  });
}

$('swap').addEventListener('click', () => {
  say('');
  const { from, to } = chosen;
  const texts = [$('from').value, $('to').value];
  chosen = { from: to, to: from };
  [$('to').value, $('from').value] = texts;
  if (from !== OWN) return;
  chosen.to = null;
  $('to').value = '';
  $('to').focus();
  say('Your location can only be the start. Type where you are going, in “To”.');
});

// The two sides. As with any tabs, the arrows change between them.

const sides = [$('by-link'), $('by-towns')];
sides.forEach((tab, i) => {
  tab.addEventListener('click', () => {
    if (byLink === (tab.id === 'by-link')) return;
    say('');
    // Its reason is gone with the words.
    if ($('link').getAttribute('aria-describedby') === 'plan-status') markLink(false);
    openSide(!byLink);
    keepSide();
  });
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    sides[1 - i].click();
    sides[1 - i].focus();
  });
});

// The link.

// Some browsers let a page read the clipboard, after asking.
$('paste').hidden = !(navigator.clipboard?.read || navigator.clipboard?.readText);
// Nothing that was copied is read before this tap.
$('paste').addEventListener('click', async () => {
  // A second tap must not make the phone ask twice.
  if (isPasting) return;
  isPasting = true;
  // An empty answer and a refusal both leave pasting by hand.
  const text = await readClipboard(navigator.clipboard).catch(() => '');
  isPasting = false;
  if (text) {
    $('link').value = text;
    takePasted();
    return;
  }
  $('link').focus();
  say('Nothing was pasted. Touch and hold the link field, or right-click it, then choose Paste.');
});
$('link').addEventListener('input', ({ inputType }) => {
  isShared = false;
  resetLink();
  if (inputType === 'insertFromPaste') takePasted();
});
$('clear-link').addEventListener('click', () => {
  $('link').value = '';
  isShared = false;
  resetLink();
  showEnds();
  $('link').focus();
});

// Shows where a pasted link leads. The weather waits for its own button.
async function takePasted() {
  const link = $('link').value;
  isShared = false;
  resetLink();
  $('link-help').textContent = 'Looking up the route…';
  let address;
  // The button for the weather tries again, and says it if that fails too.
  try { address = await expandLink(link); } catch { address = null; }
  if ($('link').value !== link) return;
  $('link-help').textContent = HELP;
  if (address === null || !byLink) return;
  try {
    parseDirectionsLink(address);
  } catch (error) {
    if (!(error instanceof LinkError) || error instanceof MissingStartError) return;
    say(error.message);
    markLink(true, 'plan-status');
  }
}

openSide(!prefersTowns());
