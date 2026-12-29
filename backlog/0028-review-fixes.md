---
title: Fix what the second review found in tasks 0015 to 0027
status: done
owner: claude
depends: 0027-links-to-one-place
---

## Why

These tasks were merged without a review by the other tool. Antigravity has now
reviewed them, and its findings that hold up are fixed here.

## Acceptance criteria

- [x] The table of times and the arrival keep to the clock when daylight saving
      starts or ends on the way, and daylight saving is never put at a state line
- [x] A Waffle House stop that the forecast cannot cover is not shown as counted
- [x] A saved trip is known again after it is opened, and keeps its Waffle Houses as
      they were shown
- [x] With a connection, files published minutes ago are used at once
- [x] Wind, snow and temperature that are not known count for nothing
- [x] “Show it on the road” goes to the alert that the verdict names
- [x] Each state line after a stretch abroad tells all rules of the state
- [x] A row for an official alert tells how serious it is without color
- [x] The privacy page says what GitHub can tell from the town lists
- [x] Each fix that can be tested without a browser has a test
