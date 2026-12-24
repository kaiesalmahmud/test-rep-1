---
title: Name the nearest town for each point
status: proposed
owner: claude
depends:
---

## Why

Miles from the start mean little while driving. A town name says where the weather is.

## Acceptance criteria

- [ ] Each row and the summary line name a nearby town, such as “near Waco”
- [ ] Rows appear at once, and names fill in as they arrive
- [ ] Photon lookups run one at a time, and a failed one leaves the distance alone
- [ ] Tests cover a found name and a failed lookup
