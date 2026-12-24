---
name: build-task
description: Build one backlog task on its task branch. Use when asked to build, implement or continue a task from the backlog folder.
---

# Build a task

1. Read `AGENTS.md`, `docs/PROJECT.md` and the task file in `backlog/`. If no
   task was named, use the one that matches the current branch name.
2. Confirm that the current branch is `task/<task file name>`. If it is not,
   stop and say so.
3. Read the code the task touches, and its tests, before you edit.
4. Write the tests for the acceptance criteria, then the code that passes them.
5. If you can run commands, run `scripts/check.ps1` and fix what fails. If you
   cannot, say so. The pipeline runs it after you.
6. Leave the changes uncommitted, and leave the task's `status` alone. The
   pipeline handles both.
7. Finish with a short summary: what changed, how each criterion is met, and
   anything you left out or were unsure about.
