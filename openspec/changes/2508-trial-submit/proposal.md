---
issue: https://github.com/twin-digital/opus/issues/2508
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

A run of an image trial must not end with no check. The designer needs a formal `Submit` that freezes the set and runs the final check: the gates, the made-in-Wishem check, the picture judge on each slot, and the set judge. Only a pass at submit, or a limit, ends the run. A fail gives the results back to the designer, and the designer works on.

## What Changes

- `wishem-image-trial submit <run>`: waits for a quiet workbench, freezes the active picture of each slot of the run, runs the final check, records it, and prints the result for the designer. A pass ends the run.
- `wishem-image-trial status <run>`: the state of the run (open or ended, and why), the time and the image money that are left, and the summary of the last submit.
- The final check: the checks of #2504 with the gate set of the run, the made-in-Wishem check (each picture is the result of a pipeline whose source is the image service), and the judge of #2505 through the model command of the run, with the leak check.
- A check of the scripts of the copy: a wished script that can ask the model host (`model: true`), read the criteria file, or import `node:sqlite` gives the run the mark `criteria reachable` for the owner.
- A run also ends at the safety stop of the model calls (`model-calls`). The time of a run counts from `start` (#2506).
- The designer sees the gate results, the scores, the checked notes, and pass or fail. The designer does not see the criteria, a refused bundle, or the thresholds.
- `change-check` exports `waitQuiet` for this command.
- The entity diagram of the run folder shows the submits.

## Capabilities

### New Capabilities

- `wishem/asset-trial/image-trial-submit`: `submit`, `status`, the final check, the end of a run, and the record of a submit.

### Modified Capabilities

- `wishem/architecture/diagrams`: the entity diagram of the run folder shows `Submit`.

## Impact

`nodejs/wishem/image-trial` (new commands), `nodejs/wishem/change-check` (an export), `nodejs/wishem/docs/architecture/`. Blocked by #2504, #2505, and #2506.
