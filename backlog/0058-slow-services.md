---
title: Show the weather while alerts are still being checked
status: proposed
owner: claude
depends: 0046, 0053
---

## Why

One slow alert answer holds back the whole trip for eight seconds, and the forecast, the place search, the short link helper and the second route service have no time limit at all.

Priority: High. Covers E04 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] The forecast shows as soon as it is there, with “Checking official alerts…” and without a green check or a suggestion until they are known
- [ ] Every request has a time limit and a message that says what to do
- [ ] Starting another trip cancels what is no longer needed
- [ ] Not checked, partly checked, outside the United States and no alerts stay four different texts

## How to check

Browser tests with services that never answer, and answer late.
