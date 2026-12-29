---
title: Show state lines, their driving rules, and time zone changes
status: done
owner: claude
depends: 0022-time-at-stops
---

## Why

On a long drive in the United States the clock and the rules change at a state
line. Kaies asked to see both where they happen.

## Acceptance criteria

- [ ] The road has a row where the clock changes, with the zone and how far it moves
- [ ] Times on either side of it are in the zone of that side, and stay right when
      daylight saving starts or ends before the trip
- [ ] The road has a row at each state line, in the United States
- [ ] That row tells only the rules that differ from the state before it, about
      phones, headlights in rain, and the top speed on rural interstates
- [ ] A state that is only touched for a moment gets no row
- [ ] The rules name their sources and the month they were checked, and say that
      signs and the law come first
- [ ] Trips outside the United States work as before
