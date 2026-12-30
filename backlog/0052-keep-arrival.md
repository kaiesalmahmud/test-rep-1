---
title: Keep the time to arrive when the route changes
status: proposed
owner: claude
depends: 0046
---

## Why

After choosing to arrive by 6 PM, another route silently drops that and arrives at 6:30 PM.

Priority: High. Covers F04 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] The time asked for stays, and the time to leave follows from the new route
- [ ] If that is no longer possible, the page says so and says when the drive would arrive
- [ ] Suggestions still look for earlier times
- [ ] It holds with a stop, and across time zones

## How to check

Browser tests that switch routes back and forth, and one with a time that has become impossible.
