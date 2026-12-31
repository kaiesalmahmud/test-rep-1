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
| [0047](../backlog/0047-forecast-age.md) Keep the time at which the forecast was really fetched | High | F03 | - | Done |
| [0048](../backlog/0048-leaving-now.md) Leave now means the moment the button is pressed | High | F02 | - | Done |
| [0049](../backlog/0049-missing-numbers.md) Never show a missing number as weather | High | F05, N3 | - | Done |
| [0050](../backlog/0050-refresh-old-forecast.md) Say how old the forecast is, and update it | High | N1, phone concept item 5 | 0047 | Done |
| [0051](../backlog/0051-far-ahead.md) Say when a time is too far ahead to be sure | Medium | N2 | 0046 | Done |

### 2. Functional bugs and data integrity

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0052](../backlog/0052-keep-arrival.md) Keep the time to arrive when the route changes | High | F04 | 0046 | Done |
| [0053](../backlog/0053-keep-working-trip.md) Keep the trip on show when an update fails | High | F06 | - | Done |
| [0054](../backlog/0054-route-after-reload.md) Keep the chosen route after the page loads again | High | F07 | - | Done |
| [0055](../backlog/0055-reload-while-opening.md) Do not lose a trip that is still opening | Medium | E06 | - | Done |
| [0056](../backlog/0056-shared-start.md) Name the start of a shared trip for the person who reads it | High | F08 | - | Done |
| [0057](../backlog/0057-saved-limit.md) Ask before a saved trip is pushed out | Medium | F14 | - | Done |

### 3. Reliability and engineering

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0058](../backlog/0058-slow-services.md) Show the weather while alerts are still being checked | High | E04 | 0046, 0053 | Done |
| [0059](../backlog/0059-detailed-routes.md) Place forecasts evenly, and test detailed routes | Medium | E05 | - | Done |
| [0060](../backlog/0060-less-work.md) Draw and store only what changed | Low | E02 | 0047 | Done |
| [0061](../backlog/0061-plan-and-view.md) Separate the plan, the answers and the page | Medium | E03 | 0047, 0052, 0053, 0054, 0056, 0058 | Done |
| [0062](../backlog/0062-browser-checks-first.md) Publish only after the browser tests pass | High | E07 | 0055 | Done |

### 4. Accessibility and usability

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0063](../backlog/0063-map-dialog.md) Keep the keyboard inside the large map | Medium | F11 | - | Done |
| [0064](../backlog/0064-reach-the-road.md) Reach the drive without a pointer | Medium | F11 | - | Done |
| [0065](../backlog/0065-large-text.md) Fit large text | Medium | F12 | - | Done |
| [0066](../backlog/0066-share-by-hand.md) Copy a link by hand without losing the page | Medium | F10 | - | Done |
| [0067](../backlog/0067-link-help.md) Say how to get the right link | Medium | F15 | - | Done |
| [0068](../backlog/0068-name-the-clock.md) Say which clock and which day | Medium | F09 | - | Done |

### 5. Appearance and interaction

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0069](../backlog/0069-answer-first.md) Lead with the answer | High | Mobile results: decision, route to detail; concept items 1 to 3 | 0046, 0058 | Done |
| [0070](../backlog/0070-two-scales.md) Tell the road from the clock | High | Mobile results: two horizontal scales; concept item 4 | 0069 | Done |
| [0071](../backlog/0071-compare-the-week.md) Keep the trip in sight while comparing the week | Medium | F13 | 0069 | Done |
| [0072](../backlog/0072-desktop-layout.md) Use the width of a computer | Medium | Desktop results, N5 | 0069 | Done |
| [0073](../backlog/0073-first-visit.md) Say what the app does, and how to start | Medium | First visit | 0067 | Done |
| [0074](../backlog/0074-clear-controls.md) Name the controls for what they do | Medium | Mobile results: discoverable controls | 0069, 0071 | Done |
| [0075](../backlog/0075-road-events.md) Make each stop on the road easier to scan | Low | Mobile results: road events, N4 | 0059 | Done |

### 6. Useful additions

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0076](../backlog/0076-good-windows.md) Show the good times to leave as windows | Medium | Opportunity: departure windows | 0046, 0051, 0070 | Done |
| [0077](../backlog/0077-stop-impact.md) Say at once what a stop changes | Medium | Opportunity: stop impact | 0052 | Done |
| [0078](../backlog/0078-compare-routes.md) Compare the routes | Medium | Opportunity: route comparison | 0053, 0054, 0059 | Done |
| [0079](../backlog/0079-what-changed.md) Say what changed on a saved trip | Medium | N6 | 0047, 0050 | Done |

### 7. Final audit

