---
title: Say everywhere what the forecast leaves out
status: done
owner: claude
depends: 0049
---

## Why

Without wind gusts or visibility in the forecast, only the rows of the road said that they
are not known. The headline, the slider, the week and the map showed the drive as fine.
Kaies asked for it on 2026-12-31. It is rare: in one look at six places and 14 days, no
number was missing.

## Acceptance criteria

- [x] A drive without rough weather, but without some gusts or visibility, has a grey
  question mark instead of the green sign in the headline, slider, week and routes
- [x] The headline says what is not known, and whether that is for part of the way
- [x] The small picture and the map have those parts in grey, and the keys explain it
- [x] A time that is known to be fine is suggested before one with gaps, unless that means
  more than three hours of waiting, and a time with gaps says so
- [x] A saved trip is called neither better nor worse because of a missing number,
  and a new official alert is still told
- [x] Rough weather, and drives with all numbers, look as before

## How to check

`npm test`, and the browser test "does not show a drive as fine whose wind and visibility
are not known".
