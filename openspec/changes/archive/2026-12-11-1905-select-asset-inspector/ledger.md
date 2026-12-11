# Ledger

Apply of #1905. Worktree `.claude/worktrees/1905-apply`, branch `1905-apply`.

Brief rule: run no UI test (`test:ui`, Playwright). A gate runner runs them later. Each UI run is marked "not run: UI run".

## Tasks

- [x] Task 1: The large thumbnail
- [x] Task 2: The asset list is a listbox
- [x] Task 3: The inspector of an asset
- [x] Task 4: One selection in the product panel
- [x] Task 5: The test guide in the browser

## Log

- T1 done: unit tests, build, typecheck, lint of ui pass. 1.2 UI run: not run: UI run (baselines components-assets-light/dark to write). Review: 0C 0I 1M.
- T2 done: AssetList unit tests 50 of 50, typecheck, lint pass. 2.2, 2.3 UI runs: not run: UI run (baselines of groups assets, product, long-lists; specs asset-list.guide, assets-section.limit.guide, asset-list.limit.guide; new style-guide test unrun). Review: 1I fixed (re-review 0 findings), 2M.
- T3 done: unit tests, typecheck, lint of workbench-app pass. 3.3 UI run: not run: UI run (new baselines of group assets; Inspector, nothing selected in group product; the 390 px wrap and the new style-guide tests unrun). Review: 0C 0I 2M.
- T4 done: unit tests by folder, build, typecheck, lint of workbench-app pass; render.mjs --check current. 4.3 UI run: not run: UI run (baselines components-product-light/dark). Root src/*.test.ts e2e-server tests need dist of wishem-workbench, not built: not run. Review: 0C 0I 3M.
- T5 done: spec written, typecheck and lint of workbench-app pass. 5.2 failing run, 5.3 five runs: not run: UI run (first run must check guessed locators: bytes textbox, section[aria-label], $P/assets/hero.png, Tab loop). Review: 0C 0I 3M. All tasks done.
