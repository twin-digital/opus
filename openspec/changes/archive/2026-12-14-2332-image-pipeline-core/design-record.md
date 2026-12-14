# Design record

This file holds the text that no implementer needs: the decisions that were not taken, the notes about the first build, the interfaces of the first build that do not change, and the plan of a later mode. `design.md` holds the model.

## The decisions that were not taken

- D1: the order of the components of the entity is the order of the stages, and a stage type `Result` ends each pipeline (the first build). The owner replaced it on 2026-12-13: the order was a side effect of the entity, each action had a special case for the result stage, and a reference had two forms.
- D1: a new part of the joined state with its own inputs and its own kind of code file. Rejected: it builds scripts, views, tasks, and their tools a second time.
- D2: `cost` as a boolean (the first build). The owner decided on 2026-12-14 that `cost` is a number, and that a secret decides if a stage costs money.
- D4: `outOfDate` of the part `tasks`. Rejected: it compares with the last run only, so a restore of an earlier state (`2336`) would show a stage as out of date that is not.
- D6: each stage pushes through a field `next` that the actions keep. Rejected: the order would be in two places, and a hand edit breaks it.
- D6: the update subsystem sends an event to the holder of a reference, or a generic event to each component, and the components wire themselves. The owner moved this to its own milestone. The source hash is the truth in the two designs, so the reconciler can move there later with no change of the model.
- D6: an automatic kind and a manual kind of a stage (the first build). Replaced: a stage that does not cost money runs when it is out of date, and a stage that costs money waits for its button.
- UI: a list control as a `reference-list` field has, with add, remove, and move. Not selected by the owner (2026-12-14): `stages` has rules that a generic control does not know (D1a).
- Non-goals that the owner moved to their own milestone: rounds in one input, and a plain handler that starts the task of its own component.

## Notes about the first build

- D3: the owner confirmed on 2026-12-13 that the asset keeps the outputs of each stage for each run, and that a label names a picture by run, stage, and number.
- D7: the owner confirmed on 2026-12-13 that the stage types of Wishem are in the package. The first build made these parts, and they stay:
  - Each process that loads the workbench scripts gets the option `builtInScripts`: a second folder that it loads with the scripts folder of the project. These are the workbench script process (the script host) and the task process, which runs each stage. A script of the project with the name or the component type of a built-in script is a load problem of the project script.
  - An installed workbench has the stages folder in `node_modules`, where Node.js strips no types. The loader of `@thrashplay/wishem-scripts` strips the types of each `.ts` file of a load (the query `load`) under `node_modules` with `stripTypeScriptTypes` of `node:module` in its load hook. The checkout and the installed workbench load the same files.
  - The digest of a script set is the digest of the code files of the scripts folder of the project, as `codeDigests` of the code part gives it. A built-in script is not in it. The digest of each script (`digests`) holds the built-in scripts too.
  - These processes run under the permission model of Node.js. `scriptProcessOptions` adds a read path (`--allow-fs-read`) for the built-in folder and for the folders of the dependency closure of the package `image-pipeline`, for each process that loads the folder. The folder gets no write path. `scriptProcessOptions` finds the dependency closure from the `package.json` above the built-in folder; `construct-manager` gets no dependency on `image-pipeline`.
- D15: a review of the first build found no gate: `update/send` checked no source, and the tool `runStage` checked no cost.
- D17: in the first build, the test guide used `runStage` of the result to wait, and the reconciler ran the result first, so the step failed.
- The milestone `[WSH] Static sprite pipeline` built the parts that this design uses: tasks, the field type `image-list`, `eachImage` with its cache, the fake image service, and writes through a reference. Its chain (each step has a `target` field that the agent sets) is not used here.
- Trade-offs that stay from the first build: the definitions of the types of Wishem are in the model of the project, and a later version of Wishem can add a field but never removes or renames one. A stage script runs in the task process, so each run costs the start of a task, and a pipeline of many stages runs them one after the other.
- The plan review of 2026-12-14 read the person sources in the code: `page-<16 hex>-input` (`agent/src/changes/ids.ts`), `wish-<uuid>` (`agent/src/sessions.ts`), and the source of `workbench-app/scripts/call-tools.ts`. Task 10 reads them again.

## The mode "generate until"

The mode "keep going until N pictures reach stage X, with a limit of tries or of cost" is planned for the milestone `[WSH] Image stages and image kinds`, with the filter stage types (#2342). It needs no change of this model. One click of a person grants a ceiling of tries and of cost. The reconciler keeps the grant in memory only, counts the output of stage X after each round, and sends the next `run` with `add: true` to the generate stage inside the grant. A restart clears the grant, so a restart never starts a round that costs money. #2342 adds the path of the grant through the money gate (D15).

## The interfaces of the first build that do not change

`@thrashplay/wishem-scripts`:

```ts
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

export const stage: <S extends object, R extends object = ScriptRefs, Secrets extends string = never>(
  make: (
    request: StageRequest<S>,
    context: StageContext<R, Secrets>,
  ) => StageOutcome<S, R> | Promise<StageOutcome<S, R>>,
  options?: TaskOptions,
) => Script<Record<string, PropValue>, 'run', R, Secrets>
```

`@thrashplay/wishem-image-pipeline`:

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
