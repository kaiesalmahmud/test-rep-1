---
title: Leave now means the moment the button is pressed
status: proposed
owner: claude
depends:
---

## Why

The time is taken when the page opens. A page left open for 45 minutes plans a drive that has already begun, and after three hours it still starts one hour in the past.

Priority: High. Covers F02 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] While the page says “Leaving now”, showing the weather uses the current minute, also with the paste button
- [ ] A time chosen by hand, a saved trip and a shared trip keep their time
- [ ] The latest time that can be chosen moves along when an old page is used again

## How to check

Browser tests with a clock that moves 45 minutes and 3 hours after the page opened.
