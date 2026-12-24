---
title: Suggest a better time to leave
status: proposed
owner: claude
depends:
---

## Why

The most useful answer to bad weather on the way is when to go instead.

## Acceptance criteria

- [ ] After a result, the page compares leaving 1 to 12 hours later, in steps of one hour, for the same route
- [ ] It names the earliest departure with the lowest risk, or says that waiting does not help
- [ ] Choosing the suggestion updates the departure and the forecast
- [ ] It uses at most one more forecast request, and leaves out times beyond the forecast
- [ ] Tests cover a better time, no better time, and the edge of the forecast
