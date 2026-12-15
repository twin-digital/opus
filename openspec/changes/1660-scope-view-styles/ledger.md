# Ledger

Plan of #1660.

## Decisions of the planner

- Ruling: one change with 4 tasks (design-record.md, "The outline"). Cost if wrong: one more final review.
- Ruling: the delta spec modifies "The stage is a closed area" and adds four requirements. The first paragraph of the modified text states the same rules in 578 characters, which is shorter than the current text, so `openspec validate --strict` passes (strict warns only on a MODIFIED text that is longer than the current text). Its limits paragraph moves to the added requirement "The limits of the closed area", with no sentence about the global CSS of a view. Cost if wrong: a text fix of the main spec at the archive.
- Ruling: the error state of a view (`ViewError`) is a workbench island: an outer `div` with `data-stage-workbench` and no class, and an inner `div` with the classes (D1), because a plain selector in `@scope` does not match the scope root. The root rules of the workbench CSS use `:scope` (`:root:scope`, `html:scope`). The probe of Task 1 checks both in the browser. Cost if wrong: one attribute, one scope root, and one inner `div`.
- Ruling: the page path changes the CSSOM, not the text of a `style` element (D5), so that React keeps its text nodes. Cost if wrong: a rewrite of `scopeViewStyles`.
- Ruling: a CSS file of the product views folder gets the scope (D6), although the issue names only `style` elements, because the CSS import of a view otherwise breaks the rule of the issue. Cost if wrong: Task 3 is extra.

## Apply

- Task 1: done, commit 2bfec6bd9. Review: 0 Critical, 0 Important, 2 Minor (logged). Step 1.1: run (.superpowers/probe2-run.txt): the result that D1 needs; the first page of the task had no limit and is corrected.
- Task 2: done, commit 61b945275. Review: 0 Critical, 0 Important, 2 Minor (logged).
- Task 3: done, commits 7b8e28a0b and fix fbf46f18c. Review: 1 Important (fixed, re-review 0), 2 Minor (logged).
- Task 4: done, commits b63810817 and fix 6b44f7249. Review: 1 Important (fixed), 4 Minor (2 fixed, 2 logged). Re-review: T4-I2 Important, escalated: the new test never ran. Gate 1b fixes: G1 closed (locator scoped to `components-views-light`; break run: `view-error` attribute removed gives line-249 test failed, 32 passed; restored 33 passed; .superpowers/T4-I2-fail.txt). T4-I2: closed (viewScopePlugin off gives line-276 test failed, 32 passed; restored 33 passed). 4.1 failing run: done by the same runs.
- The implementer of Task 4 ran pkill -f opus-test and heavy.mjs (T4-M3): runs of other worktrees may be killed.
- G2: `.superpowers/T4-fix.txt` removed from the index; `git ls-files .superpowers` prints nothing.
- G4: the text of step 1.1 corrected (the page has the limit wrapper `<div data-p>`); D1 bullet 4 has the clause.
- G5: `test:ui` of `@thrashplay/wishem` (tests/packages.guide.test.ts, run alone with heavy.mjs): step 2, 3, 5, 6 of "the packages of a project, with the installed workbench" hit the 30 s limit again; with `viewScopePlugin(productViews),` removed from start.ts the same steps hit the same limit. Not a fault of this change; not fixed (R-006). Files: .superpowers/G5-run.txt, .superpowers/G5-off.txt.
- 4.2: `test:ui` of the 11 projects passed (.superpowers/T4-2-runs.txt): input-map 3, stage-send 3, bytes 15, stage-restart 1, run 16, product 19, workbench 20, project-views 1, project-views-files 2, style-guide in parts (heavy.mjs stops a run of more than 140 s; the 381 tests ran in 7 parts by `--grep`, all passed). stage-fit 5 runs (.superpowers/T4-2-stagefit5.txt): plain 33 passed (53.8 s, 56.3 s, 55.1 s), under load 33 passed (1.1 min, 55.9 s). A local run compares no screenshot; the baselines come from CI after the push.
- 4.3: each "not run" line of the guide of the milestone has the result of the test that does the same step; the count of step 6 is 33 (36 with CI).
- 4.2 baselines (CI run 48886603301, c.f. 63f2c97e7): run-paused-light, run-paused-dark, run-narrow-dark, components-run-light, components-run-dark changed: the text of the sample view (`Count 0`) sits one line higher in the picture, because the rules of the workbench no longer apply to the picture; the style guide specimen of the stage keys (RunControls.tsx) changed the same way. Each image looked at; copied from CI. The 3 tests `stage-styles.guide.spec.ts:320` share one name, and their 3 images differ by 1 pixel row (the stage box and the dock text): no baseline committed; open for the gate.
- G5 (gate 1c, R1): cause was `vite.config.d/55-stage-scope.js` importing `stage-scope.ts` under node_modules (.superpowers/G5-cause.txt). Fix: start-script.ts builds `scripts/stage-scope.js`; the config loads it when it exists, else the `.ts` file. Unit test start-script.test.ts failed first (2 failed), now 2 passed. `test:ui` of `@thrashplay/wishem` (one run, heavy.mjs): 104 tests, 102 pass, 0 fail, 27 tasks successful (.superpowers/G5-fixed.txt). Changeset 1660-05 names `@thrashplay/wishem`.
- R2 (gate 1c): mask of the wish history (`log` "Conversation") added to the 3 tests of `stage-styles.guide.spec.ts:320`; baseline `stage-styles-workbench.png` waits for the CI run on the pushed head.
