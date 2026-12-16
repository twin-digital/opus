---
issue: https://github.com/twin-digital/opus/issues/2064
milestone: https://github.com/twin-digital/opus/milestone/51
---

# Proposal

## Why

The analysis of a trial run must name the code that made the run. Issue #2059 pins a trial to one commit and writes `trial-pin.json`. The art judge result and the run report do not record that pin yet.

## What Changes

- The art judge (`wishem-art-judge`) gets the option `--pin <folder>` on the commands `measure` and `judge`. It checks the pin with `checkPin` of `@thrashplay/wishem-trial-game` before it reads the set.
- A pin that agrees: `result.json` has the key `pin` with the trial, the tag, the commit, and the sha256 of `trial-pin.json`. With no `--pin`, the value of `pin` is `null`.
- A pin that `checkPin` refuses: the judge prints each fault line, writes no result and no sheet, and ends with exit code 1.
- The guide of the trial game gets the section "The run report", a template with the fields trial, tag, commit, and sha256 of `trial-pin.json`, from the line of `trial-pin check`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/asset-trial/art-judge`: the result records the pin of a trial run, and a pin that does not agree gives no result.
- `wishem/asset-trial/trial-pin` (added by #2059): the run report records the pin.

## Impact

- `nodejs/wishem/art-judge`: new `src/pin.ts`, the option `--pin` in `src/cli.ts`, the key `pin` in `src/result.ts`, tests, `README.md`. New dependency `@thrashplay/wishem-trial-game` (`workspace:*`).
- `nodejs/wishem/trial-game/README.md`: the section "The run report".
- The package dependency view (`render.mjs`), the row `art-judge` of the architecture document, and the bullet `art-judge` of `nodejs/wishem/CLAUDE.md`.
- No change to the judge version. No change to `compare`, `anchors`, or `health`.
