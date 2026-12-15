# Design

## Context

- A pipeline is a pipeline component with the ordered list `stages`, on an entity of the workbench model (`2332-image-pipeline-core`). The pipeline component gives the result, and holds the size, the color of the blank picture, and the pick. The pipeline has no result stage. Each stage keeps each picture of each run in `runs`, and the picture of an item is a byte file of the workbench model folder (`bytes/`). The storage removes a byte file that no value names. The hidden store `.wishem/blobs/` never removes a file.
- The byte index is joined state. A start rebuilds it from the hashes of the model, so a hash that no value names has no entry after a restart: the bytes handler does not serve it, and the store refuses a value with it.
- The record of the hub holds no time, and a rewind of the workbench rewinds the model.
- The plan `2280-picture-versions` gave a local file with the earlier hashes of each `bytes` value of an asset. The owner cancelled it. Its decisions D1 (a local file), D2 (one entry for each content), D3 (the writer follows the applied inputs), D4 (the start fills in), and D5 (a read adds the byte index entries) are used here for the full state of a pipeline.
- `2333-image-asset-view` gives the image tab, with the list of the stages at the left and the panel at the right, and the list of the pictures of a stage. `2335-generate-stage` gives the note `from` and the references.

## Goals / Non-Goals

**Goals:**

