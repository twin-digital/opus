---
---

Flow scripts: `finish-change.mjs` does the steps of a finisher. `after-merge.mjs` accepts a worktree head that is an ancestor of the pull request head. `agent-return.mjs` copies each file of at most 1 MB and prints the number left out. `check-change.mjs` refuses an unknown flag (issue #1076).
