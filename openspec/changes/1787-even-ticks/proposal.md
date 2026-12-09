---
issue: https://github.com/twin-digital/opus/issues/1787
milestone: https://github.com/twin-digital/opus/milestone/37
---

# Proposal

## Why

The clock sends `floor(elapsed / step)` ticks in each call of its timer. A late timer call gives two ticks about 0.5 ms apart, and then a gap of about 40 ms. The ticks reach the page in bunches, and the drawn motion of a sprite is uneven. On the bench of change 1556 (draw between ticks), the motion p95 is 2.15 to 2.94 px. The limit 3 of the milestone is 2 px. The owner decided in #1786 that this fix comes next in the milestone and that it must meet the original limit.

The work starts after PR #1595 (change 1556) merges, because the bench and the report of the motion are on that branch.

## What Changes

- The clock sends at most one tick in one call of its timer.
- After a late call, the clock sends each due tick at a later call. Two ticks of the clock are at least half a step length apart. The clock returns to the normal schedule of one tick for each step length.
- The count of ticks for an elapsed real time does not change. The model time stays exact.
- The clock schedules each call of its timer from the time of the next due tick, so that the timer does not drift.
- **BREAKING** (private package): the option `maxTicksPerCall` of `startClock` becomes `maxCatchUpTicks`. It is the most ticks that the clock is behind the real time. The clock drops the real time above that limit. The default stays 5.
- The ticks reach the page at an even pace. A diagnosis finds where the ticks bunch between the clock and the page (the hub, the link, or the page). The change fixes that place.
- A measurement on the bench of change 1556 shows the motion p95 at 2 px or less at the steps 16, 33, and 50 ms, for the production page and the development page. The bench, its method, and the limit do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/clock/time`: the clock sends at most one tick in one call and spreads the due ticks after a late call; the catch-up limit counts the ticks that the clock is behind.
- `wishem/update/update-subsystem`: the scripts port pauses at a fault after a late call. The scenario "More ticks of the clock in one call" gets a new text: a fault at the first tick after a late call.

## Impact

- Package `@thrashplay/wishem-clock`: `src/clock.ts`, its tests, `README.md`.
- `nodejs/wishem/docs/concepts.md`: the rows of the catch-up.
- `nodejs/wishem/docs/milestones/smooth-motion-measurement.md`: a new report of the bench.
- Package `@thrashplay/wishem-update`: `src/scripts-port.test.ts`, `README.md`. The text of the pause at a fault changes. The code does not change.
- The package that the diagnosis finds (the hub of construct-manager, the link, or renderer-react). design.md D6 names it after Task 3.
- `@thrashplay/wishem-construct-manager` runs the clock in each product construct. Its ticks become even. Its code does not change.
