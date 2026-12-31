# Project

- **Goal:** paste a Google Maps directions link or select two towns, and see the weather along the
  drive, at the time you would reach each part of it.
- **Must have:** reads full and short Google Maps directions links, shows the route on a map
  with the forecast along it, lets you choose when you leave, works on a phone,
  and is online at GitHub Pages.
- **Not doing:** accounts, paid services, API keys, or a server beyond the one
  helper in `worker/`. Everything else runs in the browser.
- **Stack:** plain HTML, CSS and JavaScript modules in `site/`, with no build step.
  Leaflet draws the map. Tests use Node's own test runner (`node --test`),
  and Playwright for those in Safari's engine (`safari/`).
- **Quality bar:** correct times and places first, then clear messages when
  something cannot be done, then speed.

Saved trips stay in the browser (`site/js/saved.js`). `site/sw.js` keeps the app's
own files for use without a connection, and lists every script, which a test checks.
It must never keep map pictures, which OpenStreetMap does not allow.

A new page also belongs in `site/sitemap.xml`, which a test checks. The page names no
`canonical` address or `og:url`, since some apps would share that instead of the trip.
`site/icons/preview.png` is the picture that messages show for a link to the site.

## Services

All are free, need no key, and answer calls from a web page.

| Service | Used for | Limits to respect |
| --- | --- | --- |
| [Open-Meteo](https://open-meteo.com/en/terms) | Forecast | Non-commercial, under 10,000 calls a day |
| [US National Weather Service](https://www.weather.gov/documentation/services-web-api) | Official alerts, in the United States | Reasonable use, one question per forecast point and one for storms |
| [Valhalla at FOSSGIS](https://valhalla.openstreetmap.de/) | Driving routes, avoiding tolls or highways, and detours to a stop | Fair use, one call a second, trips up to 1,500 km |
| [OSRM demo server](https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy) | Driving route when Valhalla cannot | Light use, credit shown |
| [Photon](https://photon.komoot.io/) | Finding places without coordinates | [Very occasional searches](https://github.com/komoot/photon#demo-server) |
| [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) | Map picture | Credit shown |

Waffle House locations are a file in `site/data/`, collected by
[All the Places](https://www.alltheplaces.xyz/) under CC0. Refresh it now and then
with `node tools/update-waffle-houses.mjs`.

Scenic stops are `site/data/scenic.json`, made by `tools/update-scenic.py`, which
lists its sources. The places come from OpenStreetMap, so the page must credit it,
and the list is under the same license, the ODbL. How well known a place is, is the
number of languages in which Wikipedia has a page about it. The list knows nothing
about closures, fees or trees in the view, so the page says to check. Refresh it about
once a year.

Towns of about 1,000 people or more are files in `site/data/towns/`, one for each
square of 10 degrees, from [GeoNames](https://www.geonames.org/export/) under CC BY 4.0.
The page must credit it. `tools/update-towns.mjs` says how to refresh them.

`site/data/us-towns.json` has the US ones among them by state, for the two fields on the
first page. The same tool makes it. The browser loads the whole list once somebody uses a
field, and searches it there, so nothing that is typed is sent anywhere. Two chosen towns
become a Google Maps link with their positions (`site/js/town-search.js`), so the rest of
the app knows only links, and Photon is not asked. Addresses, businesses and places in
other countries need a pasted link.

State outlines are `site/data/states.json`, from the US Census Bureau by way of
us-atlas. `tools/update-states.mjs` says how to make the file. The driving rules
are in `site/js/states.js` with their sources. Check them again every few months,
since laws change, and update the month there and on the page.

Google does not let a web page follow a short `maps.app.goo.gl` link. The
Cloudflare Worker in `worker/` does that one step and keeps nothing. The free plan
allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits).
