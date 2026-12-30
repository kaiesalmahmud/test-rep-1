# Weathermile

Paste a Google Maps directions link and see the weather along the drive, at the
time you would reach each part of it: <https://weathermile.com/>

It is free, and has no accounts, ads or visitor tracking.

<img src="docs/weathermile.png" alt="A drive from Nashville to Asheville with made-up weather, on a phone: a green road sign with the trip, the whole drive in a small picture, a slider for the time to leave, a warning about heavy snow, and a road with the weather at each time and mile" width="320">

## How to use it

1. In Google Maps, get directions, then tap Share and Copy.
2. Open [weathermile.com](https://weathermile.com/) and press **Paste link and show
   weather**. You can also type the link.
3. Slide **When to leave** to see how the drive changes over the next 24 hours.

On a phone, you can add it to the Home Screen from the browser's menu.

## What it shows

**At the top:**

- the worst danger on the drive, and where it is
- a better time to leave in the next 24 hours, if there is one, by day where it can
- the gravest official alert. Tap it to go to its place on the road
- the whole drive in one small picture, on a phone. Tap it to go to that place

**On the road, in the order you meet them:**

- the forecast, about every half hour. Weather that goes on is told once, and
  unfolds to each forecast with the chance of rain and the wind
- warning signs for rough weather, poor sight, new snow and side wind
- official alerts, in the United States only
- sunrise, sunset, dark stretches, and stretches with a low sun straight ahead
- state lines, with the driving rules that change there, and time zone changes
- Waffle Houses close to the road, if you switch them on, with the detour to each
- up to six scenic stops, if you switch them on: well-known parks, and viewpoints
  with an open view, in the United States without Alaska and Hawaii. It says when
  you would reach one shortly before a clear sunrise or sunset

## What you can do

- **Compare times.** Other times opens a table with a departure every three hours
  over the next week. Or say when you need to arrive, and get the time to leave.
- **Pick another route** if Google Maps shows a different one. Links that avoid
  tolls or highways are followed where possible.
- **Start from where you are.** A link that starts from “Your location”, or a link to
  one place, can use your current position.
- **Plan stops.** Tap Stops to show places, tick the ones to stop at, and set how long
  you stay. Everything after a stop moves along. Then open the trip with its stops
  in Google Maps. Tap a Waffle House on the map to copy its address.
- **Save a trip** on your device. It opens with one tap, also without a signal, with
  its last forecast.
- **Share a trip** as a link. Anyone who has the link can see the places in it.
- **Change** the link, the start time or the units.

## What to keep in mind

- Forecasts can be wrong, or miss weather between the points shown. Check road
  conditions before you leave, and do not use the app while driving.
- Times leave out traffic, and the road can differ from the one Google picked.
- A link can hold at most 20 places.
- To show the weather, your browser sends parts of your trip to free public services.
  The [privacy page](https://weathermile.com/privacy.html) says which ones, and what
  they receive.

## Colors of the route on the map

The map has a key with the ones your trip needs.

| On the line | Meaning |
| --- | --- |
| Green | Fine |
| Brown, or orange in dark mode | Take care, such as rain, fog or strong gusts |
| Red | Hazardous, such as snow, ice or heavy rain |
| Yellow edge | The low sun is straight ahead |
| Dark blue edge | It is dark |

## How it is made

- **What it is and is not:** [docs/PROJECT.md](docs/PROJECT.md)
- **How Claude Code and Antigravity build it:** [docs/PIPELINE.md](docs/PIPELINE.md)

It is plain HTML, CSS and JavaScript in `site/`, with no build step and no keys. The
services and data it uses are listed in the first of these.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or later.

```
npx http-server site
```

Open the address it prints. Run the tests with `node --test`, or every check that
GitHub requires with `scripts/check.ps1` in PowerShell.

## Test it in Safari's engine

`safari/` holds tests that use the app in WebKit, the engine of Safari, at the size
of two iPhones. They use a made-up trip and need no service on the internet:

```
npm ci
npx playwright install webkit
npm run test:safari
```

GitHub also runs them on every push.

This is not Safari on a real iPhone. The tests cannot catch problems with what iOS
adds: the question before pasting, the share menu, the date picker, the keyboard and
its zoom, the Home Screen app, the notch, or a new version of iOS. They also cannot
tell that a real service has changed. Try those on an iPhone.

## Publishing

Every change merged to `main` is published to GitHub Pages once its checks pass.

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

The code is under the [MIT License](LICENSE). The data in `site/data/` keeps the
licenses of its sources, which [docs/PROJECT.md](docs/PROJECT.md) names.
