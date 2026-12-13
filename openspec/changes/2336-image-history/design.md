# Design

## Context

- A pipeline is an entity of the workbench model (`2332-image-pipeline-core`). Each stage keeps each picture of each run in `runs`, and the picture of an item is a byte file of the workbench model folder (`bytes/`). The storage removes a byte file that no value names. The hidden store `.wishem/blobs/` never removes a file.
- The byte index is joined state. A start rebuilds it from the hashes of the model, so a hash that no value names has no entry after a restart: the bytes handler does not serve it, and the store refuses a value with it.
- The record of the hub holds no time, and a rewind of the workbench rewinds the model.
- The plan `2280-picture-versions` gave a local file with the earlier hashes of each `bytes` value of an asset. The owner cancelled it. Its decisions D1 (a local file), D2 (one entry for each content), D3 (the writer follows the applied inputs), D4 (the start fills in), and D5 (a read adds the byte index entries) are used here for the full state of a pipeline.
- `2333-image-asset-view` gives the asset view and the list of the pictures of a stage. `2335-generate-stage` gives the note `from` and the references.

## Goals / Non-Goals

**Goals:**

- Actions 11, 12, and 17 of #2330: make a result its own asset, delete a result, collect the garbage, see the earlier states, and restore one.
- A restore gives back the pipeline and the picture of the state, with no run and no cost.
- The garbage collect never removes a picture that a restore of a listed state needs.
- An image with no pipeline entity also has earlier pictures and a restore (the need of #2280).

**Non-Goals:**

- A history that git shares. A compare view of two states. A restore of a removed asset.
- A removal of a file of the hidden store.

## Decisions

### D1. The states are in a local file

`attachPipelineHistory` writes `.wishem/pipeline-history.json` of the workbench model folder. The file is local, as the hidden store is.

- Alternative: a field of the result stage. Rejected: the model has no time, a rewind would rewind the history, and each state would go over the link to each page.
- Alternative: a committed file. Rejected: a state names pictures whose byte files the storage removes when no value names them, so a clone would have states with no bytes.

### D2. What a state holds

A state of an asset with a pipeline entity holds the ID of the entity, the active picture, and each stage: the component ID, the type, the flag, and each field but `input`, `runs`, `run`, and `spent`. A state of an asset with no pipeline entity holds only the active picture.

- `input` follows from the outputs. `runs` only grows, and a restore keeps the current value. `run` never goes back, so a label is never used two times. `spent` never goes back, so a total does not fall.
- The key of a state is the mark of its content. The list of an asset holds each key one time, newest first, with the last time. At most 50 states for each asset. The write removes the oldest.

### D3. When the writer records a state

The writer follows the applied inputs. After an input, for each image asset of the product, it records the state when the pipeline is settled (`settled` of `readPipeline`) and the key is not the key of the newest state. So a run of three stages gives one state, not three. At the start, it records the state of each asset in the same way, so a change while no workbench ran becomes the newest state.

### D4. A read gives back the byte index entries

`listStates` gives the states of an asset with the byte entry of each active picture. For a hash with no entry in a byte index, it calls `ensure` of the byte storage, which adds the entry from the hidden store. A hash with no bytes gives `missing: true`, and that state cannot be restored.

A restore calls `ensure` for each picture of the state (the outputs, the fixed references, and the active picture), in the two byte storages, before its inputs.

### D5. A restore replaces the entity

The action `restoreState` gives this plan:

1. `ensure` for each hash of the state.
2. `store/remove-entity` for the pipeline entity of the asset, when it has one.
3. `store/add-entity` with the entity of the state, when the state has one. Each component gets `runs`, `run`, and `spent` of the current component with the same ID. A component that the pipeline no longer has gets `runs` with the pictures of its output, with their notes.
4. `product/set-field` with the active picture of the state.

After the plan, each `made` is the mark of the restored settings and of the input that the reconciler feeds from the restored outputs, so no stage is out of date and no stage runs. `pushed` is the active picture, so the pipeline has no mismatch.

When input 3 is refused, the plan sends `store/add-entity` with the entity from before the restore, so the pipeline is as before.

- Alternative: one `store/write-fields`. Rejected: it cannot bring back a removed stage or the order.

This is the recommendation for question Q9 of the report (the form of the history and of the restore).

### D6. The note picked

- The action `selectOutput` gives the note `picked` to each picture that it puts into an output.
- The reconciler gets the rule **R4**: the picture of `runs` of the stage before the result stage whose hash is the input that gives the result has the note `picked`.
- Each picture of `runs` of the result stage was the active picture. The garbage collect keeps it with no note.

### D7. The removal of pictures

`removePictures` removes items of `runs` of one stage in one `store/write-fields` input. It refuses a picture of the `output` of its stage and a picture that a reference of a pipeline holds. It refuses a picture with the note `picked` and a picture of a state of the history unless the caller gives `force`. The page asks first and then gives `force`.

### D8. The garbage collect

`garbagePlan` gives the pictures of `runs` that nothing needs. A picture is needed when it is:

1. in the `input` or the `output` of a stage, or in `runs` of the result stage;
2. picked;
3. a reference of a stage of a pipeline of the project;
4. a picture of a state of the history of its asset;
5. named by the note `from` of a needed picture of the same stage (and so on).

`collectGarbage` gives one `store/write-fields` input for each pipeline with garbage, and one `store/remove-entity` for each pipeline entity whose asset is gone. The scope is one asset or the project. The page shows the count and asks: `Remove 23 pictures that nothing uses?` The bytes stay in the hidden store, so `Undo last change` brings the pictures back.

The owner confirmed the keep rule and the confirmation with the count on 2026-12-13. Rules 3 and 4 follow from the references and from the states.

### D9. Promote

`promotePicture` gives the plan that copies the bytes into the product byte storage and adds an asset to the product with the picture, as `newImageAsset` adds one. The new asset has no pipeline entity: it reads as a pipeline with a file stage.

### D10. The routes and the tools read the history through one interface

The start gives the page routes and the tool server one `PipelineHistory` object. `GET /@wishem/pipeline-states?asset=<id>` gives the list. The restore of the page and of the tool run the plan of `restoreState` with the state that the list gave.

## Interfaces

`@thrashplay/wishem-image-pipeline` (`src/node.ts`, `src/history.ts`, `src/garbage.ts`):

```ts
export interface StageSnapshot {
  readonly component: Id
  readonly type: Id
  readonly enabled: boolean
  /** Each field but `input`, `runs`, `run`, and `spent`. */
  readonly fields: Readonly<Record<Id, FieldValue>>
}

export interface PipelineSnapshot {
  /** The mark of the content. */
  readonly key: string
  /** ISO 8601, the last time that the asset had this state. */
  readonly at: string
  readonly active?: string
  readonly entity?: Id
  readonly stages?: readonly StageSnapshot[]
}

/** The form of `.wishem/pipeline-history.json`. */
export interface PipelineHistoryFile {
  readonly version: 1
  /** Key: the ID of the product asset. Newest first, at most 50. */
  readonly assets: Readonly<Record<Id, readonly PipelineSnapshot[]>>
}

export interface ListedState extends PipelineSnapshot {
  readonly current: boolean
  readonly entry?: ByteEntry
  readonly missing?: true
  /** What differs from the state before it, for example `Flip turned off` or `prompt of Generate`. */
  readonly changes: readonly string[]
}

export interface PipelineHistory {
  list(asset: Id): readonly PipelineSnapshot[]
  listStates(asset: Id): Promise<readonly ListedState[]>
  /** Each hash that a state of the asset names. */
  hashes(asset: Id): ReadonlySet<string>
  idle(): Promise<void>
  close(): void
}

export interface PipelineHistoryOptions {
  readonly reader: HubReader
  readonly folder: string
  readonly stageTypes: () => readonly StageType[]
  readonly ensure: (hash: string) => Promise<ByteEntry | undefined>
  readonly now?: () => Date
  readonly log: (line: string) => void
}
export const attachPipelineHistory: (options: PipelineHistoryOptions) => PipelineHistory

// root entry
export const snapshotOf: (state: PipelineState, asset: Id) => Omit<PipelineSnapshot, 'at'> | undefined
export interface GarbagePlan {
  readonly pictures: readonly { asset: Id; stage: string; label: string; image: string }[]
  readonly entities: readonly Id[]
}
export const garbagePlan: (state: PipelineState, kept: (asset: Id) => ReadonlySet<string>, asset?: Id) => GarbagePlan

// actions
restoreState(state: PipelineState, args: { asset: Id; snapshot: PipelineSnapshot }): Plan
removePictures(state: PipelineState, args: { asset: Id; stage: string; pictures: readonly string[]; force?: boolean }, kept: ReadonlySet<string>): Plan
collectGarbage(state: PipelineState, plan: GarbagePlan): Plan
promotePicture(state: PipelineState, args: { asset: Id; stage: string; picture: string; name?: string }, newId: NewId): Plan
```

`Plan` gets `ensure: readonly string[]` and `copyToProduct: readonly string[]`. `PipelineHost` gets `ensure(hash)` and `copyToProduct(hash)`.

`@thrashplay/wishem-host-nodejs` (`src/byte-store.ts`):

```ts
export interface StoredBytes {
  // … put, read, fileOf
  /** The byte index entry of a hash. Adds the entry from the hidden store when the index has none. */
  ensure(hash: string): Promise<ByteEntry | undefined>
}
```

`workbench-app` (`scripts/pipeline-states-routes.ts`): `GET /@wishem/pipeline-states?asset=<id>`, `POST /@wishem/pipeline-bytes?hash=<hash>&ensure=1`, and `POST /@wishem/pipeline-bytes?hash=<hash>&to=product`.

## Data Model

```mermaid
erDiagram
  Bytes {
    string hash PK
  }
  PipelineState {
    string asset PK "the ID of the product asset"
    string key PK "the mark of the content"
    string at
    string active
  }
  PipelineState }o--o{ Bytes : "names by hash"
```

New: `PipelineState` (a record of `.wishem/pipeline-history.json` of the workbench model folder). Not changed: `Bytes`. A `PipelineState` can name a hash whose file a person removed. `listStates` gives it with `missing: true`.

```mermaid
stateDiagram-v2
  [*] --> Kept : a run makes the picture
  Kept --> Picked : selectOutput, or the input that gives the result
  Kept --> Removed : removePictures, or the garbage collect
  Picked --> Removed : removePictures with force
  Removed --> Kept : Undo last change
```

## Main flow

```mermaid
sequenceDiagram
  participant Person
  participant Page
  participant Route as pipeline-states route
  participant Hist as Pipeline history
  participant Bytes as Byte storage
  participant Hub

  Person->>Page: selects the asset
  Page->>Route: GET /@wishem/pipeline-states?asset=a_1
  Route->>Hist: listStates(a_1)
  Hist->>Bytes: ensure(active of each state)
  Route-->>Page: 200 { states }
  Person->>Page: Restore (state K3)
  Page->>Route: POST /@wishem/pipeline-bytes?hash=…&ensure=1 (each hash of K3)
  Page->>Hub: store/remove-entity
  Page->>Hub: store/add-entity (the entity of K3)
  alt the hub refuses the entity of K3
    Page->>Hub: store/add-entity (the entity from before)
    Page-->>Person: Not restored, with the problem
  else
    Page->>Hub: product/set-field bytes = active of K3
    Hub-->>Hist: applied, settled: K3 moves to the top
    Page->>Route: GET again
  end
```

## Failure Modes

| Failure                                      | Behavior                                                                                                                                                                                                                                                          | Recovery                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| The history file is not JSON or not the form | One warning in the log. The writer starts with an empty history and records the current states.                                                                                                                                                                   | The next write replaces the file.                         |
| A write of the history file fails            | One warning. The list in memory stays correct.                                                                                                                                                                                                                    | The next change writes the whole file again.              |
| Two changes in a short time                  | The writes go in one queue. Each write is one step (a temporary file and a rename).                                                                                                                                                                               | None needed.                                              |
| A file of the hidden store is gone           | The state has `missing: true`. `Restore` is disabled, and the tool refuses.                                                                                                                                                                                       | None. The state cannot be restored.                       |
| The hub refuses the entity of the state      | The plan adds the entity from before. The result is `Not restored` with the problem.                                                                                                                                                                              | The designer tries a different state.                     |
| The hub refuses the picture after the entity | The pipeline is the pipeline of the state, with a mismatch.                                                                                                                                                                                                       | `Use the result of the pipeline`.                         |
| A stage type of the state is gone            | The restore applies. The stage has the problem of a stage with no stage type.                                                                                                                                                                                     | A wish makes the stage type again, or an undo.            |
| The history of a different computer          | The file is local, so a clone has no earlier state. Its garbage collect does not know the states of the first computer.                                                                                                                                           | Collect the garbage on the computer that has the history. |
| A garbage collect and a run at the same time | A write of `runs` replaces the value, so a picture of a run that ends during the collect could be lost. The page disables the garbage collect while a pipeline of its scope is not settled, and the action refuses with `A stage works. Try again after the run.` | Wait for the run.                                         |

A read of the states is idempotent. A restore of the current state is refused (`This state is the state now.`). `collectGarbage` with an empty plan sends no input.

## Examples

```http
GET /@wishem/pipeline-states?asset=a_3f9c21d0-… HTTP/1.1
Origin: http://127.0.0.1:5173

HTTP/1.1 200 OK
Cache-Control: no-store

{"states":[
  {"key":"fnv1a64-9d1c0a11b2c3d4e5","at":"2026-12-13T14:02:11.000Z","current":true,"active":"sha256-9d1c…","entry":{"mediaType":"image/png","size":812,"width":32,"height":32},"changes":["prompt of Generate"]},
  {"key":"fnv1a64-41ae77f0a1b2c3d4","at":"2026-12-13T13:47:55.000Z","current":false,"active":"sha256-41ae…","entry":{"mediaType":"image/png","size":790,"width":32,"height":32},"changes":["Flip added"]},
  {"key":"fnv1a64-07bb00112233aabb","at":"2026-12-12T18:20:03.000Z","current":false,"active":"sha256-07bb…","missing":true,"changes":[]}
]}
```

```json
{ "tool": "collectGarbage", "arguments": { "asset": "a_3f9c21d0-…" } }
→ { "count": 23, "pictures": [{ "stage": "Generate", "label": "Generate 1.1" }, …], "entities": 0, "removed": false }

{ "tool": "collectGarbage", "arguments": { "asset": "a_3f9c21d0-…", "confirm": true } }
→ { "count": 23, "entities": 0, "removed": true, "seq": 640 }

{ "tool": "removePictures", "arguments": { "asset": "a_3f9c21d0-…", "stage": "Generate", "pictures": ["Generate 2.1"] } }
→ error: "pictures.0: The picture Generate 2.1 is picked. Give force to remove it."

{ "tool": "restorePipelineState", "arguments": { "asset": "a_3f9c21d0-…", "state": "fnv1a64-07bb00112233aabb" } }
→ error: "state: The bytes of this state are missing."
```

## Package Impact

| Package                             | Published or private | Bump  | Why                                                                                                                                                                        |
| ----------------------------------- | -------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-image-pipeline` | private              | minor | The history, the snapshot, the restore, the garbage plan, the actions, R4.                                                                                                 |
| `@thrashplay/wishem-host-nodejs`    | private              | minor | `StoredBytes.ensure`.                                                                                                                                                      |
| `@thrashplay/wishem-agent`          | private              | minor | The five tools and the guide.                                                                                                                                              |
| `@thrashplay/wishem-workbench-app`  | private              | minor | The routes, the section `Earlier states`, the dialogs, the picture menu.                                                                                                   |
| Dependents (one changeset, patch)   | private              | patch | `@thrashplay/wishem`, `-command`, `-construct-manager`, `-docs-check`, `-pixi-page`, `-product-build`, `-renderer-godot`, `-three-renderers`, `-trial-game`, `-workbench`. |

No published package changes. No package and no dependency is new.

## UI

The look follows option A of `2333-image-asset-view`. See question Q6 of the report.

```
┌ Inspector ────────────────────────────────────────────────┐
│ … header, size, STAGES, the panel of the stage …          │
│ │ PICTURES                                                │
│ │ ┌──┐ Generate 2.1  PICKED  [x] In the output      [⋯]  │
│ │ ┌──┐ Generate 1.2          [ ] In the output      [⋯]  │
│ │        ⋯ menu: Make its own asset · Remove              │
│ EARLIER STATES                       [Collect garbage...] │
│ ┌──┐ 13 Dec, 13:47   Flip added                [Restore]  │
│ ┌──┐ 12 Dec, 18:20   Bytes missing             [Restore]░ │
│ [x] Asset enabled                                         │
└───────────────────────────────────────────────────────────┘
 assets section, menu Add image:  … · Collect garbage of all images...
```

- New components in `workbench-app/src/components/`: `EarlierStates`, `PictureMenu`, `ConfirmDialog` (when the page has none of that form), and the badge `Picked` in `StagePictures`. They use `Thumbnail`, `Button`, `Menu`, `Spinner`, `Callout`, and `Badge`. No new token.
- The time format is `D MMM, HH:mm` in the local time of the page, for example `13 Dec, 13:47`.

| Component       | States                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EarlierStates` | loading; ready; empty (`No earlier states. Each change of this image adds one.`); error with `Try again`; bytes missing; restoring; not restored; disabled |
| `PictureMenu`   | closed; open; `Remove` disabled with the reason (`In the output`, `A reference uses it`); promoting; not saved                                             |
| `ConfirmDialog` | the removal of a picked picture; the garbage collect with a count; the garbage collect with nothing to remove (`Nothing to remove.`); working; failed      |

- Narrow viewport: at 320 pixels a state row keeps the thumbnail at the left and `Restore` at the right, and the time and the changes wrap between them.
- Keyboard and focus: the section is a list with the name `Earlier states`. Each `Restore` has the name `Restore the state of <time>`. After a restore, the focus goes to the first `Restore` of the new list, or to the heading of the inspector. A dialog holds the focus, Escape cancels it, and the focus goes back to its button. After a removal, the focus goes to the menu button of the next picture.

## Risks / Trade-offs

- The history is for each computer. A clone has no earlier state, and its garbage collect can remove a picture that a state of a different computer names. The designer guide says so.
- A restore is three inputs. `Undo last change` of the page undoes them one at a time. An undo of a wish removes the three.
- The writer reads each image asset after each applied input. It skips an input that changes neither the store `store` nor the store `product`.
- A state does not hold `runs`. A picture that a person removed with `force` is not in a restored stage, and a state that names it as an output gets it back only from the hidden store, through `ensure`.

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- A test of the history uses a real temporary model folder and a real construct of `startConstruct`, or a real hub, with a fixed `now`, and waits on `idle()`.
- A test of the garbage plan uses plain model objects. A test covers each of the five rules of D8 with one picture that only that rule keeps.
- A test of a restore after a restart stops the construct (`stop()` resolved) and starts it again on the same folder.
- A test of a restore changes each value that the restore gives back, before the restore: the `file` of the file stage, the `width` and the `height` of the result stage, the list of the stages, and the active picture. The test checks each of these values after the restore, so a restore that does nothing fails.
- A test of a route uses a real HTTP server, in the form of `secret-routes.test.ts`.
- A test of a tool checks the record: the type, the payload, and the source of each input.
- Each new specimen is in the axe test of its file. Only CI compares screenshots.
- Each time limit of a test with real processes or a browser is at least 3 times the expected time. Each wait has its own limit below the limit of the test. No process stays after a pass or a failure.
- Run each test with real processes or a browser five times in a row, each in a slot: three plain runs, and two under load.

## The test guide

Each step uses the root of the worktree and Node.js 26. Run each lint, test, and build command in a slot. The UI steps run only at the gate.

1. Run `pnpm --filter @thrashplay/wishem-image-pipeline exec vitest run src/history.test.ts src/garbage.test.ts src/restore.test.ts`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.image-history.test.ts`. Result: the test passes. Its kept folder has `workbench/model/.wishem/pipeline-history.json` with three states of the asset `hero`, newest first.
3. Make a new project, start the workbench, and import `hero.png`. Select `hero`. Result: the section `Earlier states` shows `No earlier states. Each change of this image adds one.`
4. Copy `Gold Ring.png` over the asset file of `hero` (a hand edit). Result: the section shows one row with the picture of `hero.png`.
5. Add a stage of a stage type of the test fixture (`Flip`). Result: after the run, the section shows two rows, and the first has the text `Flip added` or names the ring.
6. Press `Restore` on the row of `hero.png`. Result: the picture is `hero.png`, the list `Stages` shows `File` and `Result`, the workbench model has no pipeline entity for `hero`, and no stage ran.
7. Stop the workbench and start it again. Select `hero`. Result: the rows show their thumbnails, and `Restore` on the row with `Flip` gives the flipped ring and the three stages.
8. Open the menu of a picture of `Flip` that is not in the output and select `Make its own asset`. Result: the assets section has a new asset with that picture.
9. Press `Collect garbage...`. Result: the dialog gives a count. Confirm. Result: the pictures of the count are gone, each picture of a row of `Earlier states` still restores, and `Undo last change` brings the pictures back.
10. Remove `workbench/model/.wishem/blobs/<hash of hero.png>` while the workbench is stopped, start it, and select `hero`. Result: the row shows `Bytes missing` and a disabled `Restore`.

Steps 3 to 9 are the browser test `tests/image-history.guide.spec.ts`. Step 10 is a test of `src/start.image-history.test.ts` and of `EarlierStates.test.tsx`.
