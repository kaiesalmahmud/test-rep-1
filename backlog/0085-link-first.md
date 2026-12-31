---
title: Put the Google Maps link first
status: done
owner: claude
depends: 0084
---

## Why

Kaies tried the first page on an iPhone on 2026-12-31. Everything worked, but “Set destination”
did not say how it differs from the other side, and a link from Google Maps gives the more
exact route, so it should lead. Kaies chose this design from pictures, and was not sure that
the label on the picture of the road is needed.

## Acceptance criteria

- [x] The box has “Google Maps link” first and open on the first visit, and “Select towns”
  beside it, in letters of the same size and brightness
- [x] The side that somebody went to last opens again the next time
- [x] The weather still opens only with “Show weather”, and nothing moves when the side is
  changed
- [x] The steps further down start with the link
- [x] The picture of the road says “Example drive” in small, plain letters without a dark
  background, since its weather is made up. A small arrow points down, and a tap goes to the
  example
- [x] The logo on the first page and in the link preview picture is “weathermile”, in lowercase.
  The name stays “Weathermile” everywhere else

## How to check

`npm test`, and the browser tests in `safari/`. Pictures on a phone and a computer.
