# Design

## Context

- An image asset is an asset of the product with a `bytes` value in a field that accepts an image (`assetImageHash` of the page). The product model has no other data about the picture.
- The workbench construct has one hub with the stores `store` (the workbench model) and `product`, and the byte indexes `bytes` and `product-bytes`. A store refuses a value whose hash is not in its own byte index.
- A script runs for a component of an entity. A task (`task()`) runs in the task process, has the network, the secrets, `bytes.put` and `bytes.get`, and writes one result at its end. A task put goes to each byte storage of the construct. A write `through` of a task result of the workbench can write into the product.
- A workbench view gets `ViewTools`: `setField`, `send`, `submit`, `task`, `stopTask`, and `bytesUrl`.
- The milestone `[WSH] Static sprite pipeline` built the parts that this design uses: tasks, the field type `image-list`, `eachImage` with its cache, the fake image service, and writes through a reference. Its chain (each step has a `target` field that the agent sets) is not used here.
- A project has `workbench/model` and `workbench/scripts`. The script host of a workbench loads one scripts folder. The views that come with Wishem are in `workbench-app/src/views/`.

## The milestone

Five changes make release 1 of the image pipeline. This design holds the model that each of them uses.

| Change                     | Issue | What it gives                                                                                |
| -------------------------- | ----- | -------------------------------------------------------------------------------------------- |
| `2332-image-pipeline-core` | #2332 | The model, `stage()`, the reconciler, `File`, `Result`, the actions, the agent tools         |
| `2333-image-asset-view`    | #2333 | The image tab, the menu `Add image`, the views of `File` and `Result`                        |
| `2334-stage-types`         | #2334 | A stage type from a wish, a derived stage type, the topic `stage-types`                      |
| `2335-generate-stage`      | #2335 | `Generate`, references, refine, price, progress, stop, totals                                |
| `2336-image-history`       | #2336 | Earlier states and restore, the mark `picked`, removal of a result, garbage collect, promote |

## Goals / Non-Goals

**Goals:**

- One model of a pipeline that the page, the agent, a stage script, and the reconciler read in the same way.
- A stage type is a thing that the agent can already write: a component type, a script, and a view.
- Each image asset has a pipeline entity. There is no second form of an image asset. The owner said on 2026-12-13 that no project of an earlier version must keep working, so the design has no path for an image with no pipeline.
- The agent can do each action with a tool, and the page sends the same inputs.

**Non-Goals:**

- The image tab of the page (`2333`), a stage type from a wish (`2334`), `Generate` (`2335`), the state history and the garbage collect (`2336`).
- A pipeline for a workbench asset, for a `bytes` value of an entity, and for a value that is not an image.
- A change of the chain of targets. It keeps working, and a project can hold both.

## Decisions

### D1. A pipeline is an entity of the workbench model

A pipeline is one entity of the store `store`. Each stage is one component of that entity. The order of the components is the order of the stages. The entity is a pipeline when it has one component of the type `Result`. The product asset holds only the active picture, in its `bytes` field.

- Scripts, tasks, views, sidecars, the check, the code tools, the undo of a wish, and the field rows work for a stage with no new mechanism.
- The product knows nothing about the workbench, so a build holds no stage, no setting, and no other picture.
- Alternative: a new part of the joined state with its own inputs and its own kind of code file. Rejected: it builds scripts, views, tasks, and their tools a second time.
- Alternative: components on the product asset. Rejected: an asset is not live and gets no event, and the build would hold the data of the workbench.

### D2. A stage type is a component type whose script sidecar has the key stage

```json
{ "componentType": "ct_…", "props": { … }, "stage": { "run": "automatic", "cost": false, "state": ["pushed"] } }
```

- `run` is `automatic` or `manual`. `cost: true` needs `manual`. `state` lists the prop names that hold state and that are not settings. `from` names the stage type of Wishem that a derived type comes from (`2334`).
- `each: true` says that the stage works on each picture alone, so a run can work on only the new pictures of its input (D14).
- `action` is the label of the run button of a manual stage, for example `Generate`. `references` lists the prop names of the `image-list` settings that hold reference pictures (`2335`).
- The label of the component type is the label of the stage type.

### D3. The standard fields

Each stage type has these fields, found by their label:

