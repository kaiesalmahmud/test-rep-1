---
title: Say what changed on a saved trip
status: proposed
owner: claude
depends: 0047, 0050
---

## Why

Someone who saved a trip for Friday wants to know if it got better or worse since.

Priority: Medium. Covers N6 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] Opening a saved trip says what changed since it was last looked at, in one line
- [ ] Nothing is said when nothing that matters changed
- [ ] Both forecasts are compared for the same time to leave

## How to check

Unit tests of the comparison, and a browser test.
