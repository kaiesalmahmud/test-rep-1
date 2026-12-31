---
title: Plan a trip by typing two towns
status: done
owner: claude
depends: 0083
---

## Why

A trip could only start from a Google Maps link, which means a visit to another app first.
Kaies asked to search from one place to another, as in Google Maps, and chose this design
and the new line under the name on 2026-12-31 after seven mockups.

## Acceptance criteria

- [x] The first page has one box with two sides, “Set destination” and “Paste route”, then
  the time to leave and the units, and one button, “Show weather”
- [x] “From” and “To” suggest US towns with their state while somebody types. An empty “From”
  offers “Your location”. A button swaps them
- [x] A pasted link shows where the route starts and ends, and can be removed. Nothing is
  read from the clipboard before “Paste” is pressed
- [x] The trip opens only when “Show weather” is pressed, also after pasting
- [x] When something is missing, the page says what, and goes there
- [x] Chosen towns need no place search and no new service, and work with reloading, saving,
  sharing and “Edit trip” as links do
- [x] On a phone the sun and the hills stay on the first screen, and nothing moves when the
  side is changed
- [x] The line under the name is “The weather at each mile, as you reach it.” The words that
  people search for stay in the title, the description and the text further down

## How to check

`npm test`, and the browser tests in `safari/`. Pictures on a phone and a computer.