| Field     | Type         | Who writes it                      | What it holds                                                                                        |
| --------- | ------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `name`    | `string`     | The action `addStage`, a person    | The name of the stage in its pipeline, for example `Flip` or `Flip 2`. It is unique in the pipeline. |
| `input`   | `image-list` | The reconciler                     | The output of the enabled stage before it. `[]` for the first stage.                                 |
| `output`  | `image-list` | The run, the action `selectOutput` | The pictures that the next stage gets.                                                               |
| `runs`    | `image-list` | The run                            | Each picture that a run of this stage made, one item for each hash.                                  |
| `run`     | `number`     | The run                            | The number of the last run, from 1.                                                                  |
| `made`    | `string`     | The run                            | The mark that the last successful run was made from.                                                 |
| `taken`   | `image-list` | The run                            | The input pictures that the output was made from.                                                    |
| `problem` | `string`     | The run                            | The problem of the last run that gave only a part of its pictures.                                   |
| `spent`   | `number`     | The run                            | The sum of the prices of each run, in US dollars.                                                    |

Each other field that `state` does not name is a **setting**, except the field `target` of the result stage. That field is not a setting, but the mark of the settings holds its value. A picture is an item of an `image-list` value. Its notes hold what the pipeline knows about it. The reserved note names are `run`, `number`, `picked`, `price`, `prompt`, `from`, `references`, `name`, `asset`, `source`, and `dropped`. Each has one meaning for each stage type. The pipeline writes `run`, `number`, `picked`, `dropped`, `name`, `asset`, and `source`, so `make` cannot give them (`PIPELINE_NOTES`). `make` can give `prompt` (the text that made the picture), `references` (the names of the references, with commas), `from` (the labels of the pictures that it came from), and `price` (US dollars, a number). `run` and `number` give the **label** of a picture: `<name of the stage> <run>.<number>`, for example `Generate 3.2`.

The owner confirmed on 2026-12-13 that the asset keeps the outputs of each stage for each run, and that a label names a picture by run, stage, and number.

### D4. The mark, and out of date

The mark of a stage has two parts with `/` between them: the mark of its settings and the mark of its input. Each part is `fnv1a64-` and 16 hexadecimal digits: FNV-1a with 64 bits over the JSON text of the pairs of a prop name and its value (`null` for no value) in the order of the prop names (the default sort of JavaScript, by UTF-16 code unit), and over the JSON text of the hashes of `input`. A stage is **out of date** when its `made` is not its mark. A new stage has no `made`, so it is out of date.

- `stageMark` of `@thrashplay/wishem-scripts` computes the mark from the props of a component. The run computes it from the props that the task got: for each prop name of the sidecar (`context.sidecar.props`) that is not a standard field and that `state` does not name, the pair of the name and its value, `null` when the task got no value. `componentMark` uses the same names from the prop map of the sidecar, `null` for a field with no value. So a setting with no value gives the same mark on each side, also when the process boundary drops the key. The page, the tools, and the reconciler compute it from the fields of the component with the prop map of the sidecar. A view can thus send the event `run` with no knowledge of the mark.
- When a setting changes while a run works, the run writes the old mark, and the stage is still out of date. This is correct.
- Alternative: `outOfDate` of the part `tasks`. Rejected: it compares with the last run only, so a restore of an earlier state (`2336`) would show a stage as out of date that is not.

### D5. stage() makes the script of a stage type

`stage(make, options?)` of `@thrashplay/wishem-scripts` gives a script with one task handler for the custom event `run`. The handler:

1. Gives `make` the request: `input`, `settings`, `values` (the values of the event), `runs`, and `run`. Each picture of `runs` has its label. `readPipeline` gives the labels of each list to a view.
2. Puts each picture that `make` gives as bytes (`bytes.put`). A picture can also be the hash of a picture that the stage got.
3. Gives a new item to each hash that `runs` does not hold, with the notes of `make` and the notes `run` and `number`. A hash that `runs` holds keeps its item and its label. The run clears the note `dropped` of a held item that it puts into `output`, and sets it on a held item that it drops.
4. Returns the writes: `output` (the items of this run, in order, each hash one time, at its first place, after the old output for a run that adds, see D14), `runs`, `run`, `made`, `taken` (the full input, less `failed`), `problem` (cleared with no problem), `spent` (when `make` gives a price), `write` (settings and state that `make` gives), and `through`. `made` is the mark of the props after `write`, so a run never puts its own stage out of date.

