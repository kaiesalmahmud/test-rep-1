---
title: Never show a missing number as weather
status: proposed
owner: claude
depends:
---

## Why

A missing temperature shows as 32°F, which reads as freezing. Missing gusts or visibility count as calm and clear.

Priority: High. Covers F05, N3 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] A missing temperature is left out on the strip, the map, its labels and scenic stops, as on the road
- [ ] A real 0°C still shows, in both units
- [ ] If the wind or the visibility is missing where the level would be “Fine”, the row says that it is not known

## How to check

Unit tests of the units and the level, and a browser test with a forecast without temperatures.
