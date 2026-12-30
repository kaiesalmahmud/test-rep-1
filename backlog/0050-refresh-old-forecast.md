---
title: Say how old the forecast is, and update it
status: proposed
owner: claude
depends: 0047
---

## Why

Nothing asks for new weather or alerts while the page stays open, so a trip planned at breakfast shows the same alerts at noon.

Priority: High. Covers N1, phone concept item 5 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] The trip page says when the weather was checked, in a few words
- [ ] A forecast older than an hour gets an “Update” button, and a page that comes back into view after that time updates by itself, once
- [ ] An update keeps the time to leave, the route, the stops and the place on the page
- [ ] If it fails, the old forecast stays, with its time

## How to check

Browser tests with a moved clock, a failed update and a count of the requests.
