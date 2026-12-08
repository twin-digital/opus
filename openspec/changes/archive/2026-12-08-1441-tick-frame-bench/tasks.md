# Tasks

This change starts after #1447 is merged. Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, test, and bench command with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, one case of the bench for each command. Use no port from 4771 to 4773. Commit and push with `--no-verify`. Change no file of another package.

Order: Task 1, 2, 3.

## Task 1: The construct of the bench, the tick case, and the script bench

Read: design.md "Context", "Goals / Non-Goals", D1, D2, D6, "The plan set", "Examples", "Tests and fixtures"; spec `wishem/bench/tick-frame-bench` "One command runs the bench with no window", "The tick time is the time of one time/advance in a product construct", "A case measures 1,000 ticks after 100 discarded ticks", "Each result gives the median, the 95th percentile, and the maximum"

Files: `bench`: `package.json` (the script `bench`, the dependency `@thrashplay/wishem-construct-manager`), `src/construct.ts`, `src/stats.ts`, `src/stats.test.ts`, `src/tick-case.ts`, `src/tick-case.test.ts`, `src/results.ts` (the type and the name of a result file, the environment, the counts), `scripts/bench.ts`, `README.md`; `.gitignore` (the entry `nodejs/wishem/bench/.results/`); `pnpm-lock.yaml`; `docs/architecture/` through `node nodejs/wishem/docs/architecture/render.mjs`; `.changeset/1441-01-tick-bench.md`
Interfaces: consumes `fullSizeModel` and `moverScript` of #1447. Produces `startBenchConstruct`, `stats`, the result file, and the options of `bench` (Task 2 and Task 3 use them).

- [x] 1.1 Write `stats.test.ts` (the scenario "A known list", one sample, and an empty list as an error) and `tick-case.test.ts` ("Tests and fixtures") first. Show the failing run.
- [x] 1.2 Write `construct.ts` (D1), `stats.ts`, `results.ts`, and `tick-case.ts` (D2). The case closes each construct and each socket in a `finally` block.
- [x] 1.3 Write `scripts/bench.ts` with the options of D6 for the kind `tick`, the lines of "Examples", and exit code 2 for an option that is not known. Do the steps 1 to 3 of the test guide and report the output.
- [x] 1.4 Run `render.mjs` and look at the package dependency view in each theme, per the `diagrams` skill. `render.mjs --check` passes. Update the README. Add the changeset (minor of `@thrashplay/wishem-bench`). Run build, typecheck, lint, and test of `@thrashplay/wishem-bench` and `@thrashplay/wishem-docs-check`.

## Task 2: The views, the page, and the frame case

Read: design.md "Context", D3, D4, D5, D6, "Tests and fixtures", "The test guide", "Risks / Trade-offs"; spec `wishem/bench/tick-frame-bench` "One command runs the bench with no window", "The frame time is the time from a link message to the end of the commit", "The frame case has two modes", "A case measures 1,000 ticks after 100 discarded ticks"

Files: `bench`: `package.json` (the script `test:ui`, the dependencies on `@thrashplay/wishem-renderer-react`, `@thrashplay/wishem-browser-server`, React, Vite, and Playwright from the catalog), `index.html`, `vite.config.ts` (only when `pnpm sync` does not write it), `src/views/Room.tsx`, `src/views/Room.view.json`, `src/views/Room.test.tsx`, `src/views/Mover.tsx`, `src/views/Mover.view.json`, `src/views/Mover.test.tsx`, `src/page/main.tsx`, `src/page/BenchPage.tsx`, `src/page/stamp-socket.ts`, `src/page/stamp-socket.test.ts`, `src/page/check-commit.ts`, `src/page/check-commit.test.ts`, `src/frame-case.ts`, `scripts/bench.ts`, `scripts/browser-server.ts`, `tests/frame-case.ui.test.ts`, `README.md`; `.repo-kit.yml` (only when the package needs an entry for the page); `pnpm-lock.yaml`; `docs/architecture/` through `render.mjs`; `.changeset/1441-02-frame-bench.md`
Interfaces: consumes Task 1. Produces the result files of the kind `frame`.

- [x] 2.1 Write the tests of the two views and of `stamp-socket.ts` first (a message of a tick gives a stamp and the `x` of the first mover for its sequence number, and each other message gives none, also "time/advance inside `patches` of a message whose input is not a tick") and of `checkCommit` ("Tests and fixtures"). Show the failing run. Write the views (D5), `stamp-socket.ts`, and `check-commit.ts`.
- [x] 2.2 Write `tests/frame-case.ui.test.ts` ("Tests and fixtures") and show the failing run. Write the page with `CommitProbe` (D3) and `frame-case.ts` with the two modes (D4, D6). Add the kind `frame` to `scripts/bench.ts`.
- [x] 2.3 Do the two break checks of "Tests and fixtures", restore the code after each, and report the failing line of each. Run `tests/frame-case.ui.test.ts` 5 times (3 plain, 2 with `under-load.mjs`) and report the result lines. Each run leaves no container and no process (`docker ps`, `pgrep -af vite`).
- [x] 2.4 Do step 4 of the test guide and report the output. Run `render.mjs --check`. Update the README. Add the changeset (minor of `@thrashplay/wishem-bench`). Run build, typecheck, lint, and test of `@thrashplay/wishem-bench`.

## Task 3: The report, the run of the bench, and the documents

Read: design.md D4, D7, D8, "Examples", "Tests and fixtures", "The test guide", "Decisions that the owner can change", "Risks / Trade-offs"; spec `wishem/bench/tick-frame-bench` "The report compares the results with three limits", "The report holds the numbers of each step", "The report says which held work is needed", "The report names the computer and holds no private text"

Files: `bench`: `package.json` (the script `bench:report`), `src/report.ts`, `src/report.test.ts`, `scripts/report.ts`, `README.md`; `docs/milestones/smooth-motion-measurement.md` (new, written by `bench:report`); `docs/milestones/README.md` (a link, when the file lists the guides); `docs/concepts.md` (the item "The cost of a tick" of "Not built": it names the report and its date); `.changeset/1441-03-bench-report.md`
Interfaces: consumes the result files of Task 1 and Task 2.

- [x] 3.1 Write `report.test.ts` first (each scenario of the four requirements, with fixture results, and the case of a limit 2 that is `not valid` with the exit code 1). Show the failing run. Write `report.ts` and `scripts/report.ts` (D7).
- [x] 3.2 Run the 9 cases, one command for each case (steps 1, 4, and 5 of the test guide). Follow D8 for a number near its limit. Report the three numbers of each case, the load average, and the count of ticks that are not valid.
- [x] 3.3 Run `bench:report` (step 6) and do the steps 7 and 8. Read the report: it has no host name and no path. Add the sentences of "Risks / Trade-offs" about the browser, the arrival, and the end of the commit to the report through `report.ts`, not by hand.
- [x] 3.4 Change `docs/concepts.md`. Run Prettier on the documents. Add the changeset (minor of `@thrashplay/wishem-bench`). Run build, typecheck, lint, and test of `@thrashplay/wishem-bench`.
- [x] 3.5 In the report of the task, give the three limit lines and the three lines of the held work. The lead agent creates the Review issue for the owner from them.
