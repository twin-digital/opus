---
issue: https://github.com/twin-digital/opus/issues/2332
milestone: https://github.com/twin-digital/opus/milestone/60
---

# Proposal

## Why

An image asset of today is one picture: a `bytes` value. A designer who wants a generated or repaired picture must wish for a tool, and each tool has its own form (the chain of targets of the milestone `[WSH] Static sprite pipeline`). The owner decided that an image asset is a pipeline: a list of stages in order, with a result stage that gives the active picture (#2330). This change gives the model, the stage contract, the run rules, the stage types `File` and `Result`, and the agent tools. The four other changes of the milestone build on it.

## What Changes

- A new private package `@thrashplay/wishem-image-pipeline` holds the pipeline model (pure read functions), the action functions that the page and the agent share, the reconciler (`attachPipelines`), and the stage types that come with Wishem (`stages/`).
- A pipeline is an entity of the workbench model. Each stage is one component. The order of the components is the order of the stages. The last stage is the result stage, which writes the active picture through its `target` into the image component of the product asset.
- A stage type is a component type of the workbench whose script sidecar has the key `stage` (`run`, `cost`, `state`, `from`). Each stage type has the standard fields `name`, `input`, `output`, `runs`, `run`, `made`, `taken`, `problem`, and `spent`. A run replaces the output or adds one more batch to it, so that the rounds of a filtered generation collect.
- `@thrashplay/wishem-scripts` gets `stage()`: a stage script is one function that gets the input pictures, the settings, and the values of the run, and gives 0 to n pictures. The stage context gives the bytes, the network, the secrets, the progress, the signal, and the decode and the encode of a PNG picture.
- The reconciler keeps its rules after each applied input: the input of each enabled stage is the output of the enabled stage before it; an automatic stage that is out of date gets the event `run`; a stage that costs money never runs automatically.
- The script host loads the scripts of the stage types of Wishem from the package, not from the project. The start adds the missing definitions of these types to the workbench model. The code tools and the type tools of the agent refuse a change of them.
- Each image asset has a pipeline entity. The reconciler gives an entity with a file stage and the result stage to each image asset that has none, so the import, `putImage` with `addAsset`, and a hand edit need no change.
- The size of an image asset is the fields `width` and `height` of its image component in the product. The result stage reads them. The type `Image` of a new project has the two fields.
- A picture that changes outside its pipeline becomes the file of a plain image (a file stage and the result stage). For each other pipeline, the reconciler writes the result again.
- The agent gets the tools `readPipeline`, `addImageAsset`, `setAssetSize`, `addStage`, `removeStage`, `moveStage`, `setStage`, `runStage`, `stopStage`, and `selectOutput`, and the guide topic `image-pipeline`.
- The glossary, the concepts, and the architecture document describe the pipeline. The package dependency view shows the new package.

## Capabilities

### New Capabilities

- `wishem/image-pipeline/pipeline-model`: the pipeline entity, the stage component, the standard fields, the mark, the image type, the size of the asset, and what a build holds.
- `wishem/image-pipeline/stage-contract`: the key `stage` of a script sidecar, `stage()`, the stage context, and the result of a run.
- `wishem/image-pipeline/run-rules`: the reconciler: the feed, the automatic run, and the limits.
- `wishem/image-pipeline/built-in-stages`: the stage types `File` and `Result`, where they are, and why no tool changes them.
- `wishem/image-pipeline/actions`: the action functions that the page and the agent share.

### Modified Capabilities

- `wishem/agent/tool-server`: the ten pipeline tools, and the refusal of a change of a stage type of Wishem.
- `wishem/agent/guide`: the topic `image-pipeline` and the system prompt.
- `wishem/scripts/script-contract`: the key `stage` of a sidecar, and the built-in scripts folder of a load.
- `wishem/workbench/change-undo`: the change bar skips an input of the reconciler.

## Impact

- New package `image-pipeline` (private). `scripts`: `stage()`, the sidecar key. `construct-manager` and `workbench-app/scripts/start.ts`: the built-in scripts folder, the definitions at the start, and the reconciler. `agent`: the tools, the guide, the refusals. `workbench-archive`: the archive holds the new package.
- `docs/`: glossary, concepts, architecture document (the package table and the package dependency view), designer guide.
- No container and no store changes. An image type of the product has the fields `width` and `height`. No project of an earlier version must keep working (owner, 2026-12-13): the fixture projects of the repository that have image assets get the two fields in the task that needs them.
- The chain of targets (`generators`, `image-filters`) keeps working. `2334-stage-types` and `2335-generate-stage` retire its guide topics.
- Open bugs, not changed by this plan: #2090 (a secret with quotes shows unmasked in a task log; a generate stage runs tasks with the secret `pixellab`) and #1761 (the lint of `workbench-archive` fails before its build; `2332` Task 7 and `2333` Task 4 change `workbench-archive` and run its lint).
