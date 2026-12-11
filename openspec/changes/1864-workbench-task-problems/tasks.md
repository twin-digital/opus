# Tasks

Write each test first and show the failing run. A task with real processes or a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Before a task edits `src/tools/problem-sources.ts` or `src/Page.tsx` of `workbench-app` or a document of Task 2, rebase the branch on `main`, and keep the behavior of each change of #1638 to #1641 that is on `main` (D4). Report each finding outside the task and do not correct it.

## Task 1: The rows of the failed workbench tasks on the page

Read: design.md D1, D2, D4, D5, "Interfaces", "Examples", "Rules of the tests"; spec `wishem/workbench/problems-panel` requirement "The panel shows a failed task of the workbench", requirement "Only a failed task of the workbench gives a row", and requirement "The panel follows the part"

Files: `update`: `src/tasks.ts` (`TASK_STOPPED` in place of `STOPPED`), `src/index.ts` (the export), `README.md` (when it lists the exports of the tasks); `workbench-app`: `src/tools/workbench-task-problems.ts` (new), `src/tools/workbench-task-problems.test.ts` (new), `src/tools/problem-sources.ts` (`useProblems` reads the part `tasks`), `src/tools/problem-sources.test.tsx` (the row in the list; the identity), `src/Page.test.tsx` (a failed workbench task gives the row in the panel and `1 error` in the tab); `.changeset/1864-01-update-task-stopped.md` (`@thrashplay/wishem-update` minor), `.changeset/1864-02-workbench-app-task-problems.md` (`@thrashplay/wishem-workbench-app` patch)

Interfaces: produces `TASK_STOPPED` (update) and `workbenchTaskRows` (workbench-app); `useProblems` keeps its signature (Task 2 sees the row in the browser).

- [x] 1.1 Write `workbench-task-problems.test.ts` first: a failed entry with a cycle error (the row of "Examples"), a failed entry with no error, a failed entry with an empty script, a stopped entry (`TASK_STOPPED`), the statuses `working`, `idle`, and `interrupted`, an idle entry with a `cycle`, two failed entries in code-point order of the IDs, and `undefined`, a number, and an entry that is not an object. Show the failing run.
- [x] 1.2 Export `TASK_STOPPED` from `update` (D5) and implement `workbenchTaskRows` (D1). Verify the test of 1.1 passes and the tests of `update` pass.
- [x] 1.3 Write the tests of `useProblems` and of `Page` first (the row joins the list after the keys of the part `problems`; the list keeps its identity while the parts `problems` and `tasks` do not change; the panel shows the row and the tab shows `1 error`; scenario "The next run of the task": the entry of the failed task becomes `idle`, then the row leaves the panel and the tab counts one error less). Show the failing run, then change `useProblems` (D4). Verify the tests pass.
- [x] 1.4 Run lint, the type check, and the tests of `@thrashplay/wishem-update` and `@thrashplay/wishem-workbench-app` (one package for each command), and Prettier on the changed files. Add the two changesets. Verify each command ends with exit code 0.

## Task 2: The browser step and the documents

Read: design.md D1, D3, D4, "UI", "Rules of the tests"; spec `wishem/workbench/problems-panel` scenario "A write that a cycle refused"

Files: `workbench-app`: `tests/tasks.cycle.guide.spec.ts` (step 9 checks the row and the count; no step 10, see "Rules of the tests"; `CYCLE_TEST_MS` `420_000` and the "Limits" line of the header), `README.md` ("The problems panel": the rows of the failed workbench tasks); `nodejs/wishem/docs/designer-guide.md` (a failed task of a workbench step shows in the tab `Problems`; the problems of the workbench model files still show in the terminal only), `nodejs/wishem/docs/architecture/README.md` and `render.mjs` (the card and the text: "reads the part problems and the part tasks from the output port" (D4); then `render.mjs`, look at the images, and `render.mjs --check`), `nodejs/wishem/docs/milestones/static-sprite-pipeline.md` ("Faults of the test": the failed task of step 7 shows in the tab `Problems`, and the warning of the workbench model shows in the terminal only); `.changeset/1864-03-workbench-app-task-problems-docs.md` (`@thrashplay/wishem-workbench-app` patch)

Interfaces: consumes the rows of Task 1 through the page.

- [x] 2.1 Change `tasks.cycle.guide.spec.ts` first: after the failure of step 9, select the tab `Problems` and expect the row `The task of the workbench script Trim failed: The write through the reference "next" enters a cycle: <PATH>.` and one more error in the tab than before step 9 (read the tab before step 9). Set `CYCLE_TEST_MS` to `420_000` and update the "Limits" line of the header ("Rules of the tests"). Run it on `main` code (git stash of Task 1, or the commit before it) and show the failing run. Only the agent that holds the one UI test run runs this step; otherwise report "not run: no UI slot".
- [x] 2.2 Run the test 5 times on the code of Task 1. Verify each run passes and report each result line.
- [ ] 2.3 Update the documents of "Files". Run `node nodejs/wishem/docs/architecture/render.mjs`, look at the light and the dark image of the page component diagram, and run `render.mjs --check`. Run the tests of `docs-check` and Prettier on the changed files. Add the changeset. Verify each command ends with exit code 0.
