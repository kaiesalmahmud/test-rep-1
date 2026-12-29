---
title: Name a start that the link gives only as numbers
status: done
owner: claude
depends: 0028-review-fixes
---

## Why

A link shared from a phone can hold the start as a latitude and longitude. The
sign on top of the trip then shows long numbers, which tell a driver nothing.

## Acceptance criteria

- [x] A stop that the link gives only as numbers is called after a town close to it,
      on the sign, on the road, in the list of saved trips and when sharing
- [x] Without a town, the numbers are short
- [x] Links and routes still use the exact position
