---
issue: https://github.com/twin-digital/opus/issues/2510
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

Image trial 1 runs three times, with a stop for an owner review after each run. Before run 1, the thresholds of the judge need a calibration that the owner approves, and a dry run must show that the tools work together. Each run must use one pinned release, and the designer agent must get only what it may see.

## What Changes

- The procedure of an image trial run in the README of `@thrashplay/wishem-image-trial`: each owner step and each agent step, in order.
- `run-config.example.json` in the package: the public numbers of trial 1 (gates, limits, judge settings) and no private text. The thresholds are `null` until the owner approves them.
- `designer-settings.example.json` in the package: the permission settings of the designer agent, which refuse each read of the private folder of a run, of the trial kit folder, and of the secret stores.
- `wishem-image-trial scan`: finds each line of the transcript of the designer agent that names a private path, for the owner review.
- The agent steps of this issue: pin the release `image-trial-1`, make the calibration pictures and run the calibration, run the dry run (2 slots, $2), and prepare each of the three runs. The owner approves the calibration pictures, the thresholds, the start of each run, and reviews each run.

## Capabilities

### New Capabilities

- `wishem/asset-trial/image-trial-procedure`: the procedure of an image trial run, the example configuration, and the isolation of the designer agent.

### Modified Capabilities

None.

## Impact

`nodejs/wishem/image-trial` (README and two example files). The run folders, the trial kit, the calibration pictures, and the reports stay outside the repository. Blocked by #2507 and #2509.
