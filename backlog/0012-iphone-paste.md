---
title: Make the Paste button work on an iPhone
status: ready
owner: claude
depends:
---

## Why

On an iPhone the Paste button did nothing. Safari's `readText()` leaves out
anything that was copied as a link rather than as text, and the page said
nothing when it got an empty answer.

## Acceptance criteria

- [ ] A link copied as a link is pasted, and so is one copied as text
- [ ] The clipboard is asked for once, because an iPhone asks permission each time
- [ ] When nothing can be pasted, the page says how to paste by hand
- [ ] Browsers that only offer `readText()` still work
- [ ] Tests cover each kind of clipboard
