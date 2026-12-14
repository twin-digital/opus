---
issue: https://github.com/twin-digital/opus/issues/2336
milestone: https://github.com/twin-digital/opus/milestone/60
---

# Proposal

## Why

A designer who tries prompts, picks, and steps needs a way back. The owner decided that results stay until a person deletes them, that a garbage collect keeps each picture that was ever picked so that a rewind stays possible, and that an action makes a result its own asset (#2330). The owner cancelled the picture versions of #2280: this change takes their place.

## What Changes

- The workbench keeps the earlier states of each image asset in the local file `.wishem/pipeline-history.json` of the workbench model folder: the pipeline component (with the list of the stages, the size, and the pick), the stages, their settings, their outputs, and the active picture, with the time. At most 50 states for each asset. The owner confirmed this form on 2026-12-13.
- The image tab gets the item `Earlier states` in its list at the left, with a panel at the right: each state with its active picture, its time, and what changed, and `Restore`.
- A restore writes the pipeline component and the stages of the state, and sets the picture and the size of the asset. No stage runs after it.
- A picture that a person selected for an output, and the input that gave a result, gets the note `picked`.
- A person removes pictures of a stage. A removal of a picture that an output or a reference uses is refused. A removal of a picked picture, or of a picture of an earlier state, asks first.
- The garbage collect gives the count of the pictures that nothing needs, and removes them after a confirmation, for one asset or for the project. It also removes each pipeline entity whose asset is gone.
- An action makes a picture its own image asset.
- The agent gets the tools `listPipelineStates`, `restorePipelineState`, `removePictures`, `collectGarbage`, and `promotePicture`.
- The byte storage gives back the byte index entry of a hash that the hidden store holds, so that a state from before a restart can be shown and restored.
- The entity diagram of the hidden byte store shows the record of the states.

This change is built after `2334-stage-types` and `2335-generate-stage`: its tests use the fixture stage type `Flip` of `2334`.

## Capabilities

### New Capabilities

- `wishem/image-pipeline/state-history`: the record of the earlier states, its file, its route, the panel `Earlier states`, and the restore.
- `wishem/image-pipeline/results`: the note `picked`, the removal of pictures, the garbage collect, and the promote.

### Modified Capabilities

- `wishem/host-nodejs/byte-storage`: `ensure` gives back the byte index entry of a hash of the hidden store.
- `wishem/agent/tool-server`: the five tools.
- `wishem/agent/guide`: the topic `image-pipeline` gives the states and the results.
- `wishem/architecture/diagrams`: the entity diagram of the hidden byte store shows `PipelineState`.
- `wishem/design-system/component-catalog`: the new components in the style guide.

## Impact

- `image-pipeline`: the history writer (`node` entry), the snapshot, the restore, the garbage plan, and the actions.
- `host-nodejs`: `StoredBytes.ensure`.
- `workbench-app`: the routes, the section, the confirm dialogs, the picture menu, the style guide.
- `agent`: the tools and the guide.
- `docs/architecture/`: the entity diagram of the hidden byte store and its text, and the routes of the workbench process. No container, no relationship, and no package dependency changes.
