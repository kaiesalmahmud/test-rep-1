---
title: Separate the plan, the answers and the page
status: proposed
owner: claude
depends: 0047, 0052, 0053, 0054, 0056, 0058
---

## Why

One script of 1,700 lines holds the plan, the requests, the drawing and the storage, which is how a redraw could change a trip’s meaning. The fixes before this task give it the tests to do so safely.

Priority: Medium. Covers E03 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] What the driver asked for, the answers with their time, and what is drawn are three separate things
- [ ] The plan can be tested without a page
- [ ] Nothing on the page changes
- [ ] The app still opens without a connection

## How to check

All tests unchanged and passing, and pictures before and after that are the same.
