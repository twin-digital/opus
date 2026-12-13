# Ledger of 2314-workbench-tabs (apply)

- Worktree: .claude/worktrees/2314-apply, branch 2314-apply, base ff0c26e66.
- Ruling: D3 (app bar line, bounded per plan-review fix) and D4 (restored tool is selected) as ruled in reports/2314.
- Ruling: no test:ui or Playwright run by the sublead or its children (R-004; the brief gives no UI test run). Each UI step is "not run: UI run" for the lead. If wrong: the lead runs the narrow specs later, with no loss of work.

## Pre-flight

| Tasks | Shared item                                                | Found                                                             |
| ----- | ---------------------------------------------------------- | ----------------------------------------------------------------- |
| 1, 3  | `Tabs` `fill`/`more`/`keep`                                | Task 3 consumes what Task 1 produces. Clean.                      |
| 2, 3  | `Renderer` `entities`, `drawnEntities`                     | Task 3 consumes what Task 2 produces. Clean.                      |
| 3, 4  | `Page`, `playwright.config.ts`, app README, designer guide | Task 4 adds to what Task 3 changes; different sections. Clean.    |
| 1     | own text                                                   | Clean. Step 1.3 UI run is conditional.                            |
| 2     | own text                                                   | Clean.                                                            |
| 3     | own text                                                   | Clean. Step 3.4 UI runs are conditional.                          |
| 4     | own text                                                   | Step 4.2 failing run and 5 runs need a UI test run; not run here. |

## Tasks

- Task 1: done. Commits ad9c2d86d, fix aca37bbdf. Review T1-review (2 I fixed, 5 M), re-review clean (1 M). `menuItemClass`/`menuPopupClass` are in `popup.ts`. Draft PR 2319. UI: not run: UI run (style-guide.spec.ts cases, axe, screenshots; "Tabs, more open" must show open in both themes).
- Task 2: done. Commits 83b4285c5, fix 4974fb06f. Review T2-review (1 I fixed), re-review clean (1 M). Renderers of one port write each warning one time. For Task 3: keep the app bar `Renderer` mounted also with an empty list, else a model with no tool and no app bar gets no warnings.
- Task 3: done. Commits 1de33538b, 5cac34475, d29291273, fix a31d3f710. Review T3-review (1 I fixed, 5 M), re-review clean. `docs/flow-scripts/ui-select.mjs` lost the entry of the removed spec (a flow script). Spec gap: with no part `packages` the tab `Packages` is empty. The app bar line has no browser test until Task 4.2. UI: not run: UI run (each changed browser spec; page screenshot baselines differ in CI).
- Task 4: done. Commits 4500dfcfa, fix b238119fb. Review T4-review (1 I fixed, 3 M), re-review clean (1 M). UI: not run: UI run (`tabs.guide.spec.ts` never ran: its failing run with D4 broken and its 5 runs are open; the new `main` scroll check in `tabs.guide` and `packages.guide`).
- Stop, question to the lead (R-003): the Playwright project `tool-tabs` is in no part of the CI job `ui-part`, so `ci-workflow.test.mjs` fails. Proposed edit of `.github/workflows/ci.yaml`: add `--project=tool-tabs` to the args of the part `workbench-a`.

## Gate (UI runs that the tasks left open)

- `tests/tabs.guide.spec.ts`: with D4 broken (`nextSeenTools` selects no tab), "selects the tool that a wish makes" failed (`Lens` not selected); the code is restored. 3 plain runs and 2 loaded runs: 9 passed each.
- `tests/layout.guide.spec.ts`: 3 plain runs and 2 loaded runs: 16 passed each.
- `tests/style-guide.spec.ts`: 8 shards passed. The tab specimen tests: 3 plain runs and 2 loaded runs, 32 passed each. Screenshot baselines come from CI.
- Test faults fixed: the end line of the tall tool can be a fraction of a pixel outside the panel; the open menus of "Tabs, more open" took the focus and the first press of other tab specimen tests; a key before the item focus was lost.
- Screenshot baselines: 20 images from the CI run 49080204971 of f5ed32bb9 (components-tabs, layout, product, run-paused, workbench). That run had no other UI failure.
