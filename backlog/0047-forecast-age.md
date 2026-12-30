---
title: Keep the time at which the forecast was really fetched
status: done
owner: claude
depends:
---

## Why

Every redraw stamps the kept trip with the current time. After a failed update, an old forecast is then shown as a new one.

Priority: High. Covers F03 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [x] The time belongs to the forecast answer, and only a new answer changes it
- [x] Moving the slider, changing units or stops, and saving leave it as it is
- [x] Opening a kept trip without a connection shows that time
- [x] A trip kept by an older version says “saved” with its time, not when the forecast is from

## How to check

Browser test: fetch in the morning, change the trip at noon, fail the update, and read the time shown.
