---
title: Keep the trip on show when an update fails
status: proposed
owner: claude
depends:
---

## Why

Choosing another route while the weather service fails hides the trip and leaves the reader at the example drive, with the message out of sight.

Priority: High. Covers F06 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] The last trip stays on show and usable, with its own route marked as chosen
- [ ] The message stands beside what was tried, with a button to try again
- [ ] The page does not scroll away, and the focus stays
- [ ] A late answer to an older question changes nothing

## How to check

Browser tests with a failed forecast, a second try, and two quick choices with a slow first answer.
