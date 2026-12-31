---
title: Say which clock and which day
status: done
owner: claude
depends:
---

## Why

A reader in New York who enters noon for a drive in Kansas gets 11 AM, without a word about the two clocks. A weekday alone can mean this week or next.

Priority: Medium. Covers F09 of the [review roadmap](../docs/ROADMAP.md).

## Acceptance criteria

- [x] The field names its clock when the trip starts in another time zone
- [x] The sign names the zone when it differs from the reader’s, and leaves it out otherwise
- [x] Beyond six days, times have a date

## How to check

Browser tests with a reader in New York, a trip in Kansas and one across two zones.
