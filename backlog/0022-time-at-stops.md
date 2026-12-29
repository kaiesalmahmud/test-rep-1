---
title: Count the time spent at stops
status: done
owner: claude
depends: 0021-when-to-leave
---

## Why

Every time on the road assumed driving without a break, so on a long trip the
forecast after lunch was for the wrong hour.

## Acceptance criteria

- [ ] Each stop in the link has its own row, where the time spent there can be set
- [ ] A ticked Waffle House counts 30 minutes and its detour until changed
- [ ] Everything after a stop moves with it: times, forecasts, alerts, light, the
      arrival, the advice, and the times to leave
- [ ] With an arrival set, a longer stop means leaving earlier
- [ ] No service is asked again when the time at a stop changes
- [ ] A shared link keeps the time at each stop, and older links still open
- [ ] A stop so long that the forecast runs out is refused with an explanation
