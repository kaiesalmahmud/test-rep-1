---
title: Publish only after the browser tests pass
status: proposed
owner: claude
depends: 0055
---

## Why

The site is published even when the tests in Safari’s engine fail. The files for this are protected, so Kaies has to allow the change.

Priority: High. Covers E07 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] Publishing waits for the browser tests
- [ ] A test that needed a second try is listed, and looked at before a release
- [ ] A test goes through a trip with the keyboard on a computer, and one has doubled text on a phone

## How to check

A trial branch with a failing browser test.
