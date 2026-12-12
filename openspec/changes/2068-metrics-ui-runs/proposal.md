---
issue: https://github.com/twin-digital/opus/issues/2068
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The owner wants to see if the periodic UI runs of main (#2067) cause problems: how often they fail, what the repair of each failure costs, and how much work of other changes a red `main` causes. The Metrics tab needs the data for these graphs and for one tile that tells if `main` is red now.

## What Changes

- A new module `nodejs/wishem/docs/flow-scripts/ui-run-metrics.mjs` computes the data of four graphs and one tile from the sweep log `<state>/ui-sweep.csv`, the receipts of `check-change.mjs`, `token-log.mjs`, and GitHub (REST only).
- Graph 1, the periodic UI runs: one bar for each run (pass, fail, or error), the count of failed spec files of each run, and the failure rate of each UTC day.
- Graph 2, the fix cost: for each bug that a failed run filed, the hours from the bug to the merge of its fix, and the weighted units of `token-log --by change` for that bug.
- Graph 3, the rework: in the red window of each bug (from the failed run to the merged fix), the failed UI parts of the gates of other changes on the same spec files, and the gate runners and fixers of those changes, with their time and units. It is apart from the fix cost, with a total for each UTC day.
- The tile: is `main` red now, since when, and which bug.
- One entry point `collect()` returns all of it as one JSON object. A command line `node ui-run-metrics.mjs` prints the same object. The page wiring imports `collect()` from `flow-main`.
- `flow/scripts.md` describes the module, the command line, and the output shape.

## Out of scope

- The page wiring: `metrics-lib.mjs` adds the output of `collect()` to `/api/metrics`, and `control-ui.html` draws the four graphs and the tile. These files live only in `<state>/tools/`, and the owner side writes them. The follow-up issue is #2114.
- A change of the sweep log. #2067 already writes the bug number and the failing spec files in each row (`ui-sweep.mjs`, columns `bug` and `failing_specs`).

## Done when

- `collect()` returns the four series and the tile. Fixture tests prove each series and each state of the tile. One run of `node ui-run-metrics.mjs` on the real state folder ends with exit code 0 and prints the JSON object. Empty series are a valid result when `ui-sweep.csv` has no row.
- The log keeps the bug number and the failing spec names: this is true on `main` with `ui-sweep.mjs` (#2067). The change adds no work for it.
- The criterion "the four graphs and the tile show data from the first periodic run" is in #2114.

## Capabilities

### New Capabilities

- `wishem/flow/ui-run-metrics`: the data of the periodic UI run graphs, the fix cost, the rework of a red `main`, and the main-red tile.

### Modified Capabilities

None.

## Impact

- New files: `ui-run-metrics.mjs` and `ui-run-metrics.test.mjs` in `nodejs/wishem/docs/flow-scripts/`.
- Changed files: `ui-sweep.mjs` exports its reader of failed tests of a part log (no change of behavior); `flow/scripts.md`.
- No package changes. `nodejs/wishem/docs/` is in no package. The change has empty changesets.
