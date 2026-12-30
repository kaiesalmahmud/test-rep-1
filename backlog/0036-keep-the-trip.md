---
title: Keep the trip when the page loads again
status: done
owner: claude
depends: 0033-safari-tests
---

## Why

Phones load a page again after some time in another app, which lost the trip.

## Acceptance criteria

- [x] After the page loads again, the same trip is there with a new forecast, or with
      the last one if there is no connection
- [x] It is kept only until the browser tab closes, and the privacy page says so
- [x] A shared link still comes first
