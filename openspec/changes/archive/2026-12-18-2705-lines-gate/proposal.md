---
issue: https://github.com/twin-digital/opus/issues/2705
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

An animation made of drawn lines reads as a glitch. The gates of the image trial have no objective check for thin lines on a sprite.

## What Changes

- Add the exact gate `artifacts.lines` to the final check, with its settings in the example configuration.
- Add the checks `lines` and `linesFrames` to `stages/image-checks.ts` and to the `Checks` type of `./node`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/asset-trial/image-trial-submit`: the final check names the gate `artifacts.lines`. New requirement "The lines gate".

## Impact

- `nodejs/wishem/image-pipeline`: `stages/image-checks.ts`, `src/node.ts`, README.
- `nodejs/wishem/image-trial`: `src/final-check.ts`, `run-config.example.json`, README, tests.
