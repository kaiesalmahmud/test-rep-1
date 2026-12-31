---
title: Fit large text
status: done
owner: claude
depends:
---

## Why

With text at twice the size, the title, the sign and the week table run off a phone’s screen.

Priority: Medium. Covers F12 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [x] At 320, 375 and 393 pixels with doubled text, nothing runs off the page and nothing overlaps
- [x] The sign puts its times below each other when they do not fit
- [x] The week table becomes a list for each day, or scrolls inside its own box
- [x] At the usual size, nothing changes

## How to check

Browser tests at the three widths, with long names and a wide range of temperatures.
