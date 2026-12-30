---
title: Show the good times to leave as windows
status: proposed
owner: claude
depends: 0046, 0051, 0070
---

## Why

One suggested time is hard to fit into a day. “Between 4 and 6 PM” is easier.

Priority: Medium. Covers Opportunity: departure windows of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] Good times in a row become one window, with the same levels as the slider
- [ ] It says what it costs, such as arriving after dark
- [ ] At most two windows show, and none if there is none

## How to check

Unit tests of the windows, and a browser test.
