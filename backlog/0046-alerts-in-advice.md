---
title: Count official alerts before suggesting another time to leave
status: done
owner: claude
depends:
---

## Why

The suggested time was picked from the forecast alone. A dry drive that ends in an official warning was suggested over one that only needed care, and taking it made the trip hazardous. The text “No rough weather, official alerts” could also be read as if there were none.

Priority: Critical. Covers F01, E01 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [x] A suggested time never has a higher level than the time on show, counting the forecast and the official alerts, with the time at stops
- [x] The same holds on the first result, after another time is chosen, and for a trip planned by its arrival
- [x] A time that misses an alert on this drive is suggested, and says which alert it misses
- [x] The suggestion names the alerts that are left, says if it is still hazardous, and says if alerts could not be checked
- [x] When no other time helps, the text no longer claims that the weather would stay the same
- [x] No new request is made for it, and the slider and the table use the same level as the headline

## How to check

Unit tests, with 300 mixes of weather and alerts, and browser tests of a warning at the finish.
