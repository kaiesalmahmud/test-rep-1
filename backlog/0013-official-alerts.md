---
title: Show official weather alerts along the route
status: ready
owner: claude
depends:
---

## Why

The forecast gives numbers, but not the warnings that forecasters put out, such
as for a tornado or a flood. The page could say "no rough weather" while one
covers the road.

## Acceptance criteria

- [ ] Alerts from the National Weather Service are listed for the parts of the route they cover
- [ ] An alert is listed only if it is in effect within an hour of when you pass
- [ ] Small storm areas that lie between two forecast points are found too
- [ ] Each alert says which miles and times it covers, and opens to show the official text
- [ ] The verdict never says all is well while an alert covers the drive, and advice about leaving later mentions alerts that still apply
- [ ] The page says so when alerts could not be checked, or the route leaves the United States
- [ ] Alerts for boats and beaches are left out
- [ ] The forecast still shows if the alert service does not answer
- [ ] Tests cover matching by place and time, and each kind of failure