| Task | Priority | Covers | After | Status |
| --- | --- | --- | --- | --- |
| [0080](../backlog/0080-final-audit.md) Check the whole app again | High | Phase 7, accessibility, performance, usability session | all others | Built, iPhone check open |

## Every finding and its task

| Review | About | Task | Status |
| --- | --- | --- | --- |
| F01 | A suggested time can raise the risk | [0046](../backlog/0046-alerts-in-advice.md) | Done |
| F02 | “Leaving now” can be old | [0048](../backlog/0048-leaving-now.md) | Done |
| F03 | Old weather gets a new time | [0047](../backlog/0047-forecast-age.md) | Done |
| F04 | Another route drops the arrival | [0052](../backlog/0052-keep-arrival.md) | Done |
| F05 | Missing temperatures show as 32°F | [0049](../backlog/0049-missing-numbers.md) | Done |
| F06 | A failed route hides the trip | [0053](../backlog/0053-keep-working-trip.md) | Done |
| F07 | Reloading undoes the route | [0054](../backlog/0054-route-after-reload.md) | Done |
| F08 | The sender’s start is “Your location” | [0056](../backlog/0056-shared-start.md) | Done |
| F09 | Clocks change without a name | [0068](../backlog/0068-name-the-clock.md) | Done |
| F10 | The link to copy fills the phone | [0066](../backlog/0066-share-by-hand.md) | Done |
| F11 | Focus leaves the map, and the strip needs a pointer | [0063](../backlog/0063-map-dialog.md), [0064](../backlog/0064-reach-the-road.md) | Done |
| F12 | Large text breaks the page | [0065](../backlog/0065-large-text.md) | Done |
| F13 | The week table loses the trip | [0071](../backlog/0071-compare-the-week.md) | Done |
| F14 | The eleventh saved trip removes one | [0057](../backlog/0057-saved-limit.md) | Done |
| F15 | The message about links misleads | [0067](../backlog/0067-link-help.md) | Done |
| E01 | One level for every departure | [0046](../backlog/0046-alerts-in-advice.md) | Done |
| E02 | Work done twice | [0060](../backlog/0060-less-work.md) | Done |
| E03 | Plan apart from the page | [0061](../backlog/0061-plan-and-view.md) | Done |
| E04 | Slow connections | [0058](../backlog/0058-slow-services.md), [0053](../backlog/0053-keep-working-trip.md) | Done |
| E05 | Sparse and detailed routes | [0059](../backlog/0059-detailed-routes.md) | Done |
| E06 | Reload test that fails by chance | [0055](../backlog/0055-reload-while-opening.md) | Done |
| E07 | Browser tests before publishing | [0062](../backlog/0062-browser-checks-first.md) | Done |
| First visit | Honest line, one paste action, example marked | [0073](../backlog/0073-first-visit.md), [0067](../backlog/0067-link-help.md) | Done |
| Mobile results | Decision first, two scales, shorter way to detail | [0069](../backlog/0069-answer-first.md), [0070](../backlog/0070-two-scales.md) | Done |
| Mobile results | Controls that say what they do | [0074](../backlog/0074-clear-controls.md) | Done |
| Mobile results | Stronger road events | [0075](../backlog/0075-road-events.md) | Done |
| Desktop results | Map in sight, reading column | [0072](../backlog/0072-desktop-layout.md) | Done |
| Phone concept | Day and clock, answer, choices, distances, time checked | [0068](../backlog/0068-name-the-clock.md), [0069](../backlog/0069-answer-first.md), [0070](../backlog/0070-two-scales.md), [0050](../backlog/0050-refresh-old-forecast.md) | Done |
| Opportunity | Departure windows | [0076](../backlog/0076-good-windows.md) | Done |
| Opportunity | Impact of a stop | [0077](../backlog/0077-stop-impact.md) | Done |
| Opportunity | Route comparison | [0078](../backlog/0078-compare-routes.md) | Done |
| Usability session | Try it with people | [0080](../backlog/0080-final-audit.md) | Offered |
| N1 | Weather and alerts never update while the page stays open | [0050](../backlog/0050-refresh-old-forecast.md) | Done |
| N2 | The week table is as sure about next Sunday as about tonight | [0051](../backlog/0051-far-ahead.md) | Done |
| N3 | Missing wind or visibility counts as “Fine” | [0049](../backlog/0049-missing-numbers.md) | Done |
| N4 | Dry stretches have a fold named “Rain and wind”, and single points can say “Until” their own time | [0075](../backlog/0075-road-events.md) | Done |
| N5 | The “Full screen” button covers part of the map on a computer | [0072](../backlog/0072-desktop-layout.md) | Done |
| N6 | A saved trip does not say what changed since | [0079](../backlog/0079-what-changed.md) | Done |

