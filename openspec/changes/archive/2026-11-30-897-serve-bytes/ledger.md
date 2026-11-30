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
- Task 5: complete. Base `e9f72731`, head `415d1bfc`. Two review rounds: 0 Critical, 1 Important (fixed), 5 Minor (5 fixed), re-review 1 Minor (T5-M6, deferred). Reviews: `.superpowers/t5-review.txt`, `t5-review-2.txt`. workbench-app: 18 vitest tests of the two new files pass, Playwright `bytes` project 5 pass, docs-check 40 pass. Ruling: the review file said `Findings: 5` for 6 IDs; the sublead corrected it to 6. The Vite row of the component diagram has 4 lines (new `descriptionLines` option in render.mjs). Both component diagrams were viewed in both themes by the implementer, fixer, and reviewer; the tall container diagram was not changed in a way that needed a view beyond the reviewer's clips.
- Task 6: complete. Base `9a6320ca`, head `da5bd60c`. Two review rounds: 0 Critical, 1 Important (fixed), 3 Minor (1 fixed, 1 deferred, 1 rejected); re-review 0 findings (`.superpowers/t6-review.txt`, `t6-review-2.txt`). host-nodejs 528 tests pass, browser-server 18, three-renderers 78, pixi-page 76. Ruling: the implementer also changed `vite.config.d/50-page.js` of `three-renderers` and `pixi-page` (the proxy key `^/(?:link$|bytes/)`): the old key sent `/link` to port 4750 and failed 13 tests. Container diagrams viewed in both themes.
- Task 7: complete. Base `ead8644b`, head `67225c14`. Two review rounds: 0 Critical, 2 Important (fixed), 3 Minor (fixed); re-review 1 Minor (T7-M6, design.md text, fixed in Task 8.5). Reviews: `.superpowers/t7-review.txt`, `t7-review-2.txt`. product-build: 303 tests pass (29 files), docs-check 40. Ruling (wrong, corrected in "Final fix wave"): the hash check in `writeByteFiles` was removed as redundant; it also removed the source "the asset file of `read.files`". Container diagram viewed in both themes.
- Task 8: complete. Base `6a52a2f7`, head `7f9d491f`. Two review rounds: 0 Critical, 0 Important, 3 Minor (2 fixed, 1 deferred); re-review 0 findings (`.superpowers/t8-review.txt`, `t8-review-2.txt`). Two implementers (8.1 and 8.2, then 8.3 to 8.5). command guide tests 2 pass (about 1 s), `project.guide.test.ts` 6 pass (about 8.5 s, needs Node 26 with `NODE_OPTIONS=--no-warnings=ExperimentalWarning`). Changesets `897-01` to `897-12` replace `897-plan.md`. Hand run of the guide: steps 1 to 8 and 13 match; steps 9 to 12 and 13a use the automated tests as evidence (no browser by hand). Ruling: step 8 of the guide is right for the full sequence; the 8.1 test file does not run step 6 and says so (T8-M3). D14 and the guide in design.md were corrected to the code.
- Subleads' tasks 5 to 8 end here. Next: the break-tests and the final review by the lead, then the final fix wave.

## Final fix wave

- F-I1: fixed in `a3f5af5b`. `writeByteFiles` reads the asset files of `readModelBytes(...).files` again, then the hidden store. `createModelBytesReader` has the option `files`, and the sample construct gives it. Tests with `hidden: []` (lost map, renamed file) fail before and pass after, in `product-build` and `three-renderers`.
- T7-M1: fixed in `a3f5af5b`. The ruling "redundant" of Task 7 was wrong: the removed loop was the source of the asset files that the map does not name.
- T7-M6: fixed in `a3f5af5b`. D12, D13, and D14 of design.md describe the source `files`.
- T7-M2: kept. The `BuildError` line of an unreadable hash covers the new source.
- B3 of the audit (sample construct with a lost map): fixed in `a3f5af5b` with F-I1.
- F-M1: fixed in `a3f5af5b` (README of `product-build`, and README of `host-nodejs`).
- F-I2: fixed in `a75722fc`. The label "Passes the link and bytes [WebSocket, HTTP]" moves to x 665. The label of the workbench process to the product construct process moves to x 110. The text of each label is the same. Both themes viewed. `render.mjs --check` passes.
- F-I3 and T5-M1: fixed in `144086db`. A test of an `<img>` with a styled SVG at each route. It fails with a wrong Content-Type. The `style-src` of the CSP does not change an `<img>`, so the page test covers the CSP.
- Margin rule (audit item 3, B1): fixed in `752f5260`. Limits: wait 5 s, fetch 3 s, start 6 s, stop 5 s. The tests are in three files, and each file stays below 150 s with its hooks. Each wait has its own limit, also `await again` of 9c.
- F-M6 and T5-M2: fixed in `752f5260`. `nextWrite` resolves for a write that names `assets/ring.png`.
- F-M7: fixed in `752f5260`. A failed or late stop fails the hook.
- T8-M2 residue: fixed in `752f5260`. The test checks the pid of each play process.
- B2 of the audit (limits of `submit` in `cli.serve-bytes-play`): fixed in `752f5260`. `WAIT_MS` of the command guide tests is 5 s.
- T1-M2: fixed in `d7e10631`.
- T4-M2: fixed in `d7e10631`. The three tests read the arguments with `ps`.
- T4-M5: fixed in `d7e10631`.
- F-M2, F-M3, F-M4, F-M5, F-M8, and B4 of the audit: fixed in `1c67f15a`.
- T5-M6, T6-M2, T6-M3, T8-M3: dropped. Follow-up not needed (reasons in triage.md).
- F-O1 to F-O3: not in this wave.
- IDs T7-M4 and T7-M5 do not exist in any file; the review of Task 7 has 5 findings and T7-M6 is the sixth.

## Final re-review

- Result: 0 Critical, 0 Important, 3 Minor. R-M1 (`ps` without `-ww`) and R-M2 (stale comment) are fixed in the last commit. R-M3 is dropped.
- UI checks at `e4781e4c` passed: three-renderers 4 of 4 on 3 runs alone, workbench-archive 25 on Node 26, workbench-app 241. The re-reviewer repeated them after the wave.
