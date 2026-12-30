---
title: Tell weather that goes on only once
status: done
owner: claude
depends: 0035-drive-at-a-glance
---

## Why

The road had a new row about every half hour, even when nothing had changed. On a
clear day, all of them said the same.

## Acceptance criteria

- [x] Forecasts in a row with the same weather, level and dangers share one row, which
      says until where and when it lasts
- [x] The row gives the range of the temperature and the worst of the other values, and
      unfolds to each forecast
- [x] The start and the arrival keep their own rows, and so does everything that is not
      weather
- [x] The sky on the road, the strip and the map still follow every forecast
