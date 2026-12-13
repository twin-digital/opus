---
issue: https://github.com/twin-digital/opus/issues/2334
milestone: https://github.com/twin-digital/opus/milestone/60
---

# Proposal

## Why

The owner decided that the stage types are in the project, that a wish can make a new stage type, and that `Add step` then offers it (#2330). The owner also decided that the stage types of Wishem cannot be changed, and that a wish can make a derived stage type from one of them. `2332-image-pipeline-core` gives the contract of a stage type, but the agent has no tool that makes one, and its guide teaches the chain of targets for each step of an image.

## What Changes

- The agent gets the tool `addStageType`: it adds a component type of the workbench with the standard fields of a stage and the settings of the wish, and gives the sidecar that `writeScript` needs.
- The argument `sidecar` of `writeScript` accepts the key `stage`. The check of a stage script names each disagreement between the script and its sidecar.
- The generator of the script types writes the type `Settings` of a stage script.
- The agent gets the tool `deriveStageType`: it copies the definition, the script, and the view of a stage type of Wishem (not `Result`) into the project, as a new stage type that the agent can change.
- `removeComponentType` refuses a stage type that a pipeline uses, and names the assets.
- The guide gets the topic `stage-types`. The topics `image-filters` and `generators` say that a step of an image asset is a stage type. The system prompt says the same.
- A test with the scripted adapter covers the wish "a stage that flips the picture left to right". The test guide has the same wish with the real agent.

## Capabilities

### New Capabilities

- `wishem/image-pipeline/stage-types`: a stage type of the project, a derived stage type, and their life in the workbench.

### Modified Capabilities

- `wishem/agent/tool-server`: the tools `addStageType` and `deriveStageType`, the key `stage` of the sidecar argument, and the refusal of `removeComponentType`.
- `wishem/agent/guide`: the topic `stage-types`, the pointers of the old topics, and the system prompt.
- `wishem/scripts/script-contract`: the generated type `Settings` of a stage script.

## Impact

- `agent`: two tools, the sidecar argument, the refusal, the guide, the system prompt.
- `scripts`: the generator of the script types.
- `workbench-app`: a test with real processes and the scripted adapter, and its fixture.
- No change of the page: `Add step` of `2333` reads the stage types from the sidecars. No container, no store, and no package dependency changes.
