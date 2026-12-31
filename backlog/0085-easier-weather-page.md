---
title: Make the weather page easier to use
status: done
owner: claude
depends: 0084
---

## Why

Kaies used the weather page on an iPhone and found that the tools blend in with the text
around them, that comparing times has too much text, and that the other routes should be
near the map, where the change can be seen. Kaies also asked for a button to check the
weather again, and chose this design from mockups on 2026-12-31, with the bar at the bottom.

A river flood warning without an end also colored every time of the week, which hid how
the weather differs.

## Acceptance criteria

- [x] Map, Stops, Save, Share and Edit trip have a bar of their own. On a phone it stays at
  the bottom of the screen, and what a tool says or unfolds comes above it
- [x] The other routes are cards at the map, and grey lines on it. Choosing one changes the
  line in sight
- [x] “Checked 5 min ago” has a button to check again at any time. Within ten minutes it
  says that the weather is up to date and sends nothing
- [x] The week shows no paragraphs of explanation and does not repeat the trip above it
- [x] An alert that every time to leave meets is told once above the week, and the boxes and
  the slider then compare the weather. An alert that only some times meet, or a hazardous
  one, stays in the boxes
- [x] A better time that only shortens an alert says so, with the miles

## How to check

`npm test`, and the browser tests in `safari/`. Pictures on a phone and a computer.
