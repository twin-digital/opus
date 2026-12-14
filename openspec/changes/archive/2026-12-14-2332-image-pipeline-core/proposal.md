---
issue: https://github.com/twin-digital/opus/issues/2332
milestone: https://github.com/twin-digital/opus/milestone/60
---

# Proposal

## Why

An image asset of today is one picture: a `bytes` value. A designer who wants a generated or repaired picture must wish for a tool, and each tool has its own form (the chain of targets of the milestone `[WSH] Static sprite pipeline`). The owner decided that an image asset is a pipeline: a list of stages in order, whose result is the active picture (#2330). This change gives the model, the stage contract, the run rules, the money gate, the stage type `File`, the type `Pipeline`, and the agent tools. The four other changes of the milestone build on it.

The owner changed the model on 2026-12-13, after a first build of this change (#2330, "Changes of the owner to the model"). This plan holds the changed model, and its tasks change the first build.

## What Changes

- A new private package `@thrashplay/wishem-image-pipeline` holds the pipeline model (pure read functions), the action functions that the page and the agent share, the reconciler (`attachPipelines`), and the types that come with Wishem (`stages/`).
- A pipeline is a component of the type `Pipeline`, on an entity of the workbench model. Its prop `stages` is an ordered list of references to stage components. The order of the list is the order of the stages.
- The model gets the field type `component-list`: an ordered list of distinct component IDs, with `requires`.
- The pipeline component gives the result. It selects one picture, or makes a blank picture, crops or pads to its size, and writes the active picture and the size through its `target` into the image component of the product asset. The size and the color of the blank picture are props of the pipeline component. The pipeline has no result stage.
- A stage type is a component type of the workbench whose script sidecar has the key `stage` (`state`, `each`, `cost`, `action`, `references`, `from`). Each stage type has the standard fields `name`, `input`, `output`, `runs`, `run`, `made`, `taken`, `problem`, and `spent`. A run replaces the output or adds one more batch to it, so that the rounds of a filtered generation collect.
- `@thrashplay/wishem-scripts` gets `stage()`: a stage script is one function that gets the input pictures, the settings, and the values of the run, and gives 0 to n pictures. The stage context gives the bytes, the network, the secrets, the progress, the signal, and the decode and the encode of a PNG picture.
- Each stage has a source hash over its settings, its input, and the code of its type. The output holds the hash that it was made from. A stage is out of date when the two differ. The system has no automatic kind and no manual kind.
- The reconciler keeps its rules after each applied input: the input of each enabled stage is the output of the enabled stage before it in the list; a stage that is out of date and does not cost money gets the event `run`; a stage that failed or that a person stopped waits for a change or a click.
- A stage costs money when its script declares `secrets`. The update subsystem makes a task for a script with a secret only from an `update/send` of a person. The agent tool `runStage` asks the designer before such a run.
- The script host loads the scripts of the types of Wishem from the package, not from the project. The start adds the missing definitions of these types to the workbench model. The code tools and the type tools of the agent refuse a change of them.
- Each image asset has a pipeline entity. The reconciler gives one to each image asset that has none, so the import, `putImage` with `addAsset`, and a hand edit need no change.
- A picture that changes outside its pipeline becomes the file of a plain image (a pipeline with one file stage). For each other pipeline, the reconciler writes the result again.
- The agent gets the tools `readPipeline`, `addImageAsset`, `setResult`, `addStage`, `removeStage`, `moveStage`, `setStage`, `runStage`, `stopStage`, and `selectOutput`, and the guide topic `image-pipeline`. `readPipeline` can wait for a settled pipeline.
- The glossary, the concepts, and the architecture document describe the pipeline. The package dependency view shows the new package.

## Capabilities

### New Capabilities

- `wishem/image-pipeline/pipeline-model`: the pipeline component, the list of the stages, the standard fields, the source hash, the image type, the size, and what a build holds.
- `wishem/image-pipeline/stage-contract`: the key `stage` of a script sidecar, `stage()`, the stage context, the result of a run, the code hash, and what costs money.
- `wishem/image-pipeline/run-rules`: the reconciler: the feed, the run, the last try, and the limits.
- `wishem/image-pipeline/built-in-stages`: the stage type `File` and the type `Pipeline`, where they are, and why no tool changes them.
- `wishem/image-pipeline/actions`: the action functions that the page and the agent share.

### Modified Capabilities

- `wishem/core/model`: the field type `component-list`.
- `wishem/update/tasks`: the option `isPerson`, the money gate, the mark of a task with the gate, and the sidecar of the task context.
- `wishem/agent/tool-server`: the eleven pipeline tools, the question of `runStage`, the refusal of a change of a type of Wishem, and the field type in the field tools.
- `wishem/agent/guide`: the topic `image-pipeline` and the system prompt.
- `wishem/agent/agent-subsystem`: an input of the reconciler and a `bytes/` input are no later change.
- `wishem/scripts/script-contract`: the key `stage` of a sidecar, the built-in scripts folder of a load, and the type of a `component-list` prop.
- `wishem/renderer-html/view-types`: the type of a `component-list` prop in a view.
- `wishem/workbench/change-undo`: the change bar skips an input of the reconciler.
- `wishem/workbench/product-panel`: the field row of a `component-list` field.
- `wishem/design-system/component-catalog`: the specimens of that field row.

## Impact

- New package `image-pipeline` (private). `core`: the field type. `scripts`: `stage()`, the sidecar key, the code hash. `update`: the money gate. `construct-manager` and `workbench-app/scripts/start.ts`: the built-in scripts folder, the definitions at the start, the reconciler, and the person sources. `agent`: the tools, the guide, the refusals. `workbench-app`: one field row. `workbench-archive`: the archive holds the new package.
- `docs/`: glossary, concepts, architecture document (the package table and the package dependency view), designer guide.
- No container and no store changes. An image type of the product has the fields `width` and `height`. No project of an earlier version must keep working (owner, 2026-12-13): the fixture projects of the repository that have image assets get the two fields in the task that needs them.
- The gate changes a rule of each task of the workbench construct: a script with a secret gets a task only from `update/send` of a person source.
- The chain of targets (`generators`, `image-filters`) keeps working. `2334-stage-types` and `2335-generate-stage` retire its guide topics.
- Open bugs, not changed by this plan: #2090 (a secret with quotes shows unmasked in a task log; a generate stage runs tasks with the secret `pixellab`), #1058 (a list value with `toJSON` or a Proxy in a handler result ends the process; a `component-list` value in a write of a stage or in a `setField` of a view is such a list value, and this plan adds no check for it), and #1761 (the lint of `workbench-archive` fails before its build; Task 15 changes a test of `workbench-archive` and runs its lint).