The handler reads the prop names and the key `stage` of the sidecar from `context.sidecar`. `runTask` of `@thrashplay/wishem-update` sets it from the loaded script. A run with no `context.sidecar.stage` fails with `The script has no key stage in its sidecar.` and writes nothing. The handler computes `made` with the prop names and `state` of the sidecar, and applies the rule `each` of D14.

A stage script has no handler for `changed`. Only the event `run` starts a run.

### D14. A run can add a batch, and the outputs collect

The owner added this rule on 2026-12-13 for filtered generation ("generate until"). A run **replaces** or **adds**:

- A run of a stage with no `each` and the event value `add: true` adds: `output` is the old output and then the new pictures of the run. A source stage, such as `Generate`, thus makes one more batch.
- A run of a stage whose sidecar has `each: true` adds when the settings part of `made` is the settings part of its mark and each picture of `taken` is still in `input`. `make` then gets only the pictures of `input` that `taken` does not hold, and `request.add` is `true`. `output` is the old output and then the new pictures. The event value `add` does not change a run of a stage with `each`.
- Each other run replaces: `make` gets the full input, and `output` is the pictures of the run.
- Each successful run writes `taken` with its full input, less each hash of `failed`.

A filter gives each picture that it drops in `dropped` of its result, with a reason. The run keeps such a picture in `runs` with the note `dropped`, so a view can show why it did not pass.

So one more batch of a source stage goes through each `each` stage after it as one round: each filter works only on the new pictures, and the pictures that pass collect in its output. A change of a setting of a filter, or a picture that leaves its input, makes its next run a full run. A stage with no `each`, such as the result stage or a stage that selects the best picture, always gets its full input.

