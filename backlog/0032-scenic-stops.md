---
title: Suggest scenic stops along the route
status: done
owner: claude
depends: 0022-time-at-stops
---

## Why

A long drive often passes a well-known park or a good viewpoint without the
driver knowing. The app already knows the weather and the sun at each place, so
it can say when a stop is worth it.

## Acceptance criteria

- [ ] An option, off at first, shows up to six parks or viewpoints on the road and
      the map, in the United States without Alaska and Hawaii
- [ ] Each one shows the forecast around then and how many minutes the detour adds
- [ ] A detour is at most 30 minutes, or an hour for a famous place
- [ ] A big park is reached by the entrance closest to the road
- [ ] Ticking one makes it a stop, so later times and forecasts move, and it is in
      the Google Maps link, a shared link and a saved trip
- [ ] A view of the sunrise or sunset is pointed out only when the driver gets there
      shortly before it, under a mostly clear sky, and the land leaves the view open
- [ ] The page says to check for closures, fees and reservations
- [ ] Nothing extra is loaded while the option is off
- [ ] The list ships with the site, its sources are credited, and one command
      refreshes it
