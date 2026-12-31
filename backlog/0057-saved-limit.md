---
title: Ask before a saved trip is pushed out
status: done
owner: claude
depends:
---

## Why

The eleventh saved trip removes the oldest one without a word, and the privacy page does not mention it.

Priority: Medium. Covers F14 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [x] With ten trips saved, Save names the one that would go, and only a second press replaces it
- [x] Doing nothing keeps all ten
- [x] Saving a trip that is in the list already never removes another
- [x] The privacy page names the limit

## How to check

Unit tests of the list, and a browser test of both answers.