The mode "keep going until N pictures reach stage X, with a limit of tries or of cost" is planned for the milestone `[WSH] Image stages and image kinds`, with the filter stage types (#2342). It needs no change of this model: the reconciler counts the output of stage X after each round and sends the next `run` with `add: true` to the generate stage, only for a run that a person started with one click, and it keeps that run in memory only, so a restart never starts a round that costs money.

### D6. The reconciler keeps the rules

`attachPipelines` subscribes to the applied inputs of the hub. After each input, for each pipeline, it sends at most one input for each broken rule. A read of the product model folder that a watch starts is also a trigger of R7: it sends a hand edit to the hub as an applied input, so a hand edit of an asset file acts while the workbench runs.

- **R1, the feed.** The `input` of each enabled stage is the `output` of the enabled stage before it (`[]` for the first). The reconciler sends one `store/write-fields` for each pipeline with each `input` that is wrong.
- **R2, the run.** An enabled stage with `run: automatic` that is out of date, that has no working task, and whose mark is not the mark of its last failed run, gets `update/send` with the event `run`. For a result stage, the event has the value `size` (D9), and the reconciler does not send it when the last run of the stage failed at its current mark and with the value `size` of the current size. R6 uses the same stop.
- A stage with `cost: true` or `run: manual` never gets a run from the reconciler.

The reconciler is idempotent. A rewind, a replay, an undo of a wish, and a hand edit of `state.json` leave a state that the same rules repair. It keeps the mark of the last failed run of each component in memory only, with the value `size` for a result stage, so a restart tries a failed automatic stage one more time. A rewind clears this memory, and the reconciler then fills it from the part `tasks` of the state after the rewind.

- The reconciler attaches to the hub with the source `reconciler` (`RECONCILER_SOURCE`). The undo of a wish does not count an input of this source as a later change. After the rewind, the reconciler sends the inputs again from the state.
- The change bar skips an input of this source too: its step is the change of the person before it.
- The undo of a wish counts no `bytes/` input as a later change. A change of a person that uses bytes also changes a model, and the undo counts that change.

- Alternative: each stage pushes through a field `next` that the actions keep. Rejected: the order would be in two places, and a hand edit breaks it.
- Alternative: the update subsystem writes the input of the next stage in the same input. Rejected for now: it changes the core path of each handler result. The reconciler can move there later with no change of the model.

The owner confirmed this rule of out of date and of automatic runs on 2026-12-13.

The reconciler has three more rules, which D9, D10, and D11 give: **R5** (each image asset has a pipeline entity), **R6** (the result stage runs when the size of the asset changes), and **R7** (a picture that changed outside its pipeline). The numbers R3 and R4 are the rules of `2335` and `2336`.

### D7. The stage types of Wishem are in the package

`File` and `Result` (and `Generate` of `2335`) have fixed IDs. Their scripts, sidecars, and views are in `image-pipeline/stages/`.

- Each process that loads the workbench scripts gets the option `builtInScripts`: a second folder that it loads with the scripts folder of the project. These are the workbench script process (the script host) and the task process, which runs each stage. A script of the project with the name or the component type of a built-in script is a load problem of the project script.
- An installed workbench has the stages folder in `node_modules`, where Node.js strips no types. The loader of `@thrashplay/wishem-scripts` strips the types of each `.ts` file of a load (the query `load`) under `node_modules` with `stripTypeScriptTypes` of `node:module` in its load hook. The checkout and the installed workbench load the same files.
- The digest of a script set is the digest of the code files of the scripts folder of the project, as `codeDigests` of the code part gives it. A built-in script is not in it. The digest of each script (`digests`) holds the built-in scripts too.
- These processes run under the permission model of Node.js. `scriptProcessOptions` adds a read path (`--allow-fs-read`) for the built-in folder and for the folders of the dependency closure of the package `image-pipeline`, for each process that loads the folder. The folder gets no write path. `scriptProcessOptions` finds the dependency closure from the `package.json` above the built-in folder; `construct-manager` gets no dependency on `image-pipeline`.
- The code check of the agent does not load the built-in folder: no tool writes a script of it.
- At the start, the workbench adds each missing definition of a stage type of Wishem, and each missing field, to the store `store` (`store/add-component-type`, `store/add-field`). The definition files of a project are data. The code is not in the project.
- `writeScript`, `editScript`, `writeView`, `editView`, `removeComponentType`, `addField`, and `removeField` refuse a stage type of Wishem with `The stage type <label> comes with Wishem and cannot be changed. Make a derived stage type.`

The owner confirmed on 2026-12-13 that the stage types of Wishem are in the package.

### D8. The stage type File

`File` is automatic. Its setting `file` is a `bytes` field that accepts `image/*`. Its output is the picture of `file`, or no picture. It does not use its input.

### D9. The stage type Result, and the size of the asset

The size of an image asset is two fields of the asset: `width` and `height` (`number`) of its image component in the product. The owner decided this on 2026-12-13. An **image type** is a component type of the product with a `bytes` field that accepts an image and the `number` fields `width` and `height`. An **image asset** is an asset with a component of an image type. The type `Image` of a new project (`wishem new`) has the two fields.

`Result` is automatic. Its fields are `target` (`component`, requires `bytes` that accepts `image/*`, and `width` and `height` of the type `number`), `pick` (`string`, a hash), and the state `pushed` and `sized` (`string`). It has no setting for the size: it reads `width` and `height` of the asset through `target`.

- No input: a magenta picture (`#ff00ff`, opaque) of the size, or 32 by 32.
- One input or more: the input whose hash is `pick`, else the first.
- A size with the two values: a larger picture is cropped and a smaller picture is padded with transparent pixels, each about its centre. No picture is scaled. An empty size keeps the size of the input.
- The run always puts the result, so that each byte storage has it. It writes `bytes` through `target`, and it writes `pushed` (the hash) and `sized` (the size that it read, as `<width>x<height>`, or the empty text).
- A `target` that is not valid gives the problem `The asset of this pipeline is gone.` and no write through the reference.

A change of a field of the product sends no event to the workbench. So the reconciler has the rule **R6**: an enabled result stage with no working task whose `sized` is not the size of its asset gets the event `run` with the value `size` (`<width>x<height>`, or the empty text), unless its last run failed at its current mark and with the value `size` of the current size. A task that a person stopped is a failed run. The reconciler keeps that pair in memory only, as the failed mark of R2. `readPipeline` gives the result stage as out of date while `sized` differs, and the pipeline as settled when its last run failed at that pair. `runStage` gives a result stage the value `size` too. The action `setAssetSize` writes the two fields of the asset.

The actions never remove, disable, or move the result stage, and they add each stage before it.

### D10. Each image asset has a pipeline entity

The reconciler has the rule **R5**: each image asset of the product that no pipeline belongs to gets a pipeline entity. The reconciler copies the picture into the workbench byte storage and sends one `store/add-entity`: a `File` stage with `file`, `output`, `runs`, `taken`, and `made` of the current picture, and a result stage with `target`, `output`, `made`, `pushed`, and `sized`. No stage is out of date after it, and the picture does not change. An asset with no picture gets only the result stage, which then runs.

So each path that makes an image asset gives a pipeline: the import of the page, `putImage` with `addAsset`, a task that adds an asset, and a hand edit of `state.json`. The import does not change. The action `newImageAsset` makes the asset and the entity in one plan, so its result names the entity at once.

The owner said on 2026-12-13 that no project of an earlier version must keep working. So the design has no read path for an image with no pipeline entity: until R5 ran, `readPipeline` gives no pipeline for the asset.

### D11. A picture that changed outside its pipeline

The pipeline is the source of the picture. The reconciler has the rule **R7**, for a settled pipeline whose asset has a picture that is not `pushed` of its result stage. It checks the rule after each applied input, at its start, and after each read of the product model folder that a watch started:

- When the pipeline is exactly a `File` stage and the result stage, the reconciler copies the new picture into the workbench byte storage and sets `file` of the `File` stage to it. The pipeline runs, and the result is the new picture (cropped or padded when the asset has a size). So a designer can edit the asset file of a plain image in a paint program. When `file` already holds the picture of the asset, the reconciler sends nothing for R7.
- Else the reconciler writes `pushed` into the asset again (`product/set-field`), and logs `wishem: the picture of <file> was changed outside its pipeline, and the result of the pipeline is written again`. The bytes of the other picture stay in the hidden store.

The page has no control for this case. The topic `image-pipeline` tells the agent to change a picture only through the pipeline tools.

### D12. The actions are pure functions

Each action reads the state and gives a plan: the hashes that the workbench byte storage needs from the product, and the inputs in order. `runPlan` copies the bytes and sends the inputs. The page and the agent give their own `PipelineHost`. An action gets the new IDs from its caller.

### D13. An asset that is gone

A pipeline whose `target` names no component keeps its entity. `readPipelines` does not list it. When an undo brings the asset back, the pipeline is there. `2336` removes such entities in the garbage collect.

## Interfaces

`@thrashplay/wishem-scripts` (`src/stage.ts`, `src/types.ts`, `src/sidecar.ts`):

```ts
export interface StageSidecar {
  readonly run: 'automatic' | 'manual'
  readonly cost?: boolean
  readonly state?: readonly string[]
  readonly from?: string
  /** The stage works on each picture alone. */
  readonly each?: boolean
  /** The label of the run button of a manual stage. At most 24 characters. */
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
  /** Settings and state of the stage to write. */
  readonly write?: Partial<S>
  readonly through?: { readonly [K in keyof R]?: Partial<R[K]> }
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

/** The sidecar of the script of the task: its prop names and its key stage. runTask sets it. */
// member of TaskContext:
readonly sidecar?: { readonly props: readonly string[]; readonly stage?: StageSidecar }

export const stage: <S extends object, R extends object = ScriptRefs, Secrets extends string = never>(
  make: (
    request: StageRequest<S>,
    context: StageContext<R, Secrets>,
  ) => StageOutcome<S, R> | Promise<StageOutcome<S, R>>,
  options?: TaskOptions,
) => Script<Record<string, PropValue>, 'run', R, Secrets>

/** The mark of the props of a stage: `input` and each setting. The caller gives a key for each prop name of the sidecar, with `null` for no value. */
export const stageMark: (props: Readonly<Record<string, PropValue>>, state?: readonly string[]) => string

/** The labels of the standard fields, and the reserved note names. */
export const STAGE_FIELDS: readonly ['name', 'input', 'output', 'runs', 'run', 'made', 'taken', 'problem', 'spent']
export const RESERVED_NOTES: readonly string[]
/** The reserved notes that make cannot give. */
export const PIPELINE_NOTES: readonly string[]
```

`@thrashplay/wishem-image-pipeline` (root entry, no Node.js API):

```ts
export const FILE_TYPE: Id
export const RESULT_TYPE: Id
export const builtInDefinitions: readonly ComponentTypeDefinition[]

export interface StageType {
  readonly componentType: Id
  readonly label: string
  readonly builtIn: boolean
  readonly stage: StageSidecar
  readonly props: PropMap
}

export interface PipelineState {
  readonly product: Model
  readonly workbench: Model
  /** The part `tasks`. */
  readonly tasks: unknown
  readonly stageTypes: readonly StageType[]
}

export interface StageView {
  readonly component: Id
  readonly type: Id
  readonly typeLabel: string
  readonly name: string
  readonly builtIn: boolean
  readonly run: 'automatic' | 'manual'
  readonly cost: boolean
  readonly enabled: boolean
  readonly outOfDate: boolean
  readonly status: 'idle' | 'working' | 'failed' | 'interrupted'
  readonly progress?: string
  readonly error?: string
  readonly problem?: string
  readonly settings: readonly { field: Id; name: string; type: FieldType; value: FieldValue | undefined }[]
  readonly input: readonly StagePicture[]
  readonly output: readonly StagePicture[]
  readonly runs: readonly StagePicture[]
  readonly spent: number
}

export interface PipelineView {
  readonly asset: Id
  /** The image component of the asset. */
  readonly target: Id
  readonly entity: Id
  readonly active?: string
  readonly size: { readonly width?: number; readonly height?: number }
  readonly settled: boolean
  readonly stages: readonly StageView[]
  readonly problems: readonly string[]
}

/** The first image type of the definitions of the product, or no value. */
export const imageType: (product: Model) => ComponentTypeDefinition | undefined
export const readPipeline: (state: PipelineState, asset: Id) => PipelineView | undefined
export const readPipelines: (state: PipelineState) => readonly PipelineView[]
/** The mark of a stage component, with `stageMark` of `@thrashplay/wishem-scripts`. */
export const componentMark: (component: Component, stage: StageSidecar, props: PropMap) => string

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
  setAssetSize(state: PipelineState, args: { asset: Id; width?: number; height?: number }): Plan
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
  runStage(state: PipelineState, args: { asset: Id; stage: string; values?: EventValues }, newId: NewId): Plan
  stopStage(state: PipelineState, args: { asset: Id; stage: string }): Plan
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

`stage` of an action argument is the component ID or the `name` of the stage. `pictures` of `selectOutput` are labels or hashes of the `runs` of the stage.

`construct-manager`: the option `builtInScripts?: string` of `startScriptHost`, of `startTaskProcess`, and of `scriptProcessOptions` (the read paths). `workbench-app/scripts/start.ts` passes `stagesFolder` of `@thrashplay/wishem-image-pipeline/node` to the script host and to the task process.

## Data Model

The pipeline uses the model folder of the workbench. No store and no file form changes.

```mermaid
erDiagram
  ProductAsset ||--|| ImageComponent : has
  PipelineEntity ||--|{ StageComponent : "has, in order"
  StageComponent }o--|| StageType : "is of"
  StageComponent ||--o{ Picture : "runs, output, input"
  ResultStage ||--|| ImageComponent : "target, writes bytes"
  ImageComponent {
    string bytes "the active picture"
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

New: `PipelineEntity`, `StageComponent`, `StageType`, `Picture` (each is data of the existing model: an entity, a component, a component type with a sidecar, and an item of an `image-list` value). Not changed: `ProductAsset`, `ImageComponent`.

```mermaid
stateDiagram-v2
  [*] --> OutOfDate : added
  OutOfDate --> Working : run (a person, the agent, or the reconciler for an automatic stage)
  Working --> Current : the result writes made = mark
  Working --> OutOfDate : a setting or the input changed during the run
  Working --> Failed : error, stop, or time limit
  Failed --> Working : run
  Current --> OutOfDate : a setting or the input changes
  Current --> Disabled : disable
  OutOfDate --> Disabled : disable
  Disabled --> OutOfDate : enable
```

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
  Rec->>Hub: store/write-fields Result.input = [H1] (R1)
  Hub-->>Rec: applied
  Rec->>Hub: update/send run to Result (R2)
  Hub->>Run: task run of Result
  Run-->>Hub: tasks/result output [H2], pushed H2, through target bytes = H2
  Hub->>Product: product asset bytes = H2
  alt the run of a stage fails
    Run-->>Hub: tasks/result error
    Note over Rec: no new run until the mark of the stage changes
  end
```

## Failure Modes

| Failure                                              | Behavior                                                                                                    | Recovery                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A run of an automatic stage fails                    | The entry of the task is `failed`. The stage is out of date. The reconciler sends no new run for that mark. | A change of a setting or of the input, or `runStage`.       |
| A run fails for a part of its pictures               | `make` gives the pictures that it has and `problem`. The run is successful.                                 | `runStage` again.                                           |
| The hub refuses a feed or a run of the reconciler    | One log line. The next applied input checks the rules again.                                                | None needed.                                                |
| Two applied inputs in a short time                   | The reconciler works in one queue and reads the state at the time of each check.                            | None needed.                                                |
| A setting changes while the run works                | The result writes the old mark. The stage is out of date, and an automatic stage runs again.                | None needed.                                                |
| A rewind to between a result and its feed            | The reconciler sends the feed again.                                                                        | None needed.                                                |
| The product asset is removed                         | The result stage gives the problem of D9. `readPipelines` does not list the pipeline.                       | An undo brings the asset and the pipeline back.             |
| A copy of bytes of a plan fails                      | `runPlan` sends no input and gives the problem.                                                             | The caller tries again. A copy is idempotent.               |
| An input of a plan is refused after an earlier input | `runPlan` stops and gives the problem with the number of applied inputs.                                    | The designer undoes, or the agent reads the pipeline again. |
| The copy of the picture for R5 or R7 fails           | The reconciler sends no input for that asset and logs one line.                                             | The next applied input tries again.                         |
| Two reconcilers on one hub                           | Not supported. `attachPipelines` is attached one time, by the start of the workbench.                       | None.                                                       |

The feed, the run event for one mark, a copy of bytes, and the rules R5, R6, and R7 are idempotent. `addStage` is not: a second call adds a second stage.

## Examples

```json
{ "tool": "addImageAsset", "arguments": { "source": "file", "file": "sha256-41ae…", "name": "ship" } }
→ { "ok": true, "asset": "a_3f9c21d0-…", "pipeline": "e_77ab0e12-…" }

{ "tool": "readPipeline", "arguments": { "asset": "a_3f9c21d0-…" } }
→ { "asset": "a_3f9c21d0-…", "entity": "e_77ab0e12-…", "active": "sha256-9d1c…", "size": {}, "settled": true,
    "stages": [
      { "name": "File", "type": "File", "run": "automatic", "enabled": true, "outOfDate": false, "status": "idle",
        "settings": { "file": "sha256-41ae…" }, "output": [{ "label": "File 1.1", "image": "sha256-41ae…", "width": 32, "height": 32 }] },
      { "name": "Result", "type": "Result", "run": "automatic", "enabled": true, "outOfDate": false, "status": "idle",
        "settings": { "pick": null }, "output": [{ "label": "Result 1.1", "image": "sha256-9d1c…" }] } ] }

{ "tool": "setAssetSize", "arguments": { "asset": "a_3f9c21d0-…", "width": 16, "height": 16 } }
→ { "ok": true, "seq": 431 }

{ "tool": "removeStage", "arguments": { "asset": "a_3f9c21d0-…", "stage": "Result" } }
→ error: "stage: The result stage cannot be removed."

{ "tool": "writeScript", "arguments": { "target": "workbench", "name": "File", "code": "…" } }
→ error: "name: The stage type File comes with Wishem and cannot be changed. Make a derived stage type."
```

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                                                                                             |
| -------------------------------------- | -------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-image-pipeline`    | private (new)        | minor | The model, the actions, the reconciler, the stage types `File` and `Result`.                                                                                    |
| `@thrashplay/wishem-scripts`           | private              | minor | `stage()`, the key `stage` of a sidecar, the built-in folder of a load.                                                                                         |
| `@thrashplay/wishem-update`            | private              | minor | The task context gives the sidecar of the script.                                                                                                               |
| `@thrashplay/wishem-construct-manager` | private              | minor | The option `builtInScripts` of the script host, of the task process, and of the read paths.                                                                     |
| `@thrashplay/wishem-agent`             | private              | minor | The ten tools, the refusals, the topic `image-pipeline`, the system prompt.                                                                                     |
| `@thrashplay/wishem-workbench-app`     | private              | minor | The start: the definitions, the built-in scripts, and the reconciler.                                                                                           |
| `@thrashplay/wishem`                   | private              | minor | The archive holds the new package. The type `Image` of a new project has `width` and `height`.                                                                  |
| `@thrashplay/wishem-docs-check`        | private              | patch | The package dependency view has a new package.                                                                                                                  |
| Dependents (one changeset, patch)      | private              | patch | Each package that depends on a changed package: `-command`, `-product-build`, `-three-renderers`, `-pixi-page`, `-renderer-godot`, `-trial-game`, `-workbench`. |

No published package changes. The new package and its dependencies change the package dependency view, so the task that adds the package runs `render.mjs`.

## Risks / Trade-offs

- The reconciler sends inputs after an applied input, so the record has more inputs, and a state between a result and its feed exists for a short time. The page reads `settled` of `readPipeline`.
- `runs` grows with each new picture. One item is about 150 bytes in the model, and each picture is a byte file of the workbench model folder. `2336` gives the removal and the garbage collect.
- The definitions of the stage types of Wishem are in the model of the project. A later version of Wishem can add a field. It never removes or renames one.
- A stage script runs in the task process, so each run costs the start of a task. A pipeline of many automatic stages runs them one after the other.
- A hand edit that puts a stage after the result stage gives a problem of `readPipeline`. No rule repairs it.

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- A test of the model and of the actions uses plain model objects and no hub.
- A test of the reconciler uses a real hub with the stores `store` and `product` and a fake task runner that answers a `run` with a result. It waits on `idle()`, never on a fixed time.
- A test of `stage()` calls the handler with a fake task context and checks the writes.
- A test of the start uses real processes, in the form of `workbench-app/src/start.*.test.ts`, with the script `scripts/call-tools.ts`. Each limit is at least 3 times the expected time. No process stays after a pass or a failure.
- Each time limit of a test with real processes or a browser is at least 3 times the expected time. Each wait has its own limit below the limit of the test. No process stays after a pass or a failure.
- Run each test with real processes five times in a row, each in a slot. Three runs are plain. Two runs are under load (`under-load.mjs`).
- A test of an agent tool checks the record: the type, the payload, and the source of each input.

## The test guide

Each result is the result after this change. Each step uses the root of the worktree and Node.js 26. Run each lint, test, and build command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-image-pipeline exec vitest run`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-scripts exec vitest run src/stage.test.ts src/sidecar.test.ts`. Result: each test passes.
3. Make a new project in a temporary folder with the launcher (`wishem new`), and write a file of calls for `nodejs/wishem/workbench-app/scripts/call-tools.ts`: `putImage` (target `workbench`, 4 by 2 pixels), `addImageAsset` with `source: "file"` and the hash, `runStage` of `Result` with `wait: true`, `setAssetSize` with `width` 2 and `height` 2, `runStage` of `Result` with `wait: true`, `addImageAsset` with `source: "empty"`, `runStage` of `Result` of the new asset with `wait: true`, `putImage` (target `product`, 3 by 3 pixels), `addAsset` with one `Image` component and that hash, and `readPipeline` with no argument. Each `runStage` waits until the pipeline is settled, with its own limit below the limit of the test, so no step reads a pipeline that still runs.
4. Run the calls with the model, the product, and the scripts of the project. Result: each call has a line `ok`.
5. Read the pipeline in the result of the second `runStage`. Result: `settled` is `true`, no stage is out of date, `size` is 2 by 2, and the active picture is 2 by 2 pixels. The asset file of the first asset in `product/model/assets/` is a PNG file of 2 by 2 pixels, and the image component of the asset in `product/model/state.json` has `width` 2 and `height` 2.
6. Read the pipeline in the result of the third `runStage`. Result: the pipeline has only the stage `Result`, and the active picture is 32 by 32 pixels of `#ff00ff`.
7. Read the result of the last `readPipeline`. Result: three lines. The third asset, which `addAsset` made, has a pipeline with two stages (the rule R5), and its picture is the picture of 3 by 3 pixels.
8. Run `ls` on `workbench/scripts` of the project. Result: the folder holds no file `File.ts` and no file `Result.ts`.
9. Build the product of the project (`wishem build`). Result: the build holds three image files, and no file of `workbench/model/bytes/`.
10. Stop the workbench. Save a different PNG file over the asset file of the third asset, and start the workbench with one call `readPipeline` for that asset. Result: `file` of its `File` stage is the new picture, and the active picture is the new picture (the rule R7).
11. While the workbench runs, save one more PNG file over the asset file of the third asset, and call `readPipeline` for that asset until `settled` is `true` and `file` of the `File` stage changed, with its own limit. Result: `file` of its `File` stage and the active picture are the new picture (the rule R7).

Steps 3 to 11 are the test `workbench-app/src/start.image-pipeline.test.ts`.
