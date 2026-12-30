---
title: Keep the chosen route after the page loads again
status: proposed
owner: claude
depends:
---

## Why

The address of a shared trip outranks what was chosen since, so its first route comes back.

Priority: High. Covers F07 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] Choosing a route takes the old link out of the address, as choosing a time does
- [ ] The same goes for switching a kind of stop
- [ ] A new shared link still wins over the trip in the tab

## How to check

Browser tests that reload after each of these changes.
