# Design

The delta specs hold each rule in full. `design-record.md` holds the decisions that were not taken, and the notes and the unchanged interfaces of the first build.

## Context

- An image asset is an asset of the product with a `bytes` value in a field that accepts an image. The product model has no other data about the picture.
- The workbench construct has one hub with the stores `store` (the workbench model) and `product`, and the byte indexes `bytes` and `product-bytes`. A store refuses a value whose hash is not in its own byte index.
- A task (`task()`) runs for a component in the task process, with the network, the secrets, `bytes.put`, and `bytes.get`. A task put goes to each byte storage of the construct. A write `through` of a task result of the workbench can write into the product.
- The model has the field type `component` (one component ID, with `requires`) and no field type for a list of components.
- The update subsystem makes a task mark for each task handler of an event. It does not look at the source of the input or at the secrets of the script.
- The owner changed the model on 2026-12-13 (#2330), after a first build of this change on the branch `2332-apply`. This design holds the changed model. Tasks 8 to 15 change that branch.

## The milestone

Five changes make release 1 of the image pipeline, and this design holds the model that each of them uses: `2332-image-pipeline-core` (this change), `2333-image-asset-view` (the image tab and the views), `2334-stage-types` (a stage type from a wish, a derived stage type), `2335-generate-stage` (`Generate`, references, price, progress, stop), and `2336-image-history` (earlier states, the mark `picked`, removal, garbage collect, promote).

## Goals / Non-Goals

**Goals:**

- One model of a pipeline that the page, the agent, a stage script, and the reconciler read in the same way.
- A stage type is a thing that the agent can already write: a component type, a script, and a view.
- Each image asset has a pipeline entity. No project of an earlier version must keep working (owner, 2026-12-13), so the design has no path for an image with no pipeline.
- The agent can do each action with a tool, and the page sends the same inputs.
- No path starts a run that costs money but an action of a person.

**Non-Goals:**

- The work of `2333` to `2336`, and a pipeline for a value that is not an image of a product asset.
- A change of the chain of targets, which keeps working.
- A generic event "the model changed" for each component (its own milestone, by the owner).

## Decisions

### D1. A pipeline is a component with an ordered list of stages

A pipeline is one component of the component type `Pipeline`, on an entity of the store `store` (owner, 2026-12-13).

- The prop `stages` of the pipeline component is a `component-list` value (D16): the IDs of the stage components. The order of the list is the order of the stages. The order of the components of an entity has no meaning.
- A stage is a component that `stages` names and that passes the check of D1a. The actions put each new stage component on the entity of its pipeline component. A hand edit can name a component of a different entity of the workbench.
- An item of `stages` whose component is gone or disabled is skipped: the stage before it feeds the stage after it.
- The pipeline component gives the result (D9). It is not a stage, and `stages` does not name it.
- An entity has at most one enabled pipeline component. The pipeline belongs to the product asset that has the component that `target` of the pipeline component names. The product holds only the active picture and its size.
- Reason: scripts, tasks, views, the code tools, and the undo of a wish work for a stage with no new mechanism.

### D1a. What the list accepts

`readPipeline` reads `stages` in order and keeps an item only when each rule holds. The actions refuse a change that would break a rule. An item is not a stage, with a problem of the pipeline (spec `pipeline-model`), when its ID names a component of the product, a pipeline component (also this pipeline), a stage of a pipeline before this one in the order of the model, or a component whose type has no standard field or one of a wrong type. An item that is gone or disabled is skipped with no problem. A pipeline whose `target` names no component (D13) has no stage for this rule: a later pipeline that names the same component keeps it as a stage, with no problem.

`<file>` of the problem of a stage in two pipelines is the first path of the asset of the earlier pipeline in `files`, or the asset ID when the asset has no path.

The key `stage` of a sidecar does not decide the membership: a component of a type with no key `stage` is a stage when the list holds it and its type has the standard fields. Its key reads as `{}`. `stageTypesOf` gives such a type with `offered: false`, and `addStage` refuses it. A component whose type has the standard fields and no script is not a stage: its type has no prop map and no code hash.

### D2. The key stage of a script sidecar

```json
{ "componentType": "ct_…", "props": { … }, "secrets": ["pixellab"], "stage": { "state": ["pushed"], "cost": 0.02, "action": "Generate" } }
```

A **stage type** is a component type of the workbench with the standard fields (D3) whose script sidecar has the key `stage`. `Add step` and `addStage` offer the stage types. Each list of stage types for a person or for the agent shows only the types with `offered: true`. The label of the component type is the label of the stage type. The key holds:

- `state`: the prop names that hold state and that are not settings (D4). `each: true`: the stage works on each picture alone (D14).
- `cost`: the price of one run in US dollars, a number (owner, 2026-12-14), for the run button and for the question of the agent. It does not decide if the stage costs money.
- `action`: the label of the run button of a stage that costs money. `references` (`2335`) and `from` (`2334`).
- No entry `run`: there is no automatic kind and no manual kind. A sidecar with `stage.run` is a load problem.

A stage **costs money** when the sidecar of its script has one secret or more in `secrets`. The author of a stage type cannot declare it free.

### D3. The standard fields

Each stage type, and the type `Pipeline`, has nine fields, found by their label: `name` (`string`), `input`, `output`, `runs`, and `taken` (`image-list`), `run` and `spent` (`number`), and `made` and `problem` (`string`). The field `stages` requires them of each item.

- The reconciler writes `input`. The run writes the others, but `name` (`addStage` or a person). `selectOutput` writes `output`, and `keepOutput` writes `made`.
- `runs` holds each picture that a run of the stage made. `taken` holds the input pictures of the output.
- Each other field that `state` does not name is a **setting**.

The notes of a picture hold what the pipeline knows about it. The reserved note names are `run`, `number`, `picked`, `price`, `prompt`, `from`, `references`, `name`, `follows`, `source`, and `dropped`. `make` can give only `prompt`, `references`, `from`, and `price`. The pipeline writes the others (`PIPELINE_NOTES`).

The **label** of a picture is `<name of the stage> <run>.<number>`, for example `Generate 3.2`. The name of a pipeline component is `Result`, and the actions refuse that name for a stage.

### D4. The source hash, and out of date

Each stage has a source hash, `made` holds the hash that the output was made from, and a stage is **out of date** when the two differ (owner, 2026-12-13). There is no stale flag, and the hash does not hold the values of a run event. A new stage has no `made`, so it is out of date. A pipeline component has a source hash in the same way.

The source hash has three parts with `/` between them. Each part is `fnv1a64-` and 16 hexadecimal digits (FNV-1a with 64 bits):

- **Settings:** over the JSON text of the pairs of a prop name and its value (`null` for no value), in the order of the prop names (the default sort of JavaScript). The pairs are each prop of the sidecar that is not a standard field and that `state` does not name.
- **Input:** over the JSON text of the hashes of `input`.
- **Code:** `codeHash` of the script of the type: over the script file, its sidecar, and each helper file of its scripts folder (the file selection of `digestScriptFiles`).

Rules:

- `stageMark` of `@thrashplay/wishem-scripts` and `componentMark` of `@thrashplay/wishem-image-pipeline` compute the hash. Each side uses the prop names of the sidecar (`context.sidecar.props` in a run, the prop map in a reader), with `null` for a prop with no value, and the code hash (`context.sidecar.code`, `StageType.code`). So a setting with no value gives the same hash on each side, also when the process boundary drops the key.
- `stageTypesOf` gives the stage types, each with `code`, from the file texts of the stages folder and of the scripts of the part `code`. The workbench process and the page (`2333`) give it the same two sets.
- A change of the code of a stage type puts each stage of the type out of date. A stage that does not cost money runs again. A stage that costs money waits for a person: a run, or `Keep the output`.
- **Keep the output** (owner, 2026-12-14): the action `keepOutput` writes the source hash of a stage into its `made`, with no run and no event, so the money gate has no part in it. `output`, `runs`, and `taken` do not change. So a designer does not pay again after an update of Wishem changes the code of a stage type. The action does not ask why the stage is out of date: after a change of a setting or of the input, the kept output comes from the earlier sources.

### D5. stage() makes the script of a stage type

`stage(make, options?)` of `@thrashplay/wishem-scripts` gives a script with one task handler for the custom event `run`, and no handler for `changed`. The script of the type `Pipeline` is made with `stage()` too. The spec `stage-contract` gives the steps of the handler. The decisions:

- A value `null` in `write` or in `through` clears the field.
- `made` is the source hash of the props after `write`, so a run never puts its own stage out of date. When a setting changes while a run works, the run writes the old hash, and the stage is still out of date.
- The handler reads the prop names, the key `stage`, and the code hash from `context.sidecar`, which `runTask` of `@thrashplay/wishem-update` sets from the loaded script (`wishem/update/tasks`, "The context of a task gives the sidecar of its script"). With no `context.sidecar.stage`, the key reads as `{}`.

### D14. A run can add a batch, and the outputs collect

A run **replaces** or **adds** (owner, 2026-12-13). The spec `stage-contract` gives the rules. A stage with no `each` adds with the event value `add: true`. A stage with `each: true` adds when the settings part and the code part of `made` are the parts of its source hash and each picture of `taken` is still in `input`: `make` then gets only the new pictures of `input`. Each other run replaces. The mode "generate until" of #2342 needs no change of this model (`design-record.md`).

### D6. The reconciler keeps the rules

`attachPipelines` subscribes to the applied inputs of the hub, with the source `reconciler` (`RECONCILER_SOURCE`). After each input, for each pipeline, it sends at most one input for each broken rule.

- **R1, the feed.** The `input` of each stage is the `output` of the stage before it in the list after D1a (`[]` for the first). The `input` of the pipeline component is the `output` of the last stage (`[]` with no stage). The reconciler sends one `store/write-fields` for each pipeline with each `input` that is wrong.
- **R2, the run.** A stage, or a pipeline component, that is out of date, that does not cost money, that has no working task, and whose source hash is not the hash of its last try, gets `update/send` with the event `run`. A stage that costs money never gets a run from the reconciler, and the money gate refuses one that a fault sends (D15).
- **R5** (D10) and **R7** (D11). R3 and R4 are rules of `2335` and `2336`. There is no R6: the size is a setting of the pipeline component, so the source hash covers it.

**The last try.** The reconciler keeps, for each component, its last try: the source hash and the digest of the script set (`digest` of the part `update`) of that run, in the memory of the process only. It sends no second run while both are the same. A run that the task process gave to the old code, before `update/reload`, so gets one more run after the load. A load that fails keeps the digest, and gives no run. A new load of the scripts gives each out-of-date stage that does not cost money one more try, also when the changed script is not its script. So a stage that failed, a stage that a person stopped, and a component whose script has no handler `run` wait for a change of their sources or for a click.

- The memory is empty at the start. The reconciler fills it only from the runs that it sends and from the task entries that change after its start (the hash of the props and the `digest` of a working, failed, or interrupted entry). So a restart tries each out-of-date stage that does not cost money one more time, also when the part `tasks` holds its failed or interrupted entry.
- After a rewind, the reconciler fills the memory from the part `tasks` of the state after the rewind. So a stage whose failed entry is in that state gets no new run.
- `settled` is false for an out-of-date stage that does not cost money whose failed or interrupted entry has a `digest` that is not `digest` of the part `update`.

The rules are idempotent: they repair the state after a rewind, a replay, an undo of a wish, and a hand edit of `state.json`.

- The undo of a wish does not count an input of the source `reconciler`, or a `bytes/` input, as a later change. The change bar skips an input of this source too.
- A read of the product model folder that a watch starts sends a hand edit to the hub as an applied input, so R7 acts while the workbench runs (owner, 2026-12-13).

### D7. The types of Wishem are in the package

`File` and `Pipeline` (and `Generate` and `Asset` of `2335`) have fixed IDs. Their scripts, sidecars, and views are in `image-pipeline/stages/`.

- The script host and the task process load that folder with the scripts folder of the project (the option `builtInScripts`). The first build made this load, and it stays (`design-record.md`). The code check of the agent does not load the folder.
- At the start, the workbench adds each missing definition of a type of Wishem, and each missing field, to the store `store`. The code is not in the project.
- The workbench model of the repository (`nodejs/wishem/workbench/model/definitions/`) holds the definition files of the types of Wishem, so a start of a checkout changes no file of the repository. A test compares these files with `builtInDefinitions`.
- The code tools and the tools of the component types refuse a change of a type of Wishem (spec `tool-server`, "No tool changes a type of Wishem"). The text names the stage type, or `The type Pipeline`.

### D8. The stage type File

`File` does not cost money. Its setting `file` is a `bytes` field that accepts `image/*`. Its output is the picture of `file`, or no picture. It does not use its input.

### D9. The pipeline component gives the result, and holds the size

The result is part of the pipeline, not a stage, and the size is on the pipeline (owner, 2026-12-13). The type `Pipeline` has the standard fields and these fields:

- `stages` (`component-list`, setting): the stages, in order. `requires`: the nine standard fields.
- `target` (`component`, setting): the image component of the product asset. `requires`: `bytes` that accepts `image/*`, `width`, `height`. No tool and no action changes it after the pipeline is made.
- `width`, `height` (`number`, settings): the size of the active picture, or no value.
- `blank` (`string`, setting): the color of the blank picture, as `#rrggbb`. No value reads as `#ff00ff`.
- `pick` (`string`, setting): the hash of the input that gives the result, or no value.
- `pushed` (`string`, state): the hash that the last run wrote into the asset.

The script does not cost money. Its run gives the result (spec `built-in-stages`): the blank picture with no input, else the input of `pick` or the first input, cropped or padded to the size and never scaled. The run always puts the result, so that each byte storage has it. It writes `bytes`, `width`, and `height` through `target` (a clear for an empty size), `pushed`, and its one `output`.

The size goes one way: from the pipeline component into the image asset. The workbench does not read the size from the product, and the next run writes the size again. A change of `pick`, `width`, `height`, or `blank` changes the source hash, and R2 runs the pipeline component.

An **image asset** is an asset with a component of an image type: a type of the product with an image `bytes` field and the `number` fields `width` and `height`.

### D10. Each image asset has a pipeline entity

**R5:** each image asset of the product that no pipeline belongs to gets a pipeline entity. The reconciler copies the picture into the workbench byte storage and sends one `store/add-entity` (the action `adopt`): a `File` stage with `file`, `output`, `runs`, `taken`, and `made` of the current picture, and a pipeline component with `stages` (the one `File` stage), `target`, `input`, `output`, `runs`, `taken`, `made`, and `pushed`. Nothing is out of date after it, and the picture does not change. An asset with no picture gets an entity with only the pipeline component, which then runs.

- So each path that makes an image asset gives a pipeline: the import, `addAsset`, a task, and a hand edit. The action `newImageAsset` makes the asset and the entity in one plan.
- The pipeline of R5 has no size. The size fields of the asset keep their values until the first run of the pipeline.
- Until R5 ran, `readPipeline` gives no pipeline for the asset.

### D11. A picture that changed outside its pipeline

The pipeline is the source of the picture. **R7** is for a settled pipeline whose asset has a picture that is not `pushed` of its pipeline component. The reconciler checks it after each applied input, at its start, and after each read of the product model folder that a watch started:

- When the list of the pipeline is exactly one `File` stage, the reconciler copies the new picture into the workbench byte storage and sets `file` of the `File` stage to it. The pipeline runs, and the result is the new picture. When `file` already holds the picture of the asset, the reconciler sends nothing.
- Else the reconciler writes `pushed` into the asset again (`product/set-field`), and logs `wishem: the picture of <file> was changed outside its pipeline, and the result of the pipeline is written again`. The bytes of the other picture stay in the hidden store.
- A pipeline with no stage (an empty image asset) is a case of the second branch: a picture that a person or a wish writes into the asset is replaced by the blank picture again, with the log line. To give such an asset a picture, add a `File` stage.

The page has no control for this case. The topic `image-pipeline` tells the agent to use the pipeline tools.

### D12. The actions are pure functions

Each action reads the state and gives a plan: the hashes that the workbench byte storage needs from the product, and the inputs in order. `runPlan` copies the bytes and sends the inputs. The page and the agent give their own `PipelineHost`. An action gets the new IDs from its caller.

- `addStage` adds the component to the entity of the pipeline component, and writes `stages` with the new ID at `position`, or at the end. `removeStage` writes `stages` with no item of the stage, and then removes the component. `moveStage` is one write of `stages`.
- `setResult` writes `width`, `height`, `blank`, and `pick` of the pipeline component. `runStage` and `stopStage` with no `stage` act on the pipeline component.
- `keepOutput` is one write of `made` of a stage with its source hash (D4). It has no form for the pipeline component.
- No action has a special case for a last stage: each stage can be removed, moved, and turned off.

### D13. An asset that is gone

A pipeline whose `target` names no component keeps its entity. It claims no stage (D1a). `readPipelines` does not list it. When an undo brings the asset back, the pipeline is there. `2336` removes such entities in the garbage collect.

### D15. The money gate

A stage type costs money when its script declares `secrets`, and the gate is in one place, for each path (owner, 2026-12-13).

- **The place.** The update subsystem gets the option `isPerson: (source: string) => boolean`. With the option, it makes a task mark for a script whose sidecar has one secret or more only when the input is `update/send` and `isPerson` is `true` for the source of the input.
- An `update/send` of a different source for such a script is refused with `The script <name> uses a secret. Only an action of a person starts its task.`
- Each other event (`start`, `changed`, the `changed` of a task result, an event of the clock) makes no mark for such a script. The handler does not run, and no fault is held. The delta of `wishem/update/tasks` changes the requirement of the mark for this.
- So no rule of the reconciler, no start, no rewind, and no undo starts a task that can read a secret. A replay applies the recorded `update/send` of a person again, and the task runner runs no task of a replay, as before.
- **The persons.** The start of the workbench gives `isPerson`: `true` for the input source of a page, for the source of a wish, and for the source of `call-tools.ts`. It is `false` for each other source, also `reconciler`.
- **The agent.** The tool `runStage` asks the designer before each run of a stage that costs money. It uses the question path of `addPackage`: `agent/ask` with the kind `run` (`stage`, `file`, `price`), the card of the wish box, and `agent/approve`. The limit of 20 requests of a wish counts both kinds. A refusal, an expiry, or a stop gives an error result and no input. A call that ends while the question waits gives a pending result, and the next call with the same stage joins it. The question is bound to its run: the component, the stage, the file, the price, the source hash of the component (its settings and the code of its stage type), and the `values` of the call. Directly before the tool sends the run, it compares that run with the current one. On a difference it sends no input, the approval is spent, and the result is an error; the next call asks again.
- **The page.** `2333` lets the page send an `update/send` of `ViewTools.send` or of `ViewTools.submit` for a script with a secret only during a user activation of the browser (owner, 2026-12-14).
- **The scope.** Only the workbench construct gives `isPerson`. A construct with no `isPerson` has no gate, as before. The product constructs get the gate in a later change (owner, 2026-12-14).

### D16. The field type component-list

The model gets the field type `component-list`: an ordered list of distinct component IDs. `stages` of a pipeline component is its first use. The spec `wishem/core/model` gives the rules.

- The store refuses a value that is not a list of component IDs, and a list with one ID two times.
- The field MAY have `requires`, as a `component` field. An item whose target is missing, or does not meet the requirement, is a warning, and a reader skips it. A removal of a component does not depend on a list that names it.
- The type of a `component-list` prop in a script and in a view is `readonly string[]`. `ref` and `through` do not take it.
- The inspector shows a `component-list` field as a read-only list (see "UI").

### D17. A tool can wait for a settled pipeline

With `wait` and an asset, the tool `readPipeline` gives its result when the pipeline is settled, and at the latest after `timeout` seconds (default 60, at most 900). It sends no input. `settled` tells only that no stage waits for a run. It does not tell that R5 or R7 has no work, so a caller that waits for R7 reads until the field that it expects has its value.

## Interfaces

### The interfaces of the field type and of the gate

`@thrashplay/wishem-core` (`src/model.ts`): `FieldType` gets the member `'component-list'`, and `FieldDefinition.requires` is valid on a `component` field and on a `component-list` field.

`@thrashplay/wishem-update` (the options of the update subsystem):

```ts
export interface UpdateOptions {
  // … the options of today
  /** True for the source of an action of a person. */
  readonly isPerson?: (source: string) => boolean
}
```

### The interfaces of a stage script

`@thrashplay/wishem-scripts` (`src/stage.ts`, `src/types.ts`, `src/sidecar.ts`, `src/code-hash.ts`). The types of the first build that do not change are in `design-record.md`: `StagePicture`, `StageRequest`, `MadePicture`, `PngImage`, `StageContext`, and `stage`.

```ts
export interface StageSidecar {
  readonly state?: readonly string[]
  readonly cost?: number
  readonly from?: string
  readonly each?: boolean
  /** At most 24 characters. */
  readonly action?: string
  readonly references?: readonly string[]
}

export interface StageOutcome<S, R extends object = ScriptRefs> {
  readonly pictures: readonly MadePicture[]
  readonly dropped?: readonly { readonly image: string; readonly reason: string }[]
  /** Input pictures that this run did not handle. */
  readonly failed?: readonly string[]
  readonly problem?: string
  readonly spent?: number
  readonly write?: { readonly [K in keyof S]?: S[K] | null }
  readonly through?: { readonly [K in keyof R]?: { readonly [P in keyof R[K]]?: R[K][P] | null } }
}

// Member of TaskContext, which runTask sets:
readonly sidecar?: { readonly props: readonly string[]; readonly stage?: StageSidecar; readonly code?: string }

/** The source hash. The caller gives a key for each prop name of the sidecar, with `null` for no value. */
export const stageMark: (
  props: Readonly<Record<string, PropValue>>,
  state?: readonly string[],
  code?: string,
) => string

/** No Node.js API. */
export const codeHash: (files: Readonly<Record<string, string>>, script: string) => string

export const STAGE_FIELDS: readonly ['name', 'input', 'output', 'runs', 'run', 'made', 'taken', 'problem', 'spent']
/** The reserved note names of D3, and those that make cannot give. */
export const RESERVED_NOTES: readonly string[]
export const PIPELINE_NOTES: readonly string[]
```

`LoadedScript` gets `code: string`, the code hash that the loader computes from the files of the load.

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
  readonly code: string
  /** The sidecar has the key `stage`: `Add step` and `addStage` offer the type (D2). With no key, `stage` is `{}`. */
  readonly offered: boolean
}

