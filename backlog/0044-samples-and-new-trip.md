---
title: Sample trips and a way to start over
status: done
owner: claude
depends: 0043-departure-slider
---

## Why

Someone who opens the app for the first time has no Google Maps link at hand, and cannot
see what it does with real weather. And from a trip, there is no clear way back to the
first page to look up another one.

## Acceptance criteria

- [x] The first page has three sample trips. One tap shows the drive with the weather of
      the moment, leaving now
- [x] The samples do not need the place search, which is only for occasional use
- [x] A trip has a New trip button at its top, which leads to the first page with an empty form
- [x] The first page then offers the way back to that trip, also after the page loads again,
      as long as the browser tab is open. A saved trip is only in the list of saved ones
- [x] Looking at a sample does not take away the way back to an own trip
- [x] The whole drive at a glance still fits on the first screen of a phone
