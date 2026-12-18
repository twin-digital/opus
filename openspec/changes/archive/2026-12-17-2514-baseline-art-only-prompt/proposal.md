---
issue: https://github.com/twin-digital/opus/issues/2514
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

The baseline arm sent the whole designer brief to the image service. The brief holds process text (the job, the submit steps, the limits, the notes) that is no art direction. The baseline must get only the art direction, so that the arm compares the art direction alone with the Wishem stages.

## What Changes

- The plain prompt of a slot holds the sections `The world` and `Requirements` of the brief, then the name, the size, and the role (the description) of the slot. The title line and each other section are dropped.
- A brief with no such section stops `baseline` before the first request.
- `baseline` writes `baselinePromptLength` to `private/run.json`: a table from each slot name to the prompt length in characters.
- The designer brief stays the same. The limit of 2000 characters stays.

## Capabilities

### Modified Capabilities

- `wishem/asset-trial/image-trial-measures`: the requirement "The baseline arm".
