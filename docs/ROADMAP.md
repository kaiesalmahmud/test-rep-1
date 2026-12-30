# Roadmap from the review of December 30, 2026

Every finding and recommendation of the independent review, the task that covers it, and
how far it is. All 15 findings were still in the version of that day (`fab961e`): 14 were
tried in a browser, and F14 was read in the code. Those with an N were added then.

This file and the `status` in each task are updated in the pull request of that task.
Kaies turns `proposed` into `ready`.

## Tasks in order

### 1. Weather accuracy, safety and trust

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0046](../backlog/0046-alerts-in-advice.md) Count official alerts before suggesting another time to leave | Critical | F01, E01 | - | Done |
| [0047](../backlog/0047-forecast-age.md) Keep the time at which the forecast was really fetched | High | F03 | - | Proposed |
| [0048](../backlog/0048-leaving-now.md) Leave now means the moment the button is pressed | High | F02 | - | Proposed |
| [0049](../backlog/0049-missing-numbers.md) Never show a missing number as weather | High | F05, N3 | - | Proposed |
| [0050](../backlog/0050-refresh-old-forecast.md) Say how old the forecast is, and update it | High | N1, phone concept item 5 | 0047 | Proposed |
| [0051](../backlog/0051-far-ahead.md) Say when a time is too far ahead to be sure | Medium | N2 | 0046 | Proposed |

### 2. Functional bugs and data integrity

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0052](../backlog/0052-keep-arrival.md) Keep the time to arrive when the route changes | High | F04 | 0046 | Proposed |
| [0053](../backlog/0053-keep-working-trip.md) Keep the trip on show when an update fails | High | F06 | - | Proposed |
| [0054](../backlog/0054-route-after-reload.md) Keep the chosen route after the page loads again | High | F07 | - | Proposed |
| [0055](../backlog/0055-reload-while-opening.md) Do not lose a trip that is still opening | Medium | E06 | - | Proposed |
| [0056](../backlog/0056-shared-start.md) Name the start of a shared trip for the person who reads it | High | F08 | - | Proposed |
| [0057](../backlog/0057-saved-limit.md) Ask before a saved trip is pushed out | Medium | F14 | - | Proposed |

### 3. Reliability and engineering

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0058](../backlog/0058-slow-services.md) Show the weather while alerts are still being checked | High | E04 | 0046, 0053 | Proposed |
| [0059](../backlog/0059-detailed-routes.md) Place forecasts evenly, and test detailed routes | Medium | E05 | - | Proposed |
| [0060](../backlog/0060-less-work.md) Draw and store only what changed | Low | E02 | 0047 | Proposed |
| [0061](../backlog/0061-plan-and-view.md) Separate the plan, the answers and the page | Medium | E03 | 0047, 0052, 0053, 0054, 0056, 0058 | Proposed |
| [0062](../backlog/0062-browser-checks-first.md) Publish only after the browser tests pass | High | E07 | 0055 | Proposed |

### 4. Accessibility and usability

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0063](../backlog/0063-map-dialog.md) Keep the keyboard inside the large map | Medium | F11 | - | Proposed |
| [0064](../backlog/0064-reach-the-road.md) Reach the drive without a pointer | Medium | F11 | - | Proposed |
| [0065](../backlog/0065-large-text.md) Fit large text | Medium | F12 | - | Proposed |
| [0066](../backlog/0066-share-by-hand.md) Copy a link by hand without losing the page | Medium | F10 | - | Proposed |
| [0067](../backlog/0067-link-help.md) Say how to get the right link | Medium | F15 | - | Proposed |
| [0068](../backlog/0068-name-the-clock.md) Say which clock and which day | Medium | F09 | - | Proposed |

### 5. Appearance and interaction

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0069](../backlog/0069-answer-first.md) Lead with the answer | High | Mobile results: decision, route to detail; concept items 1 to 3 | 0046, 0058 | Proposed |
| [0070](../backlog/0070-two-scales.md) Tell the road from the clock | High | Mobile results: two horizontal scales; concept item 4 | 0069 | Proposed |
| [0071](../backlog/0071-compare-the-week.md) Keep the trip in sight while comparing the week | Medium | F13 | 0069 | Proposed |
| [0072](../backlog/0072-desktop-layout.md) Use the width of a computer | Medium | Desktop results, N5 | 0069 | Proposed |
| [0073](../backlog/0073-first-visit.md) Say what the app does, and how to start | Medium | First visit | 0067 | Proposed |
| [0074](../backlog/0074-clear-controls.md) Name the controls for what they do | Medium | Mobile results: discoverable controls | 0069, 0071 | Proposed |
| [0075](../backlog/0075-road-events.md) Make each stop on the road easier to scan | Low | Mobile results: road events, N4 | 0059 | Proposed |

### 6. Useful additions

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0076](../backlog/0076-good-windows.md) Show the good times to leave as windows | Medium | Opportunity: departure windows | 0046, 0051, 0070 | Proposed |
| [0077](../backlog/0077-stop-impact.md) Say at once what a stop changes | Medium | Opportunity: stop impact | 0052 | Proposed |
| [0078](../backlog/0078-compare-routes.md) Compare the routes | Medium | Opportunity: route comparison | 0053, 0054, 0059 | Proposed |
| [0079](../backlog/0079-what-changed.md) Say what changed on a saved trip | Medium | N6 | 0047, 0050 | Proposed |

### 7. Final audit

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0080](../backlog/0080-final-audit.md) Check the whole app again | High | Phase 7, accessibility, performance, usability session | all others | Proposed |

