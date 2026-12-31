---
title: Say at once what a stop changes
status: done
owner: claude
depends: 0052
---

## Why

A stop moves the arrival and the weather, but the sign that shows it is out of sight.

Priority: Medium. Covers Opportunity: stop impact of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [x] Beside the stop, the page says how much longer the trip takes, the new arrival, and a new warning if there is one
- [x] Undo brings back the trip as it was

## How to check

Browser tests of a stop that misses a wished arrival and one that meets an alert.
