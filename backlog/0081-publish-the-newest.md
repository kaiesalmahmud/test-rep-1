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

As long as nobody runs an old `deploy` job again by hand:

- [x] Only the newest merge is published, whatever the order in which the runs end
- [x] The newest run is not cancelled because another one waits, and two never publish at once
- [x] Pushes to other branches still run every check
- [x] The README says what happens after several merges in a row

## How to check

Push twice in a row to a trial branch that is treated like `main`, and look at the `newest` and `deploy` jobs of both.