- Actions 11, 12, and 17 of #2330: make a result its own asset, delete a result, collect the garbage, see the earlier states, and restore one.
- A restore gives back the pipeline and the picture of the state, with no run and no cost.
- The garbage collect never removes a picture that a restore of a listed state needs.
- A plain image (a pipeline with one file stage) has earlier pictures and a restore in the same way (the need of #2280).

**Non-Goals:**

- A history that git shares. A compare view of two states. A restore of a removed asset.
- A removal of a file of the hidden store.

## Decisions

### D1. The states are in a local file

`attachPipelineHistory` writes `.wishem/pipeline-history.json` of the workbench model folder. The file is local, as the hidden store is.

- Alternative: a field of the pipeline component. Rejected: the model has no time, a rewind would rewind the history, and each state would go over the link to each page.
- Alternative: a committed file. Rejected: a state names pictures whose byte files the storage removes when no value names them, so a clone would have states with no bytes.

### D2. What a state holds

A state holds the ID of the pipeline entity, the active picture, the pipeline component (its ID and each field but `input`, `runs`, `run`, `spent`, and `hold`), and each stage that its list names: the component ID, the type, the flag, and each field but `input`, `runs`, `run`, and `spent`. So the state holds the list `stages` with its order, the size, the color of the blank picture, and the pick, as fields of the pipeline component.

- `input` follows from the outputs. `runs` only grows, and a restore keeps the current value. `run` never goes back, so a label is never used two times. `spent` never goes back, so a total does not fall.
- The key of a state is an FNV-1a hash of 64 bits of its content. The list of an asset holds each key one time, newest first, with the last time. At most 50 states for each asset. The write removes the oldest.

### D3. When the writer records a state

The writer follows the applied inputs. After an input, for each image asset of the product, it records the state when the pipeline is settled (`settled` of `readPipeline`) and the key is not the key of the newest state. So a run of three stages gives one state, not three. At the start, it records the state of each asset in the same way, so a change while no workbench ran becomes the newest state.

### D4. A read gives back the byte index entries

`listStates` gives the states of an asset with the byte entry of each active picture. For a hash with no entry in a byte index, it calls `ensure` of the byte storage, which adds the entry from the hidden store. A hash with no bytes gives `missing: true`, and that state cannot be restored.

A restore calls `ensure` for each picture of the state (the outputs, the fixed references, and the active picture), in the two byte storages, before its inputs.

### D5. A restore writes the pipeline of the state, under a hold

A restore changes the product (the picture and its size) and the workbench (the pipeline component and the stages). These are inputs of two stores, and the reconciler acts after each applied input. So the pipeline component gets the state field `hold` (`boolean`), and the reconciler applies no rule to a pipeline whose pipeline component has `hold`.

The action `restoreState` gives this plan:

1. `ensure` for each hash of the state.
2. `store/set-field`: `hold` of the pipeline component is `true`.
3. One `product/write-fields` with the active picture and the size of the state (`bytes`, `width`, and `height` of the image component, as a run of the pipeline component writes them).
4. The inputs that make the stage components the components of the state: a removal of each stage component that the state does not have, an add of each component that the entity does not have (with its ID of the state), and a flag input for a wrong flag. The entity and the pipeline component stay. No input moves a component: the order is the value of `stages`.
5. One `store/write-fields` with each field of the pipeline component of the state (with `stages`, the size, and the pick), each field of each stage of the state, and with `hold` cleared. A component that the plan added gets `runs` with the pictures of its output, with their notes. Each other component keeps `runs`, `run`, and `spent`.

After input 5, each `made` is the source hash of the restored settings and of the input that the reconciler feeds from the restored outputs, and `pushed` is the active picture. So no stage is out of date, no stage runs, and no rule of the reconciler changes the picture. The one exception is a stage type whose code changed after the state: its code hash differs, so its stage is out of date after the restore, as the core design gives it (D4). The designer can keep its output with `Keep the output`.

When an input of the plan is refused, `runPlan` sends one `store/set-field` that clears `hold`, and gives the problem. The reconciler then repairs the pipeline with its rules. Each other action on a pipeline with a hold clears the hold first, so a hold of a plan that did not end does not stay.

- Alternative: remove the entity and add the entity of the state. Rejected: between the two inputs the asset has no pipeline entity, and the rule R5 of the reconciler gives it a new one.
- Alternative: one `store/write-fields`. Rejected: it cannot bring back a removed stage or the order.

The owner confirmed the local history with 50 states on 2026-12-13.

### D6. The note picked

- The action `selectOutput` gives the note `picked` to each picture that it puts into an output.
- The reconciler gets the rule **R4**: the picture of `runs` of the last enabled stage whose hash is the input that gives the result has the note `picked`.
- Each picture of `runs` of the pipeline component was the active picture. The garbage collect keeps it with no note.

### D7. The removal of pictures

`removePictures` removes items of `runs` of one stage in one `store/write-fields` input. It refuses a picture of the `output` of its stage and a picture that a reference of a pipeline holds. It refuses a picture with the note `picked` and a picture of a state of the history unless the caller gives `force`. The page asks first and then gives `force`.

### D8. The garbage collect

`garbagePlan` gives the pictures of `runs` that nothing needs. A picture is needed when it is:

1. in the `input` or the `output` of a stage or of a pipeline component, or in `runs` of a pipeline component;
2. picked;
3. a reference of a stage of a pipeline of the project;
4. a picture of a state of the history of its asset;
5. named by the note `from` of a needed picture of the same stage (and so on).

`collectGarbage` gives one `store/write-fields` input for each pipeline with garbage, and one `store/remove-entity` for each pipeline entity whose asset is gone. The scope is one asset or the project. The page shows the count and asks: `Remove 23 pictures that nothing uses?` The bytes stay in the hidden store, so `Undo last change` brings the pictures back.

The owner confirmed the keep rule and the confirmation with the count on 2026-12-13. Rules 3 and 4 follow from the references and from the states.

### D9. Promote

`promotePicture` gives the plan of `newImageAsset` with the source `file` and the picture: it copies the bytes into the product byte storage, and adds an asset and its pipeline entity with one file stage.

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
  /** A hash of the content. */
  readonly key: string
  /** ISO 8601, the last time that the asset had this state. */
  readonly at: string
  readonly active?: string
  readonly size: { readonly width?: number; readonly height?: number }
  readonly entity: Id
  /** The pipeline component: its ID, and each field but `input`, `runs`, `run`, `spent`, and `hold`. */
  readonly pipeline: { readonly component: Id; readonly fields: Readonly<Record<Id, FieldValue>> }
  /** The stages that the list of the pipeline component names, in order. */
  readonly stages: readonly StageSnapshot[]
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

`workbench-app` (`scripts/pipeline-states-routes.ts`): `GET /@wishem/pipeline-states?asset=<id>`, and two queries of the copy route of `2335`: `POST /@wishem/pipeline-bytes?hash=<hash>&ensure=1` and `POST /@wishem/pipeline-bytes?hash=<hash>&to=product`.

## Data Model

```mermaid
erDiagram
  Bytes {
    string hash PK
  }
  PipelineState {
    string asset PK "the ID of the product asset"
    string key PK "a hash of the content"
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
  Page->>Hub: store/set-field hold = true
  Page->>Hub: product/write-fields bytes and size of K3
  Page->>Hub: the inputs of the stage components
  alt the hub refuses an input
    Page->>Hub: store/set-field hold cleared
    Page-->>Person: Not restored, with the problem
  else
    Page->>Hub: store/write-fields each field of K3, hold cleared
    Hub-->>Hist: applied, settled: K3 moves to the top
    Page->>Route: GET again
  end
```

## Failure Modes

| Failure                                      | Behavior                                                                                                                                                                                                                                                          | Recovery                                                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| The history file is not JSON or not the form | One warning in the log. The writer starts with an empty history and records the current states.                                                                                                                                                                   | The next write replaces the file.                                                                                 |
| A write of the history file fails            | One warning. The list in memory stays correct.                                                                                                                                                                                                                    | The next change writes the whole file again.                                                                      |
| Two changes in a short time                  | The writes go in one queue. Each write is one step (a temporary file and a rename).                                                                                                                                                                               | None needed.                                                                                                      |
| The four files of the bytes are gone         | The state has `missing: true`. `Restore` is disabled, and the tool refuses.                                                                                                                                                                                       | None. The state cannot be restored.                                                                               |
| The hub refuses an input of a restore        | The plan clears the hold. The result is `Not restored` with the problem. The reconciler repairs the pipeline with its rules, so the pipeline can be a mix of the two states.                                                                                      | The designer restores again, or uses `Undo last change`.                                                          |
| The page closes during a restore             | The hold stays.                                                                                                                                                                                                                                                   | Each next action on the pipeline clears the hold first. `readPipeline` gives the problem `A restore did not end.` |
| A stage type of the state is gone            | The restore applies. The stage has the problem of a stage with no stage type.                                                                                                                                                                                     | A wish makes the stage type again, or an undo.                                                                    |
| The history of a different computer          | The file is local, so a clone has no earlier state. Its garbage collect does not know the states of the first computer.                                                                                                                                           | Collect the garbage on the computer that has the history.                                                         |
| A garbage collect and a run at the same time | A write of `runs` replaces the value, so a picture of a run that ends during the collect could be lost. The page disables the garbage collect while a pipeline of its scope is not settled, and the action refuses with `A stage works. Try again after the run.` | Wait for the run.                                                                                                 |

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
| `@thrashplay/wishem-workbench-app`  | private              | minor | The routes, the panel `Earlier states`, the dialogs, the picture menu.                                                                                                     |
| Dependents (one changeset, patch)   | private              | patch | `@thrashplay/wishem`, `-command`, `-construct-manager`, `-docs-check`, `-pixi-page`, `-product-build`, `-renderer-godot`, `-three-renderers`, `-trial-game`, `-workbench`. |

No published package changes. No package and no dependency is new.

## UI

The look follows the image tab of `2333-image-asset-view`, which the owner selected.

```
┌ ship ─────────────────────────────────────────────────────────────────────┐
│ … the head: picture, size, cost …                                         │
├───────────────────────────┬───────────────────────────────────────────────┤
│ STAGES       [Add step ▾] │ Earlier states           [Collect garbage...] │
│   Generate   4 pictures   │ ┌──┐ 13 Dec, 13:47   Flip added     [Restore] │
│   Flip       1 picture    │ ┌──┐ 12 Dec, 18:20   Bytes missing  [Restore]░│
│   Result     1 picture    │                                               │
│ ───────────────────────── │                                               │
│ ▸ Earlier states  (2)     │                                               │
└───────────────────────────┴───────────────────────────────────────────────┘
 the panel of a stage, PICTURES:
   ┌──┐ Generate 2.1  PICKED  [x] In the output      [⋯]
   ┌──┐ Generate 1.2          [ ] In the output      [⋯]     ⋯ menu: Make its own asset · Remove
 assets section, menu Add image:  … · Collect garbage of all images...
```

- The list at the left gets the item `Earlier states` below the stages, with the number of the earlier states. When it is selected, the right side shows the panel `Earlier states` in the place of the panel of a stage.
- New components in `workbench-app/src/components/`: `EarlierStates`, `PictureMenu`, `ConfirmDialog` (when the page has none of that form), and the badge `Picked` in `StagePictures`. They use `Thumbnail`, `Button`, `Menu`, `Spinner`, `Callout`, and `Badge`. No new token.
- The time format is `D MMM, HH:mm` in the local time of the page, for example `13 Dec, 13:47`.

| Component       | States                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EarlierStates` | loading; ready; empty (`No earlier states. Each change of this image adds one.`); error with `Try again`; bytes missing; restoring; not restored; disabled |
| `PictureMenu`   | closed; open; `Remove` disabled with the reason (`In the output`, `A reference uses it`); promoting; not saved                                             |
| `ConfirmDialog` | the removal of a picked picture; the garbage collect with a count; the garbage collect with nothing to remove (`Nothing to remove.`); working; failed      |

- Narrow viewport: below 720 pixels the item `Earlier states` is the last row of the list above the panel. At 320 pixels a state row keeps the thumbnail at the left and `Restore` at the right, and the time and the changes wrap between them.
- Keyboard and focus: the item `Earlier states` is an option of the list `Stages`. The panel is a list with the name `Earlier states`. Each `Restore` has the name `Restore the state of <time>`. After a restore, the focus goes to the first `Restore` of the new list, or to the item `Earlier states`. A dialog holds the focus, Escape cancels it, and the focus goes back to its button. After a removal, the focus goes to the menu button of the next picture.

## Risks / Trade-offs

- The history is for each computer. A clone has no earlier state, and its garbage collect can remove a picture that a state of a different computer names. The designer guide says so. Earlier states on a second computer are in the draft issue #2344 and not in this design.
- A restore is several inputs. `Undo last change` of the page undoes them one at a time. An undo of a wish removes each of them.
- The writer reads each image asset after each applied input. It skips an input that changes neither the store `store` nor the store `product`.
- A restore gives back a state with no run only when the code of each stage type is the code of the time of the state. After a change of a stage type, a stage of that type that does not cost money runs again after the restore, and a stage that costs money shows out of date.
- A state does not hold `runs`. A picture that a person removed with `force` is not in a restored stage, and a state that names it as an output gets it back only from the hidden store, through `ensure`.

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- A test of the history uses a real temporary model folder and a real construct of `startConstruct`, or a real hub, with a fixed `now`, and waits on `idle()`.
- A test of the garbage plan uses plain model objects. A test covers each of the five rules of D8 with one picture that only that rule keeps.
- A test of a restore after a restart stops the construct (`stop()` resolved) and starts it again on the same folder.
- A test of a restore changes each value that the restore gives back, before the restore: the `file` of the file stage, the size of the pipeline, the list of the stages and its order, and the active picture. The test checks each of these values after the restore, so a restore that does nothing fails.
- A test of a route uses a real HTTP server, in the form of `secret-routes.test.ts`.
- A test of a tool checks the record: the type, the payload, and the source of each input.
- Each new specimen is in the axe test of its file. Only CI compares screenshots.
- Each time limit of a test with real processes or a browser is at least 3 times the expected time. Each wait has its own limit below the limit of the test. No process stays after a pass or a failure.
- Run each test with real processes or a browser five times in a row, each in a slot: three plain runs, and two under load.

## The test guide

Each result is the result after this change. Each step uses the root of the worktree and Node.js 26. Run each lint, test, and build command in a slot. The UI steps run only at the gate.

1. Run `pnpm --filter @thrashplay/wishem-image-pipeline exec vitest run src/history.test.ts src/garbage.test.ts src/restore.test.ts`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.image-history.test.ts`. Result: the test passes. Its kept folder has `workbench/model/.wishem/pipeline-history.json` with three states of the asset `hero`, newest first.
3. Make a new project, start the workbench, and import `hero.png`. Select `hero`, press `Edit image`, and select the item `Earlier states`. Result: the panel shows `No earlier states. Each change of this image adds one.`
4. Copy `Gold Ring.png` over the asset file of `hero` (a hand edit). Result: the picture of the head is the ring, and the panel shows one row with the picture of `hero.png`.
5. Add a stage of the stage type `Flip` of the fixture of this change, and set the size to 8 by 8 in the panel of the row `Result`. Result: after the runs, the panel shows three rows, and the first row has the text `Flip added`.
6. Press `Restore` on the row of `hero.png`. Result: the picture is `hero.png`, the list `Stages` shows `File` and `Result`, the size of the pipeline is empty, and no stage ran.
7. Stop the workbench and start it again. Open the tab of `hero`. Result: the rows show their thumbnails, and `Restore` on the newest row gives the flipped ring of 8 by 8 pixels and the rows `File`, `Flip`, and `Result`.
8. Open the menu of a picture of `Flip` that is not in the output and select `Make its own asset`. Result: the assets section has a new asset with that picture.
9. Press `Collect garbage...`. Result: the dialog gives a count. Confirm. Result: the pictures of the count are gone, each row of `Earlier states` still restores, and `Undo last change` brings the pictures back.
10. Remove the four files of the bytes of `hero.png` while the workbench is stopped: `.wishem/blobs/<hash>` and `bytes/<hash>.png` in the folder `workbench/model` and in the product model folder, start it, and open the tab of `hero`. Result: the row shows `Bytes missing` and a disabled `Restore`.

Steps 3 to 9 are the browser test `tests/image-history.guide.spec.ts`. Step 10 is a test of `src/start.image-history.test.ts` and of `EarlierStates.test.tsx`.
