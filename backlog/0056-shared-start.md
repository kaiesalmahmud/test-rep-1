---
title: Name the start of a shared trip for the person who reads it
status: proposed
owner: claude
depends:
---

## Why

A shared trip that began at the sender’s position says “Your location” to everyone who opens it.

Priority: High. Covers F08 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] The reader sees a town near it, or “Shared start” until that is known
- [ ] No position is asked for when the link opens, and starting from their own position is a separate choice
- [ ] Before sharing such a trip, the page says that the link holds the exact start
- [ ] Saved trips and links made before this keep working

## How to check

Unit tests of links old and new, and a browser test in a fresh browser.
