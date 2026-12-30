---
title: Place forecasts evenly, and test detailed routes
status: proposed
owner: claude
depends:
---

## Why

A forecast point is moved to the next corner of the road, so a long straight can get the same place twice. The test drive has three corners, so it hides mistakes that real roads show.

Priority: Medium. Covers E05 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] Points between two far corners are placed on the line between them, at even times
- [ ] No two points stand at the same place, unless the drive has a stop there
- [ ] The start, the finish, the direction of the road and the limit of 24 stay as they are
- [ ] The browser tests also have a detailed route, one with two time zones, and a reader in a third

## How to check

Unit tests of the points, and the wider browser tests.
