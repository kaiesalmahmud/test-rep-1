---
title: Accept links that start from Your location
status: proposed
owner: claude
depends:
---

## Why

Most links copied on a phone start from “Your location”, which carries no place.

## Acceptance criteria

- [ ] When only the start is missing, the page offers to use the current position, and asks the browser for it only after a click
- [ ] If it is refused, the page explains how to type a start in Google Maps
- [ ] A missing destination still gives the present message
- [ ] Tests cover a missing start and a missing destination
