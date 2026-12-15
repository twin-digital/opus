---
issue: https://github.com/twin-digital/opus/issues/2509
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

The image trials must give numbers that show the cost and the effort of a run, so that two versions of Wishem can be compared. After a run, an evaluation must check the final set again, so that a pass from the luck of the judge shows. The thresholds of the judge come from a calibration that the owner approves.

## What Changes

- The designer driver writes one line for each command to `.wishem/driver/commands.jsonl`, so that the clicks and the keys can be counted.
- `wishem-image-trial measures <run>`: the measures of the run from the gateway record, the model record, the submits, the session logs, the wish times, the driver logs, and the pipelines of the copy. Each measure names its source, or says `not recorded`.
- `wishem-image-trial evaluate <run>`: runs the final check of #2508 again on the last submitted set, writes the evaluation and the report of the run, and a contact sheet at game size for the owner. A pass at submit that fails the evaluation is a pass from luck.
- `wishem-image-trial compare <run> <run> [...]`: the measures of the runs side by side, and the parts of the run configuration that differ. It shows no score of runs with different judge versions or criteria.
- `wishem-image-trial calibrate <run> --pictures <folder>`: scores labelled calibration pictures (`good`, `middle`, `bad`) with the judge through the model command of the run, and proposes the thresholds for the owner. It writes no threshold into a run.

## Capabilities

### New Capabilities

- `wishem/asset-trial/image-trial-measures`: the measures, the evaluation, the report, the compare tool, and the calibration.

### Modified Capabilities

- `wishem/asset-trial/designer-driver`: the command log.
- `wishem/asset-trial/trial-gateway`: the operator token of the model command for the evaluation and the calibration.
- `wishem/architecture/diagrams`: the entity diagram of the run folder shows the evaluation.

## Impact

`nodejs/wishem/image-trial`, `nodejs/wishem/designer-driver`, `nodejs/wishem/docs/architecture/`. Blocked by #2508.
