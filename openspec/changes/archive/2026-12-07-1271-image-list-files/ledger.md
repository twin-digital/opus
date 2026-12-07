# Ledger of #1271 (apply 1)

Branch `1271-image-list-files`. Start head 0303f1bc. Merge of `origin/main` 1dc95f4d: 3c3a1287 (no conflict; it changes only two guide tests of `workbench-app` and a changeset; no fact of the plan becomes false).

## Pre-flight scan

| Pair or task | Shared file or interface                                                            | Result                                                        |
| ------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| T1 to T2     | `readByteFile` through `host-nodejs/model-files` (the `./*` export)                 | agrees                                                        |
| T1 to T3     | the byte files that the workbench writes; the old message text                      | agrees; `command/README.md` holds the old text, T3 changes it |
| T1           | 1.3 holds `holdWrite(['state.json'])`; `holdWrite` and `onAssetWrite` exist on main | agrees                                                        |
| T2           | `asset-product.ts` only when needed                                                 | agrees                                                        |
| T3           | step 6 of `start.image-list.guide.test.ts` against D5 (one line for each session)   | agrees                                                        |

Ruling: Task 1 runs as two sequential implementers (1a: 1.1 to 1.3, code; 1b: 1.4, docs, diagrams, samples) with one review — the task is large for one child context — cost if wrong: one extra child start.

## Tasks

- Task 1a: 27cb3f27 (steps 1.1 to 1.3). `putImage` keeps the CRLF bytes of an SVG (`checkSvg` returns `Buffer.from(svg, 'utf8')`).
- Ruling: 2 of the 17 expected `AssetWrite` objects (an entity `bytes` value, an asset `image-list` value) hold `bytesWritten: ['bytes/<hash>.png']`, not `[]` — the spec "Each value with no asset file has a byte file" requires the write — cost if wrong: two test lines.
- Task 1b: started (step 1.4).

# Apply 2

- Merge of `origin/main` (a0d975d2): 0d47ab82, no conflict. Two #1296 tests got `bytesWritten`, `bytesRemoved`, and `byteFiles` (type and expectation only; no requirement changes).
- Task 1b: e8fc9925 complete. `render.mjs --check` pass; build, typecheck, lint, test of host-nodejs, three-renderers, pixi-page, docs-check pass (Node.js 26; Node.js 24 not run: not installed).
- The triage lines T1-I1, T1-I2, T1-M1 of apply 1 have no commit that fixes them and no review file. The Task 1 review checks them.
- Ruling (merge resolution): the delta of "A write loses no save of a person" takes the text and the scenarios of main (#1296), and its scenario "The asset files" becomes "A byte file". The earlier block removed the protection of the asset files. Cost if wrong: one spec block.
- Task 1: done. Review 11 findings, fix 51097306, re-review 0 findings. host-nodejs: 1351 tests, typecheck, lint pass (Node.js 26).
- Deviation: the changeset of Task 1 is two files (one change for each file).
- STOP (plan fault, for the lead): step 4 of the test guide and the scenario "A clone keeps the bytes of an SVG" use `core.autocrlf=true` on add and on clone. For an all-CRLF SVG the clone has the same bytes also with no `bytes/.gitattributes`, so the step cannot fail for that rule. The host-nodejs test also checks the blob that git stores.
- Next: Task 2, then Task 3 (after the ruling on the stop).
- After Task 1: `test:ui` of `@thrashplay/wishem` pass (93 pass, 2 skipped). Head of Task 1 code: 51097306.

# Apply 3

- Ruling: R1 (lead). The clone of the SVG test uses `core.autocrlf=false`; the add keeps `true`. Spec, design, and 3.1 are changed. The host-nodejs test gets a Task 1 fixer.
- Ruling: R2 (lead). "A write loses no save of a person" names the byte files: no check, no copy in `.wishem/replaced/`.
- Ruling: R3 (lead). Task 2 corrects the README failure list and `nodejs/wishem/CLAUDE.md`. The lead has the follow-up issue of the asset file removal test.
- Task 1, R1 step 5: 50551cc6, re-review 0 findings. The `it` fails with no `bytes/.gitattributes`.
- Task 2: done. 8f63a907, fix 90e7d958. Review 3 Minor, re-review 0. product-build build, typecheck, lint, test pass (Node.js 26; 24 not run). The test of step 7 calls `buildProduct`, not `wishem build`. R3 a and b are in 8f63a907.
- For the lead (older than this change): the requirement "A product build holds the entries of its hashes" wants `bytes.json` also when no hash has bytes, and the code writes none; `src/build/readme.txt` `bytes/` line; the doc comment of `CheckedBytes.entries`; line 10 of the product-build README leaves out `tasks`.
- Merge of `origin/main` (cfb391ef, CI time limit only) before Task 3, no conflict.
- Task 3: done. bfe2b99d, text fix 05b54ec7 (no re-review; the lead reads the diff). Review 3 Minor. workbench-app typecheck, lint, 42 `start.*` test files, command (129), `@thrashplay/wishem` (170), docs-check (49), `render.mjs --check` pass (Node.js 26; 24 not run). The changed diagrams were looked at in each theme.
- Step 6 of `start.image-list.guide.test.ts` has two added waits and a timeout of 180 s.
- For the lead (not corrected): glossary "Hidden store" says that only the storage subsystem reads and writes it; the container diagrams show no read of the hidden store by the sample construct; the `host-nodejs` entry of `nodejs/wishem/CLAUDE.md` (text of R3 b) does not name the entity `bytes` values.
- All 3 tasks are done. `test:ui` was not run in apply 3 (no task changed the storage or the start code).
