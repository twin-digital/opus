# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or the real transcripts. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`).

## Task 1: The step rule

Read: design.md "Context", D1, D2, D5, "Interfaces", "Tests and fixtures"; spec `wishem/flow/pace-check` "Each input has one band", "Each mix of the bands gives one step", "The step moves each soft cap inside its hard cap"

Files: `pace-check.mjs`, `pace-check.test.mjs`, `nodejs/wishem/docs/flow/limits.md` ("Hard caps and soft caps")
Interfaces: produces `STEPS`, `windowBand(unitsPerHour, pace)`, `weekBand(status, pace)`, `stepOf(windowBand, weekBand)`, `nextCaps(earlier, hard, step)`, `lastSoftCaps(text)`.

- [x] 1.1 Write the tests of design.md "Tests and fixtures" for `stepOf`, `windowBand`, `weekBand`, `nextCaps`, and `lastSoftCaps`, and show the failing run. Add the pure functions to `pace-check.mjs` (D1, D2, D5); the file has no top-level side effect on import. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/pace-check.test.mjs`.
- [x] 1.2 In `limits.md` "Hard caps and soft caps", replace the window-only step with the two inputs, the two bands, the table of D1, the soft-cap limits of D5, and the values `pace.windowHours` and `pace.weekBandPoints` with their defaults. Keep the rest of the section. Verify that the table in the file has the same 12 steps as `STEPS`.

## Task 2: The pace check command and its row

Read: design.md "Context", D2, D3, D4, D5, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/pace-check` "The pace check reads two inputs", "Each pace check appends one row with both inputs and the result", "A file with the earlier header keeps its rows"

Files: `pace-check.mjs`, `pace-check.test.mjs`, `nodejs/wishem/docs/flow/limits.md` ("Hard caps and soft caps"), `nodejs/wishem/docs/flow/scripts.md` ("The scripts"), `nodejs/wishem/docs/flow/tokens.md`, `nodejs/wishem/docs/flow/concierge.md` ("The control folder")
Interfaces: consumes the functions of Task 1, `loadLimits()` of `limits.mjs`, `STATE_DIR` of `state-dir.mjs`, `isMain` of `main-guard.mjs`; produces `OLD_HEADER`, `PACE_HEADER`, `migrate(text)`, `paceRow(fields)`, `paceCheck(options, deps)`, `defaultDeps()`, and the command `node pace-check.mjs [--dry-run] [--note <text>]`.

- [x] 2.1 Write the tests of design.md "Tests and fixtures" for `migrate`, `paceCheck`, and the command test, and show the failing run. Add `migrate`, `paceRow`, `paceCheck`, `defaultDeps`, and the command (D2, D3, D4, "Examples", "Failure Modes"). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/pace-check.test.mjs`, 5 runs: 3 plain and 2 under load (`under-load.mjs`); each passes.
- [x] 2.2 In `limits.md` "Hard caps and soft caps", tell the lead agent to run `pace-check.mjs` each hour, and give the new header of `pace-log.csv` (D3). Remove the text that tells the lead agent to write the row and the header by hand. In `scripts.md` "The scripts", add an item for `pace-check.mjs` (the command, its two inputs, the row, the header move, exit code 2). In `tokens.md`, change the item about the hourly measure to name `pace-check.mjs` and the weekly pace. In `concierge.md` "The control folder", name `pace-check.mjs` as a reader of `pace` (with `pace.windowHours` and `pace.weekBandPoints`). Verify with `grep -n "pace-check.mjs" nodejs/wishem/docs/flow/*.md`.
- [x] 2.3 Run the steps of design.md "The test guide" and verify each result.
- [x] 2.4 Add the empty changeset `.changeset/1935-pace-check.md` for the branch of the implementation (no package). The changeset `.changeset/1935-00-plan.md` of the plan commit is on `main`, so it does not count for this branch. Verify with `git diff --name-only --diff-filter=A origin/main...HEAD -- .changeset` after the commit.
