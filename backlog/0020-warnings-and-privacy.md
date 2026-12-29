---
title: Say what a forecast cannot promise, and what happens to a trip
status: done
owner: claude
depends: 0019-town-list
---

## Why

Before the app is opened to everyone, nobody should read a calm forecast as a
promise, or have to guess who is told where they drive.

## Acceptance criteria

- [ ] Every trip says beside its verdict that forecasts can be wrong and can miss
      weather between the points, to check road conditions, and not to use the app
      while driving
- [ ] A calm trip is described as what the forecast shows, not as a good time to leave
- [ ] A privacy page, linked from the main page, says in plain words what is sent, to
      whom and why, what is kept, and how to report a problem
- [ ] A test fails if the app contacts a service that the privacy page does not name
- [ ] The page says that the app is not affiliated with Google or Waffle House
