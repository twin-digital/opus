# Tasks

Start the apply after PR #1595 (change 1556) merges. Rebase the branch of this change on `main` first. Task 2 needs the bench and the report of that change.

## Task 1: Even ticks in the clock

Read: design.md "Context", D1, D2, D3, D4, "Interfaces", "Failure Modes", "The test guide"; spec `wishem/clock/time` "The clock sends even ticks after a late timer"; spec `wishem/clock/time` "The clock limits the ticks that it sends after a delay"; spec `wishem/update/update-subsystem` "The scripts port starts the scripts and pauses at a fault"

Files: `nodejs/wishem/clock/src/clock.ts`, `nodejs/wishem/clock/src/clock.test.ts`, `nodejs/wishem/clock/README.md`, `nodejs/wishem/docs/concepts.md`, `nodejs/wishem/update/src/scripts-port.test.ts`, `nodejs/wishem/update/README.md`

Interfaces: produces `ClockOptions.maxCatchUpTicks` (removes `maxTicksPerCall`); `ClockTimer`, `Clock`, and `startClock` keep their signatures

- [x] 1.1 Write the failing tests in `clock.test.ts` first, and record the failing run: the scenario "A late timer" (ticks at 120, 145, 170, and 200 ms, with the fake timer called at each delay that the clock asks for); the scenario "A timer that is often late" (step 16 ms, 10 s, each call 0 to 8 ms late, and one call in 50 40 ms late, from a seeded random source; at most one tick in each call, gaps of 8 ms or more, the full count after the catch-up); the new scenarios "A short delay" and "A long delay"; an early call that sends no tick; a call of a stopped timer that sends no tick (D2); the delay of `stepMs` after `started`, `time/set-running`, and `hub/rewind` (D4); the option `maxCatchUpTicks` and its two errors. The fake timer of `setup` records each delay. Change each test of `main` that expects more than one tick in one call to the new behavior.
- [x] 1.2 Change `startClock` as D1 to D4 say. Verify: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-clock test` passes, with `replay.test.ts`, `readme-example.test.ts`, and `no-node-types.test.ts` unchanged.
- [x] 1.3 Update `nodejs/wishem/clock/README.md`: the section "The tick" says one tick in each call, the half-step delay after a late call, the fixed schedule, and `maxCatchUpTicks`; the section "Rewind" says the next tick comes one step length after the rewind (no "phase"); the list of errors names `maxCatchUpTicks`. Update the rows "Accumulator" and "Catch-up with a limit" and the section "Catch-up and the source of real time" of `nodejs/wishem/docs/concepts.md` to the same facts. Verify: `grep -rn maxTicksPerCall nodejs/wishem --include=*.ts --include=*.md` finds only `CHANGELOG.md`.
- [x] 1.4 Verify the dependents (update changes only in 1.5): `heavy.mjs pnpm --filter @thrashplay/wishem-update test` passes, and the tests of `@thrashplay/wishem-construct-manager` pass (in parts of 150 seconds or less, for example one test file pattern for each command). Lint and type check the clock. When a test of a dependent fails because its fake timer expects more than one tick in one call, stop and report it.
- [x] 1.5 Rename the test at `scripts-port.test.ts:112` to `sends one pause and no more ticks after a fault at a late call`. After the pause, call the timer again with `clockNow = 300` and expect 1 `time/advance`. Change `update/README.md:327` to "It sends one pause for a fault, and one after a rewind to a held fault." Verify: `heavy.mjs pnpm --filter @thrashplay/wishem-update test` passes.

## Task 2: Measure the motion on the bench of change 1556

Read: design.md "Context", D5, "The test guide", "Risks / Trade-offs"; spec `wishem/clock/time` "The clock sends even ticks after a late timer"

Files: `nodejs/wishem/docs/milestones/smooth-motion-measurement.md`

Interfaces: consumes the clock of Task 1 through `@thrashplay/wishem-construct-manager`

This task needs the one UI test run (rule R-005). Start it only when the lead agent gives it.

- [x] 2.1 Delete `nodejs/wishem/bench/.results` when it exists. Build the bench. Run each of the 9 cases, one case for each command (test guide steps 3 to 5). Run a frame case two more times into `.results/run-2` and `.results/run-3` when its motion p95 is from 1.5 to 2.5 px. Verify: each frame case line ends with `(lost: 0, drawn before the probe: <n>)`.
- [x] 2.2 Run the one-off gap copy of D5 for one frame case at 16 ms, production. Verify: the report file of the task gives the count of gaps at the page under 8 ms and over 24 ms, next to 380 and 201 of the diagnosis.
- [ ] 2.3 Write the report with `bench:report` (test guide step 6). Verify: the line of limit 3 says `pass`, and each motion p95 at 16, 33, and 50 ms, production and development, is 2.00 or less. When a value is above 2.00, stop and report the numbers (D5). Do not change the bench, the renderer, or the limit.
      2.3 runs in Task 5.

## Task 3: Find where the ticks bunch

Read: design.md D5, D6.

Files: none committed (the report goes in `.superpowers/T3-diagnosis.txt`).

This task needs the one UI test run (rule R-005).

- [ ] 3.1 Run the one-off copy of D6 for one frame case at 16 ms, production, two times. Verify: the report gives the count of gaps under 8 ms and over 24 ms at each of the 4 points, for each run, and names the first point with bunches.
- [ ] 3.2 Stop and report to the lead agent. Change no code. The lead agent then writes D6 (the fix) and Task 4 with a plan fix and a plan review.

## Task 4: Fix the place of the bunches

(Written after Task 3 by the plan fix. Files, interfaces, and failing test first, as each task.)

## Task 5: Measure the motion again

Read: design.md D5.

- [ ] 5.1 Do steps 2.1 to 2.3 again with the fix. Verify: the line of limit 3 says pass, and each motion p95 is 2.00 or less.
