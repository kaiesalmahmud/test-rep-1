---
title: Match the route Google Maps shows
status: ready
owner: claude
depends:
---

## Why

The page ignored the link's “avoid tolls” setting and showed only one route, so
it could give the weather for a different road from the one Google picked. Its
driving times were also hours too long on some trips.

## Acceptance criteria

- [ ] “Avoid tolls” and “avoid highways” in a link are followed, in every form of link the page reads
- [ ] When there is more than one good route, each is shown with its main roads, distance and time, and choosing one shows its weather
- [ ] A route that uses toll roads says so
- [ ] Trips the new route service refuses still work, and the page says when it could not avoid tolls or highways
- [ ] Tests cover the settings, the choice of routes and the fallback
