---
issue: https://github.com/twin-digital/opus/issues/1935
milestone: https://github.com/twin-digital/opus/milestone/44
---

# Proposal

## Why

The lead agent sets the soft caps from the units of the last 2 hours only. The weekly use of `usage-report.mjs status` can be far below an even use of the week while the 2-hour pace is high, or the reverse. Then the lead agent gets two signals that do not agree. The retrospectives of 2026-12-09 and 2026-12-10 on #521 found this cause. The lead agent also writes each row of `pace-log.csv` by hand, and some rows had wrong values (#2121).

## What Changes

- A new flow script `pace-check.mjs` measures the token pace and sets the soft caps:
  - It reads the units of the window (default 2 hours) from `token-log.mjs`.
  - It reads the weekly pace (points against an even use of the week) from `usage-report.mjs status`.
  - It gives one step (`down`, `none`, or `up`) from a table of the two inputs. A missing or old weekly report makes the step use the window pace only.
  - It moves each soft cap by the step, from 1 to the hard cap.
  - It appends one row to `<state>/pace-log.csv` with both inputs, the two bands, and the step. It moves a file with the earlier header to the new header, and keeps each earlier row.
- New values of `pace` in `control/limits.json`: `weekBandPoints` (default 3) and `windowHours` (default 2).
- The flow text (`flow/limits.md` "Hard caps and soft caps") gives the table of the steps and tells the lead agent to run the script. `flow/tokens.md`, `flow/scripts.md`, and `flow/concierge.md` name the script.

This change covers #2121 except its last criterion. The due item that calls the script stays out of scope: it is state-folder work after the merge.

## Capabilities

### New Capabilities

- `wishem/flow/pace-check`: the hourly pace check of the lead agent: its two inputs, the step for each mix of the inputs, the soft caps, and the row of `pace-log.csv`.

### Modified Capabilities

None.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/` (new `pace-check.mjs` and `pace-check.test.mjs`).
- Docs: `nodejs/wishem/docs/flow/limits.md`, `flow/tokens.md`, `flow/scripts.md`, `flow/concierge.md`.
- State folder (not in the repository): the due item `control/due/pace-check.md` and `control/limits.json` (`pace.weekBandPoints`, `pace.windowHours`) are for the lead agent to change after the merge.
- No package: `docs/flow-scripts/` is in no package. The changeset is empty.
