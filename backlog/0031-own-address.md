---
title: Let the app move to weathermile.com
status: done
owner: claude
depends: 0025-saved-trips
---

## Why

The app gets its own address. GitHub forwards the old one, but a browser that
already has the app must be able to follow, and the short link helper must accept
the new address before the move.

## Acceptance criteria

- [x] A browser that keeps a copy of the app follows when the page has moved, with
      the shared trip in the link
- [x] The helper accepts the site at the new and the old address, and no other
- [x] The README and the privacy page name the new address
