---
title: Help people find the app with a search
status: done
owner: claude
depends: 0073
---

## Why

A search engine had little to go on: the title and the main heading were only the name, and
nothing listed the pages. A link to the site in a message had no picture. Kaies asked for it
on 2026-12-31.

## Acceptance criteria

- [x] The title, the main heading and the description say what the app does, in words that
  people search for
- [x] Below the example drive, the first page says in a few lines how it works, and answers
  four common questions, which stay folded. A trip does not show them
- [x] A robots file lets search engines in, and a sitemap lists every page
- [x] A link to the site in a message or a post can show a picture, a title and a description
- [x] Passing on the link of an open trip still passes on the trip: no fixed address for
  the page (`canonical` or `og:url`) takes its place
- [x] The top of the first page looks as before

## How to check

`npm test`, and the browser test "explains itself below the example drive, but not on a trip".
Pictures on a phone and a computer.
