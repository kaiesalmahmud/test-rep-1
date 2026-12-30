---
title: Draw and store only what changed
status: proposed
owner: claude
depends: 0047
---

## Why

Opening one trip stores it four times and draws its road again for stops that are switched off.

Priority: Low. Covers E02 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] With both kinds of stops off, the road is drawn once for the trip and once for its towns or state lines
- [ ] The kept trip is written only when it changed
- [ ] Switching stops off still clears them from the road and the map

## How to check

A browser test that counts both, and a measurement on a long route before and after.
