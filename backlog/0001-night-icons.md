---
title: Show a moon for clear weather at night
status: proposed
owner: claude
depends:
---

## Why

Clear points show a sun even when you pass them after dark.

## Acceptance criteria

- [ ] Clear, mostly clear and partly cloudy points use a night icon when Open-Meteo reports `is_day` as 0
- [ ] Daytime icons and all condition labels stay the same
- [ ] A test covers day and night
