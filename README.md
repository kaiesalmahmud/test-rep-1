# Weathermile

Paste a Google Maps directions link and see the weather along the drive, at the
time you would reach each part of it: <https://weathermile.com/>

<img src="docs/weathermile.png" alt="A made-up trip on a phone: a green road sign with the trip, a warning about freezing rain, and a road with the weather at each time and mile" width="320">

## What it shows

The drive is a road from start to finish, under the sky you would have there.
Along it, in the order you meet them:

- the forecast, taken about every half hour. Weather that goes on is told once, and
  the row unfolds to each forecast. A warning sign shows where the weather is rough,
  you cannot see far, new snow may lie, or wind hits the side. The chance of rain and the
  wind unfold with the row
- official alerts, in the United States only
- sunrise, sunset, dark stretches, and stretches with a low sun straight ahead
- state lines, with the driving rules that change there, and time zone changes
- Waffle Houses close to the road, if you switch them on, with the detour to each
- up to six scenic stops, if you switch them on: well-known parks, and viewpoints
  with an open view, in the United States without Alaska and Hawaii. It says when
  you would reach one shortly before a clear sunrise or sunset

The page has the sky of the place and time you leave, bright by day and dark by night.

Above the road it says what the worst danger is, and offers a better time to
leave in the next 24 hours if there is one, by day where it can. The gravest official
alert stands there too, and a tap goes to its place on the road. Slide **When to leave**
to see the drive change for each half hour of the next day. **Other times** opens a
table that compares leaving every three hours over the next week. On a phone, a small picture shows the
whole drive at once. Tap it to go to that place on the road.

## What you can do

- Paste a full or a short link with one button, on a phone or a computer. Until
  then the page shows a road into the sunrise, which goes on as an example drive. The time
  to leave and a field for the link unfold on a tap. A link that starts from “Your location”
  can use your current position, and so can a link to one place.
- Pick another route if Google Maps shows a different one. Links that avoid tolls
  or highways are followed where possible.
- Tap **Stops** to choose which kinds of places the road shows.
- Tick Waffle Houses and scenic stops to stop at, and open the trip with them in
  Google Maps. Tap a Waffle House on the map to copy its address.
- Say when you need to arrive, and get the time to leave.
- Set how long you stay at each stop. Everything after it moves along.
- Share the trip as a link. Anyone who has the link can see the places in it.
- Save a trip on your device. It opens with one tap, also without a signal, with its
  last forecast. On a phone, add the app to the Home Screen from the browser's menu.
- Press Change for another link, start time or units.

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

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or later.

```
npx http-server site
```

Open the address it prints. Run the tests with `node --test`.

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