/** The type of each script of a record of the files of a scripts folder whose type has a definition, with `offered` for a stage type (D2), and the type `Pipeline`. */
export const stageTypesOf: (
  files: Readonly<Record<string, string>>,
  definitions: readonly ComponentTypeDefinition[],
  builtIn: boolean,
) => readonly StageType[]

/** `tasks` is the part `tasks`. `digest` is `digest` of the part `update`. `files` is the part `product-asset-files`. */
export interface PipelineState {
  readonly product: Model
  readonly workbench: Model
  readonly tasks: unknown
  readonly digest: string
  readonly files: AssetFilesPart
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

/** `cost`: the script of the type has a secret. `price`: `cost` of the sidecar. */
export interface StageView extends RunView {
  readonly type: Id
  readonly typeLabel: string
  readonly name: string
  readonly builtIn: boolean
  readonly cost: boolean
  readonly price?: number
  readonly enabled: boolean
  readonly settings: readonly { field: Id; name: string; type: FieldType; value: FieldValue | undefined }[]
}

/** `target`: the image component of the asset. `result`: the pipeline component. `stages`: also a disabled stage. */
export interface PipelineView {
  readonly asset: Id
  readonly target: Id
  readonly entity: Id
  readonly active?: string
  readonly size: { readonly width?: number; readonly height?: number }
  readonly blank: string
  readonly pick?: string
  readonly result: RunView
  readonly settled: boolean
  readonly stages: readonly StageView[]
  readonly problems: readonly string[]
}

/** The first image type of the definitions of the product, or no value. */
export const imageType: (product: Model) => ComponentTypeDefinition | undefined
export const readPipeline: (state: PipelineState, asset: Id) => PipelineView | undefined
export const readPipelines: (state: PipelineState) => readonly PipelineView[]
export const componentMark: (component: Component, type: StageType) => string
```

### The interfaces of the actions and of the reconciler

`@thrashplay/wishem-image-pipeline` (root entry, no Node.js API). `Plan`, `NewId`, `PipelineHost`, `runPlan`, and `attachPipelines` of the first build do not change (`design-record.md`).

```ts
// `S` is short for `PipelineState` in this block.
export const actions: {
  newImageAsset(state: S, args: { source: 'empty' | 'file'; file?: string; name?: string }, newId: NewId): Plan
  // adopt: the inputs of the rule R5 for one asset. runStage, stopStage: with no `stage`, the pipeline component.
  adopt(state: S, asset: Id, newId: NewId): Plan
  setResult(
    state: S,
    args: { asset: Id; width?: number | null; height?: number | null; blank?: string | null; pick?: string | null },
  ): Plan
  addStage(state: S, args: { asset: Id; type: Id; position?: number }, newId: NewId): Plan
  removeStage(state: S, args: { asset: Id; stage: string }, newId: NewId): Plan
  moveStage(state: S, args: { asset: Id; stage: string; position: number }, newId: NewId): Plan
  setStage(
    state: S,
    args: {
      asset: Id
      stage: string
      enabled?: boolean
      name?: string
      settings?: Readonly<Record<string, FieldValue | null>>
    },
    newId: NewId,
  ): Plan
  runStage(state: S, args: { asset: Id; stage?: string; values?: EventValues }, newId: NewId): Plan
  stopStage(state: S, args: { asset: Id; stage?: string }): Plan
  keepOutput(state: S, args: { asset: Id; stage: string }): Plan
  selectOutput(state: S, args: { asset: Id; stage: string; pictures: readonly string[] }, newId: NewId): Plan
}
```

`stage` of an action argument is the component ID or the `name` of the stage. `pictures` of `selectOutput` are labels or hashes of the `runs` of the stage. A value `null` of `setResult` clears the field.

`@thrashplay/wishem-image-pipeline/node`: `stagesFolder`, and `readStageFiles(): Promise<Record<string, string>>`, the text of each code file of the stages folder, for `stageTypesOf`.

`workbench-app/scripts/start.ts` passes `stagesFolder` to the script host and to the task process (the option `builtInScripts` of `construct-manager`), and gives `isPerson` to the update subsystem of the workbench construct.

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
    string pick
    string made
  }
  Picture {
    string image "hash"
  }
```

New, each as data of the existing model: `PipelineEntity`, `PipelineComponent`, `StageComponent`, `StageType`, and `Picture`. New: the field type `component-list`. Not changed: `ProductAsset`, `ImageComponent`.

```mermaid
stateDiagram-v2
  [*] --> OutOfDate : added
  OutOfDate --> Working : run
  Working --> Current : the result writes made = source hash
  Working --> OutOfDate : a setting or the input changed during the run
  Working --> Waiting : error, stop, or time limit
  Waiting --> Working : run of a person, or a change of a source
  OutOfDate --> Current : Keep the output
  Current --> OutOfDate : a setting, the input, or the code of the type changes
  Current --> Disabled : disable
  OutOfDate --> Disabled : disable
  Disabled --> OutOfDate : enable
```

`Waiting` is a stage that is out of date at the hash of its last try. A stage that costs money goes to `Working` only by a run of a person.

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

| Failure                                       | Behavior                                                  | Recovery                     |
| --------------------------------------------- | --------------------------------------------------------- | ---------------------------- |
| A run fails, or a person stops it             | The stage is out of date. No new run for that hash.       | A changed source, or a run.  |
| A run fails for a part of its pictures        | The run is successful, with `problem`.                    | A new run.                   |
| A component of the list has no handler `run`  | The hub refuses the run. One log line. No second run.     | A wish corrects the script.  |
| The hub refuses a feed or a run               | One log line. The next applied input checks again.        | None needed.                 |
| Two applied inputs in a short time            | One queue. Each check reads the state of its time.        | None needed.                 |
| A setting changes while the run works         | The result writes the old hash. The stage is out of date. | A free stage runs again.     |
| A restart while a task worked                 | The entry is `interrupted`. A free stage runs one time.   | A person runs a paid stage.  |
| `update/send` of no person, with a secret     | The hub refuses the input. No task starts.                | None needed.                 |
| The product asset is removed                  | The problem of D9. `readPipelines` skips the pipeline.    | An undo brings the two back. |
| The list names a component that is no stage   | `readPipeline` skips the item, with a problem (D1a).      | A correction of the list.    |
| A copy of bytes fails (a plan, R5, R7)        | No input is sent. A problem of the plan, or a log line.   | The next try.                |
| An input of a plan is refused after the first | `runPlan` stops, with the number of applied inputs.       | An undo, or a new read.      |

A free stage does not cost money, and a paid stage costs money. Two reconcilers on one hub are not supported: the start of the workbench attaches one. The feed, the run event for one source hash, a copy of bytes, and the rules R5 and R7 are idempotent, also after a rewind. `addStage` is not: a second call adds a second stage.

## Examples

```json
{ "tool": "addImageAsset", "arguments": { "source": "file", "file": "sha256-41ae…", "name": "ship" } }
→ { "ok": true, "asset": "a_3f9c21d0-…", "pipeline": "e_77ab0e12-…" }

{ "tool": "readPipeline", "arguments": { "asset": "a_3f9c21d0-…", "wait": true } }
→ { "asset": "a_3f9c21d0-…", "entity": "e_77ab0e12-…", "active": "sha256-9d1c…", "size": {}, "blank": "#ff00ff", "settled": true,
    "result": { "outOfDate": false, "status": "idle", "output": [{ "label": "Result 1.1", "image": "sha256-9d1c…" }] },
    "stages": [{ "name": "File", "type": "File", "cost": false, "enabled": true, "outOfDate": false, "status": "idle",
        "settings": { "file": "sha256-41ae…" }, "output": [{ "label": "File 1.1", "image": "sha256-41ae…", "width": 32, "height": 32 }] }] }

{ "tool": "setResult", "arguments": { "asset": "a_3f9c21d0-…", "width": 16 } }
→ error: "width: The size is not from 1 to 1024 pixels."

{ "type": "update/send", "payload": { "component": "c_5e1a…", "name": "run" } }   (source: reconciler)
→ { "ok": false, "reason": "refused", "problems": [{ "message": "The script Generate uses a secret. Only an action of a person starts its task." }] }
```

## Package Impact

Each name starts with `@thrashplay/wishem`.

| Package              | Published or private | Bump  | Why                                                                                                               |
| -------------------- | -------------------- | ----- | ----------------------------------------------------------------------------------------------------------------- |
| `-image-pipeline`    | private (new)        | minor | The model, the actions, the reconciler, `File`, `Pipeline`.                                                       |
| `-core`              | private              | minor | The field type `component-list`.                                                                                  |
| `-scripts`           | private              | minor | `stage()`, the key `stage`, `codeHash`, the built-in folder.                                                      |
| `-update`            | private              | minor | The sidecar of the task context, `isPerson`, the gate.                                                            |
| `-renderer-react`    | private              | minor | The type of a `component-list` prop in a view.                                                                    |
| `-construct-manager` | private              | minor | The option `builtInScripts`.                                                                                      |
| `-agent`             | private              | minor | The eleven tools, the question, the refusals, the guide.                                                          |
| `-workbench-app`     | private              | minor | The start, `isPerson`, the field row of the new field type, the run question card, `--answer` of `call-tools.ts`. |
| (the launcher)       | private              | minor | The archive holds the new package. `Image` has a size.                                                            |
| `-workbench`         | private              | patch | The repository model holds the two definitions.                                                                   |
| `-docs-check`        | private              | patch | The package dependency view has a new package.                                                                    |

The launcher is `@thrashplay/wishem`. Each other dependent gets a patch, as the changeset tool lists them: `-command`, `-product-build`, `-three-renderers`, `-pixi-page`, `-renderer-godot`, `-trial-game`, and each other dependent of `-core`. No published package changes.

## UI

This change has two UI parts: the field row of a `component-list` field in the inspector, and the run question of the agent in the wish box (the package card with the title `Run <stage> of <file>?`). The image tab is in `2333`.

The owner selected a read-only list (2026-12-14). Each item shows the text of the select of a `component` field (the name of the entity, and the label of the type). An item with no target shows `Not found` in the muted role. The row has no control: `stages` has rules that a generic list control does not know (D1a).

```
 Stages      ship · File
             ship · Flip
             Not found
```

- Components and tokens: the row is a new branch of `FieldRow`. It uses the list style of the read-only `image-list` row and the text roles of the toolkit. No new token and no raw colour.
- States: empty (`No components.`); three items; an item with no target; 12 items (the first 8 show, with `Show all 12`, as each list of the page); light and dark.
- Narrow viewport: at 320 pixels the label is above the list, as for each list row.
- Keyboard and focus: only the button `Show all <count>` takes the focus.

## Risks / Trade-offs

- The reconciler sends inputs after an applied input, so the record has more inputs, and a state between a result and its feed exists for a short time. The page reads `settled`.
- `runs` grows with each new picture. `2336` gives the removal and the garbage collect.
- The code hash covers each helper file of the scripts folder. So a change of one helper file of a project puts each stage of each stage type of the project out of date. An update of Wishem that changes a file of the stages folder does the same for each type of Wishem: each stage that costs money then waits for a run or for `Keep the output`.
- A component of the list whose script has no handler `run` stays out of date with no task entry, so its pipeline is never settled, and `readPipeline` with `wait` ends at its limit, with no problem.
- A picture that a person or a wish writes into an image asset with no stage is lost from the asset (D11). The bytes stay in the hidden store.
- Not verified against code, for the implementer: that the loader has the text of each helper file at the load (for `codeHash`).

## Rules of the tests

- Write each test first, and show its failing run in the report before the code. A rework task changes the tests of the first build to the new rule first. Remove a test only when its rule is gone, and name each removed test in the report.
- A test of the model and of the actions uses plain model objects and no hub.
- A test of the reconciler uses a real hub with the stores `store` and `product` and a fake task runner that answers a `run` with a result. It waits on `idle()`, never on a fixed time.
- A test of `stage()` calls the handler with a fake task context and checks the writes.
- A test of the start uses real processes, in the form of `workbench-app/src/start.*.test.ts`, with the script `scripts/call-tools.ts`.
- Each time limit of a test with real processes is at least 3 times the expected time. Each wait has its own limit below the limit of the test, and waits for a condition. No process stays after a pass or a failure.
- Run each test with real processes five times in a row, each in a slot. Three runs are plain. Two runs are under load (`under-load.mjs`).
- A test of an agent tool checks the record: the type, the payload, and the source of each input.

## The test guide

Each result is the result after this change. Each step uses the root of the worktree and Node.js 26. Run each test and build command in a slot (`heavy.mjs`).

1. Run `pnpm --filter @thrashplay/wishem-image-pipeline exec vitest run`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-scripts exec vitest run src/stage.test.ts src/sidecar.test.ts src/code-hash.test.ts`. Result: each test passes.
3. Build the launcher (`pnpm --filter @thrashplay/wishem build`). Make a new project in a temporary folder with it (`node nodejs/wishem/workbench-archive/bin/wishem.js new <folder>`), and write a file of calls for `nodejs/wishem/workbench-app/scripts/call-tools.ts`: `putImage` (target `workbench`, 4 by 2 pixels), `addImageAsset` with `source: "file"` and the hash, `readPipeline` of the asset with `wait: true`, `setResult` with `width` 2 and `height` 2, `readPipeline` of the asset with `wait: true`, `addImageAsset` with `source: "empty"`, `readPipeline` of the new asset with `wait: true`, `putImage` (target `product`, 3 by 3 pixels), `addAsset` with one `Image` component and that hash, `readPipeline` of the asset of `addAsset` with `wait: true`, and `readPipeline` with no argument. Each `readPipeline` with `wait` has its own limit below the limit of the test.
4. Run the calls with the model, the product, and the scripts of the project. Result: each call has a line `ok`.
5. Read the pipeline in the result of the second `readPipeline`. Result: `settled` is `true`, nothing is out of date, `size` is 2 by 2, and the active picture is 2 by 2 pixels. The asset file of the first asset in `product/model/assets/` is a PNG file of 2 by 2 pixels, and the image component of the asset in `product/model/state.json` has `width` 2 and `height` 2. The pipeline component in `workbench/model/state.json` has `width` 2 and `height` 2, and its `stages` holds the ID of the `File` stage.
6. Read the pipeline in the result of the third `readPipeline`. Result: the pipeline has no stage, and the active picture is 32 by 32 pixels of `#ff00ff`.
7. Read the results of the last two calls of `readPipeline`. Result: the fourth `readPipeline` gives the pipeline of the third asset, which `addAsset` made, with one stage (the rule R5), and its picture is the picture of 3 by 3 pixels. The last `readPipeline` gives three lines.
8. Run `ls` on `workbench/scripts` of the project. Result: the folder holds no file `File.ts` and no file `Pipeline.ts`.
9. Add one React view of the type `Image` to `product/views` of the project, because a build needs a view. Build the product of the project (`wishem build`). Result: the build holds three image files, and no file of `workbench/model/bytes/`.
10. Stop the workbench. Save a different PNG file over the asset file of the third asset, start the workbench, and call `readPipeline` for that asset until `settled` is `true` and `file` of the `File` stage is the new picture, with its own limit. Result: `file` of its `File` stage and the active picture are the new picture (the rule R7).
11. While the workbench runs, save one more PNG file over the asset file of the third asset, and call `readPipeline` in the same way. Result: as step 10, for that picture.
12. Start the workbench of the checkout with the product of a new project (`--product`), stop it, and run `git status --short nodejs/wishem/workbench`. Result: no line.
13. Run `pnpm --filter @thrashplay/wishem-update exec vitest run src/gate.test.ts`. Result: each test passes.

Steps 3 to 12 are the test `workbench-app/src/start.image-pipeline.test.ts`.
