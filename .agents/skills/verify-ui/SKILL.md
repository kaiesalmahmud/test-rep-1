---
name: verify-ui
description: Check a user-facing change in a real browser and report with screenshots. Use when asked to verify, test or look at the interface of a task or branch.
---

# Verify the interface

1. Read the task file in `backlog/` that matches the current branch.
2. Start the project the way `README.md` describes and open it in the browser.
3. Walk through every acceptance criterion a user can see. Also try an empty
   state, a wrong input, a narrow phone-sized window, and the keyboard alone.
4. Watch for console errors and failed network requests.
5. Do not edit files. Report each criterion as passed or failed with a
   screenshot, and give the steps that reproduce each failure.
