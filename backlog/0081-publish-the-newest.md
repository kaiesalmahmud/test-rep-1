---
title: Publish the newest merge
status: done
owner: claude
depends: 0062
---

## Why

After several merges in a row, publishing runs waited for each other in no fixed order, and
GitHub cancelled the newest one. The site stayed one version behind. The file for this is
protected, and Kaies has allowed the change.

## Acceptance criteria

- [x] A newer merge to `main` stops the run of an older one, so an older version is never published after it
- [x] Pushes to other branches still run every check
- [x] The README says what happens to the older runs

## How to check

Push twice within a minute to a trial branch that is treated like `main`.
