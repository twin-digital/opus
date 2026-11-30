# Ledger of #897

The plan is reviewed (one opus review, one fix round, at `3a8e5f30`). Draft pull request: #999. Worktree: `.claude/worktrees/agent-ac7b65379c90c0922`.

## Rulings

- An old hash gives 404 after a restart, and a rewind can remove an entry that `play` holds. The design accepts both ("Limits of the result").
- The Godot relay carries one TCP connection. #899 extends it.
- `.changeset/897-plan.md` is an empty changeset for the plan. Task 8 replaces it.
- #911 is deferred. Do not shape the code around it.
- The plan had no delta for "The page address also carries the link" of `workbench/start`. The lead added it before Task 5 (the plan review of #900 found the gap). Task 5 tests its third scenario (`/bytesx`).

## Tasks

- Task 1: complete. Base `fb38b3c5`, head `ee73b0fb`. One review round, 0 Critical, 0 Important, 3 Minor (deferred, see triage.md). host-nodejs: 17 test files pass. Ruling: the old hash gives 200 after a new version (spec "A new version"); the 404 applies only after a restart.
- Task 2: complete. Base `e9cbf6e5`, head `b4b4ab62`. One review round, 0 Critical, 0 Important, 1 Minor (deferred). hub: 590 tests pass; dependents typecheck clean. `bytesUrl` is not exported from `index.ts` (internal).
- Task 3: complete. Base `5530b7fb`, head `931b0620`. One review round, 0 Critical, 0 Important, 2 Minor (deferred). Godot: 175 passed; renderer-godot vitest 74 pass.
- Task 4: complete. Base `8711afe4`, head `c2dab90c`. Two review rounds: 0 Critical, 4 Important (fixed), 4 Minor (2 fixed, 2 deferred); re-review 0 findings. construct-manager 604 tests pass, command 115 pass. Ruling: the first review file said `Findings: 9` for 8 IDs; the sublead corrected the count to 8. The SVG images were not viewed by any child (no viewer, no browser in the sandbox): the lead or the final reviewer looks at `containers-*.svg` for label overlap. The implementer first shortened the IPC label and edited the spec; the fixer restored the full label of design.md.
- Task 4, second fix (`ea1180e9` and the next commit): the opus audit of the triage found T4-I5 and T4-I6. Both are fixed. The spec sets the full label of the launcher in the component diagram, so the lead restored it and gave the row more room. The lead viewed the PNG files of both diagrams. Re-review: `.superpowers/t4-review-3.txt`, 0 Critical, 0 Important, 2 Minor (T4-M5, T4-M6).
- Final fix wave: T4-M5 (remove the middle `catch` in `serveBytes` of `launchers.ts`), T1-M2 (move `respond` out of the `try` in the bytes handler) and T4-M2 (the `/proc` tests: `launchers.bytes.test.ts`, `product-build/src/run/main.bytes.test.ts`).
- Subleads' tasks 1 to 4 end here. Next: Task 5.
