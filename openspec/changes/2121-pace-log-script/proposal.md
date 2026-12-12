---
issue: https://github.com/twin-digital/opus/issues/2121
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The lead agent writes each row of `<state>/pace-log.csv` by hand. From 02:10Z to 04:44Z on 2026-12-12, the rows held the minutes of the clock in the column `units_per_hour`. The Stop hook for free slots (`lead-slot-hook.mjs`) reads that column, and it was off while the value was above `pace.slotDownAbove` (concierge mail c615, #2121). A script that measures the pace and writes the row removes this fault.

## What Changes

- A new script `nodejs/wishem/docs/flow-scripts/pace-log.mjs` reads the weighted units of the last 60 minutes from `token-log.mjs`. It computes the step of the soft caps from `pace` of `control/limits.json` and from the last row of `pace-log.csv`. It writes one row of `pace-log.csv`, and the header when the file does not exist.
- The value of `units_per_hour` is always the weighted units of the window divided by the hours of the window. `window_hours` is 1.
- The flow docs say that the pace check runs the script, with a window of 60 minutes: `flow/limits.md` "Hard caps and soft caps", `flow/tokens.md`, `flow/starting-the-lead.md`, `flow/concierge.md`, and the read map of `autonomous-flow.md`.
- After the merge, the concierge changes the body of the due item `control/due/pace-check.md` (state folder) so that it runs the script. The change gives the text of the body (design.md D6). The state folder is not a file of the repository.

## Capabilities

### New Capabilities

- `wishem/flow/pace-log`: the script that measures the token pace and writes one row of `pace-log.csv`.

### Modified Capabilities

None.

## Impact

- `nodejs/wishem/docs/flow-scripts/`: new `pace-log.mjs` and `pace-log.test.mjs`.
- `nodejs/wishem/docs/`: `flow/limits.md`, `flow/tokens.md`, `flow/starting-the-lead.md`, `flow/concierge.md`, `autonomous-flow.md`.
- `nodejs/wishem/docs` is not a package. The change has one empty changeset.
- No change of `token-log.mjs`, `lead-slot-hook.mjs`, or the columns of `pace-log.csv`.
