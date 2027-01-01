# Weathermile

Paste a Google Maps directions link or select two towns, and see the weather along the
drive, at the time you would reach each part of it: <https://weathermile.com/>

It is free, and has no accounts, ads or visitor tracking.

<p>
  <img src="docs/screenshots/first-page.webp" width="32%" alt="The first page on a phone: a field for a Google Maps link, a tab to select towns, the time to leave, three sample trips as road signs, and a road into a sunrise">
  <img src="docs/screenshots/trip.webp" width="32%" alt="A drive from Denver to Moab: a green road sign with the trip, a red card about heavy snow that points at its place in a small picture of the whole drive, a slider for the time to leave, a winter weather advisory, and a better time to leave">
  <img src="docs/screenshots/road.webp" width="32%" alt="The same drive as a road, with the weather at each time and mile: partly cloudy in Denver, then heavy snow and an official alert in the mountains">
</p>

<sub>The drive from Denver to Moab is a real route. The weather in the pictures is made up.</sub>

## How to use it

1. Get directions in Google Maps, tap Share and Copy, then open
   [weathermile.com](https://weathermile.com/) and paste the link. Without a link, use
   **Select towns** and pick the US towns where you start and end.
2. Choose when you leave, or keep **Leaving now**, and press **Show weather**.
3. Slide **When to leave** to see how the drive changes over the next 24 hours.

On a phone, you can add it to the Home Screen from the browser's menu.

## What it shows

<img src="docs/screenshots/computer.webp" alt="The same drive on a computer: the trip and its warnings on the left, the road with the weather in the middle, and a map with the route in red where it snows on the right">

**At the top:**

- the worst weather or official alert on the drive, and when and where you meet it. Tap
  it to go there
- the whole drive in one small picture, on a phone, with the answer pointing at its
  place in it. Tap any part to go there
- a slider with how rough the drive is for each time to leave in the next 24 hours, or on
  the day that you chose
- the gravest official alert. Tap it to go to its place on the road
- up to two good times to leave, as windows such as “between Mon 1:00 PM and 2:30 PM”,
  with the best time in each and what it costs, such as more driving in the dark. They
  take official alerts into account, and name one that you would still meet
- how old the forecast is, with a button to check the weather again
- the route on a map, with the weather along it. On a computer it stays beside the
  road. On a phone, tap it or **Map** for the large one
- the other routes of the trip right at the map, and in grey on it
- the tools in a bar of their own, always at the bottom of a phone's screen

**On the road, in the order you meet them:**

- the forecast, about every half hour, or further apart on drives over 11 hours.
  Weather that goes on is told once, and unfolds to each forecast. A notable chance
  of rain or wind unfolds too
- warning signs for rough weather, poor sight, new snow, strong gusts and side wind
- official alerts, in the United States only
- sunrise, sunset, dark stretches, and stretches with a low sun straight ahead
- time zone changes, and state lines in the United States, with the driving rules
  that change there
- Waffle Houses close to the road, if you switch them on, with the detour to each
- up to six scenic stops, if you switch them on: well-known parks, and viewpoints
  with an open view, in the United States without Alaska and Hawaii. It says when
  you would reach one shortly before a clear sunrise or sunset

## What you can do

<img src="docs/screenshots/compare-times.webp" align="right" width="280" alt="Times to leave over the next week on a phone: a box for every three hours, marked no rough weather, take care or hazardous, with dashed boxes more than three days ahead, and a field to arrive by a certain time">

- **Compare times or set arrival.** See a table with a departure every three hours
  over the next week, or say when you need to arrive and get the time to leave. Your trip
  stays in sight above the table, and one tap brings the first time back. Times more
  than three days ahead are too early for official alerts, and are marked as less certain.
  An alert that you would meet at every one of those times is told once above the table,
  which then compares the weather. A hazardous one stays in the table as well.
- **Compare routes** if Google Maps shows a different one. Tap one by the map to see its
  road, time and weather. The routes that you looked at keep their worst weather there. An
  arrival that you set stays when you change the route. Links that avoid tolls or highways are followed where possible.
- **Start from where you are.** A link that starts from “Your location”, or a link to
  one place, can use your current position.
- **Plan stops.** Tap **Stops** to show places, tick the ones to stop at, and set how long
  you stay. Everything after a stop moves along. Beside the stop, the page says how much
  longer the trip takes, when you arrive and any new warning, with **Undo**. Then open the trip with
  its stops in Google Maps. Tap a Waffle House on the map to copy its address.
- **Save a trip** on your device. It opens with one tap, also without a signal, with its
  last forecast, and says if the weather or the alerts for it got better or worse. It keeps
  ten trips, and asks before a new one replaces the oldest.
- **Share a trip** as a link. Anyone who has the link can see the places and
  times in it, and your position if you started from it.
- **Edit the trip**: the link, the start time or the units.
- **Start over** with New trip. The first page keeps a way back to the trip you left.
- **Try a sample trip** from the first page, with the weather of the moment.

<br clear="all">

## What to keep in mind

- Forecasts can be wrong, or miss weather between the points shown. Check road
  conditions before you leave, and do not use the app while driving.
- Times leave out traffic, and the road can differ from the one Google picked.
- Times are local to each place. The page names the time zone where it differs from yours
  or changes on the way.
- A number that the forecast does not have is left out. Where the weather looks fine
  without the wind gusts or the visibility, the page says that they are not known, with a
  grey question mark in place of the green sign.
- While official alerts are still being checked, or cannot be, the page says so.
- The forecast reaches about two weeks ahead.
- Every trip is treated as a drive, also when the link is for walking or transit.
- A link can hold at most 20 places.
- To show the weather, your browser sends parts of your trip to free public services,
  and a short link to a small helper that this project runs.
  The [privacy page](https://weathermile.com/privacy.html) says which ones, and what
  they receive.

## Colors of the route on the map

The map has a key with the ones your trip needs. Official alerts color the line too.

| On the line | Meaning |
| --- | --- |
| Green | Fine |
| Grey | Nothing rough in the forecast, but wind gusts or visibility are not known |
| Brown, or orange in dark mode | Take care, such as rain, fog or strong gusts |
| Red | Hazardous, such as snow, ice or heavy rain |
| Yellow edge | The low sun is straight ahead |
| Dark blue edge | It is dark |
| Thin grey line | Another route |

## How it is made

- **What it is and is not:** [docs/PROJECT.md](docs/PROJECT.md)
- **How Claude Code and Antigravity build it:** [docs/PIPELINE.md](docs/PIPELINE.md)

It is plain HTML, CSS and JavaScript in `site/`, with no build step and no API keys. The
services and data it uses are listed in the first of these.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or later.

```
npx http-server site
```

Open the address it prints. Paste a full Google Maps link there, because the helper
for short links answers only the published site.

Run the tests with `node --test`. `scripts/check.ps1` runs them in PowerShell and also
checks the task files in `backlog/`.

## Test it in Safari's engine

`safari/` holds tests that use the app in WebKit, the engine of Safari, at the size
of two iPhones. They use a made-up trip and need no service on the internet:

```
npm ci
npx playwright install webkit
npm run test:safari
```

GitHub also runs them on every push, split over two machines to save time: the jobs
`safari (1)` and `safari (2)`. A test that passes only on its second try is listed as
flaky, and fails its job of a branch. Look at it before you merge.

This is not Safari on a real iPhone. The tests cannot catch problems with what iOS
adds: the question before pasting, the share menu, the date picker, the keyboard and
its zoom, the Home Screen app, the notch, or a new version of iOS. They also cannot
tell that a real service has changed. Try those on an iPhone.

## Publishing

Every change merged to `main` is published to GitHub Pages once the `check`
job and both `safari` jobs pass. If one of them fails, the site stays as it was. After several
merges in a row, only the newest is published, with all of them in it.

To go back to an older version, revert the merge. Do not run a failed or old `deploy` job
again after a newer merge: it can publish its older version.

## Publish the short link helper

`worker/` runs on Cloudflare, and merging does not update it. After changing it,
run this and sign in to Cloudflare when asked:

```
npx wrangler@4 deploy --config worker/wrangler.toml
```

It prints the helper's address, which belongs in `HELPER` in
`site/js/short-link.js`. If the site moves to another host, add it to
`ALLOWED_ORIGINS` in `worker/wrangler.toml` and publish the helper first.

## License

The source is public so you can read it and learn how it works. Please ask before
reusing it. [All rights are reserved](LICENSE).

The font in `site/fonts/` keeps [its own license](site/fonts/LICENSE.txt). The data in
`site/data/` keeps the licenses of its sources, named in
[docs/PROJECT.md](docs/PROJECT.md) and in the scripts in `tools/` that make it.
