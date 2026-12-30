---
title: Say when a time is too far ahead to be sure
status: proposed
owner: claude
depends: 0046
---

## Why

The week table shows the same green check for tonight and for next Sunday. Forecasts are much less certain by then, and official alerts are not issued that far ahead.

Priority: Medium. Covers N2 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] Days beyond the reach of official alerts look less certain in the table, not only by color, with one line that says why
- [ ] The headline for such a day does not say “No official alerts”
- [ ] The number of days comes from a source of the Weather Service, named in the code

## How to check

Unit test of the limit, and a look at the table on a phone and a computer.
