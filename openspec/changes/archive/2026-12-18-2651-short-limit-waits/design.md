# Design

## Context

See proposal.md, "Why". The parts of #2427 that are merged (#2444, #2448, #2450, #2451) already gave the launchers the option `thawMs` and gave short limits to many tests. The catalog below holds the tests of the six packages that still use more than 1.5 s for a limit, as measured on 2026-12-17.

The planner measured each file alone with the Vitest JSON reporter (`pnpm --filter <package> test <files> --reporter=json`, through `heavy.mjs`), on `origin/main` at `0199be9f1`. The machine had other work, so compare ratios, not absolute times.

Outline and decomposition: four tasks, one for each package with a code change, and one task for the measure. The lead agent split #2427 into the parts #2650 to #2655 by a ruling, and this part B is one of them. So this plan does not split again.

Open `Bug` issues: none touches the files of this change. #2348 and #2321 are in `workbench-archive`, but in `project.guide.test.ts`, which this change does not touch.

## Goals / Non-Goals

Goals: remove the real waits for limits that a test can control; keep one check of each default; list each wait that stays, with its reason.

Non-goals: the start tests of `workbench-app` (part A, #2650); `art-judge` (part C); a change of a default limit; a change of the behavior of a limit; the tests below 1.5 s.

## Decisions

### D1: The catalog

Before: the time of the test on 2026-12-17. Action: what the task does.

| Package           | File and test                                                                         |       Before | Action                         |
| ----------------- | ------------------------------------------------------------------------------------- | -----------: | ------------------------------ |
| construct-manager | `launchers.restart`: thaws the old process when it does not freeze in the start limit |        4.6 s | D2, Task 1                     |
| construct-manager | `launchers.restart`: kills an old process that does not thaw in the start limit       |        4.4 s | D2, Task 1                     |
| construct-manager | `script-host/host.restart`: rejects when the new process passes the start limit       |        4.3 s | D2, Task 1                     |
| construct-manager | `check-product-scripts`: gives the reason load for a code file that does not end      |        5.1 s | D2, Task 1                     |
| construct-manager | `script-host/call-sync`: ends a child that ignores the close message after 5 seconds  |        5.1 s | Keep: K1                       |
| construct-manager | `product-construct-process`: does not count the start of the process in startMs       |        3.7 s | Keep: K2                       |
| construct-manager | `construct-manager.child`: ends a process whose handler does not end after a stop     |        2.2 s | Keep: K6                       |
| construct-manager | `launcher-reaper`: ends a process with a blocked handler when its parent gets SIGKILL |        2.2 s | Keep: K6                       |
| construct-manager | `product-construct-faults`: gives stepMs to the hub and to the clock                  |        2.0 s | Keep: K6                       |
| construct-manager | `script-host/host`: rejects when the start does not end in the limit                  |        1.6 s | Keep: K6                       |
| product-build     | `run/main.godot`: sends SIGKILL to a Godot application that ignores SIGTERM           |        5.2 s | D3, Task 2                     |
| product-build     | `run/godot`: waits 5 seconds by default before it sends SIGKILL                       |        5.1 s | Keep: the check of the default |
| product-build     | `run/main.stop`: kills a construct process that does not stop                         |        5.2 s | Keep: K3                       |
| product-build     | `run/main.usage`: keeps a construct process that listens in the start limit           |        2.0 s | Keep: K6                       |
| product-build     | `build/load-check` (3 tests), `run/main.end` (1 test)                                 |   1.6 s each | Keep: K6                       |
| browser-server    | `idle-watcher`: keeps the command while a client holds a connection                   |        8.0 s | D4, Task 3                     |
| browser-server    | `idle-watcher`: stops the command when no client holds a connection for the limit     |        2.0 s | D4, Task 3                     |
| trial-game        | `trial-pin.runner`: kills a child that runs past its time limit and gives code 124    |        6.0 s | D5, Task 3                     |
| trial-game        | `trial-pin.runner`: kills a child when the signal aborts                              |        1.6 s | D5, Task 3                     |
| agent             | `tools/check-code`: gives the error result of the time limit                          |        3.6 s | Keep: K4                       |
| agent             | `runner/attach.requests`: starts the time limit of the wish again                     |        3.0 s | Keep: K5                       |
| agent             | `check/checker.process`: 3 limit tests                                                | 1.8 to 2.6 s | Keep: K4                       |
| agent             | `tools/write-code`: ends at the limit of the check                                    |        2.0 s | Keep: K4                       |
| workbench-archive | `launcher/pnpm` (3 tests), `launcher/workbench` (3 tests)                             | 1.5 to 2.9 s | Keep: K6                       |

File times before: `launchers.restart` 25.6 s, `host.restart` 10.7 s, `check-product-scripts` 7.2 s, `main.godot` 6.8 s, `idle-watcher` 10.1 s, `trial-pin.runner` 7.6 s. Expected saving: about 30 s of test time.

Reasons to keep:

- **K1** The limit timer of the close runs in the worker thread of the bridge. A function of the test cannot go to that thread. The test "after killAfterMs" checks the option with 500 ms. This test is the one check of the default.
- **K2** The test stops the process for longer than `startMs`, and `startMs` must be 3 times the real start. A controlled timer does not test the order of the two limits.
- **K3** `run.mjs` is a separate process. This test is the one check of the default stop limit of 5 s, which the spec `wishem/distribution/product-process` names.
- **K4** The checker limit runs in the parent and in the check process. The slow types must pass the limit, and the next check must pass in the same limit. A shorter limit fails on a busy machine.
- **K5** The test checks the time that is left in real time. Its margins (1.5 s of 3 s) are the smallest that a busy machine permits.
- **K6** Below 3 s, or the wait is not a product limit (a real start, a reaper, a build).

### D2: `limitTimer` in `construct-manager`

A new option `limitTimer` of `ChildProcessLauncherOptions`, `CheckProductScriptsOptions`, and `ScriptHostOptions`. Each time-limit timer of these functions uses it: `processStartMs`, `startMs` (also the start of the new process in a restart), `thawMs`, `stopMs`, `answerMs` of a child process, and `startTimeoutMs` of the script host. The ping interval and the other timers stay real timers. The `answerMs` timers of `launcher-tasks.ts` and of `process-bytes.ts` stay real timers. The default is a timer with `setTimeout` and `clearTimeout`, so the behavior does not change.

The test support file gives `recordingLimitTimer()`. It starts a real timer for each call, and it keeps the milliseconds of each call in order. `fire(ms)` calls each pending callback with these milliseconds at once and cancels its real timer. A timer that the code cancelled or that fired is not pending. `pending(ms)` returns a promise that resolves when a timer with these milliseconds is set and is not cancelled or fired, and at once when one is pending.

Each of the four tests of D1 opens with the default limit and `recordingLimitTimer()`. After its hold point the test does `await timer.pending(<default>)` and then `timer.fire(<default>)`. Then it expects the same message as before, with the seconds of the default:

- thaws the old process (hold point: the freeze hold): default `startMs` 10000, `The construct did not start in 10 seconds.`
- kills an old process that does not thaw (hold point: the `thaw` hold): default `thawMs` = `startMs`, both 10000. `thaw()` sets its timer after the hold (`launchers.ts`, `await hold('thaw').then(thaw, ...)`), so the test waits for `pending(10000)` after the hold, not at the hold. The start timer of the new process is cancelled by `next.kill()` before the hold, so only the thaw timer is pending. `The construct did not start again in 10 seconds.`
- script host restart (hold point: the `held` line): default `startTimeoutMs` 20000, `the script process did not start in 20 seconds`.
- `checkProductScripts` (hold point: the `pid` line): defaults 20000 and 5000. The `checking` message on the IPC channel sets the 5000 timer, and it has no order with the `pid` line on stdout, so the test waits for `pending(5000)` after the `pid` line. The defaults 20000 and 5000, the calls `[20000, 5000]`, the reason `load`, and `The check did not end in 5 seconds.`

So each of these tests is also the check of its default. `launchers.test.ts` (lines 319, 332, 341) and `launchers.fork.test.ts` (line 99) already check the 10 s and 20 s defaults. The real-time tests that use a short option ("gives ended when the thaw limit kills the old process before its close", `thawMs: 1000`; "applies answerMs to a child process"; `host.test` "rejects when the start does not end in the limit") stay. They check that the real timer fires.

Alternatives: a new option for each phase (`restartMs`, `freezeMs`). Rejected: each new default needs one more test with a real wait, so the time stays. Fake timers of Vitest: rejected, because the tests use child processes and real input and output.

### D3: `WISHEM_TEST_GODOT_KILL_MS` in `run.mjs`

`main.ts` reads `WISHEM_TEST_GODOT_KILL_MS` in the same way as `WISHEM_TEST_START_LIMIT_MS`: a positive integer, or the usage error `WISHEM_TEST_GODOT_KILL_MS must be a positive integer, not "<text>"` and exit code 2. With a value, `main.ts` gives it to `startGodot` as `killAfterMs`. With no value, `startGodot` uses its default of 5000 ms. The caller: `runProduct` of `run-process.ts` gives it through `options.env`. `main.godot` uses 500 ms and expects at least 450 ms. `godot.test.ts` "waits 5 seconds by default" stays the check of the default.

### D4: `idle-watcher` tests

Both tests use the existing arguments with `limitSeconds` 1 and `stepSeconds` 1. "keeps the command" runs for 3000 ms (3 times the limit) and expects that the command still runs. "stops the command" expects at least 1000 ms. `sleep` gets whole seconds, so 1 is the smallest step.

### D5: `trial-pin.runner` tests

The child prints its pid at its start, with no start delay. The test of the time limit uses `timeoutMs` 2000. The test of the abort waits for the pid file, as now. `DEFAULT_TIMEOUT_MS` and `KILL_AFTER_MS` do not change.

## Interfaces

Package `@thrashplay/wishem-construct-manager`, `src/limit-timer.ts` (the type is exported from `src/index.ts`):

```ts
/**
 * Starts the timers of the time limits. For tests.
 */
export interface LimitTimer {
  /**
   * Calls `callback` after `ms` milliseconds. Returns a function that cancels the call.
   */
  set(callback: () => void, ms: number): () => void
}

export interface ChildProcessLauncherOptions {
  // ...
  limitTimer?: LimitTimer
}
export interface CheckProductScriptsOptions {
  // ...
  limitTimer?: LimitTimer
}
export interface ScriptHostOptions {
  // ...
  limitTimer?: LimitTimer
}
```

`src/limit-timer-support.ts` (tests only, not exported):

```ts
export interface RecordingLimitTimer extends LimitTimer {
  readonly calls: readonly number[]
  fire(ms: number): void
  pending(ms: number): Promise<void>
}
export const recordingLimitTimer: () => RecordingLimitTimer
```

Callers: only the tests of this change give `limitTimer`. `workbench-app`, `product-build`, and `command` give no value, so they get the default.

Package `@thrashplay/wishem-product-build`: the environment variable `WISHEM_TEST_GODOT_KILL_MS` of `run.mjs` (D3).

## Failure Modes

No network call, no store, and no multi-step write. A limit timer that is not real changes no product run, because only tests give one.

## Package Impact

| Package                                | Published | Bump  | Why                                          |
| -------------------------------------- | --------- | ----- | -------------------------------------------- |
| `@thrashplay/wishem-construct-manager` | private   | minor | New option `limitTimer`.                     |
| `@thrashplay/wishem-product-build`     | private   | patch | `run.mjs` reads `WISHEM_TEST_GODOT_KILL_MS`. |
| `@thrashplay/wishem-browser-server`    | private   | patch | Shorter limits in tests.                     |
| `@thrashplay/wishem-trial-game`        | private   | patch | Shorter limits in tests.                     |

Changesets: one for `construct-manager`, one for `product-build`, and one for `browser-server` and `trial-game` together (the same change).

## Rules of the tests

- Run each test command through `heavy.mjs`, one package or one file for each command.
- Each changed test shows its failing line before the change of the code or of the limit (for example, the option `limitTimer` that the code does not use yet, or a wrong expected message).
- Run each changed test 10 times (`-t <name>`), as #2207 asks. All 10 runs pass.

## The test guide

The results are the results after the change. All steps are automated.

1. `pnpm --filter @thrashplay/wishem-construct-manager test src/launchers.restart.test.ts src/script-host/host.restart.test.ts src/check-product-scripts.test.ts` passes. Each of the four tests of D2 takes less than 3 s (measured 1.0 to 1.4 s).
2. `pnpm --filter @thrashplay/wishem-product-build test src/run/main.godot.test.ts src/run/main.usage.test.ts` passes. The SIGKILL test takes less than 2 s.
3. `pnpm --filter @thrashplay/wishem-browser-server test src/idle-watcher.test.ts` and `pnpm --filter @thrashplay/wishem-trial-game test src/trial-pin.runner.test.ts` pass: the `idle-watcher` file in less than 6 s (expected about 4.2 s), and the `trial-pin.runner` file in less than 5 s (expected about 2.5 s).

## Risks / Trade-offs

- [The check of a default by the milliseconds of the timer does not show that a real timer fires] → The real-time tests with a short option stay (D2).
- [A short `idle-watcher` or runner limit fails on a busy machine] → Each limit is at least 3 times the expected time, and the 10 runs check it.
- [`fire(ms)` fires two pending timers with the same milliseconds] → `startMs` and `thawMs` both default to 10000, but the start timer of the new process is cancelled before the thaw hold, so one 10000 timer is pending after it. `pending(ms)` shows that the timer is set before `fire`. The ping timer is not a limit timer.

## Migration Plan

None.

## Decisions of the lead

The lead decided these by autonomous-flow.md "When to ask the owner"; they go in the review issue.

- **R1** A test that controls the timer and reads the milliseconds of the default counts as "the check of the default" of #2651. Decided: yes, for the four tests of D2. Otherwise, keep one real-time test for each default, and the saving of Task 1 is about 4 s, not about 16 s.
- **R2** The tests below 3 s and the tests of K1 to K5 stay. Decided: yes. A later issue can give a controlled clock to the agent checker or to the bridge worker.
