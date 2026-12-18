# Tasks

## Task 1: The limit timer of construct-manager

Read: design.md "Context", D1, D2, "Interfaces", "Rules of the tests", "The test guide"

Files: `nodejs/wishem/construct-manager/src/limit-timer.ts`, `nodejs/wishem/construct-manager/src/limit-timer-support.ts`, `nodejs/wishem/construct-manager/src/limit-timer.test.ts`, `nodejs/wishem/construct-manager/src/index.ts`, `nodejs/wishem/construct-manager/src/launchers.ts`, `nodejs/wishem/construct-manager/src/script-host/host.ts`, `nodejs/wishem/construct-manager/src/launchers.restart.test.ts`, `nodejs/wishem/construct-manager/src/script-host/host.restart.test.ts`, `nodejs/wishem/construct-manager/src/check-product-scripts.test.ts`, `nodejs/wishem/construct-manager/README.md`
Interfaces: produces `LimitTimer`, the option `limitTimer` of `ChildProcessLauncherOptions`, `CheckProductScriptsOptions`, and `ScriptHostOptions`, and `recordingLimitTimer()`

- [x] 1.1 Write `limit-timer.test.ts` for `recordingLimitTimer()` (records the milliseconds in order; `fire(ms)` calls each pending callback with these milliseconds at once; a cancelled timer does not fire; an unfired timer fires in real time; `pending(ms)` resolves when a timer with these ms is set, and at once when one is pending), show the failing run, then add `limit-timer.ts` and `limit-timer-support.ts` and verify the test passes
- [x] 1.2 Change the four tests of D2 to the default limits with `recordingLimitTimer()` and, after the hold point, `await timer.pending(<default>)` and `fire(<default>)` (hold points in the order of D2: freeze hold, `thaw` hold with the 10000 timer that `thaw()` sets after the hold, `held` line, `pid` line with `pending(5000)`); show the failing line of each (the code does not use `limitTimer` yet)
- [x] 1.3 Route each time-limit timer of `childProcessLauncher`, `checkProductScripts`, and `startScriptHost` through `limitTimer` (D2), and verify the four tests pass and each takes less than 3 s (measured 1.0 to 1.4 s)
- [x] 1.4 Verify that the real-time tests that D2 names still pass, and run each of the four changed tests 10 times (`-t <name>`) with all runs passed
- [x] 1.5 Document `limitTimer` in the README of `construct-manager` (the options of the launcher, of `checkProductScripts`, and of the script host), and verify `pnpm --filter @thrashplay/wishem-construct-manager test`, `lint`, and `typecheck` pass (one command each, through `heavy.mjs`)

## Task 2: The Godot kill wait of run.mjs

Read: design.md D1, D3, "Interfaces", "Rules of the tests", "The test guide"

Files: `nodejs/wishem/product-build/src/run/main.ts`, `nodejs/wishem/product-build/src/run/main.godot.test.ts`, `nodejs/wishem/product-build/src/run/main.usage.test.ts`, `nodejs/wishem/product-build/README.md`
Interfaces: produces the environment variable `WISHEM_TEST_GODOT_KILL_MS` of `run.mjs`

- [x] 2.1 Add a test in `main.usage.test.ts` for a value of `WISHEM_TEST_GODOT_KILL_MS` that is not a positive integer (usage error, exit code 2), and change `main.godot.test.ts` to give 500 ms through `env` and to expect at least 450 ms; show the failing lines
- [x] 2.2 Read the variable in `main.ts` and give it to `startGodot` as `killAfterMs` (D3), and verify both test files pass and the SIGKILL test takes less than 2 s
- [x] 2.3 Name the third variable in the README of `product-build` (the paragraph of the variables that only tests set), run the SIGKILL test 10 times with all runs passed, and verify `pnpm --filter @thrashplay/wishem-product-build test`, `lint`, and `typecheck` pass (one command each, through `heavy.mjs`)

## Task 3: Short limits in the tests of browser-server and trial-game

Read: design.md D1, D4, D5, "Rules of the tests", "The test guide"

Files: `nodejs/wishem/browser-server/src/idle-watcher.test.ts`, `nodejs/wishem/trial-game/src/trial-pin.runner.test.ts`

- [x] 3.1 Change the two `idle-watcher` tests to `limitSeconds` 1 and `stepSeconds` 1 with a run of 3000 ms (D4); show the failing line of each with a wrong expected value first, then verify the file passes in less than 6 s (expected about 4.2 s)
- [x] 3.2 Change the child of `trial-pin.runner.test.ts` to print its pid at its start and the limit test to `timeoutMs` 2000 (D5); show a failing line first, then verify the file passes in less than 5 s (expected about 2.5 s)
- [x] 3.3 Run each changed test 10 times (`-t <name>`) with all runs passed, and verify `lint` and `typecheck` of both packages pass (one command each, through `heavy.mjs`)

## Task 4: The measure and the issues

Read: design.md "Context", D1, "Rules of the tests"

Files: none in the repository (the measure files go in `.superpowers/` of the worktree)

- [x] 4.1 Measure each file of D1 with the Vitest JSON reporter, in the way that "Context" gives, and verify each changed test has its expected time
- [x] 4.2 Post one comment on #2651 with the before and after times of each file of D1 and of each changed test, the list of the tests that keep a wait with their reasons (K1 to K6), and the result of the 10 runs; verify the comment is on the issue
- [x] 4.3 Compare the done-when list of #2207 with the results of the parts of #2427; close #2207 only when each item is complete, else post a comment that names the items that are not complete; verify the state of #2207 agrees

## Workflow follow-up

- [x] Add the changesets of "Package Impact".
- Archive the change after the reviews.
