---
title: Say how to get the right link
status: proposed
owner: claude
depends:
---

## Why

The message asks for a full address, though short links work, and a reader with a good link may give up.

Priority: Medium. Covers F15 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [ ] The message starts with what to do: in Google Maps, open Directions, then Share, then Copy link
- [ ] It names the short link as one that works
- [ ] It is tied to the field, and the field gets the focus
- [ ] The time to leave that was chosen stays

## How to check

Unit tests of each kind of wrong link, and a browser test of the field.
