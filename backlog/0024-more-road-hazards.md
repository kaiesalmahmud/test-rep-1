---
title: Warn about poor visibility, new snow and wind from the side
status: done
owner: claude
depends: 0023-state-lines-and-time-zones
---

## Why

The weather code and the gusts miss three things that matter to a driver: how far
you can see, snow that fell before you arrive, and whether the wind hits the side
of the car or its front.

## Acceptance criteria

- [ ] Visibility under 1 mile needs care, and under a quarter mile is hazardous,
      which is where the National Weather Service calls fog dense
- [ ] New snow of 1 cm or more in the 12 hours before passing needs care while it is
      1°C or colder, and 5 cm or more is hazardous. The road is then drawn white
- [ ] Gusts of 50 km/h or more across the road need care, by the way the road runs
- [ ] Each is named at its place on the road and in the verdict, in the chosen units
- [ ] They count for the better time to leave and in the table of times
- [ ] A forecast without these numbers works as before, with the same one request
