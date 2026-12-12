# Design

## Context

See proposal.md, "Why". The facts below come from `nodejs/wishem/clock/src/clock.ts` on `main`, and from the diagnosis of change 1556.

- `startClock` starts the timer one time, with `timer.start(onCall, stepMs)`. The default timer is `setInterval`.
- At each call, `onCall` sends `min(floor((now - last) / stepMs), maxTicksPerCall)` ticks in a loop, and moves `last` by that number of steps. When more ticks are due than the limit, it sets `last` to the current time.
- `setInterval` in Node.js schedules the next call from the end of the last call, so the calls drift. The bench process is busy (load average 3 to 5). A late call then sends two ticks about 0.5 ms apart.
- The renderer (`renderer-react/src/motion.ts`, change 1556) queues the blend of a tick that arrives during a running blend. It keeps at most 3 segments (`MAX_SEGMENTS`). When a burst overflows the queue, the drawn position jumps by one segment. The diagnosis found a second cluster of motion at 2 times the normal motion.
- The tests of other packages give a `ClockTimer` that keeps the last `callback` of `start` and calls it after they move a fake time by one step length (for example `product-construct.undo-field.test.ts`). Only `construct-manager/src/product-construct.ts` calls `startClock` in code that is not a test. No caller gives the option `maxTicksPerCall`.

The work starts after PR #1595 (change 1556) merges. The bench of the motion and the report script are on that branch.

## Goals / Non-Goals

**Goals:**

- Even ticks at the source: at most one tick in one call, and at least half a step length between two ticks.
- An exact count of ticks for an elapsed real time, up to the catch-up limit.
- The motion p95 of the bench of change 1556 at 2 px or less at 16, 33, and 50 ms, on both pages.

**Non-Goals:**

- No change to the bench method or the limit.
- No change to the interface `ClockTimer`.

## Decisions

### D1: One tick in each call, on a fixed schedule

The clock keeps `last`, the real time of the last tick on the schedule. At each call, while `running` is `true`:

1. `current = now()`, `due = floor((current - last) / stepMs)`.
2. When `due > maxCatchUpTicks`, the clock sets `last = current - maxCatchUpTicks * stepMs` and `due = maxCatchUpTicks` (D3).
3. When `due >= 1`, the clock sends one tick and adds `stepMs` to `last`.
4. The clock starts the timer again with the delay `max(stepMs / 2, last + stepMs - current)` after a tick, and with the delay `max(1, last + stepMs - current)` when the call sent no tick (an early call).

The schedule is `last + n × stepMs`, so a late call does not move the later ticks. When the clock is behind, the delay is half a step length, so the backlog goes down by one tick in each half step. The count of ticks stays `floor(elapsed / stepMs)` after the catch-up.

Example (step 50 ms, last tick at 0, call at 120 ms): ticks at 120, 145, 170, and 200 ms. The delays are 25, 25, and 30 ms.

### D2: The timer starts again at each call, with no change to `ClockTimer`

`ClockTimer.start(callback, intervalMs)` stays as it is. At each call, the clock calls the stop function of the running timer, then `timer.start(onCall, delay)`. The default timer stays `setInterval`, so the requirement "The clock package runs with no Node.js API" does not change. The clock keeps a count of the starts. A call from a timer that the clock stopped does nothing. So a fake timer that keeps an old callback cannot send a tick. A fake timer that keeps only the last callback (each fake in `construct-manager` and `update`) works with no change.

### D3: The catch-up limit counts the ticks behind

The option `maxTicksPerCall` becomes `maxCatchUpTicks`: an integer larger than 0, default 5. It is the most ticks that the clock is behind the real time. At a call with more ticks due, the clock drops the real time above the limit (step 2 of D1). The checks and the error text of the option keep their form, with the new name: `The option maxCatchUpTicks must be a finite number larger than 0.` and `The option maxCatchUpTicks must be an integer.`

### D4: Events start the schedule again

At the `started` event, at `time/set-running`, and at `hub/rewind`, the clock sets `last = now()` (as on `main`), and starts the timer again with the delay `stepMs`. So the next tick comes one step length after the event. While `running` is `false`, each call sets `last = now()` and starts the timer again with the delay `stepMs`. The scenarios of the requirements of the rewind, the start, and the pause do not change.

A stop or a pause in a listener during the submit of a tick keeps its effect: after the submit, the clock does nothing more in that call when it is stopped, and does not move `last` when `running` became `false`.

### D5: The measurement

After the tasks of the clock, the branch has the merged change 1556. The bench runs each of the 9 cases, and `bench:report` writes `nodejs/wishem/docs/milestones/smooth-motion-measurement.md`. The bench README rule applies: run a case two more times when a value is from 75 % to 125 % of its limit, also for the motion. The line of limit 3 must say `pass`.

