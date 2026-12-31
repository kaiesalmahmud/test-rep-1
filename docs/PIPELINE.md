# How Claude Code and Antigravity build this together

Both tools read the same rules (`AGENTS.md`), take work from the same `backlog/`,
and must pass the same checks (`scripts/check.ps1`). One builds a task and the
other reviews it. You decide what gets built and what gets merged.

## Who does what

| Work | Tool | Reason |
| --- | --- | --- |
| Planning, logic, data, tests, refactoring | Claude Code | Can run unattended from a script and on GitHub |
| Interface work and checking it in a browser | Antigravity | Its app has a built-in browser the agent can operate |
| Review | The tool that did not build it | A different model is less likely to share a blind spot |

Set the builder with `owner` in each task file. The split is a starting point, so
change it if one tool turns out better at something in this project.

## The loop

1. Write a task in `backlog/`, or have Claude propose some with `improve`.
2. Change `status` from `proposed` to `ready` on the ones you want.
3. Run `next`. It makes a branch, has the owner build the task, runs the checks,
   has the other tool review it, sends problems back for at most two fix rounds,
   and pushes the branch.
4. Open the pull request from the link it prints. For interface work, type
   `/verify-ui` in Antigravity first.
5. Merge it if you are happy, then run `next` again. When the backlog runs dry,
   run `improve`.

Run it from the repository folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/pipeline.ps1 status
```

Replace `status` with `next`, `finish` or `improve`. Use `next -Task 0003` to pick
a task, and `-NoPush` to keep everything on this computer.

## What runs by itself

| Step | Automatic? |
| --- | --- |
| Claude builds, fixes and reviews | Yes |
| Checks, locally and on GitHub | Yes |
| Antigravity builds, fixes and reviews | Only with its command-line tool, `agy` |
| Antigravity checks the interface in its app | No, you type `/verify-ui` |
| Choosing tasks, opening and merging pull requests | No, these are yours |

Without `agy`, `next` stops on an Antigravity task and tells you what to type in
the app. Run `finish` afterwards and the rest continues by itself. Claude's tasks
are then reviewed by a second, separate Claude run instead of by Antigravity.

## Setup

**Antigravity command line.** The desktop app does not include it. Install it,
then run `agy` once in this folder to sign in and trust the folder:

```powershell
irm https://antigravity.google/cli/install.ps1 | iex
```

**Claude on GitHub (optional).** This reviews pull requests even when this
computer is off, including those opened from Antigravity.

1. Install the [Claude GitHub App](https://github.com/apps/claude) on this repository.
2. Run `claude setup-token` and save the result as the repository secret
   `CLAUDE_CODE_OAUTH_TOKEN`.
3. Add the repository variable `CLAUDE_ENABLED` with the value `true`.

**Protect `main` (recommended).** In the repository's rules on GitHub, require a
pull request and the `check`, `safari (1)` and `safari (2)` jobs before merging.

## Safeguards

- The pipeline never merges and never pushes to `main`.
- It stops if an agent changes the paths under `protectedPaths` in
  `pipeline.json`, because those hold the rules the work is judged by.
- It stops, without pushing, when checks still fail after the fix rounds or a
  review gives no clear verdict.
- `next` refuses to run until `pipeline.json` lists the project's own checks:

```json
"checks": [{ "name": "tests", "command": "npm test" }]
```

Both tools use your subscriptions' limits. If one runs out, the pipeline stops
and leaves the branch as it is.

## References

- Antigravity: [rules](https://antigravity.google/docs/rules),
  [skills](https://antigravity.google/docs/skills),
  [headless mode](https://antigravity.google/docs/cli/headless),
  [browser](https://antigravity.google/docs/browser)
- Claude Code: [GitHub Actions](https://code.claude.com/docs/en/github-actions)
