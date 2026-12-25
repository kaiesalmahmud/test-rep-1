---
title: Make links shared from an iPhone work
status: ready
owner: claude
depends:
---

## Why

The Google Maps app on an iPhone shares links in Google's older form, with
`saddr` and `daddr`, which the page rejects. On the same phone the Leaving field
covers part of the Units field.

## Acceptance criteria

- [ ] A link with `saddr` and `daddr` gives the same result as other directions links, including stops on the way and the way of travelling
- [ ] Positions in the link's `geocode` part are used, so addresses need no search
- [ ] A missing start or destination is handled as in other links
- [ ] Leaving and Units do not overlap on a phone
- [ ] Tests cover links with and without positions, and links that are not directions
