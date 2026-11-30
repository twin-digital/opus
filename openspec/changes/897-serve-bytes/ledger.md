# Ledger of #897

The plan is reviewed (one opus review, one fix round, at `3a8e5f30`). Draft pull request: #999. Worktree: `.claude/worktrees/agent-ac7b65379c90c0922`.

## Rulings

- An old hash gives 404 after a restart, and a rewind can remove an entry that `play` holds. The design accepts both ("Limits of the result").
- The Godot relay carries one TCP connection. #899 extends it.
- `.changeset/897-plan.md` is an empty changeset for the plan. Task 8 replaces it.
- #911 is deferred. Do not shape the code around it.

## Tasks

- Task 1: complete. Base `fb38b3c5`, head `ee73b0fb`. One review round, 0 Critical, 0 Important, 3 Minor (deferred, see triage.md). host-nodejs: 17 test files pass. Ruling: the old hash gives 200 after a new version (spec "A new version"); the 404 applies only after a restart.
- Task 2: complete. Base `e9cbf6e5`, head `b4b4ab62`. One review round, 0 Critical, 0 Important, 1 Minor (deferred). hub: 590 tests pass; dependents typecheck clean. `bytesUrl` is not exported from `index.ts` (internal).
- Task 3: complete. Base `5530b7fb`, head `931b0620`. One review round, 0 Critical, 0 Important, 2 Minor (deferred). Godot: 175 passed; renderer-godot vitest 74 pass.
