# Tasks

The build pull request closes #2068 and #2117. The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder, the transcripts, or GitHub. Run no `test:ui` and no Playwright. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`), and never edit `<state>/tools/` (#2114 holds the page). The empty changeset `.changeset/2068-00-plan.md` of the plan commit covers the plan. Each task adds one empty changeset `.changeset/2068-0<N>-<name>.md` with one line that names its change (flow scripts only).

## Task 1: The runs series and the failure rate of each day

Read: design.md "Context", D1, D2, "Interfaces", "Tests and fixtures"; spec `wishem/flow/ui-run-metrics` "The runs series has one entry for each sweep run", "The failure rate is for each UTC day"

Files: `ui-run-metrics.mjs`, `ui-run-metrics.test.mjs`, `.changeset/2068-01-runs.md`
Interfaces: consumes `parseRows` of `ui-sweep.mjs`; produces `runSeries(rows, now, days)`, `dailyRates(runs)`.

- [x] 1.1 Write the tests of each scenario of the two requirements, a row 15 days old, and the rate rounding (1 of 3 gives 0.333), with rows from `parseRows`. Show the failing run.
- [x] 1.2 Add `ui-run-metrics.mjs` with a header comment (purpose, usage line of D8) and `runSeries` and `dailyRates` (D2). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/ui-run-metrics.test.mjs`.

## Task 2: The fix cost of each bug

Read: design.md "Context", D1, D3, "Interfaces", "Tests and fixtures"; spec `wishem/flow/ui-run-metrics` "The fix cost of each bug"

Files: `ui-run-metrics.mjs`, `ui-run-metrics.test.mjs`, `.changeset/2068-02-fix-cost.md`
Interfaces: produces `fixOf(issue, timeline)`, `fixCosts(bugs, changeUnits, now)`, and the `Bug` and `Fix` shapes.

- [x] 2.1 Write the tests of each scenario of the requirement, and of `fixOf` with no cross-reference, a plan pull request and a fix pull request (the closing one wins), two merged pull requests with no closing keyword (the latest wins), a merge before `created_at` (left out), and a closed bug with no merge. Use the REST shapes of `GET issues/<n>` and `GET issues/<n>/timeline`. Show the failing run.
- [x] 2.2 Add `fixOf` and `fixCosts` (D3), with the bug numbers taken only from `fail` rows with a digits-only bug cell. Verify with the command of 1.2.

## Task 3: The red windows and the rework

Read: design.md "Context", D1, D4, D5, "Interfaces", "Tests and fixtures"; spec `wishem/flow/ui-run-metrics` "The red window of each bug", "The rework of other changes in a red window", "The rework total for each UTC day"

Files: `ui-run-metrics.mjs`, `ui-run-metrics.test.mjs`, `ui-sweep.mjs` (export `testsOfPart` and strip the turbo prefix), `ui-sweep.test.mjs`, `.changeset/2068-03-rework.md`
Interfaces: consumes the `Bug` shape of Task 2 and `testsOfPart` of `ui-sweep.mjs`; produces `redWindows(rows, bugs, now)`, `partsOf(receipts, specsOfPart)`, `agentsOf(rows, events)`, `reworkOf(windows, parts, agents)`, `reworkDaily(rework)`.

- [x] 3.1 Write the tests of each scenario of the three requirements; `partsOf` with a worktree with no number, a `passed` part, and a part of the bug change; `agentsOf` with the events and rows of design.md "Tests and fixtures"; `reworkOf` with an agent that starts before the window (minutes cut at the start). Write the tests of the exported `testsOfPart` with real prefixed log lines: the Playwright line `@thrashplay/wishem-workbench-app:test:ui:   1) [tasks] › tests/tasks.motion.guide.spec.ts:83:1 › steps 2 to 7: ...` (gives `tests/tasks.motion.guide.spec.ts`), a prefixed vitest `FAIL` line, a prefixed TAP `not ok` line, and a missing log. Write the tests of `agentsOf` with events (a re-review is left out) and of `reworkOf` with two open windows (each part and agent counts one time). Show the failing run.
- [x] 3.2 Export `testsOfPart` from `ui-sweep.mjs` and strip the turbo prefix of each line before `failedTests` and the `not ok` match, for example `text.split('\n').map((line) => line.replace(/^\S+?:[\w:-]+: ?/, '')).join('\n')`. Keep `failedTests` of `main-health.mjs` as it is. Add `redWindows`, `partsOf`, `agentsOf`, `reworkOf`, and `reworkDaily` (D4, D5). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/ui-run-metrics.test.mjs nodejs/wishem/docs/flow-scripts/ui-sweep.test.mjs`.

## Task 4: The main-red tile

Read: design.md "Context", D1, D3, D6, "Interfaces", "Tests and fixtures"; spec `wishem/flow/ui-run-metrics` "The main-red tile"

Files: `ui-run-metrics.mjs`, `ui-run-metrics.test.mjs`, `.changeset/2068-04-tile.md`
Interfaces: consumes the `Bug` shape of Task 2; produces `mainTile(rows, bugs)` and the `Tile` shape.

- [x] 4.1 Write the tests of each scenario of the requirement, the state `fix-merged`, a `not-filed` bug (`red`), and a `pass` row after a `fail` row (`green`). Show the failing run.
- [x] 4.2 Add `mainTile` (D6). Verify with the command of 1.2.

## Task 5: The collector, the command line, the fixture, and the docs

Read: design.md "Context", D1, D7, D8, D9, "Interfaces", "Examples", "Failure Modes", "The test guide", "Tests and fixtures"; spec `wishem/flow/ui-run-metrics` "One read gives all the data"

Files: `ui-run-metrics.mjs`, `ui-run-metrics.test.mjs`, `ui-run-metrics-fixture.mjs`, `nodejs/wishem/docs/flow/scripts.md` (new section "ui-run-metrics.mjs" after "ui-sweep.mjs"), `.changeset/2068-05-collector.md`
Interfaces: consumes each function of Tasks 1 to 4; produces `createCollector(io)`, the `Output` shape, `makeState(dir, now)`, and the command `node ui-run-metrics.mjs [--days <n>]`.

- [x] 5.1 Add `ui-run-metrics-fixture.mjs` (D9). Write the collector tests of design.md "Tests and fixtures" (the cache, a `gh` that throws, a `token-log` that throws, a receipt that is not JSON, no window gives no `token-log` call) with an injected io and a fake clock, an injected `io.gh` that rejects with a timeout error (one `errors` line), and the command line test on the fixture state (steps 1 and 2 of the test guide; `{ timeout: 90_000 }`, `t.after` kills the child). Show the failing run.
- [x] 5.2 Add `createCollector` with the default io (D7, with the time limits of 30 s and 120 s) and the command line (D8, `isMain` of `main-guard.mjs`). Verify with the command of 1.2. Run the command line test 5 times (3 plain, 2 with `under-load.mjs`) and give the 5 result lines in the report.
- [x] 5.3 Write the section "ui-run-metrics.mjs" of `scripts.md`: the purpose, the usage line, the sources, each field of the output (with the note that the units of a fix include the work after the merge), the cache, the `errors` lines, the variables `WISHEM_STATE_DIR`, `WISHEM_NO_GITHUB`, and `WISHEM_TOKEN_LOG`, the exit codes, the test command, and the note that the page wiring is #2114. Verify that each name in the section exists in the code.
- [x] 5.4 Do the steps of design.md "The test guide" and give the output of each step in the report. Step 3 is the run on the real state folder; an empty series is a valid result.
