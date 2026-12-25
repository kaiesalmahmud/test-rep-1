---
title: Plan Waffle House stops along the route
status: ready
owner: claude
depends:
---

## Why

A long drive needs meal stops. Seeing each Waffle House on the way, and what it
costs in time, makes it easy to pick some.

## Acceptance criteria

- [ ] An option, off at first, lists every Waffle House within 5 km of the route and marks them on the map
- [ ] Each one shows its town and address, when you would pass it, and about how many minutes the detour adds
- [ ] The list appears at once and detours fill in; one that cannot be measured says so
- [ ] Choosing stops shows the total extra driving and a Google Maps link with those stops in driving order, keeping the trip's own stops and roads to avoid
- [ ] Choices survive a change of units or departure time
- [ ] Nothing extra is loaded while the option is off
- [ ] The locations ship with the site, and one command refreshes them
- [ ] Tests cover finding places near a route, the detour sum, a failed lookup and the link
