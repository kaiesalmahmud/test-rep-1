---
title: Compare the routes
status: proposed
owner: claude
depends: 0053, 0054, 0059
---

## Why

The other routes show miles and hours, but not their weather, which is why people open this app.

Priority: Medium. Covers Opportunity: route comparison of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] The sign names the road of the route on show
- [ ] A route that was looked at keeps its worst weather and its tolls in the list
- [ ] Going back to one asks no service again while its forecast is new
- [ ] No route is looked up before it is asked for

## How to check

Browser tests that count the requests.
