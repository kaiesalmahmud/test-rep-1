---
title: Split the Safari tests over two machines
status: done
owner: claude
depends: 0062
---

## Why

A run of the Safari tests on GitHub takes 8 to 10 minutes, and grows with each new test. It
is most of the wait before a merge and before publishing. The file for this is protected,
and Kaies has allowed the change.

## Acceptance criteria

- [x] Every test still runs, on both iPhone sizes, and each one only once
- [x] Publishing waits for both machines, and stops if one of them fails
- [x] A test that passes only on its second try still fails the job of a branch
- [x] The wait is about half as long

## How to check

Add up the numbers of tests that both `safari` jobs report, and compare their time with that
of an earlier run.
