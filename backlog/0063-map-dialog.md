---
title: Keep the keyboard inside the large map
status: proposed
owner: claude
depends:
---

## Why

With the large map open, Tab goes on to controls hidden behind it.

Priority: Medium. Covers F11 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] The large map is a named dialog, and the page behind it cannot be reached
- [ ] Tab and Shift+Tab stay inside, Escape and the button close it, and the focus goes back to what opened it
- [ ] The map’s own buttons and credits still work

## How to check

Browser tests with the keyboard alone, from each button that opens the map.
