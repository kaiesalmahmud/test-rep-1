---
title: Limit how many places a link can hold
status: done
owner: claude
depends:
---

## Why

Each place without a position is looked up at a free service, so a link should hold only
as many as a real trip has.

## Acceptance criteria

- [x] A link with up to 20 places, start and destination included, works as before
- [x] A longer one, in any form of link that the app reads, gets a message that says how
      many places are allowed, before anything is looked up
