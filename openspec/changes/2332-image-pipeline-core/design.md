# Design

## Context

- An image asset is an asset of the product with a `bytes` value in a field that accepts an image (`assetImageHash` of the page). The product model has no other data about the picture.
- The workbench construct has one hub with the stores `store` (the workbench model) and `product`, and the byte indexes `bytes` and `product-bytes`. A store refuses a value whose hash is not in its own byte index.
- A script runs for a component of an entity. A task (`task()`) runs in the task process, has the network, the secrets, `bytes.put` and `bytes.get`, and writes one result at its end. A task put goes to each byte storage of the construct. A write `through` of a task result of the workbench can write into the product.
- A workbench view gets `ViewTools`: `setField`, `send`, `submit`, `task`, `stopTask`, and `bytesUrl`.
- The milestone `[WSH] Static sprite pipeline` built the parts that this design uses: tasks, the field type `image-list`, `eachImage` with its cache, the fake image service, and writes through a reference. Its chain (each step has a `target` field that the agent sets) is not used here.
- A project has `workbench/model` and `workbench/scripts`. The script host of a workbench loads one scripts folder. The views that come with Wishem are in `workbench-app/src/views/`.
- The model has the field type `component`: the ID of one component, with `requires`. It has no field type for a list of components.
- The update subsystem makes a task mark for each task handler of an event. It does not look at the source of the input, and it does not look at the secrets of the script.
- The owner changed the model on 2026-12-13 21:12Z, after a first build of this change on the branch `2332-apply` (#2330, "Changes of the owner to the model"). This design holds the changed model. "The built branch" says what of that build stays.

## The milestone

Five changes make release 1 of the image pipeline. This design holds the model that each of them uses.

| Change                     | Issue | What it gives                                                                                                    |
| -------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| `2332-image-pipeline-core` | #2332 | The model, the field type `component-list`, `stage()`, the reconciler, the money gate, `File`, `Pipeline`, tools |
| `2333-image-asset-view`    | #2333 | The image tab, the menu `Add image`, the views of `File` and of the result                                       |
| `2334-stage-types`         | #2334 | A stage type from a wish, a derived stage type, the topic `stage-types`                                          |
| `2335-generate-stage`      | #2335 | `Generate`, references, refine, price, progress, stop, totals                                                    |
| `2336-image-history`       | #2336 | Earlier states and restore, the mark `picked`, removal of a result, garbage collect, promote                     |

## Goals / Non-Goals

**Goals:**

- One model of a pipeline that the page, the agent, a stage script, and the reconciler read in the same way.
- A stage type is a thing that the agent can already write: a component type, a script, and a view.
- Each image asset has a pipeline entity. There is no second form of an image asset. The owner said on 2026-12-13 that no project of an earlier version must keep working, so the design has no path for an image with no pipeline.
- The agent can do each action with a tool, and the page sends the same inputs.
- No path starts a run that costs money but an action of a person.

**Non-Goals:**

- The image tab of the page (`2333`), a stage type from a wish (`2334`), `Generate` (`2335`), the state history and the garbage collect (`2336`).
- A pipeline for a workbench asset, for a `bytes` value of an entity, and for a value that is not an image.
- A change of the chain of targets. It keeps working, and a project can hold both.
- A generic event "the model changed" for each component, rounds in one input, and a plain handler that starts the task of its own component. The owner moved these to their own milestone. The reconciler can move there later with no change of the model.
- `ref` and `through` of a script for a `component-list` prop.

## Decisions

### D1. A pipeline is a component with an ordered list of stages

A pipeline is one component of the component type `Pipeline`, on an entity of the store `store`. The owner decided this on 2026-12-13.

- The prop `stages` of the pipeline component is a `component-list` value (D16): the IDs of the stage components, in order. The order of the list is the order of the stages. The order of the components of an entity has no meaning.
- A stage is a component that `stages` names and that passes the check of D1a. The actions put each new stage component on the entity of its pipeline component. A hand edit can name a component of a different entity of the workbench.
- An item of `stages` whose component is gone or disabled is skipped: the stage before it feeds the stage after it.
- The pipeline component gives the result (D9). It is not a stage, and `stages` does not name it.
- An entity has at most one enabled pipeline component. The pipeline belongs to the product asset that has the component that the field `target` of the pipeline component names. The product asset holds only the active picture and its size.

Reasons:

- Scripts, tasks, views, sidecars, the check, the code tools, the undo of a wish, and the field rows work for a stage and for a pipeline with no new mechanism.
- The product knows nothing about the workbench, so a build holds no stage, no setting, and no other picture.
- Alternative: the order of the components of the entity is the order of the stages, and a stage type `Result` ends each pipeline (the first build). The owner replaced it: the order was a side effect of the entity, each action had a special case for the result stage, and a reference had two forms.
- Alternative: a new part of the joined state with its own inputs and its own kind of code file. Rejected: it builds scripts, views, tasks, and their tools a second time.

### D1a. What the list accepts

`readPipeline` reads `stages` in order and keeps an item only when each rule holds. For each item that it skips but a disabled component, it gives a problem of the pipeline. The actions refuse a change that would break a rule.

| An item is not a stage when                                          | The problem                                                        |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| No component of the workbench model has the ID                       | None. The item is skipped.                                         |
| The component is disabled                                            | None. The item is skipped.                                         |
| The ID names a component of the product                              | `The stage list names a component of the product.`                 |
| The component is a pipeline component (also this pipeline)           | `The stage list names a pipeline.`                                 |
| A pipeline before this one, in the order of the model, has the stage | `The stage <name> is a stage of the pipeline of <file> too.`       |
| The type of the component has no standard field, or of a wrong type  | `The stage type <label> has no field "<name>" of the type <type>.` |

The store refuses a `component-list` value that holds one ID two times (D16), so a duplicate needs no rule here.

The key `stage` of a sidecar does not decide the membership. The list does. A component of a type with no key `stage` is a stage when the list holds it and its type has the standard fields: its key reads as `{}`.

### D2. The key stage of a script sidecar

```json
{ "componentType": "ct_…", "props": { … }, "secrets": ["pixellab"], "stage": { "state": ["pushed"], "cost": 0.02, "action": "Generate" } }
```

A **stage type** is a component type of the workbench with the standard fields (D3) whose script sidecar has the key `stage`. `Add step` and `addStage` offer the stage types. The key holds the facts of the type:

- `state` lists the prop names that hold state and that are not settings. The source hash needs it (D4).
- `each: true` says that the stage works on each picture alone, so a run can work on only the new pictures of its input (D14).
- `cost` is the price of one run in US dollars, for the run button and for the question of the agent. It does not decide if the stage costs money (D15). The owner decided on 2026-12-14: `cost` is a number. The first build had a boolean.
- `action` is the label of the run button of a stage that costs money, for example `Generate`. `references` lists the prop names of the `image-list` settings that hold reference pictures (`2335`). `from` names the stage type of Wishem that a derived type comes from (`2334`).
- The key has no entry `run`. The system has no automatic kind and no manual kind (D6). A sidecar with `stage.run` is a load problem.
- The label of the component type is the label of the stage type.

A stage **costs money** when the sidecar of its script has one secret or more in `secrets`. The author of a stage type cannot declare it free.

### D3. The standard fields

Each stage type, and the type `Pipeline`, has these fields, found by their label:

| Field     | Type         | Who writes it                      | What it holds                                                                                        |
| --------- | ------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `name`    | `string`     | The action `addStage`, a person    | The name of the stage in its pipeline, for example `Flip` or `Flip 2`. It is unique in the pipeline. |
| `input`   | `image-list` | The reconciler                     | The output of the enabled stage before it. `[]` for the first stage.                                 |
| `output`  | `image-list` | The run, the action `selectOutput` | The pictures that the next stage gets.                                                               |
| `runs`    | `image-list` | The run                            | Each picture that a run of this stage made, one item for each hash.                                  |
| `run`     | `number`     | The run                            | The number of the last run, from 1.                                                                  |
| `made`    | `string`     | The run                            | The source hash that the last successful run was made from.                                          |
| `taken`   | `image-list` | The run                            | The input pictures that the output was made from.                                                    |
| `problem` | `string`     | The run                            | The problem of the last run that gave only a part of its pictures.                                   |
| `spent`   | `number`     | The run                            | The sum of the prices of each run, in US dollars.                                                    |

The field `stages` of the type `Pipeline` requires these nine fields of each item (`requires` of D16).

Each other field that `state` does not name is a **setting**. A picture is an item of an `image-list` value. Its notes hold what the pipeline knows about it. The reserved note names are `run`, `number`, `picked`, `price`, `prompt`, `from`, `references`, `name`, `follows`, `source`, and `dropped`. Each has one meaning for each stage type. The pipeline writes `run`, `number`, `picked`, `dropped`, `name`, `follows`, and `source`, so `make` cannot give them (`PIPELINE_NOTES`). `make` can give `prompt` (the text that made the picture), `references` (the names of the references, with commas), `from` (the labels of the pictures that it came from), and `price` (US dollars, a number). `run` and `number` give the **label** of a picture: `<name of the stage> <run>.<number>`, for example `Generate 3.2`. The name of a pipeline component is `Result`, so the label of a picture of a pipeline is `Result <run>.<number>`. The actions refuse the name `Result` for a stage.

The owner confirmed on 2026-12-13 that the asset keeps the outputs of each stage for each run, and that a label names a picture by run, stage, and number.

### D4. The source hash, and out of date

The owner decided on 2026-12-13: each stage has a source hash, the output holds the hash that it was made from, and a stage is out of date when the two differ. There is no stale flag.

The source hash of a stage has three parts with `/` between them: the hash of its settings, the hash of its input, and the code hash of its type. Each part is `fnv1a64-` and 16 hexadecimal digits (FNV-1a with 64 bits):

- **Settings:** over the JSON text of the pairs of a prop name and its value (`null` for no value) in the order of the prop names (the default sort of JavaScript, by UTF-16 code unit). The pairs are each prop of the sidecar that is not a standard field and that `state` does not name.
- **Input:** over the JSON text of the hashes of `input`.
- **Code:** `codeHash` of the script of the type: over the name and the text of the script file, of its sidecar, and of each helper file of its scripts folder, in the order of the names. It uses the file selection of the digest of one script (`digestScriptFiles`).

A stage is **out of date** when its `made` is not its source hash. A new stage has no `made`, so it is out of date. A pipeline component has a source hash in the same way.

- The hash does not hold the values of a run event.
- A stage follows a different component only through a reference setting (`2335`): the reconciler writes the current picture of the followed component into the item of the setting. So the settings part holds the value of each reference that the stage follows.
- A change of the code of a stage type puts each stage of the type out of date. A stage that does not cost money then runs again. A stage that costs money shows out of date and waits for a person: a run, or the action `Keep the output`. `StageView.codeChanged` is `true` when only the code part differs, so the page can say why.
- The functions `stageMark` of `@thrashplay/wishem-scripts` and `componentMark` of `@thrashplay/wishem-image-pipeline` compute the source hash. The run computes it from the props that the task got: for each prop name of the sidecar (`context.sidecar.props`) that is not a standard field and that `state` does not name, the pair of the name and its value, `null` when the task got no value, and with `context.sidecar.code`. `componentMark` uses the same names from the prop map of the sidecar, `null` for a field with no value, and `code` of the stage type. So a setting with no value gives the same hash on each side, also when the process boundary drops the key. A view can thus send the event `run` with no knowledge of the hash.
- Each reader gets the code hash in `StageType.code`. `stageTypesOf` of `@thrashplay/wishem-image-pipeline` gives the stage types from a record of file texts, with `codeHash`. The workbench process gives it the files of the stages folder and the scripts of the part `code`. The page gives it the same two sets (`2333`).
- When a setting changes while a run works, the run writes the old hash, and the stage is still out of date. This is correct.
- **Keep the output.** The owner decided on 2026-12-14: the action `keepOutput` writes the source hash of a stage into its `made`, with no run. The stage is then not out of date, and its `output`, `runs`, and `taken` do not change. So a designer does not pay for a new run after an update of Wishem that changes the code of a stage type. The page has the button `Keep the output` (`2333`), and the agent has the tool `keepOutput`. The action sends no event, so the money gate (D15) has no part in it.
- The action does not ask why the stage is out of date: it also keeps the output after a change of a setting or of the input. The output then comes from the earlier settings. A later run of a stage with `each` adds only the new pictures of its input (D14).
- Alternative: `outOfDate` of the part `tasks`. Rejected: it compares with the last run only, so a restore of an earlier state (`2336`) would show a stage as out of date that is not.

### D5. stage() makes the script of a stage type

`stage(make, options?)` of `@thrashplay/wishem-scripts` gives a script with one task handler for the custom event `run`. The handler:

1. Gives `make` the request: `input`, `settings`, `values` (the values of the event), `runs`, and `run`. Each picture of `runs` has its label. `readPipeline` gives the labels of each list to a view.
2. Puts each picture that `make` gives as bytes (`bytes.put`). A picture can also be the hash of a picture that the stage got.
3. Gives a new item to each hash that `runs` does not hold, with the notes of `make` and the notes `run` and `number`. A hash that `runs` holds keeps its item and its label. The run clears the note `dropped` of a held item that it puts into `output`, and sets it on a held item that it drops.
4. Returns the writes: `output` (the items of this run, in order, each hash one time, at its first place, after the old output for a run that adds, see D14), `runs`, `run`, `made`, `taken` (the full input, less `failed`), `problem` (cleared with no problem), `spent` (when `make` gives a price), `write` (settings and state that `make` gives), and `through`. `made` is the source hash of the props after `write`, so a run never puts its own stage out of date.

The handler reads the prop names, the key `stage`, and the code hash of the sidecar from `context.sidecar`. `runTask` of `@thrashplay/wishem-update` sets it from the loaded script. A run with no `context.sidecar.stage` reads the key as `{}`. The handler computes `made` with the prop names and `state` of the sidecar, and applies the rule `each` of D14.

A stage script has no handler for `changed`. Only the event `run` starts a run. The script of the type `Pipeline` is made with `stage()` too (D9).

### D14. A run can add a batch, and the outputs collect

The owner added this rule on 2026-12-13 for filtered generation ("generate until"). A run **replaces** or **adds**:

- A run of a stage with no `each` and the event value `add: true` adds: `output` is the old output and then the new pictures of the run. A source stage, such as `Generate`, thus makes one more batch.
- A run of a stage whose sidecar has `each: true` adds when the settings part and the code part of `made` are the parts of its source hash and each picture of `taken` is still in `input`. `make` then gets only the pictures of `input` that `taken` does not hold, and `request.add` is `true`. `output` is the old output and then the new pictures. The event value `add` does not change a run of a stage with `each`.
- Each other run replaces: `make` gets the full input, and `output` is the pictures of the run.
- Each successful run writes `taken` with its full input, less each hash of `failed`.

A filter gives each picture that it drops in `dropped` of its result, with a reason. The run keeps such a picture in `runs` with the note `dropped`, so a view can show why it did not pass.

So one more batch of a source stage goes through each `each` stage after it as one round: each filter works only on the new pictures, and the pictures that pass collect in its output. A change of a setting of a filter, or a picture that leaves its input, makes its next run a full run. A stage with no `each`, such as the pipeline component or a stage that selects the best picture, always gets its full input.

The mode "keep going until N pictures reach stage X, with a limit of tries or of cost" is planned for the milestone `[WSH] Image stages and image kinds`, with the filter stage types (#2342). It needs no change of this model. One click of a person grants a ceiling of tries and of cost. The reconciler keeps the grant in memory only, counts the output of stage X after each round, and sends the next `run` with `add: true` to the generate stage inside the grant. A restart clears the grant, so a restart never starts a round that costs money. #2342 adds the path of the grant through the money gate (D15).

### D6. The reconciler keeps the rules

`attachPipelines` subscribes to the applied inputs of the hub. After each input, for each pipeline, it sends at most one input for each broken rule. A read of the product model folder that a watch starts is also a trigger of R7: it sends a hand edit to the hub as an applied input, so a hand edit of an asset file acts while the workbench runs. The owner decided on 2026-12-13 that this wiring stays ("Keep existing watcher plan").

- **R1, the feed.** The `input` of each stage is the `output` of the stage before it in the list (`[]` for the first). The `input` of the pipeline component is the `output` of the last stage (`[]` with no stage). The list here is the list after D1a: only enabled stages that pass the check. The reconciler sends one `store/write-fields` for each pipeline with each `input` that is wrong.
- **R2, the run.** A stage, or a pipeline component, that is out of date, that does not cost money, that has no working task, and whose source hash is not the hash of its last try, gets `update/send` with the event `run`.
- A stage that costs money never gets a run from the reconciler. The money gate refuses it also when a fault of the reconciler sends one (D15).

There is no automatic kind and no manual kind. A stage that does not cost money runs when it is out of date. A stage that costs money waits for its button.

**The last try.** The reconciler keeps, for each component, the source hash of the last run that it sent or that it saw in the part `tasks` (a working, a failed, or an interrupted entry: the hash of the props of the entry). It sends no second run for that hash. So a stage that failed, a stage that a person stopped, and a component whose script has no handler `run` wait for a change of their sources or for a click. A change of a source gives a new hash, and the reconciler tries one time again. The memory is in the process only: a restart tries each out-of-date stage that does not cost money one more time. A rewind clears the memory, and the reconciler then fills it from the part `tasks` of the state after the rewind.

The reconciler is idempotent. A rewind, a replay, an undo of a wish, and a hand edit of `state.json` leave a state that the same rules repair.

- The reconciler attaches to the hub with the source `reconciler` (`RECONCILER_SOURCE`). The undo of a wish does not count an input of this source as a later change. After the rewind, the reconciler sends the inputs again from the state.
- The change bar skips an input of this source too: its step is the change of the person before it.
- The undo of a wish counts no `bytes/` input as a later change. A change of a person that uses bytes also changes a model, and the undo counts that change.
- Alternative: each stage pushes through a field `next` that the actions keep. Rejected: the order would be in two places, and a hand edit breaks it.
- Alternative: the update subsystem sends an event to the holder of a reference, or a generic event to each component, and the components wire themselves. The owner moved this to its own milestone. The source hash is the truth in the two designs, so the reconciler can move there later with no change of the model.

The reconciler has two more rules, which D10 and D11 give: **R5** (each image asset has a pipeline entity) and **R7** (a picture that changed outside its pipeline). The numbers R3 and R4 are the rules of `2335` and `2336`. There is no rule R6: the size is a setting of the pipeline component (D9), so the source hash covers it.

### D7. The types of Wishem are in the package

`File` and `Pipeline` (and `Generate` and `Asset` of `2335`) have fixed IDs. Their scripts, sidecars, and views are in `image-pipeline/stages/`.

- Each process that loads the workbench scripts gets the option `builtInScripts`: a second folder that it loads with the scripts folder of the project. These are the workbench script process (the script host) and the task process, which runs each stage. A script of the project with the name or the component type of a built-in script is a load problem of the project script.
- An installed workbench has the stages folder in `node_modules`, where Node.js strips no types. The loader of `@thrashplay/wishem-scripts` strips the types of each `.ts` file of a load (the query `load`) under `node_modules` with `stripTypeScriptTypes` of `node:module` in its load hook. The checkout and the installed workbench load the same files.
- The digest of a script set is the digest of the code files of the scripts folder of the project, as `codeDigests` of the code part gives it. A built-in script is not in it. The digest of each script (`digests`) holds the built-in scripts too.
- These processes run under the permission model of Node.js. `scriptProcessOptions` adds a read path (`--allow-fs-read`) for the built-in folder and for the folders of the dependency closure of the package `image-pipeline`, for each process that loads the folder. The folder gets no write path. `scriptProcessOptions` finds the dependency closure from the `package.json` above the built-in folder; `construct-manager` gets no dependency on `image-pipeline`.
- The code check of the agent does not load the built-in folder: no tool writes a script of it.
- At the start, the workbench adds each missing definition of a type of Wishem, and each missing field, to the store `store` (`store/add-component-type`, `store/add-field`). The definition files of a project are data. The code is not in the project.
- The workbench model of the repository (`nodejs/wishem/workbench/model/definitions/`) holds the definition files of the types of Wishem, so a start of a checkout changes no file of the repository. A test compares these files with `builtInDefinitions`.
- `writeScript`, `editScript`, `writeView`, `editView`, `removeComponentType`, `addField`, and `removeField` refuse a type of Wishem with `The stage type <label> comes with Wishem and cannot be changed. Make a derived stage type.` For `Pipeline`, the text is `The type Pipeline comes with Wishem and cannot be changed.`

The owner confirmed on 2026-12-13 that the stage types of Wishem are in the package.

### D8. The stage type File

`File` does not cost money. Its setting `file` is a `bytes` field that accepts `image/*`. Its output is the picture of `file`, or no picture. It does not use its input.

### D9. The pipeline component gives the result, and holds the size

The owner decided on 2026-12-13: the result is part of the pipeline, not a stage, and the size is on the pipeline.

The type `Pipeline` has the standard fields (D3) and these fields:

| Field    | Type             | Kind    | What it holds                                                                                            |
| -------- | ---------------- | ------- | -------------------------------------------------------------------------------------------------------- |
| `stages` | `component-list` | Setting | The stages, in order. `requires`: the nine standard fields.                                              |
| `target` | `component`      | Setting | The image component of the product asset. `requires`: `bytes` that accepts `image/*`, `width`, `height`. |
| `width`  | `number`         | Setting | The width of the active picture, or no value.                                                            |
| `height` | `number`         | Setting | The height of the active picture, or no value.                                                           |
| `blank`  | `string`         | Setting | The color of the blank picture, as `#rrggbb`. No value reads as `#ff00ff` (magenta).                     |
| `pick`   | `string`         | Setting | The hash of the input that gives the result, or no value.                                                |
| `pushed` | `string`         | State   | The hash that the last run wrote into the asset.                                                         |

The script of `Pipeline` is made with `stage()`. It does not cost money. Its run gives the result:

- No input: an opaque picture of the color `blank`, of the size, or 32 by 32 with no size.
- One input or more: the input whose hash is `pick`, else the first.
- A size with the two values: a larger picture is cropped and a smaller picture is padded with transparent pixels, each about its centre. No picture is scaled. An empty size keeps the size of the input.
- The run always puts the result, so that each byte storage has it. It writes `bytes`, `width`, and `height` through `target` (the two size values of the pipeline component, or a clear for an empty size), and it writes `pushed` and its one `output`.
- A `target` that is not valid gives the problem `The asset of this pipeline is gone.` and no write through the reference.

The size goes one way: from the pipeline component into the image asset of the product, with the picture. The workbench does not read the size from the product. A person who changes `width` of the asset in the product changes nothing of the pipeline, and the next run of the pipeline writes the size again.

`pick`, `width`, `height`, and `blank` are settings, so a change of one of them changes the source hash, and the rule R2 runs the pipeline component. The field `target` is a setting for the source hash, but no tool and no action changes it after the pipeline is made.

An **image type** is a component type of the product with a `bytes` field that accepts an image and the `number` fields `width` and `height`. An **image asset** is an asset with a component of an image type. The type `Image` of a new project (`wishem new`) has the two fields. The thin image asset stays in the product: the game refers to it, and the built game holds only its picture.

The output of a pipeline component has the shape of the output of a stage: an `image-list` field `output`. So a reference picture and the source stage `Asset` of `2335` name a pipeline component or a stage component in one form.

### D10. Each image asset has a pipeline entity

The reconciler has the rule **R5**: each image asset of the product that no pipeline belongs to gets a pipeline entity. The reconciler copies the picture into the workbench byte storage and sends one `store/add-entity`: a `File` stage with `file`, `output`, `runs`, `taken`, and `made` of the current picture, and a pipeline component with `stages` (the one `File` stage), `target`, `input`, `output`, `runs`, `taken`, `made`, and `pushed`. Nothing is out of date after it, and the picture does not change. An asset with no picture gets an entity with only the pipeline component, which then runs.

So each path that makes an image asset gives a pipeline: the import of the page, `putImage` with `addAsset`, a task that adds an asset, and a hand edit of `state.json`. The import does not change. The action `newImageAsset` makes the asset and the entity in one plan, so its result names the entity at once.

The pipeline of R5 has no size. The size fields of the asset in the product keep their values until the first run of the pipeline.

The owner said on 2026-12-13 that no project of an earlier version must keep working. So the design has no read path for an image with no pipeline entity: until R5 ran, `readPipeline` gives no pipeline for the asset.

### D11. A picture that changed outside its pipeline

The pipeline is the source of the picture. The reconciler has the rule **R7**, for a settled pipeline whose asset has a picture that is not `pushed` of its pipeline component. It checks the rule after each applied input, at its start, and after each read of the product model folder that a watch started:

- When the list of the pipeline is exactly one `File` stage, the reconciler copies the new picture into the workbench byte storage and sets `file` of the `File` stage to it. The pipeline runs, and the result is the new picture (cropped or padded when the pipeline has a size). So a designer can edit the asset file of a plain image in a paint program. When `file` already holds the picture of the asset, the reconciler sends nothing for R7.
- Else the reconciler writes `pushed` into the asset again (`product/set-field`), and logs `wishem: the picture of <file> was changed outside its pipeline, and the result of the pipeline is written again`. The bytes of the other picture stay in the hidden store.

The page has no control for this case. The topic `image-pipeline` tells the agent to change a picture only through the pipeline tools.

### D12. The actions are pure functions

Each action reads the state and gives a plan: the hashes that the workbench byte storage needs from the product, and the inputs in order. `runPlan` copies the bytes and sends the inputs. The page and the agent give their own `PipelineHost`. An action gets the new IDs from its caller.

- `addStage` adds the component to the entity of the pipeline component, and writes `stages` with the new ID at `position`, or at the end.
- `removeStage` writes `stages` with no item of the stage, and then removes the component.
- `moveStage` is one write of `stages`.
- `setResult` writes `width`, `height`, `blank`, and `pick` of the pipeline component.
- `runStage` and `stopStage` with no `stage` act on the pipeline component.
- `keepOutput` is one write of `made` of a stage with its source hash (D4). It refuses a stage that is not out of date, a stage with an empty `output`, and a stage whose task works. It has no form for the pipeline component, which does not cost money.

No action has a special case for a last stage: each stage can be removed, moved, and turned off.

### D13. An asset that is gone

A pipeline whose `target` names no component keeps its entity. `readPipelines` does not list it. When an undo brings the asset back, the pipeline is there. `2336` removes such entities in the garbage collect.

### D15. The money gate

The owner decided on 2026-12-13: a stage type costs money when its script declares `secrets`, and the gate is in one place, for each path. A review of the first build found no gate: `update/send` checked no source, and the tool `runStage` checked no cost.

- **The place.** The update subsystem gets the option `isPerson: (source: string) => boolean`. With the option, it makes a task mark for a script whose sidecar has one secret or more only when the input is `update/send` and `isPerson` is `true` for the source of the input.
- An `update/send` of a different source for such a script is refused with `The script <name> uses a secret. Only an action of a person starts its task.`
- Each other event (`start`, `changed`, the `changed` of a task result, an event of the clock) makes no mark for such a script. The handler does not run, and no fault is held.
- So the reconciler, a start after a restart, a replay, a rewind, an undo, and a write of a different script never start a task that can read a secret. A replay applies the recorded `update/send` of a person again, and the task runner runs no task of a replay, as before.
- **The persons.** The start of the workbench gives `isPerson`: `true` for the input source of a page, for the source of a wish, and for the source of `call-tools.ts`. It is `false` for each other source, also `reconciler`.
- **The agent.** The tool `runStage` asks the designer before it sends the event to a stage that costs money, with the question path of `addPackage`: `Run <stage> of <file of the asset>? This stage costs money.`, and with the price when the stage type has `cost`. A refusal gives the error result `The designer did not approve the run.` and no input. Each run asks. `2335` adds the estimate of `Generate` to the question.
- **The page.** A view sends a run with `ViewTools.send`. `2333` lets the page send the event for a script with a secret only during a user activation of the browser, so that code of a view cannot start a run with no click. The owner decided this on 2026-12-14.
- **The scope.** A construct whose update subsystem gets no `isPerson` has no gate, as before. Only the workbench construct gives it. The owner decided on 2026-12-14: the product constructs get the gate in a later change.
- The key `cost` of the sidecar gives only the price on the button. `StageView.cost` is `true` when the script has a secret.
- For "generate until" (#2342): the grant of one click is in the memory of the reconciler only (D14).

### D16. The field type component-list

The model gets the field type `component-list`: an ordered list of distinct component IDs. `stages` of a pipeline component is its first use.

- A value is a list of strings, each with the prefix `c_` and a UUID in lowercase. A value that is not a list, an item of a different form, and one ID two times make the model incorrect, so the store refuses the write.
- The field MAY have `requires`: a list of requirement items, as the `requires` of a `component` field. An item of the value whose target is missing, or does not meet the requirement, is a warning of the validation, as for a `component` field. A reader skips such an item.
- The validation finds the target of an item as it finds the target of a `component` value: in the model first, and then in the models of `targets`.
- A removal of a component does not depend on a list that names it. The item stays, and a reader skips it.
- The type of a `component-list` prop in a script and in a view is `readonly string[]`. `ref` and `through` do not take a `component-list` prop.
- The inspector shows a `component-list` field as a read-only list (see "UI"). The owner selected this form on 2026-12-14.
- The check of a cycle of component references does not follow a `component-list` value.

### D17. A tool can wait for a settled pipeline

The tool `readPipeline` takes the optional `wait`. With `wait`, it gives its result when the pipeline is settled, and at the latest after `timeout` seconds (default 60, at most 900), with `settled` `false`. It sends no input. So a caller reads the result of an action after the reconciler did its work, and does not need a run of its own. The tool `runStage` refuses a component whose task works, as before. In the first build, the test guide used `runStage` of the result to wait, and the reconciler ran the result first, so the step failed.

## Interfaces

### The interfaces of the field type and of the gate

`@thrashplay/wishem-core` (`src/model.ts`):

```ts
export type FieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'reference'
  | 'reference-list'
  | 'bytes'
  | 'asset'
  | 'asset-list'
  | 'image-list'
  | 'component'
  | 'component-list'

// FieldDefinition.requires: on a `component` field and a `component-list` field, the fields that each target must have.
```

`@thrashplay/wishem-update` (the options of the update subsystem):

```ts
export interface UpdateOptions {
  // … the options of today
  /** True for the source of an action of a person. With it, a script with a secret gets a task only from `update/send` of such a source. */
  readonly isPerson?: (source: string) => boolean
}
```

### The interfaces of a stage script

`@thrashplay/wishem-scripts` (`src/stage.ts`, `src/types.ts`, `src/sidecar.ts`, `src/code-hash.ts`):

```ts
export interface StageSidecar {
  readonly state?: readonly string[]
  /** The price of one run in US dollars, for the run button. */
  readonly cost?: number
  readonly from?: string
  /** The stage works on each picture alone. */
  readonly each?: boolean
  /** The label of the run button of a stage that costs money. At most 24 characters. */
  readonly action?: string
  /** The prop names of the `image-list` settings that hold reference pictures. */
  readonly references?: readonly string[]
}

export interface ScriptSidecar {
  readonly componentType: Id
  readonly props: PropMap
  readonly secrets?: readonly string[]
  readonly stage?: StageSidecar
}

export type PictureNotes = Readonly<Record<string, string | number | boolean>>

/** A picture that a stage gets. Each picture of `runs` has `label`: `<name of this stage> <run>.<number>`. A picture of `input` or of a setting has no `label`. */
export interface StagePicture {
  readonly image: string
  readonly label?: string
  readonly notes: PictureNotes
}

export interface StageRequest<S> {
  readonly input: readonly StagePicture[]
  readonly settings: Readonly<S>
  /** The values of the event `run`. */
  readonly values: EventValues
  readonly runs: readonly StagePicture[]
  /** The number of this run. */
  readonly run: number
  /** The run adds to the output. For a stage with `each`, `input` then holds only the new pictures. */
  readonly add: boolean
}

/** A picture that a stage gives: new bytes, or the hash of a picture that it got. */
export interface MadePicture {
  readonly image: Uint8Array | string
  /** Default: `image/png`. */
  readonly mediaType?: string
  readonly notes?: PictureNotes
}

export interface StageOutcome<S, R extends object = ScriptRefs> {
  readonly pictures: readonly MadePicture[]
  /** Input pictures that the stage keeps out of its output, each with the reason. */
  readonly dropped?: readonly { readonly image: string; readonly reason: string }[]
  /** Input pictures that this run did not handle. The next run gives them to `make` again. */
  readonly failed?: readonly string[]
  readonly problem?: string
  /** The price of this run in US dollars. */
  readonly spent?: number
  /** Settings and state of the stage to write. `null` clears a prop. */
  readonly write?: { readonly [K in keyof S]?: S[K] | null }
  readonly through?: { readonly [K in keyof R]?: { readonly [P in keyof R[K]]?: R[K][P] | null } }
}

export interface PngImage {
  readonly width: number
  readonly height: number
  /** RGBA, 8 bits for each channel, rows from the top. */
  readonly data: Uint8Array
}

export interface StageContext<R extends object = ScriptRefs, Secrets extends string = never> extends Omit<Lookups, 'bytes'> {
  readonly self: ScriptSelf
  readonly bytes: TaskBytes
  readonly fetch: TaskFetch
  readonly secrets: Readonly<Record<Secrets, string>>
  readonly signal: TaskSignal
  progress(message: string): void
  ref<K extends keyof R & string>(name: K): Readonly<R[K]> | undefined
  readonly png: { decode(data: Uint8Array): PngImage; encode(image: PngImage): Uint8Array }
}

/** The sidecar of the script of the task: its prop names, its key stage, and its code hash. runTask sets it. */
// member of TaskContext:
readonly sidecar?: { readonly props: readonly string[]; readonly stage?: StageSidecar; readonly code?: string }

export const stage: <S extends object, R extends object = ScriptRefs, Secrets extends string = never>(
  make: (
    request: StageRequest<S>,
    context: StageContext<R, Secrets>,
  ) => StageOutcome<S, R> | Promise<StageOutcome<S, R>>,
  options?: TaskOptions,
) => Script<Record<string, PropValue>, 'run', R, Secrets>

/** The source hash of the props of a stage: each setting, `input`, and the code hash. The caller gives a key for each prop name of the sidecar, with `null` for no value. */
export const stageMark: (
  props: Readonly<Record<string, PropValue>>,
  state?: readonly string[],
  code?: string,
) => string

/** The code hash of one script: `fnv1a64-` and 16 digits over the files that the digest of the script covers. No Node.js API. */
export const codeHash: (files: Readonly<Record<string, string>>, script: string) => string

/** The labels of the standard fields, and the reserved note names. */
export const STAGE_FIELDS: readonly ['name', 'input', 'output', 'runs', 'run', 'made', 'taken', 'problem', 'spent']
export const RESERVED_NOTES: readonly string[]
/** The reserved notes that make cannot give. */
export const PIPELINE_NOTES: readonly string[]
```

`LoadedScript` of `@thrashplay/wishem-scripts` gets `code: string`, the code hash that the loader computes from the files of the load.

### The interfaces of the read functions

`@thrashplay/wishem-image-pipeline` (root entry, no Node.js API):

```ts
export const FILE_TYPE: Id
export const PIPELINE_TYPE: Id
export const builtInDefinitions: readonly ComponentTypeDefinition[]

export interface StageType {
  readonly componentType: Id
  readonly label: string
  readonly builtIn: boolean
  readonly stage: StageSidecar
  readonly props: PropMap
  /** The script has one secret or more. */
  readonly cost: boolean
  /** The code hash of the script. */
  readonly code: string
}

/** The stage types, and the type `Pipeline`, of a record of the files of a scripts folder. */
export const stageTypesOf: (
  files: Readonly<Record<string, string>>,
  definitions: readonly ComponentTypeDefinition[],
  builtIn: boolean,
) => readonly StageType[]

export interface PipelineState {
  readonly product: Model
  readonly workbench: Model
  /** The part `tasks`. */
  readonly tasks: unknown
  /** The stage types, and the type `Pipeline`. */
  readonly stageTypes: readonly StageType[]
}

/** What a stage and a pipeline component have in common. */
export interface RunView {
  readonly component: Id
  readonly outOfDate: boolean
  /** Out of date, and only the code part of the source hash differs. */
  readonly codeChanged: boolean
  readonly status: 'idle' | 'working' | 'failed' | 'interrupted'
  readonly progress?: string
  readonly error?: string
  readonly problem?: string
  readonly input: readonly StagePicture[]
  readonly output: readonly StagePicture[]
  readonly runs: readonly StagePicture[]
  readonly spent: number
}

export interface StageView extends RunView {
  readonly type: Id
  readonly typeLabel: string
  readonly name: string
  readonly builtIn: boolean
  /** The script of the type has a secret. */
  readonly cost: boolean
  /** `cost` of the sidecar, in US dollars. */
  readonly price?: number
  readonly enabled: boolean
  readonly settings: readonly { field: Id; name: string; type: FieldType; value: FieldValue | undefined }[]
}

export interface PipelineView {
  readonly asset: Id
  /** The image component of the asset. */
  readonly target: Id
  readonly entity: Id
  readonly active?: string
  readonly size: { readonly width?: number; readonly height?: number }
  /** The color of the blank picture. */
  readonly blank: string
  /** The hash of the input that gives the result. */
  readonly pick?: string
  /** The pipeline component: its run, its input, and its pictures. */
  readonly result: RunView
  readonly settled: boolean
  /** Each item of `stages` that is a stage, also a disabled one, in order. */
  readonly stages: readonly StageView[]
  readonly problems: readonly string[]
}

/** The first image type of the definitions of the product, or no value. */
export const imageType: (product: Model) => ComponentTypeDefinition | undefined
export const readPipeline: (state: PipelineState, asset: Id) => PipelineView | undefined
export const readPipelines: (state: PipelineState) => readonly PipelineView[]
/** The source hash of a stage component or of a pipeline component, with `stageMark` of `@thrashplay/wishem-scripts`. */
export const componentMark: (component: Component, type: StageType) => string
```

### The interfaces of the actions and of the reconciler

`@thrashplay/wishem-image-pipeline` (root entry, no Node.js API):

```ts
export type Plan =
  | {
      readonly ok: true
      readonly copy: readonly string[]
      readonly inputs: readonly Input[]
      readonly made: Readonly<Record<string, Id>>
    }
  | { readonly ok: false; readonly problem: string }

export type NewId = (kind: 'asset' | 'entity' | 'component' | 'componentType' | 'field') => Id

export const actions: {
  newImageAsset(
    state: PipelineState,
    args: { source: 'empty' | 'file'; file?: string; name?: string },
    newId: NewId,
  ): Plan
  /** The inputs of the rule R5 for one asset. The reconciler uses it. */
  adopt(state: PipelineState, asset: Id, newId: NewId): Plan
  setResult(
    state: PipelineState,
    args: { asset: Id; width?: number | null; height?: number | null; blank?: string | null; pick?: string | null },
  ): Plan
  addStage(state: PipelineState, args: { asset: Id; type: Id; position?: number }, newId: NewId): Plan
  removeStage(state: PipelineState, args: { asset: Id; stage: string }, newId: NewId): Plan
  moveStage(state: PipelineState, args: { asset: Id; stage: string; position: number }, newId: NewId): Plan
  setStage(
    state: PipelineState,
    args: {
      asset: Id
      stage: string
      enabled?: boolean
      name?: string
      settings?: Readonly<Record<string, FieldValue | null>>
    },
    newId: NewId,
  ): Plan
  /** With no `stage`: the pipeline component. */
  runStage(state: PipelineState, args: { asset: Id; stage?: string; values?: EventValues }, newId: NewId): Plan
  stopStage(state: PipelineState, args: { asset: Id; stage?: string }): Plan
  /** Writes the source hash of the stage into `made`. Sends no event. */
  keepOutput(state: PipelineState, args: { asset: Id; stage: string }): Plan
  selectOutput(
    state: PipelineState,
    args: { asset: Id; stage: string; pictures: readonly string[] },
    newId: NewId,
  ): Plan
}

export interface PipelineHost {
  submit(input: Input): Promise<InputOutcome>
  /** Makes the workbench byte storage hold the bytes of a hash of the product. */
  copyBytes(hash: string): Promise<void>
}
export const runPlan: (
  plan: Plan,
  host: PipelineHost,
) => Promise<{ ok: true; seq: number } | { ok: false; problem: string }>

export interface AttachPipelinesOptions {
  readonly reader: HubReader
  readonly input: InputPort
  readonly stageTypes: () => readonly StageType[]
  /** Makes the workbench byte storage hold the bytes of a hash of the product. For R5 and R7. */
  readonly copyBytes: (hash: string) => Promise<void>
  readonly newId: NewId
  readonly log: (line: string) => void
}
export const attachPipelines: (options: AttachPipelinesOptions) => { close(): void; idle(): Promise<void> }
```

`stage` of an action argument is the component ID or the `name` of the stage. `pictures` of `selectOutput` are labels or hashes of the `runs` of the stage. A value `null` of `setResult` clears the field.

`@thrashplay/wishem-image-pipeline/node`: `stagesFolder`, and `readStageFiles(): Promise<Record<string, string>>`, the text of each code file of the stages folder, for `stageTypesOf`.

`construct-manager`: the option `builtInScripts?: string` of `startScriptHost`, of `startTaskProcess`, and of `scriptProcessOptions` (the read paths). `workbench-app/scripts/start.ts` passes `stagesFolder` of `@thrashplay/wishem-image-pipeline/node` to the script host and to the task process, and gives `isPerson` to the update subsystem of the workbench construct.

## Data Model

The pipeline uses the model folder of the workbench. No store and no file form changes. The model gets one field type.

```mermaid
erDiagram
  ProductAsset ||--|| ImageComponent : has
  PipelineEntity ||--|| PipelineComponent : has
  PipelineEntity ||--o{ StageComponent : has
  PipelineComponent ||--o{ StageComponent : "stages, in order"
  StageComponent }o--|| StageType : "is of"
  StageComponent ||--o{ Picture : "runs, output, input"
  PipelineComponent ||--o{ Picture : "runs, output, input"
  PipelineComponent ||--|| ImageComponent : "target, writes bytes and size"
  ImageComponent {
    string bytes "the active picture"
    number width
    number height
  }
  PipelineComponent {
    list stages "component-list"
    number width
    number height
    string blank
    string pick
    string made
  }
  StageComponent {
    string name
    string made
    number run
  }
  Picture {
    string image "hash"
    number run
    number number
  }
```

New: `PipelineEntity`, `PipelineComponent`, `StageComponent`, `StageType`, `Picture` (each is data of the existing model: an entity, a component, a component type with a sidecar, and an item of an `image-list` value), and the field type `component-list`. Not changed: `ProductAsset`. `ImageComponent` is a component of an image type, with `width` and `height`.

```mermaid
stateDiagram-v2
  [*] --> OutOfDate : added
  OutOfDate --> Working : run (a person or the agent, or the reconciler for a stage that does not cost money)
  Working --> Current : the result writes made = source hash
  Working --> OutOfDate : a setting or the input changed during the run
  Working --> Waiting : error, stop, or time limit
  Waiting --> Working : run of a person, or a change of a source
  Current --> OutOfDate : a setting, the input, or the code of the type changes
  Current --> Disabled : disable
  OutOfDate --> Disabled : disable
  Disabled --> OutOfDate : enable
```

`Waiting` is a stage that is out of date and whose source hash is the hash of its last try. A stage that costs money goes from `OutOfDate` to `Working` only by a run of a person.

## Main flow

```mermaid
sequenceDiagram
  participant Caller as Page or agent tool
  participant Hub
  participant Rec as Reconciler
  participant Run as Task process
  participant Product as Store product

  Caller->>Hub: store/set-field File.file = H1
  Hub-->>Rec: applied
  Rec->>Hub: update/send run to File (R2)
  Hub->>Run: task run of File
  Run-->>Hub: tasks/result output [H1], made M1
  Hub-->>Rec: applied
  Rec->>Hub: store/write-fields Pipeline.input = [H1] (R1)
  Hub-->>Rec: applied
  Rec->>Hub: update/send run to Pipeline (R2)
  Hub->>Run: task run of Pipeline
  Run-->>Hub: tasks/result output [H2], pushed H2, through target bytes = H2 and the size
  Hub->>Product: product asset bytes = H2
  alt the run of a stage fails
    Run-->>Hub: tasks/result error
    Note over Rec: no new run until the source hash of the stage changes
  else the reconciler sends run to a stage that costs money (a fault)
    Hub-->>Rec: refused: only an action of a person starts its task
  end
```

## Failure Modes

| Failure                                                                       | Behavior                                                                                                          | Recovery                                                    |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A run of a stage fails, or a person stops it                                  | The entry of the task is `failed`. The stage is out of date. The reconciler sends no new run for that hash.       | A change of a setting or of the input, or `runStage`.       |
| A run fails for a part of its pictures                                        | `make` gives the pictures that it has and `problem`. The run is successful.                                       | `runStage` again.                                           |
| A component of the list has no handler `run`                                  | The hub refuses the run of the reconciler. The reconciler logs one line and sends no second run for that hash.    | A wish corrects the script.                                 |
| The hub refuses a feed or a run of the reconciler                             | One log line. The next applied input checks the rules again.                                                      | None needed.                                                |
| Two applied inputs in a short time                                            | The reconciler works in one queue and reads the state at the time of each check.                                  | None needed.                                                |
| A setting changes while the run works                                         | The result writes the old hash. The stage is out of date, and a stage that does not cost money runs again.        | None needed.                                                |
| A rewind to between a result and its feed                                     | The reconciler sends the feed again.                                                                              | None needed.                                                |
| A restart of the workbench while a task worked                                | The entry is `interrupted`. A stage that does not cost money runs one time again. A stage that costs money waits. | A person presses the run button of the stage that waits.    |
| An `update/send` of a source that is not a person, for a script with a secret | The hub refuses the input. No task starts.                                                                        | None needed. This is the gate.                              |
| The product asset is removed                                                  | The run gives the problem of D9. `readPipelines` does not list the pipeline.                                      | An undo brings the asset and the pipeline back.             |
| The list names a component that is not a stage                                | `readPipeline` skips the item and gives the problem of D1a.                                                       | A person or the agent corrects the list.                    |
| A copy of bytes of a plan fails                                               | `runPlan` sends no input and gives the problem.                                                                   | The caller tries again. A copy is idempotent.               |
| An input of a plan is refused after an earlier input                          | `runPlan` stops and gives the problem with the number of applied inputs.                                          | The designer undoes, or the agent reads the pipeline again. |
| The copy of the picture for R5 or R7 fails                                    | The reconciler sends no input for that asset and logs one line.                                                   | The next applied input tries again.                         |
| Two reconcilers on one hub                                                    | Not supported. `attachPipelines` is attached one time, by the start of the workbench.                             | None.                                                       |

The feed, the run event for one source hash, a copy of bytes, and the rules R5 and R7 are idempotent. `addStage` is not: a second call adds a second stage.

## Examples

```json
{ "tool": "addImageAsset", "arguments": { "source": "file", "file": "sha256-41ae…", "name": "ship" } }
→ { "ok": true, "asset": "a_3f9c21d0-…", "pipeline": "e_77ab0e12-…" }

{ "tool": "readPipeline", "arguments": { "asset": "a_3f9c21d0-…", "wait": true } }
→ { "asset": "a_3f9c21d0-…", "entity": "e_77ab0e12-…", "active": "sha256-9d1c…", "size": {}, "blank": "#ff00ff", "settled": true,
    "result": { "outOfDate": false, "status": "idle", "output": [{ "label": "Result 1.1", "image": "sha256-9d1c…" }] },
    "stages": [
      { "name": "File", "type": "File", "cost": false, "enabled": true, "outOfDate": false, "status": "idle",
        "settings": { "file": "sha256-41ae…" }, "output": [{ "label": "File 1.1", "image": "sha256-41ae…", "width": 32, "height": 32 }] } ] }

{ "tool": "setResult", "arguments": { "asset": "a_3f9c21d0-…", "width": 16, "height": 16 } }
→ { "ok": true, "seq": 431 }

{ "tool": "setResult", "arguments": { "asset": "a_3f9c21d0-…", "width": 16 } }
→ error: "width: The size is not from 1 to 1024 pixels."

{ "tool": "keepOutput", "arguments": { "asset": "a_3f9c21d0-…", "stage": "Generate" } }
→ { "ok": true, "seq": 440 }

{ "tool": "keepOutput", "arguments": { "asset": "a_3f9c21d0-…", "stage": "File" } }
→ error: "stage: The stage File is not out of date."

{ "tool": "writeScript", "arguments": { "target": "workbench", "name": "File", "code": "…" } }
→ error: "name: The stage type File comes with Wishem and cannot be changed. Make a derived stage type."
```

The refusal of the gate, as an outcome of the hub:

```json
{ "type": "update/send", "payload": { "component": "c_5e1a…", "name": "run" } }   (source: reconciler)
→ { "ok": false, "reason": "refused", "problems": [{ "message": "The script Generate uses a secret. Only an action of a person starts its task." }] }
```

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                                                                                                                                                            |
| -------------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-image-pipeline`    | private (new)        | minor | The model, the actions, the reconciler, the types `File` and `Pipeline`.                                                                                                                                                       |
| `@thrashplay/wishem-core`              | private              | minor | The field type `component-list`.                                                                                                                                                                                               |
| `@thrashplay/wishem-scripts`           | private              | minor | `stage()`, the key `stage` of a sidecar, `codeHash`, the built-in folder of a load, the type of a `component-list` prop.                                                                                                       |
| `@thrashplay/wishem-update`            | private              | minor | The task context gives the sidecar of the script. The option `isPerson` and the money gate.                                                                                                                                    |
| `@thrashplay/wishem-renderer-react`    | private              | minor | The type of a `component-list` prop in a view.                                                                                                                                                                                 |
| `@thrashplay/wishem-construct-manager` | private              | minor | The option `builtInScripts` of the script host, of the task process, and of the read paths.                                                                                                                                    |
| `@thrashplay/wishem-agent`             | private              | minor | The eleven tools, the question of `runStage`, the refusals, the topic `image-pipeline`, the system prompt, the field type in the schemas and the guide.                                                                        |
| `@thrashplay/wishem-workbench-app`     | private              | minor | The start: the definitions, the built-in scripts, the reconciler, and `isPerson`. The field row of a `component-list` field.                                                                                                   |
| `@thrashplay/wishem`                   | private              | minor | The archive holds the new package. The type `Image` of a new project has `width` and `height`.                                                                                                                                 |
| `@thrashplay/wishem-workbench`         | private              | patch | The workbench model of the repository holds the definitions of `File` and `Pipeline`.                                                                                                                                          |
| `@thrashplay/wishem-docs-check`        | private              | patch | The package dependency view has a new package.                                                                                                                                                                                 |
| Dependents (one changeset, patch)      | private              | patch | Each other package that depends on a changed package, as the changeset tool lists them: `-command`, `-product-build`, `-three-renderers`, `-pixi-page`, `-renderer-godot`, `-trial-game`, and each other dependent of `-core`. |

No published package changes. The new package and its dependencies change the package dependency view, so the task that adds the package runs `render.mjs`. `@thrashplay/wishem-core` is a dependency of each Wishem package: the task that changes it lists each dependent in its changeset, as the changeset tool gives them.

## UI

This change has one UI part: the field row of a `component-list` field in the inspector. The image tab is in `2333`.

- **Option A (selected by the owner, 2026-12-14):** a read-only list. Each item shows the text that the select of a `component` field shows for that component (the name of its entity, and the label of its type). An item with no target shows `Not found` in the muted role. The row has no control. The image tab of `2333` and the pipeline tools change `stages`.
- **Option B:** a list control as a `reference-list` field has, with add, remove, and move. Not selected: `stages` has rules that a generic control does not know (D1a).

```
 Stages      ship · File
             ship · Flip
             Not found
```

- Components and tokens: the row is a new branch of `FieldRow`. It uses the list style of the read-only `image-list` row and the text roles of the toolkit. No new token and no raw colour.
- States: empty (`No components.`); three items; an item with no target; 12 items (the first 8 show, with `Show all 12`, as each list of the page); light and dark.
- Narrow viewport: at 320 pixels the label is above the list, as for each list row.
- Keyboard and focus: the row has no control and takes no focus. `Show all <count>` is a button.

## The built branch

The first build of this change is on the branch `2332-apply` (Tasks 1 to 7 of the first plan). The rework tasks (Tasks 8 to 15 of `tasks.md`) change that branch. The implementer keeps each part that this table does not name as changed.

| Part of the build                                                                                                   | State          | What changes                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts`: `png.ts`, the loader with `builtInScripts`, the type strip under `node_modules`, the digests, `check.ts` | Stays          | Nothing.                                                                                                                                                                                                              |
| `scripts`: `stage.ts`, `sidecar.ts`, `types.ts`                                                                     | Small rework   | The key `stage` has no `run`; `cost` is a number; the source hash gets the code part; `context.sidecar.code`; the types of `write` and `through` take `null`; the reserved note `follows` takes the place of `asset`. |
| `update`: `run-task.ts` (the sidecar of the task context)                                                           | Small rework   | It sets `code`.                                                                                                                                                                                                       |
| `update`: the marks of `update.ts`, `send.ts`                                                                       | New            | The option `isPerson` and the gate.                                                                                                                                                                                   |
| `core`, `renderer-react`, `scripts/src/script-types.ts`, `FieldRow`                                                 | New            | The field type `component-list`.                                                                                                                                                                                      |
| `construct-manager`: the option `builtInScripts`, the read paths, the tests of the permission model                 | Stays          | Nothing.                                                                                                                                                                                                              |
| `image-pipeline`: `mark.ts`, `run-plan.ts`, `stages/File.ts`, `stages/result-picture.ts`, `src/node.ts`             | Stays          | `mark.ts` passes the code hash. `result-picture.ts` gets the color of the blank picture.                                                                                                                              |
| `image-pipeline`: `ids.ts`, `definitions.ts`, `stage-types.ts`, `stages/Result.ts`, `stages/Result.script.json`     | Rework         | `Result` becomes `Pipeline` (the same type ID and field IDs; new fields `stages`, `width`, `height`, `blank`; no `sized`). `stageTypesOf`.                                                                            |
| `image-pipeline`: `read.ts` and its tests                                                                           | Rework         | A pipeline is found by its pipeline component; the list, the check of D1a, `result`, `codeChanged`; no kind `run`; no `sized`.                                                                                        |
| `image-pipeline`: `actions.ts` and its tests                                                                        | Rework         | The list in `newImageAsset`, `adopt`, `addStage`, `removeStage`, `moveStage`; `setResult` in the place of `setAssetSize`; no refusal for a result stage.                                                              |
| `image-pipeline`: `reconciler.ts`, `test/hub.ts`, and its tests                                                     | Rework         | R1 by the list and with the pipeline component; R2 with the last try and the cost; no R6 and no value `size`; R5 and R7 by the pipeline component.                                                                    |
| `agent`: `tools/pipeline.ts`, `schemas.ts`, and their tests                                                         | Rework         | `setResult`; `wait` of `readPipeline`; the optional `stage`; the question of `runStage`; the result of `readPipeline`.                                                                                                |
| `agent`: the refusals of the code tools, `runner/undo.ts`, `changes/last-step.ts`, `read-code.ts`                   | Stays          | The refusal names `Pipeline` in the place of `Result`.                                                                                                                                                                |
| `agent`: `guide/image-pipeline.md`, `prompt/system.md`                                                              | Rework         | The terms and the example calls.                                                                                                                                                                                      |
| `workbench-app`: `scripts/pipelines.ts`, `scripts/start.ts`, `src/start.image-pipeline.test.ts`                     | Rework         | `stageTypesOf` with the code hash; `isPerson`; the steps of the test guide.                                                                                                                                           |
| `workbench-archive`: the archive rules, `new-project.ts`; `product-build`: `module-check.ts`                        | Stays          | Nothing.                                                                                                                                                                                                              |
| `docs/`: glossary, concepts, designer guide, architecture document, roadmap; the README files                       | Rework of text | The terms: pipeline component, source hash, costs money. No result stage, no automatic and manual.                                                                                                                    |

Gone from the build: the rule R6, the state field `sized`, the event value `size` of a run of the result, the memory of a failed pair of a mark and a size, the three refusals for the result stage, `setAssetSize`, and the entry `run` of the key `stage`.

## Risks / Trade-offs

- The reconciler sends inputs after an applied input, so the record has more inputs, and a state between a result and its feed exists for a short time. The page reads `settled` of `readPipeline`.
- `runs` grows with each new picture. One item is about 150 bytes in the model, and each picture is a byte file of the workbench model folder. `2336` gives the removal and the garbage collect.
- The definitions of the types of Wishem are in the model of the project. A later version of Wishem can add a field. It never removes or renames one.
- A stage script runs in the task process, so each run costs the start of a task. A pipeline of many stages runs them one after the other.
- The code hash of a script covers each helper file of its scripts folder, as the digest of a script does. So a change of one helper file of a project puts each stage of each stage type of the project out of date. An update of Wishem that changes a file of the stages folder puts each stage of a type of Wishem out of date: each `File` stage and each pipeline component runs one time, and each stage that costs money shows out of date until a person runs it or presses `Keep the output` (D4).
- The gate takes each `update/send` of a page as an action of a person. `2333` closes the path of a view that sends with no click.
- A test or a script that sends `update/send` to a script with a secret from a source that is not a person is refused after this change. Task 10 finds each such test of the repository and gives it a person source.
- A component of the list whose script has no handler `run` stays out of date with no task entry, so its pipeline is never settled, and `readPipeline` with `wait` ends at its limit. `readPipeline` gives no problem for it in this change.
- A new field type changes `@thrashplay/wishem-core`, which each package depends on. The type is additive: no value of an existing model changes.
- Not verified against code, for the plan review: that the loader has the text of each helper file at the load (for `codeHash`), and the exact source IDs of a wish and of `call-tools.ts` (for `isPerson`).

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- A rework task changes the tests of the first build first: change the test to the new rule, show its failing run, then change the code. Remove a test only when its rule is gone, and name each removed test in the report.
- A test of the model and of the actions uses plain model objects and no hub.
- A test of the reconciler uses a real hub with the stores `store` and `product` and a fake task runner that answers a `run` with a result. It waits on `idle()`, never on a fixed time.
- A test of `stage()` calls the handler with a fake task context and checks the writes.
- A test of the gate uses a real hub with the update subsystem and checks the part `tasks` and the outcome of the input.
- A test of the start uses real processes, in the form of `workbench-app/src/start.*.test.ts`, with the script `scripts/call-tools.ts`. Each limit is at least 3 times the expected time. No process stays after a pass or a failure.
- Each time limit of a test with real processes or a browser is at least 3 times the expected time. Each wait has its own limit below the limit of the test. No process stays after a pass or a failure.
- Run each test with real processes five times in a row, each in a slot. Three runs are plain. Two runs are under load (`under-load.mjs`).
- A test of an agent tool checks the record: the type, the payload, and the source of each input.
- Each new style guide specimen gets an entry in the axe test of its specimen file. Only CI compares screenshots.

## The test guide

Each result is the result after this change. Each step uses the root of the worktree and Node.js 26. Run each lint, test, and build command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-image-pipeline exec vitest run`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-scripts exec vitest run src/stage.test.ts src/sidecar.test.ts src/code-hash.test.ts`. Result: each test passes.
3. Make a new project in a temporary folder with the launcher (`wishem new`), and write a file of calls for `nodejs/wishem/workbench-app/scripts/call-tools.ts`: `putImage` (target `workbench`, 4 by 2 pixels), `addImageAsset` with `source: "file"` and the hash, `readPipeline` of the asset with `wait: true`, `setResult` with `width` 2 and `height` 2, `readPipeline` of the asset with `wait: true`, `addImageAsset` with `source: "empty"`, `readPipeline` of the new asset with `wait: true`, `putImage` (target `product`, 3 by 3 pixels), `addAsset` with one `Image` component and that hash, and `readPipeline` with no argument. Each `readPipeline` with `wait` has its own limit below the limit of the test.
4. Run the calls with the model, the product, and the scripts of the project. Result: each call has a line `ok`.
5. Read the pipeline in the result of the second `readPipeline`. Result: `settled` is `true`, nothing is out of date, `size` is 2 by 2, and the active picture is 2 by 2 pixels. The asset file of the first asset in `product/model/assets/` is a PNG file of 2 by 2 pixels, and the image component of the asset in `product/model/state.json` has `width` 2 and `height` 2. The pipeline component in `workbench/model/state.json` has `width` 2 and `height` 2, and its `stages` holds the ID of the `File` stage.
6. Read the pipeline in the result of the third `readPipeline`. Result: the pipeline has no stage, and the active picture is 32 by 32 pixels of `#ff00ff`.
7. Read the result of the last `readPipeline`. Result: three lines. The third asset, which `addAsset` made, has a pipeline with one stage (the rule R5), and its picture is the picture of 3 by 3 pixels.
8. Run `ls` on `workbench/scripts` of the project. Result: the folder holds no file `File.ts` and no file `Pipeline.ts`.
9. Build the product of the project (`wishem build`). Result: the build holds three image files, and no file of `workbench/model/bytes/`.
10. Stop the workbench. Save a different PNG file over the asset file of the third asset, and start the workbench with one call `readPipeline` for that asset with `wait: true`. Result: `file` of its `File` stage is the new picture, and the active picture is the new picture (the rule R7).
11. While the workbench runs, save one more PNG file over the asset file of the third asset, and call `readPipeline` for that asset until `settled` is `true` and `file` of the `File` stage changed, with its own limit. Result: `file` of its `File` stage and the active picture are the new picture (the rule R7).
12. Start the workbench of the checkout with the product of a new project (`--product`), stop it, and run `git status --short nodejs/wishem/workbench`. Result: no line.
13. Run `pnpm --filter @thrashplay/wishem-update exec vitest run src/gate.test.ts`. Result: each test passes: a script with a secret gets a task from `update/send` of a person source, and gets none from `update/send` of the source `reconciler`, from `start`, and from `changed`.

Steps 3 to 12 are the test `workbench-app/src/start.image-pipeline.test.ts`.
