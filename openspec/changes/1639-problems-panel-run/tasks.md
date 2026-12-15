# Tasks

Write each test first and show the failing run. A task with real processes or a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Report each finding outside the task and do not correct it. When a change of "Open work in the same files" (design-record.md) merged before this task, read its merged code first and keep it.

## Task 1: The line of a fault in update

Read: design.md D1, "Interfaces", "Examples", "Rules of the tests", "Step 1: the line of a fault"; spec `wishem/update/update-subsystem` requirement "A fault has the line of the throw"

Files: `update`: `src/part.ts` (`ScriptFault.line`), `src/error-line.ts` (new), `src/error-line.test.ts` (new), `src/update.ts` (the `catch` of a handler), `src/fault-line.test.ts` (new, step 1), `README.md` (`line` of the fault); `.changeset/1639-01-update-fault-line.md`
Interfaces: produces `ScriptFault.line` (Tasks 2 and 4 consume it).

- [x] 1.1 Write `error-line.test.ts` first: a stack with a frame `file:///a/b/Bomb.ts?load=3:4:11` gives 4; a frame in `helper.ts?load=3` and then one in `Bomb.ts?load=3` gives the line of `Bomb.ts`; a frame of `Bomb.ts` with no query `?load=`, a frame of `XBomb.ts?load=3`, a text, `null`, a `stack` that is not text, and a `stack` getter that throws give no line. Show the failing run, then write `errorLine`.
- [x] 1.2 Write `fault-line.test.ts` first (step 1 of the test guide; a temporary folder that the test removes in `finally`). Show the failing run, then call `errorLine` in the `catch` of a handler, inside `inScript`. Add `line` only when it has a value.
- [x] 1.3 Run step 1 five times (3 plain, 2 with `under-load.mjs`) and give the result lines.
- [x] 1.4 Update the README of `update`: `line` is the line of the first frame of the stack in `<script>.ts` (for `throw new Error(...)`, the line of the throw). Add the changeset (minor of `@thrashplay/wishem-update`, patch of each dependent). Run build, typecheck, lint, and test of `@thrashplay/wishem-update`, and typecheck of `@thrashplay/wishem-construct-manager` and `@thrashplay/wishem-workbench-app`, with `heavy.mjs`.

## Task 2: The rows of the run on the page

Read: design.md D2, D3, D4, D5, D6, D7, D8, "Interfaces", "Failure modes", "Rules of the tests"; spec `wishem/workbench/run-problems` (all); spec `wishem/workbench/problems-panel` requirements "The panel follows the part" and "Only a failed task of the workbench gives a row"

Files: `workbench-app`: `src/tools/run-problems.ts` (new), `src/tools/run-problems.test.ts` (new), `src/tools/use-run-problems.test.tsx` (new, the hook with a fake stage port), `src/Page.tsx` (D5: `useStageLink` in `Page`, the prop `stage` of `Content` and of `BottomDock`; in `BottomDock`, the rows of the run as a page list after the rows of the views, then `withRunFailure`), `src/Page.test.tsx` (one stage link; the rows of a fault, of a wait, of a failed task, and of `Failed` in the panel and in the counts); `.changeset/1639-02-workbench-app-run-problems.md`
Interfaces: consumes `ScriptFault.line` of Task 1, `TASK_STOPPED` of `update`, and `ProductProblem`, `useProblems`, and `countProblems` on `main`. Produces `runProblemRows`, `useRunProblems`, `failedRunMessage`, `withRunFailure`, and `withoutPaths` (Tasks 3 and 4 consume them).

- [x] 2.1 Write `run-problems.test.ts` first: each row of the table of D2 (with and without a line; a fault with `entity` `''`; a failed entry with and without `error`; `interrupted` and `idle` give no row; a failed entry with the error `TASK_STOPPED` gives no row); the thing and the labels of D3 (a type with no definition (the message has the full ID, the thing has the first 10 characters), a component that the model does not have); no part gives no row; `withoutPaths` for each form of D8 (`/a/b/c.txt`, `C:\a\b.txt`, `C:/a/b.txt`, `file:///a/b.ts?load=12`, a path in quotes and in parentheses, a text with no path); a message of 2500 characters is cut to 2000 with `…`; `failedRunMessage` for each status; `withRunFailure` adds the row, leaves it out when a row holds the same message and file (also when the failure names `/a/node_modules/p/x.js` and the row names `../node_modules/p/x.js`), and gives the same array object when it adds no row; no text of a row holds `   at`. Show the failing run, then write `run-problems.ts`.
- [x] 2.2 Write `use-run-problems.test.tsx` first: a stage state `connected` with a fault, then with `fault: null` (the row leaves); `off` gives no row; `down` keeps the last rows; the same array object while the parts do not change. Show the failing run, then write `useRunProblems`.
- [x] 2.3 Write the new cases of `Page.test.tsx` first: `Page` opens one stage link; the tab `Problems` counts the rows of the run; a `failed` entry gives the row of `Failed`; the panel and the tab count show the same rows; `Page` with `port` undefined renders. Show the failing run, then change `Page`, `Content`, and `BottomDock` (D5). The tests of `Page.test.tsx` that exist pass.
- [x] 2.4 Add the changeset (minor of `@thrashplay/wishem-workbench-app`, patch of `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check`). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 3: The style guide and the documents

