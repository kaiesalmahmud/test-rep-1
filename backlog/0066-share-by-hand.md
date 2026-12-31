---
title: Copy a link by hand without losing the page
status: done
owner: claude
depends:
---

## Why

When copying is refused, the whole address fills the bar at the top, which can be taller than the phone.

Priority: Medium. Covers F10 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [x] The address stands in a field of one line that selects itself, with a button to close it
- [x] The bar stays below a third of the screen at 320 pixels wide
- [x] Sharing the usual way, and closing the share menu, work as before

## How to check

Browser test with a link of 1,000 characters and copying refused.
