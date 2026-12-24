# Instructions for every coding agent

Claude Code and Google Antigravity both work in this repository. Antigravity
reads this file directly and Claude Code reads it through `CLAUDE.md`, so shared
rules belong here and nowhere else.

What we are building is in `docs/PROJECT.md`. How work moves between the tools
is in `docs/PIPELINE.md`. Read the first before you change any code.

## How to work

- Do one backlog task at a time, on the branch `task/<task file name>`.
- Build only what the task's acceptance criteria ask for. If you notice other
  work, mention it in your summary instead of doing it.
- Write or update a test for every behaviour you add or fix. For a bug, write
  the failing test first.
- Never delete, skip or weaken a test or a check to make it pass.
- Prefer the simplest design that meets the criteria, and follow the patterns
  already in the code. Say why in your summary before adding a dependency.
- If the task is unclear or its criteria conflict, stop and say what is unclear.

## Limits

- This repository is public. Never write secrets, tokens, or personal or
  research data into it. Read configuration from environment variables.
- Do not change the paths listed under `protectedPaths` in `pipeline.json`
  while doing a backlog task. They hold the rules and checks that judge your
  work, so only the owner changes them.
- Do not push to `main`, merge pull requests, or rewrite pushed history.

## Checks

`scripts/check.ps1` runs every check, both locally and on GitHub. Work is
finished only when it passes.
