---
title: Share a trip and use the map full screen
status: ready
owner: claude
depends:
---

## Why

A planned trip is worth sending to the people waiting at the other end, and the
map is small when looking for stops on it.

## Acceptance criteria

- [ ] A button shares a link that opens the same trip: route, start time, units, and the chosen Waffle Houses. It opens a phone's share menu, and copies the link elsewhere
- [ ] Opening the link shows the trip without another click, at the same moment in any time zone
- [ ] A trip that started within the last day still shows its own start time. An older one shows leaving now and says so
- [ ] A trip from “Your location” keeps the sender's start, and the page says that the link reveals the places in it
- [ ] Trip details in the link are never sent to the site's host, and a damaged link does no harm
- [ ] A button on the map makes it fill the window and back, also on iPhones, and Escape closes it
- [ ] Clicking a Waffle House on the map copies its address and says so, or shows the address when copying is not allowed
- [ ] Tests cover writing and reading the link, bad links, and matching the chosen stops
