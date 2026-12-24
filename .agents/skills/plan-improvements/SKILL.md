---
name: plan-improvements
description: Study the project and propose the next backlog tasks. Use when asked what to improve or build next, or to refill the backlog.
---

# Plan improvements

1. Read `docs/PROJECT.md`, `backlog/README.md`, every task file, and the code.
2. Find what would help most now: missing must-haves first, then bugs, weak
   tests, security, and code that makes the next change hard.
3. Write at most three new task files in `backlog/`, numbered after the highest
   existing one, with `status: proposed`. Skip anything already listed.
4. Make each task small enough for one pull request, with criteria that can be
   checked. Name the files or behaviour that show the need for it.
5. Choose the `owner`: `antigravity` for interface work that has to be seen in a
   browser, `claude` for the rest.
6. Change nothing outside `backlog/`. If nothing is worth doing, say so and
   write no file.