## Done differently from the review

| Review | Instead | Reason |
| --- | --- | --- |
| E06: fix the test | Fix the app too (0055) | A trip that is lost by a quick reload is a mistake in the app, which the test found |
| F11: named jumps on the small road | One link to the drive (0064) | The road below is a list that screen readers can already go through |
| Number of forecast points near the arrival | In the notes at the end | It helps nobody decide, and the page should have less to read |
| Zone labels everywhere | Only where the reader’s clock differs (0068) | On most trips the label would say nothing |
| Three departures to choose from, as in the phone concept | Windows on the slider (0070, 0076) | Three fixed times hide what lies between them |
| E04: show the forecast first | Yes, but without a check mark or a suggestion until alerts are in (0058) | An early “No rough weather” could be wrong seconds later |

## Final check

Every finding was tried again on the finished app, the way the review found it, with
stand-in weather at a fixed time.

| Review | What happens now |
| --- | --- |
| F01, E01 | The suggested time misses the warning, and after taking it the page says “No rough weather expected”. Otherwise the suggestion names the alert that stays |
| F02 | “Leaving now” takes the time of the tap, 45 minutes and 3 hours after the page opened |
| F03, N1 | “Weather checked 3 h ago” stays true, with “Update” beside it. Without a signal it says when the kept forecast is from |
| F04 | The other route leaves earlier for the same arrival, and says so if that is too late |
| F05, N3 | A missing number is left out, or named as not known on the road. 32°F is not made up. The headline, the slider and the week table still take missing gusts or visibility as calm |
| F06 | The trip stays on show, with the message and “Try again” beside the routes |
| F07, E06 | The chosen route and a trip that is still opening are there after a reload |
| F08 | The start is named by its nearest town, not “Your location” |
| F09 | Each time has its zone where two clocks meet, and the form says whose clock it takes |
| F10 | The link stands in one selected line with “Close”, and the bar keeps to 172 pixels |
| F11 | The keyboard stays inside the large map, and one link leads to the drive |
| F12 | At a browser text size of 32 pixels, nothing is wider than a screen of 320, 375 or 393 |
| F13 | The trip stays above the week table, with a way back to the first time |
| F14 | The eleventh saved trip asks which one to remove |
| F15 | The help says which link to take, and a wrong one is marked in its field |
| E02 | The road is no longer drawn twice with the same content. It is drawn again only when something new comes, such as late alerts or a state line. The trip is stored twice, the second time with the names of its places |
| E03 | The plan, the answers and the page are apart, and the plan has tests of its own |
| E04 | The forecast shows while the alerts are still being checked |
| E05 | A route of 3 points and one of 61 lead to the same rows |
| E07 | Publishing waits for the browser tests |
| N2 | In the week table, all 28 times beyond three days are named as less certain, with one line that says why |
| N4 | Dry stretches have a fold named “Rain or snow chance”, and the last point has no “Until” |
| N5 | On a computer of 1366 by 768, “Full screen” stands in a corner of the map and covers no part of the route |
| N6 | A saved trip that is opened again says what got worse, better or changed since the last look |

Measured on the same machine, the version of December 30 (`fab961e`) and this one:

| | Before | Now |
| --- | --- | --- |
| Lighthouse on phone and computer: speed, accessibility, good practice | 100 each | 100 each |
| First page drawn, slow phone | 1.4 s | 1.4 s |
| Trip shown, services answering at once | 0.7 s | 0.7 s |
| Trip shown, alerts taking 3 seconds | 3.6 s | 0.6 s |
| Questions asked for one trip | 10 | 10 |
| Scripts, packed | 55 kB | 72 kB |
| axe on the first page, a trip, the week table and the stops, phone and computer | no mistakes | no mistakes |

axe marked one fold as a small target on the phone. It is 44 pixels tall and was partly
under the tool bar at that moment, so it is no mistake. Lighthouse found that the first page
moved by 83 pixels while it started on a computer, which was new since December 30 and is mended.

## Not done, and why

| What | Why |
| --- | --- |
| A real iPhone with VoiceOver | Only Kaies has one. Safari’s engine is tested on every pull request, but not the voice |
| Trying it with people | Needs people: give a first-time user a link and a time to arrive, ask where the worst weather is, whether leaving later helps and when they would arrive, then let them try another route, add a break and undo it |
| Fewer stops for the keyboard in the week table | It has 56 buttons, one for each time. It opens only when asked for, and the page can be used without it |
| Missing gusts or visibility in the headline, the slider and the week table | Only the rows of the road say that they are not known, as task 0049 asked. Found while the README was checked |
| Live services in the tests | The tests use stand-in answers, so that they give the same result each time |