The page keeps the arrival time of each tick in `window.__wishemBench.arrivals[].at` (`bench/src/frame-case.ts:190`), but the result files do not hold it. A one-off copy of `runFrameCase` in `.superpowers/` (not committed) runs one frame case at 16 ms, production, reads `arrivals` with `page.evaluate` before the page closes, and counts the gaps under `stepMs / 2` and over `1.5 × stepMs` of the 1000 measured ticks. The report file of the task gives these counts next to the counts of the diagnosis of change 1556 (380 gaps under 8 ms and 201 gaps over 24 ms, in #1786). The counts show if the ticks arrive even at the page. When they do not, the counts show if the link or the page makes the bunches.

When limit 3 fails at a step, the implementer stops and reports the numbers. The ruling of 2026-12-09 (/workspace/.agent/wishem/reports/1787/ruling.txt) adds D6 and Task 3.

### D6: Where the ticks bunch

Task 2 found 383 gaps under 8 ms and 200 gaps over 24 ms at the page at 16 ms, production, with the even clock. A one-off diagnosis (in `.superpowers/`, not committed) records the time of each tick at 4 points of one frame case at 16 ms, production: (1) the clock submits the tick, (2) the hub writes the message to the link, (3) the page receives the message (the existing `arrivals[].at`), (4) the page applies the tick. It counts the gaps under 8 ms and over 24 ms at each point. The first point with bunches is the cause.

- The bunches start at (1): the clock is not even in the real process. Task 1 gets a fix.
- The bunches start at (2) or (3): the cause is the hub or the link.
- The bunches start only at (4): the cause is the page.
- The bunches start between (2) and (3), and the cause is the network path to the remote browser server of the bench (not product code): the lead agent asks the owner.

## Interfaces

Package `@thrashplay/wishem-clock`, `src/clock.ts`:

```ts
export interface ClockTimer {
  /**
   * Calls `callback` at the interval. Returns a function that stops the calls.
   */
  start(callback: () => void, intervalMs: number): () => void
}

export interface ClockOptions {
  stepMs?: number
  /**
   * The most ticks that the clock is behind the real time. An integer. Default 5.
   */
  maxCatchUpTicks?: number
  timer?: ClockTimer
  now?: () => number
}

export const startClock: (port: Port, options?: ClockOptions) => Clock
```

`ClockTimer`, `Clock`, and `startClock` do not change. `maxTicksPerCall` is removed.

## Failure Modes

| Failure                                     | Behavior                                                                                | Recovery                                     |
| ------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------- |
| A call is late by less than the limit       | One tick in that call, the due ticks at half-step delays, then the normal schedule (D1) | Automatic; the count of ticks stays exact    |
| A call is late by more than the limit       | The clock drops the real time above `maxCatchUpTicks` steps (D3)                        | Automatic; the time of the construct is slow |
| A call is early                             | No tick; the timer starts again for the rest of the step (D1, step 4)                   | Automatic                                    |
| A call of a stopped timer                   | Nothing (D2)                                                                            | None needed                                  |
| A stop or a pause in a listener of a submit | No more ticks in that call; a pause keeps the `last` that the event set (D4)            | None needed                                  |
| Limit 3 fails after the change              | The task stops and reports the numbers (D5)                                             | The lead agent decides                       |

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                          |
| -------------------------------------- | -------------------- | ----- | ---------------------------------------------------------------------------- |
| `@thrashplay/wishem-clock`             | private              | minor | Even ticks; the option `maxTicksPerCall` becomes `maxCatchUpTicks`           |
| `@thrashplay/wishem-construct-manager` | private              | patch | Each product construct runs the clock, so its ticks are even. No code change |
| `@thrashplay/wishem-update`            | private              | patch | The text of the pause at a fault after a late call. No code change           |

## The test guide

1. Build the clock: `pnpm exec turbo run build --filter @thrashplay/wishem-clock`. Result: exit code 0.
2. Run the tests of the clock: `pnpm --filter @thrashplay/wishem-clock test`. Result (after the change): each test passes, with the test of a late timer (scenario "A late timer") and the test of a timer that is often late.
3. Build the bench: `pnpm exec turbo run build --filter @thrashplay/wishem-bench`. Result: exit code 0.
4. Run each frame case, one for each command, for example `pnpm --filter @thrashplay/wishem-bench bench --kind frame --step 16 --mode production --out .results`. Result (after the change): the case line ends with `(lost: 0, drawn before the probe: <n>)` and gives samples of the motion.
5. Run the tick cases: `pnpm --filter @thrashplay/wishem-bench bench --kind tick --out .results`. Result (after the change): 3 result files.
6. Write the report: `pnpm --filter @thrashplay/wishem-bench bench:report --in .results --out ../docs/milestones/smooth-motion-measurement.md`. Result (after the change): the line `Limit 3 (motion of 2 logical pixels or less): pass`, and each motion p95 in the frame table is 2.00 or less.

Steps 1 and 2 are automated tests. Steps 3 to 6 need the browser server and Docker; the bench test `test:ui` of change 1556 covers a short frame case.

## Risks / Trade-offs

- [The bunches come from the link or the page] → Task 2 showed them at the page with the even clock. D6 finds the place, and Task 4 fixes it.
- [The calls are late on average by half a step length or more] → A backlog does not go down, and the clock drops time at the limit.
- [A timer starts again in each call] → One `clearInterval` and one `setInterval` in each call, at most 2 in each step length. The cost is small next to a tick.
- [The option rename breaks a caller] → No caller gives the option (Context). The package is private.
