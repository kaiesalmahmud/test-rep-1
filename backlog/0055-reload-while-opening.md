---
title: Do not lose a trip that is still opening
status: done
owner: claude
depends:
---

## Why

Going back to a trip and loading the page again before it has opened leads to the first page. The test that covers this passes or fails by chance.

Priority: Medium. Covers E06 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [x] A trip that is opened from the first page is kept from that moment, not only once its weather is in
- [x] The test waits for the trip on show, and a second test reloads while the answer is slow
- [x] The test passes 20 times in a row on both phone sizes

## How to check

The two tests, repeated 20 times.
