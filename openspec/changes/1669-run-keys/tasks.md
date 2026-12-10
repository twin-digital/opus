# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for `@thrashplay/wishem-workbench-app`. Use no port from 4771 to 4773 and no port of `nodejs/wishem/docs/flow/ports.md`. Commit and push with `--no-verify`. Follow the rules of `@thrashplay/wishem-lint-rules`: each doc comment on more than one line, each inline comment on one line, no fixed wait, and the time limits of each test below its timeout. Run each UI test only when the lead agent gives the one UI test run. Add one changeset for each task, with each package of "Package Impact".

Order: Task 1 and Task 2 are independent. Task 3 needs Task 1 and Task 2.

## Task 1: Keys press the run controls

Read: design.md "Context", D1, D2, "Interfaces", "Package Impact", "Tests and fixtures"; spec `wishem/workbench/run-controls` "Keys press the run controls", "A run key acts as a click on its control", "The run keys act at each place of the page"

Files: `workbench-app`: `src/tools/run-keys.ts`, `src/tools/run-keys.test.ts`, `src/tools/RunTool.tsx`, `src/tools/RunTool.test.tsx`, `src/Page.test.tsx` (only the case with no part `constructs`); `.changeset/1669-01-run-keys.md`
Interfaces: produces `runKeyOf` and `useRunKeys` (see "Interfaces"). `RunToolProps` and `RunBarProps` do not change.

- [x] 1.1 Write the tests first: `run-keys.test.ts` with each row of D1 in each status and each key that gives `undefined`, and the hook with each step of D2 (a text box target with F10, with Ctrl+P, and with Ctrl+Shift+P, which is prevented and presses no control, `preventDefault` for a key of a disabled control, `repeat`, a child listener that calls `stopPropagation`, the removal at unmount). In `RunTool.test.tsx`: Ctrl+P with the focus on the stage frame sends `constructs/start`, F10 while the product runs sends nothing, the focus does not move, and with no input port Ctrl+P sends nothing and is prevented. With no part `constructs`, Ctrl+P is not prevented. Show the failing run.
- [x] 1.2 Write `run-keys.ts` (D1, D2) with a doc comment on each export, and call `useRunKeys(state.status, onControl)` in `RunTool`. Verify: the tests of 1.1 and each other test of `RunTool`, `RunBar`, and `player-input` pass with no change.
- [x] 1.3 Write the changeset (minor of `@thrashplay/wishem-workbench-app`, patch of each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` pass.

## Task 2: Each run control names its key

Read: design.md "Context", D3, "UI", "Package Impact", "Tests and fixtures"; spec `wishem/workbench/run-controls` "Each run control names its key"

Files: `workbench-app`: `src/components/RunBar.tsx`, `src/components/RunBar.test.tsx`; `.changeset/1669-02-run-key-names.md`
Interfaces: none.

- [x] 2.1 Write the tests first in `RunBar.test.tsx`: the `title` and `aria-keyshortcuts` of each control in the statuses `Stopped`, `Running`, and `Paused`, the accessible name of each button is its label, and the disabled button `Step` has the title `Step (F10)`. Show the failing run.
- [x] 2.2 Add the table `KEYS` and the two attributes of D3 to `RunBar`, and update its doc comment. Verify: the tests of 2.1 and each other test of `RunBar` pass.
- [ ] 2.3 Run the screenshot and axe tests of the style guide (the one UI test run). Verify: they pass, and no baseline changes. Write the changeset (patch of `@thrashplay/wishem-workbench-app`). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` pass.

## Task 3: The browser test of the keys and the test guide

Read: design.md "Context", D1, D2, D3, "Tests and fixtures", "The test guide", "Open work in the same files", "Risks / Trade-offs"; spec `wishem/workbench/run-controls` "Keys press the run controls", "A run key acts as a click on its control", "The run keys act at each place of the page", "Each run control names its key"

Files: `workbench-app`: `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `tests/run-keys.guide.spec.ts`, `README.md` (section "Run controls and stage"); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`; `.changeset/1669-03-run-keys-test.md`
Interfaces: consumes `useRunKeys` of Task 1, the attributes of Task 2, and the fixture `input-map` of `@thrashplay/wishem-sample-product` (`RUNNER_COMPONENT`, `X_FIELD`).

Merge `main` before this task starts (see "Open work in the same files").

- [ ] 3.1 Write the mode `--run-keys` and `tests/run-keys.guide.spec.ts` with AC 1 to 7 of the issue and each scenario of the spec that a browser shows: Ctrl+P three times, Ctrl+Shift+P, F10 and Ctrl+F10, F10 while the product runs, the `defaultPrevented` record of each Ctrl+P (AC 5), the stage with the keys of the input map (AC 4), the wish box with Ctrl+P and then F10 while the product is paused, and the `title` of each button (see "Tests and fixtures"). Measure on `main` the time from Run to the status `Running` and to the first growth of `x` in the mode `--input-map`, keep each wait limit at 3 times that time or more, and write the measured times in the doc comment of the spec file. Show a failing run with the call of `useRunKeys` removed, and restore it.
- [ ] 3.2 Run the project `run-keys` 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command>`) and report the 5 result lines. Run the project `input-map` one time with no change of its spec file, and report the result line.
- [ ] 3.3 Do the steps of "The test guide" and report each result. Write the section of the test guide (AC 8), the README text, and the changeset (patch of `@thrashplay/wishem-workbench-app`). Verify: build, typecheck, lint, test, and `test:ui` of `@thrashplay/wishem-workbench-app` pass.
