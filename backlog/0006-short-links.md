---
title: Read short links from the Share button
status: ready
owner: claude
depends:
---

## Why

Sharing from Google Maps on a phone gives a short `maps.app.goo.gl` link. Google
does not let a web page follow it, so a small Cloudflare Worker has to.

## Acceptance criteria

- [ ] A `maps.app.goo.gl` link gives the same result as the full link it leads to
- [ ] The helper answers only this site, follows only `maps.app.goo.gl` links, returns only Google Maps addresses, and stores and logs nothing
- [ ] If the helper fails, the page explains how to copy the full address
- [ ] Full links never go to the helper, and the page says that short links do
- [ ] The README says how to publish the helper
- [ ] Tests cover the helper and the page's use of it
