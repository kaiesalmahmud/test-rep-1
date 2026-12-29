---
title: Test the app in Safari's engine
status: ready
owner: claude
depends: 0031-own-address
---

## Why

The app is mostly used on an iPhone, where problems so far were found by hand.
Tests in WebKit, the engine of Safari, at the size of an iPhone find some first.

## Acceptance criteria

- [x] Tests in WebKit cover pasting, the times, the map, sharing, saving, and
      opening without a connection, on the narrowest and a current iPhone screen
- [x] They use a made-up trip and ask no service on the internet
- [x] The README says how to run them and what they cannot catch
- [ ] They run by themselves on GitHub for every pull request