## Every finding and its task

| Review | About | Task | Status |
| --- | --- | --- | --- |
| F01 | A suggested time can raise the risk | [0046](../backlog/0046-alerts-in-advice.md) | Done |
| F02 | “Leaving now” can be old | [0048](../backlog/0048-leaving-now.md) | Proposed |
| F03 | Old weather gets a new time | [0047](../backlog/0047-forecast-age.md) | Proposed |
| F04 | Another route drops the arrival | [0052](../backlog/0052-keep-arrival.md) | Proposed |
| F05 | Missing temperatures show as 32°F | [0049](../backlog/0049-missing-numbers.md) | Proposed |
| F06 | A failed route hides the trip | [0053](../backlog/0053-keep-working-trip.md) | Proposed |
| F07 | Reloading undoes the route | [0054](../backlog/0054-route-after-reload.md) | Proposed |
| F08 | The sender’s start is “Your location” | [0056](../backlog/0056-shared-start.md) | Proposed |
| F09 | Clocks change without a name | [0068](../backlog/0068-name-the-clock.md) | Proposed |
| F10 | The link to copy fills the phone | [0066](../backlog/0066-share-by-hand.md) | Proposed |
| F11 | Focus leaves the map, and the strip needs a pointer | [0063](../backlog/0063-map-dialog.md), [0064](../backlog/0064-reach-the-road.md) | Proposed |
| F12 | Large text breaks the page | [0065](../backlog/0065-large-text.md) | Proposed |
| F13 | The week table loses the trip | [0071](../backlog/0071-compare-the-week.md) | Proposed |
| F14 | The eleventh saved trip removes one | [0057](../backlog/0057-saved-limit.md) | Proposed |
| F15 | The message about links misleads | [0067](../backlog/0067-link-help.md) | Proposed |
| E01 | One level for every departure | [0046](../backlog/0046-alerts-in-advice.md) | Done |
| E02 | Work done twice | [0060](../backlog/0060-less-work.md) | Proposed |
| E03 | Plan apart from the page | [0061](../backlog/0061-plan-and-view.md) | Proposed |
| E04 | Slow connections | [0058](../backlog/0058-slow-services.md), [0053](../backlog/0053-keep-working-trip.md) | Proposed |
| E05 | Sparse and detailed routes | [0059](../backlog/0059-detailed-routes.md) | Proposed |
| E06 | Reload test that fails by chance | [0055](../backlog/0055-reload-while-opening.md) | Proposed |
| E07 | Browser tests before publishing | [0062](../backlog/0062-browser-checks-first.md) | Proposed |
| First visit | Honest line, one paste action, example marked | [0073](../backlog/0073-first-visit.md), [0067](../backlog/0067-link-help.md) | Proposed |
| Mobile results | Decision first, two scales, shorter way to detail | [0069](../backlog/0069-answer-first.md), [0070](../backlog/0070-two-scales.md) | Proposed |
| Mobile results | Controls that say what they do | [0074](../backlog/0074-clear-controls.md) | Proposed |
| Mobile results | Stronger road events | [0075](../backlog/0075-road-events.md) | Proposed |
| Desktop results | Map in sight, reading column | [0072](../backlog/0072-desktop-layout.md) | Proposed |
| Phone concept | Day and clock, answer, choices, distances, time checked | [0068](../backlog/0068-name-the-clock.md), [0069](../backlog/0069-answer-first.md), [0070](../backlog/0070-two-scales.md), [0050](../backlog/0050-refresh-old-forecast.md) | Proposed |
| Opportunity | Departure windows | [0076](../backlog/0076-good-windows.md) | Proposed |
| Opportunity | Impact of a stop | [0077](../backlog/0077-stop-impact.md) | Proposed |
| Opportunity | Route comparison | [0078](../backlog/0078-compare-routes.md) | Proposed |
| Usability session | Try it with people | [0080](../backlog/0080-final-audit.md) | Proposed |
| N1 | Weather and alerts never update while the page stays open | [0050](../backlog/0050-refresh-old-forecast.md) | Proposed |
| N2 | The week table is as sure about next Sunday as about tonight | [0051](../backlog/0051-far-ahead.md) | Proposed |
| N3 | Missing wind or visibility counts as “Fine” | [0049](../backlog/0049-missing-numbers.md) | Proposed |
| N4 | Dry stretches have a fold named “Rain and wind”, and single points can say “Until” their own time | [0075](../backlog/0075-road-events.md) | Proposed |
| N5 | The “Full screen” button covers part of the map on a computer | [0072](../backlog/0072-desktop-layout.md) | Proposed |
| N6 | A saved trip does not say what changed since | [0079](../backlog/0079-what-changed.md) | Proposed |

## Done differently from the review

| Review | Instead | Reason |
| --- | --- | --- |
| E06: fix the test | Fix the app too (0055) | A trip that is lost by a quick reload is a mistake in the app, which the test found |
| F11: named jumps on the small road | One link to the drive (0064) | The road below is a list that screen readers can already go through |
| Number of forecast points near the arrival | In the notes at the end | It helps nobody decide, and the page should have less to read |
| Zone labels everywhere | Only where the reader’s clock differs (0068) | On most trips the label would say nothing |
| Three departures to choose from, as in the phone concept | Windows on the slider (0070, 0076) | Three fixed times hide what lies between them |
| E04: show the forecast first | Yes, but without a check mark or a suggestion until alerts are in (0058) | An early “No rough weather” could be wrong seconds later |
