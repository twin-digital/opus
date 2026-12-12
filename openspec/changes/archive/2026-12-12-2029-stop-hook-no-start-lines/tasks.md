# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`).

## Task 1: The line check functions

Read: design.md "Context", D1, D2, D3, "Interfaces", "Tests and fixtures"; spec `wishem/flow/stop-hook-lines` "A no-start line has one milestone and a time", "A stop after a block passes only with a line for each released milestone"

Files: `lead-slot-hook.mjs`, `lead-slot-hook.test.mjs`
Interfaces: produces `lineTimes(text, now)`, `lastBlock(csv)`, `missingLines({ released, times, block })`.

- [x] 1.1 Add the tests of `lineTimes`, `lastBlock`, and `missingLines` of design.md "Tests and fixtures" to `lead-slot-hook.test.mjs`. Show the failing run.
- [x] 1.2 Add the three functions to `lead-slot-hook.mjs` (D1, D2, D3). Do not change `hook()` or `decide()`. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-slot-hook.test.mjs`.

## Task 2: The Stop hook checks the lines

Read: design.md "Context", D4, D5, D6, D7, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures", "The test guide"; spec `wishem/flow/stop-hook-lines` "A stop after a block passes only with a line for each released milestone", "The check of the lines blocks at most two times", "A fault of the line check never blocks", "The first block names the form of a no-start line"

Files: `lead-slot-hook.mjs`, `lead-slot-hook.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` (the item of `lead-slot-hook.mjs` in "The scripts")
Interfaces: consumes `lineTimes`, `lastBlock`, `missingLines` of Task 1; changes `decide(input, slots, lines)` and `stopLine(result, slots, now)`.

- [x] 2.1 Add the tests of `decide`, `stopLine`, and `hook` of design.md "Tests and fixtures". Update each old assertion of `decide` and `stopLine` to the new signatures. Show the failing run.
- [x] 2.2 Change `decide`, `stopLine`, and `hook` (D4 to D7). Keep the order of the checks before the line check (`hook-off`, `hold`, the throttle, the free slots). Update the header comments of the file in one line each. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-slot-hook.test.mjs`, then the steps of design.md "The test guide".
- [x] 2.3 In `scripts.md`, the item of `lead-slot-hook.mjs`: replace "A second stop in a row always passes." with the check of the no-start lines (the form of D1, the block time of D2, `released` of D3, the bound of D4, the results `lines-missing` and `passed-no-lines`, and the faults of D6). Verify with `grep -n "lines-missing" nodejs/wishem/docs/flow/scripts.md`.
- [x] 2.4 Add no changeset: the empty changeset `.changeset/2029-00-plan.md` of the plan commit covers the change (one change, no package). Verify with `git status --short`.
