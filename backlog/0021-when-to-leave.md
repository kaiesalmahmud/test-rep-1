---
title: Compare times to leave, and work back from an arrival
status: done
owner: claude
depends: 0020-warnings-and-privacy
---

## Why

The app only says whether waiting up to 12 hours helps. Trips are planned days
ahead, and often around when to arrive. The forecast for that is already loaded.

## Acceptance criteria

- [ ] A table shows how rough the drive is for leaving every three hours, for up to
      seven days, in the local time of the start, counting official alerts
- [ ] Past times and times without a forecast cannot be chosen
- [ ] Choosing one changes the trip at once, without asking any service again
- [ ] Entering an arrival, in local time there, sets when to leave, and the advice
      then looks at leaving earlier instead of later
- [ ] An arrival that cannot be made any more says when leaving now gets there
- [ ] The marks can be told apart without color, and by a screen reader