Read: design.md "UI", D2, D6, D7; spec `wishem/workbench/run-problems` requirement "The style guide shows the rows of the run"

Files: `workbench-app`: `src/style-guide/sections/components/ProblemsSpecimens.tsx` (the specimen "Problems, rows of the run"), `tests/style-guide.spec.ts` (when the group lists its specimens), `tests/__screenshots__/components-problems-{light,dark}.png`, `README.md` ("The problems panel" and "Where a problem appears": the rows of the run); `nodejs/wishem/docs/designer-guide.md` (where a fault, a wait, and a failed task show); `nodejs/wishem/docs/architecture/README.md` and `render.mjs` (the page component "Problems panel" also reads the parts `update` and `tasks` of the stage link and the part `constructs` (the row of `Failed`): update the table row (:233), the prose (:218), the alt text (:199), and the text of `render.mjs` (:2378, :2426), with the relationship from the panel to the stage link; then `render.mjs`, look at the images, and `render.mjs --check`); `.changeset/1639-03-workbench-app-run-problems-docs.md`
Interfaces: consumes `runProblemRows` of Task 2 for the rows of the specimen.

- [x] 3.1 Add the specimen with the rows of `runProblemRows` and `withRunFailure` from fixed parts (the four rows of "UI"). Run step 4 of the test guide (axe and behavior, light and dark; a local run compares no screenshot). Then take the new baselines of the group `problems` from the failed CI run of the pull request with `node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs <run-id>`, look at each image, and commit it.
- [x] 3.2 Update the READMEs, the designer guide, and the architecture document. Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run lint and test of `@thrashplay/wishem-workbench-app` and test of `@thrashplay/wishem-docs-check` with `heavy.mjs`.

## Task 4: The test guide in the browser and the guide of the milestone

Read: design.md D1, D2, D4, D8, "Rules of the tests", "Step 2: the rows of the run in the browser", "Step 3: the callouts stay"; spec `wishem/workbench/run-problems` (all)

Files: `workbench-app`: `tests/fixtures/run-problems/` (new: `model/` with the types `Bomb`, `Job`, and `Wait` and one entity of each; `scripts/` with `Bomb.ts`, `Job.ts`, `Wait.ts` and their sidecars; `views/` with `Bomb.tsx` and `Job.tsx` and their sidecars), `scripts/e2e-server.ts` (the mode `--run-problems`, with the folders `.e2e-run-problems-{model,product,scripts,views}-<id>/` that the server removes when it stops, and the task runner as in the mode `--run`), `tests/e2e-urls.ts` (`run-problems`), `playwright.config.ts` (the project `run-problems`), `tests/run-problems.guide.spec.ts` (new), `src/e2e-server.modes.test.ts` (the mode, when the test lists the modes), `.gitignore` (the lines `.e2e-run-problems-{model,product,scripts,views}-*/` and `.e2e-run-problems-wb-views/`), `README.md` (the mode and the project); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (a new section "The problems of the run" after the section "The problems of the views", in the form of that section: the steps of step 2 as actions with `pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views" --no-view-types --port 4797 --hub-port 0`, where `$D` holds a copy of `tests/fixtures/run-problems/` and a copy of `nodejs/wishem/workbench/model`, and their results); `.changeset/1639-04-workbench-app-run-problems-guide.md`
Interfaces: consumes the rows of Task 2 and the line of Task 1.

- [x] 4.1 Add the fixture, the mode `--run-problems`, and the project `run-problems`. Write `tests/run-problems.guide.spec.ts` with steps 1 to 7 of step 2 of the test guide. `Bomb.ts` throws at line 4: the test reads the line from the file, and fails when line 4 does not hold `throw`. Each test restores the fixture files at its end, also on a failure. Break the code once (no page list of the run), show the failing run, and restore it.
- [x] 4.2 Run the project `run-problems` five times (3 plain, 2 with `under-load.mjs`) and give the result lines. Run step 3 of the test guide once.
- [x] 4.3 Write the section of the milestone guide. Do each step of the section on the branch, and write the real result after each step. Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run lint and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Workflow follow-up

- The final review runs build, typecheck, and test with the filter `...<package>` for `update` and `workbench-app`, `test:ui` of `workbench-app` (the projects `style-guide`, `run-problems`, `run`, `reload-faults`, `script-waits`, `workbench`, and `product`), `render.mjs --check`, and the steps of the test guide.
- Before the merge, update the branch from `main`. When a change of "Open work in the same files" (design-record.md) merged first, do the checks that it names.
- Archive the change, then finish the branch with `superpowers:finishing-a-development-branch`.
