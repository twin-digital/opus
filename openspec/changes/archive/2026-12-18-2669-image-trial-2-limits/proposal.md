---
issue: https://github.com/twin-digital/opus/issues/2669
milestone: https://github.com/twin-digital/opus/milestone/65
---

# Proposal

## Why

Image trial 2 has four-frame animations and a tiled floor (#2664). The frames of one animation, or the tiles of the floor, are a group of slots that the designer makes together. The run folder and the gateway know only a limit for one slot and a limit for the run. They also stop each run at a count of model calls, and this count also stops the submits. The owner set the limits of trial 2 in #2669: 25 USD for the run, 3 USD for one slot group, 5 hours, and no cap on submits.

## What Changes

- The run configuration gets the optional `limits.groups`: the slot groups of the run, each a name with a list of manifest slots. A slot is in one group at most.
- The run configuration gets the optional `limits.groupUsd`: the image limit of one slot group. `limits.groups` with one group or more needs it.
- The gateway refuses an image request for a slot of a group when the cost of the group plus the price is more than `groupUsd`. The refusal text names the group.
- `limits.modelCalls` can be `null`. With `null`, the model command has no safety stop, so no count of model calls ends the run or stops a submit.
- `run-config.example.json` holds the limits of image trial 2: `runUsd` 25, `slotUsd` 3, `groupUsd` 3, `minutes` 300, `modelCalls` `null`, and example groups of the slots of the current fixture.
- The README of `@thrashplay/wishem-image-trial` describes the groups, the group limit, the `null` safety stop, and the limits of image trial 2.
- A run folder of trial 1 (no `groups`, no `groupUsd`, a number in `modelCalls`) works as before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/asset-trial/image-trial-run`: the run configuration accepts `limits.groups`, `limits.groupUsd`, and `limits.modelCalls` `null`, and `init` checks them.
- `wishem/asset-trial/trial-gateway`: the gateway holds the limit of a slot group; the model command has no safety stop when `modelCalls` is `null`.
- `wishem/asset-trial/image-trial-procedure`: the example configuration holds the limits of image trial 2.

## Impact

- Package `@thrashplay/wishem-image-trial` (private): `src/config.ts`, `src/gateway.ts`, `src/model-command.ts`, their tests, `src/examples.test.ts`, `run-config.example.json`, and `README.md`.
- No other package changes. The manifest of the fixture (`@thrashplay/wishem-trial-game`) does not change: the run configuration holds the groups.
- No change at the C4 context or container level, and no new store, so no architecture diagram changes.
