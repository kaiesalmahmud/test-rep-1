# Backlog

Each task is one file named `NNNN-short-name.md`. Copy this to add one:

```markdown
---
title: Let a visitor search recipes by ingredient
status: proposed
owner: claude
depends:
---

## Why

One or two sentences on what this gives the user.

## Acceptance criteria

- [ ] A statement someone can check by running the project or a test
```

| Field | Values |
| --- | --- |
| `status` | `proposed` is an idea, `ready` may be built, `done` is finished |
| `owner` | `claude` or `antigravity`: who builds it. The other tool reviews it. |
| `depends` | Task numbers that must be `done` first, such as `0001, 0003` |

Only the owner of the repository changes `proposed` to `ready`. The pipeline sets
`done` on the task's branch, so it reaches `main` when the pull request merges.
