# Design

## Context

See proposal.md, "Why". This change is applied after #1637 merges. It uses these parts of #1636 and #1637 with no change: the part `problems`, `ProductProblem`, `ProblemList.set`, the key `model`, `modelProblemRows` of `host-nodejs/src/model-problems.ts`, the problems panel and its dock, and the start line `wishem: the workbench starts with this problem; the problems panel shows it`.

The current state:

- `startConstruct` (`host-nodejs/src/start-construct.ts`) reads the product folder and the workbench folder with `readValid` (`readModelFolder`, `validateModel`, `readModelBytes`). Each problem of the two reads goes into one `ModelError`. The start script (`workbench-app/scripts/start.ts`) catches it, prints each problem with `formatProblem`, prints `wishem: the model is not correct, so the workbench did not start`, and throws `StartError`.
- With a correct product, `startConstruct` mounts `product-bytes`, the store `product` (wrapped by `wrapProduct`, which is `createWritesStore` in the start script), and `product-asset-files`, and attaches a model folder storage with the ports `product-files` and `product-files-writer`. Its `onProblems` goes to `problemList.set('model', rows)`.
- The model folder storage (`model-folder-storage.ts`) needs `first` (the model) and `firstBytes` (the asset files, the map, the byte files). It reads `state.json` and each definition file into `texts` when it attaches. Its write job writes the store to the files after each change and after each rewind. A file that the storage last read or wrote can be replaced with no check.
- A rewind (`hub/rewind`) restores each part of the record, also the store and the byte index. The undo of a change (`agent/src/changes/attach.ts`) sends a rewind.
- `createConstructList` (`construct-manager/src/construct-list.ts`) applies `constructs/start` with no condition. The construct manager starts `play` from the part `product`.
- `wishem start --product` and `wishem build` (`command/src/cli.ts`) call `startConstruct` and `buildProduct` with no new option, so they keep their behavior.
- The test fixture `workbench-app/tests/fixtures/problems/model` has two component types and two entities. Line 17 of its `state.json` is `    },` after the first entity. With its comma removed, the problem is at 18:5.

## Goals / Non-Goals

Goals: acceptance criteria 1 to 8 of #1663.

Non-goals: a model of the workbench that is not correct (it still stops the start); a product folder that does not exist (it still stops the start); a repair of a file by the workbench; a change of `wishem start` and `wishem build`.

## Decisions

### D1: A load part in the record holds the store

A model subsystem `product-load` (part `{ loaded: boolean }`) is mounted before the store `product`. It applies only `product/replace-model`: from the source `product-loader` it sets `{ loaded: true }`, and it keeps the part for each other source. `holdStore` wraps the core store `product`: while the part (read with `context.read()`, so the new value of the same input) is `{ loaded: false }`, it refuses each input except `product/replace-model` from `product-loader`.

The part is in the record, so a rewind restores the store and the part together. Rejected: a flag of the process outside the record. A rewind across the load would restore the empty store with the flag `loaded`, and the storage would write the empty model to the files.

`holdStore` wraps the core store, and `wrapProduct` (`createWritesStore`) wraps the result, so a write of a script to the product goes through the hold too.

### D2: One option of `startConstruct`

`ConstructOptions.holdProduct?: boolean`. With it, `startConstruct` always mounts `product-load` and `holdStore`. With a correct product, the part starts `{ loaded: true }` and the start is as today. With a product read that gives problems, the part starts `{ loaded: false }`, the store starts empty, `product-bytes` starts with no entry, and `product-asset-files` starts with no path. The workbench folder is then read with no targets.

Two cases still throw `ModelError`: a problem of the workbench folder (the error also holds the product problems, as today), and a product folder that does not exist (`FOLDER_MISSING` of `model-problems.ts`). Without the option, nothing changes. Only the start script sets it.

### D3: The product loader holds the folder until it is correct

`attachProductLoader` (new file `host-nodejs/src/product-loader.ts`) runs while the product is held:

- It attaches the input port `product-loader` and the output port `product-loader-reader`.
- It watches the product folder and `definitions/` (no recursion), with a quiet time of 50 ms, as the storage does. It reads once when its watch starts. It runs one read at a time; a change during a read starts one more read after it.
- Each read uses `readProduct` (D4). With problems, it sets the rows of D6, and it prints the problem lines and `wishem: product: the product stays empty until its files are correct` only when the rows changed.
- With a correct model, it loads (D5).

It writes no file. It sends no input before a load.

### D4: One read function for the start and the loader

`readValid` of `startConstruct` moves to `read-product.ts` as `readModelState(folder, { targets })`. It gives `{ model?, bytes?, problems, warnings, data }`: the problems relative to the folder (with `locateProblems`), and the raw data for `modelProblemRows`. The caller makes the sources absolute for the terminal lines (`toAbsoluteSources`), as today.

### D5: The load

1. `keepFiles(folder, bytes)` (the hidden store, as at a start).
2. One `product-bytes/add` for each entry of `bytes.entries` that the index does not hold.
3. `product/replace-model` with the model, from `product-loader`. This opens the hold (D1).
4. `product-asset-files/set` with `firstAssetPaths(model, bytes)`.
5. `problemList.set('model', rows of the warnings)` (`modelProblemRows` with `stays: false`).
6. The first load only: `onLoaded({ model, bytes })`. `startConstruct` then attaches the model folder storage of the product with `first: model` and `firstBytes: bytes`, and calls `watch()`.
7. Print `wishem: product: the model is correct: <describeCounts>`.

A refusal of step 2 or 3 (a hash with no bytes, a model that the store refuses) prints the problem and gives rows, and the loader stays held. The next save tries again.

The loader keeps its ports after the first load. It subscribes to its reader port. When an applied input leaves the part at `{ loaded: false }` (a rewind across the load), it reads the folder again and loads as above, with no second storage (D7).

### D6: The rows of a held product

The rows are `modelProblemRows({ problems, data, stays: false })` and then one row of the severity `message`: `The model on the disk is not correct, so the product is empty. It loads when the files are correct.` (constant `HELD_MESSAGE` of `model-problems.ts`). The key is `model`, so the panel and the count of #1636 show them with no change.

### D7: The storage waits while the part is not loaded

`ModelFolderStorageOptions.held?: () => boolean`. While it gives `true`: `read()` returns at once, the write job returns an empty `AssetWrite` and touches no file, and the scan of the asset files sends nothing. The applied `product/replace-model` of the next load changes the store, so the storage asks for a write job; the store then equals the folder, and the job writes nothing. `startConstruct` gives `() => !isModelLoaded(hub.read()[PRODUCT_LOAD_ID])`.

### D8: The bytes of a held product

`Construct.bytes.product` is a `StoredBytes` of the loader while the product is held: `read` reads the hidden store (`createByteStore`), `ensure` gives `undefined`, `fileOf` gives `undefined`, and `put` rejects with `Error('the model of the product is not correct')`. After the first load, each call goes to the bytes of the storage, and `put` and `ensure` still reject or give `undefined` while the part is `{ loaded: false }`. The bytes handler of the link gets the same object. So an import of a file while the product is held fails, and writes no file.

### D9: The construct list waits for the load

`createConstructList({ load?: string })`. With `load`, `constructs/start` is refused while `isModelLoaded(context.read()[load])` is `false`. The construct list comes after `product-load` in the order of the hub, because the start script gives it in `subsystems`.

The agent tools `playTest`, `keepPlayTest`, and `runPlayTests` start their own construct, so they read `product-load` too and give `RUN_HELD_MESSAGE` while it is `{ loaded: false }`.

### D10: The start script

`startWorkbench` sets `holdProduct: true` when it has a product, and gives `createConstructList({ load: PRODUCT_LOAD_ID })`. When `construct.productHeld` is `true`, it prints `wishem: product: the model is not correct, so the product is empty until its files are correct` and `wishem: the workbench starts with this problem; the problems panel shows it` in place of the line of the counts. `SESSION_ROLES.isProductStorage` also accepts `product-loader`. The line `wishem: the workbench starts with this problem; the problems panel shows it` prints one time, also when the check of the product scripts failed too.

### D11: The page reads the part

`useProductLoaded(port)` (new `src/tools/product-load.ts`) gives `isModelLoaded(usePart(port, PRODUCT_LOAD_ID))`; no part gives `true`. The product tool, the run tool, and the dock use it (see "UI").

## Interfaces

### `core` (`src/model-load.ts`, new; exported from `src/index.ts`)

```ts
export const PRODUCT_LOAD_ID = 'product-load'
export const PRODUCT_LOADER_ID = 'product-loader'
export const HELD_STORE_MESSAGE =
  'The model of the product on the disk is not correct, so the product cannot change. Repair the file that the problems panel names.'

export interface ModelLoadPart {
  readonly loaded: boolean
}

export interface ModelLoadOptions {
  /** Default `product-load`. */
  id?: string
  /** The ID of the held store, for example `product`. */
  store: string
  /** The source whose `<store>/replace-model` loads the model. */
  loader: string
  loaded: boolean
}

/** The load part. It applies only `<store>/replace-model`. */
export const createModelLoad: (options: ModelLoadOptions) => ModelSubsystem<ModelLoadPart>

/** `true` for `{ loaded: true }` and for a value that is not a load part (no part). */
export const isModelLoaded: (part: unknown) => boolean

/** Refuses each input of `store` while the part `load` is not loaded, except `replace-model` from `loader`. */
export const holdStore: (
  store: ModelSubsystem<Model>,
  options: { load: string; loader: string },
) => ModelSubsystem<Model>
```

### `construct-manager` (`src/construct-list.ts`)

```ts
export const RUN_HELD_MESSAGE = 'The model of the product on the disk is not correct. Repair the file, then press Run.'
export const createConstructList: (options?: { load?: string }) => ModelSubsystem<ConstructList>
```

### `host-nodejs`

```ts
// src/start-construct.ts
export interface ConstructOptions {
  // ...the options of today
  /** A product model that is not correct at the start holds the store `product` (D2). Needs `product`. */
  holdProduct?: boolean
}
export interface Construct {
  // ...the values of today
  /** With `holdProduct`: `true` when the product was not correct at the start. */
  readonly productHeld?: boolean
}

// src/model-folder-storage.ts
export interface ModelFolderStorageOptions {
  // ...the options of today
  /** While it gives `true`, the storage reads, writes, and sends nothing (D7). */
  held?: () => boolean
}

// src/read-product.ts (new, internal)
export const readModelState: (
  folder: string,
  options?: { targets?: readonly Model[] },
) => Promise<{ model?: Model; bytes?: ModelBytes; problems: Problem[]; warnings: Problem[]; data: unknown }>

// src/product-loader.ts (new, internal; startConstruct is the only caller)
export interface ProductLoaderOptions {
  folder: string
  hub: Hub
  log: (line: string) => void
  problems?: ProblemList
  targets: () => readonly Model[]
  onLoaded: (first: { model: Model; bytes: ModelBytes }) => void
  onWatchError?: (error: Error) => void
  /** For tests: called when each read ends, with its result. */
  onRead?: (result: 'held' | 'loaded' | 'refused') => void
  /** For tests: called inside each read, after the files are read and before the result is applied. The read waits for the promise. */
  beforeApply?: () => Promise<void>
}
export interface ProductLoader {
  watch(): void
  readonly bytes: StoredBytes
  /** Sets the bytes of the storage after the first load. */
  useBytes(bytes: StoredBytes): void
  close(): Promise<void>
}
export const attachProductLoader: (options: ProductLoaderOptions) => ProductLoader

// src/model-problems.ts
export const HELD_MESSAGE =
  'The model on the disk is not correct, so the product is empty. It loads when the files are correct.'
```

The caller of each input: the start script gives `holdProduct` and `createConstructList({ load })`; `startConstruct` gives every option of `attachProductLoader` and `held` of the storage.

### `workbench-app`

```ts
// src/tools/product-load.ts (new)
export const useProductLoaded: (port: PortReader) => boolean

// src/components/run-bar-types.ts
export interface RunState {
  // ...the values of today
  /** With a value, Run is disabled and the run bar shows it as the reason. */
  reason?: string
}
// src/tools/run-state.ts: RunStateArgs.held?: boolean (no `run` in `enabled`, `reason` set)

// src/components/ProductModelMessage.tsx (new)
export interface ProductModelMessageProps {
  /** With no value, the button is not shown. */
  onShowProblems?: () => void
}
export const ProductModelMessage: (props: ProductModelMessageProps) => ReactNode

// ProductPanelProps: notCorrect?: boolean; onShowProblems?: () => void
// ProductToolProps: onShowProblems?: () => void
// BottomDock: showProblems: number (a count; each change selects the tab Problems, opens the dock, and moves the focus to the tab)
```

## Data model

New: `ModelLoadPart`. Changed: the store `product` is held by it.

```mermaid
classDiagram
  class ModelLoadPart { loaded: boolean }
  class StoreProduct { definitions; entities; assets }
  class ProductBytes { entries }
  class ProductAssetFiles { paths }
  class ConstructList { constructs }
  ModelLoadPart --> StoreProduct : holds
  ModelLoadPart --> ConstructList : refuses start while not loaded
  StoreProduct --> ProductBytes : checks hashes
```

```mermaid
stateDiagram-v2
  [*] --> Loaded : correct at the start
  [*] --> NotLoaded : not correct at the start
  NotLoaded --> NotLoaded : a read with problems (rows change)
  NotLoaded --> Loaded : replace-model from product-loader
  Loaded --> NotLoaded : rewind to before the load
```

## The flow

```mermaid
sequenceDiagram
  participant P as Person
  participant F as Product folder
  participant S as start script
  participant C as startConstruct
  participant L as Product loader
  participant H as Hub
  participant M as Model folder storage
  S->>C: holdProduct, product
  C->>F: readModelState
  F-->>C: problems
  C->>H: mount product-load {loaded:false}, empty product
  C->>L: attach, watch
  L->>H: problems/set model (rows, message)
  C-->>S: productHeld
  S->>S: print the two lines, serve the page
  P->>F: save a correct state.json
  L->>F: readModelState
  L->>H: product-bytes/add (each entry)
  L->>H: product/replace-model (source product-loader)
  H-->>H: product-load {loaded:true}
  L->>H: product-asset-files/set, problems/set model (warnings)
  L->>C: onLoaded
  C->>M: attach (first), watch
  Note over H,M: A rewind to before the load gives {loaded:false}. M is held. L loads again.
```

## Failure modes

| Failure                                        | Behavior                                                                 | Recovery                       |
| ---------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------ |
| A save during a read of the loader             | One more read after it                                                   | The last read gives the state  |
| The repaired model has a hash with no bytes    | The read gives the problem; rows; held                                   | The next save                  |
| The store refuses the model of step 3 of D5    | The entries of step 2 stay in the index; rows; held                      | The next save sends them again |
| The watch fails (the folder is gone)           | Line `wishem: product: the watch of the model folder stopped: <message>` | A restart of the workbench     |
| A rewind across the load                       | The storage is held (D7); the loader loads again                         | Automatic                      |
| A change of the workbench or a wish while held | Refused for the product; the workbench store works                       | Repair the file                |
| The stop of the workbench during a read        | `close()` stops the watch and waits for the read; no input after it      | None needed                    |

Each step of the load is idempotent: an entry that the index has is not sent, the same model gives the same part, and the same paths give the same part.

## Examples

A start with a `state.json` of the product that is not valid JSON (the project folder `/home/sam/game`):

```
wishem: model /home/sam/game/workbench/model
wishem: product /home/sam/game/product/model
wishem: problem in /home/sam/game/product/model/state.json:18:5: the text is not valid JSON
wishem: product: the model is not correct, so the product is empty until its files are correct
wishem: the workbench starts with this problem; the problems panel shows it
wishem: tool server at http://127.0.0.1:41233/mcp
wishem: workbench at http://127.0.0.1:5173/?link=...
```

After the person repairs the file:

```
wishem: product: the model is correct: 2 component types, 2 entities
```

The part `problems` while held:

```json
{
  "model": [
    {
      "severity": "error",
      "message": "the text is not valid JSON",
      "source": "model",
      "file": "state.json",
      "line": 18,
      "column": 5
    },
    {
      "severity": "message",
      "message": "The model on the disk is not correct, so the product is empty. It loads when the files are correct.",
      "source": "model"
    }
  ]
}
```

A wish while held (`call-tools.ts` with one `addEntity` call):

```
wishem: call 1 addEntity: error: The store refused the change.
  The model of the product on the disk is not correct, so the product cannot change. Repair the file that the problems panel names.
wishem: the calls are done
```

An error case: the workbench model is not correct. The start stops as before, with the line `wishem: the model is not correct, so the workbench did not start` and the exit code 1.

## UI

The look is option A: the message takes the place of the lists. The issue proposes a message in the place of the lists, and an empty entity list with `New entity` invites a change that the store refuses. The callout and the button are catalog components, so no token is new. Options B (a neutral zero state) and C (a callout above empty lists) are in `design-record.md`. The owner sees the look in the review issue of the milestone.

The product panel with `Game` and a held product:

```
┌ Product panel ─────────────────────────────────────────────────────────────┐
│ Model [Game ▾]                                                             │
├────────────────────────────────────────────────────────────────────────────┤
│ ┃ The model on the disk is not correct                                     │
│ ┃ The product is empty until its files are correct. The problems panel     │
│ ┃ names each fault.                                                        │
│ [Show problems]                                                            │
└────────────────────────────────────────────────────────────────────────────┘
```

The run bar:

```
PRODUCT  STOPPED  [Run (disabled)] [Pause] [Step] [Step back]
Run is not available: the model of the product on the disk is not correct.
```

- New component `ProductModelMessage` of `workbench-app`: a `section` with the name `Product model`, padding `px-4 py-3`, a `Callout` of the variant `danger` with the title, and a `Button` of the variant `neutral` `Show problems` below it (`mt-3`). It uses only the catalog components and the tokens of today. No new token.
- `ProductPanel` with `notCorrect` and `source === 'product'`: the select `Model` (same place), then the message across the two columns. No entity list, no `Component types`, no assets section, no inspector, no drop overlay. With `workbench`, as today.
- `RunBar` with `reason`: a `p` with an `id` in `fg-muted`, `text-sm`, below the toolbar, with no role. `Run` gets `aria-describedby` of that `id`. `Run` is disabled with `focusableWhenDisabled`, as today.
- States: the message has one state (no loading state: the part is there at the welcome). Light and dark. With no input port (the page is not connected) the message shows and the button works, because it only selects a tab.
- Narrow viewport (320 pixels): the text wraps; the button is below it; no horizontal scroll bar.
- Keyboard and focus: `Show problems` is in the tab order after the select `Model`. A press selects the tab `Problems`, unfolds the dock, and moves the focus to the tab `Problems`. At the load, the focus moves nowhere by itself. When the model loads while the focus is on `Show problems`, the focus moves to the entity list (`nav`). `Run` keeps its place in the arrow-key order of the toolbar.
- Style guide: the specimens "Product panel, model not correct" (in `ProductPanelSpecimens.tsx`) and "Run bar, model not correct" (in `RunControls.tsx`), each with a screenshot test in light and dark and an axe test.

## Package Impact

| Package                                | Published | Bump  | Why                                                                |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------------ |
| `@thrashplay/wishem-core`              | private   | minor | `createModelLoad`, `holdStore`, `isModelLoaded`, the IDs           |
| `@thrashplay/wishem-construct-manager` | private   | minor | `createConstructList({ load })`                                    |
| `@thrashplay/wishem-host-nodejs`       | private   | minor | `holdProduct`, `productHeld`, the product loader, `held`           |
| `@thrashplay/wishem-workbench-app`     | private   | minor | the start with a held product, the message, the reason of Run      |
| `@thrashplay/wishem`                   | private   | patch | `wishem workbench` starts with a product model that is not correct |
| `@thrashplay/wishem-agent`             | private   | minor | the play tests refuse a held product with `RUN_HELD_MESSAGE`       |
| Each dependent that the gate finds     | private   | patch | a dependency bump                                                  |

No breaking change. Each default stays.

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure, and removes its folders in `finally`.
- A test of a rewind across the load uses a history in which the restored part differs from the current part: the part `{ loaded: false }` and the empty store, against `{ loaded: true }` and two entities.
- A test of a save during a read of the loader holds the read with the option `beforeApply` (the test resolves the promise after the save), and then checks with `onRead` that exactly one more read ran. No delay is a hold point.
- A test of "no file changes" compares the SHA-256 of each file of the folder (with `.wishem/`) and the list of the names, before the start and after the step.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.

## The test guide

Each step is an automated test. The results are the results after the change; on `main`, step 1 throws `ModelError` from `startConstruct`, and step 2 stops with `wishem: the model is not correct, so the workbench did not start`.

### Step 1: the held product in a real construct

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/start-construct.hold.test.ts` (new). A copy of `workbench-app/tests/fixtures/problems/model` with the comma of line 17 of `state.json` removed (the problem is at 18:5). `startConstruct` with `holdProduct`, `problems`, and port 0. Each wait 5 s (expected under 1 s); timeout 60 s.

1. The construct starts. `product-load` is `{ loaded: false }`; `product` is empty; the key `model` holds the error at `18:5` and the message row of D6.
2. Send `product/add-entity` and `store/add-entity` through a link client: the first is refused with `HELD_STORE_MESSAGE`; the second is applied. `constructs/start` is not tested here (Task 1).
3. After 2 s, the hashes and the names of the product folder equal those before the start.
4. Save a `state.json` with a field type fault in `definitions/coin.json` and a correct `state.json`: the rows name `definitions/coin.json`; still held.
5. Restore the fixture files: in 5 s, `product-load` is `{ loaded: true }`, `product` has 2 entities, the key `model` is gone, and the log has `wishem: product: the model is correct: 2 component types, 2 entities`.
6. Set a field through the link: `state.json` holds the value.
7. Rewind to the input before the load: no file changes for 2 s; in 5 s the part is `{ loaded: true }` again with 2 entities.

### Step 2: the start script in a real process

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.bad-model.guide.test.ts` (new). The start runs as a child process with `--port 0 --hub-port 0` and the broken copy of step 1. Each wait 10 s (expected 2 s); timeout 120 s.

1. The output has the problem line with `state.json:18:5`, then the two lines of D10, then `wishem: workbench at`.
2. A link client reads `product-load` `{ loaded: false }` and the rows of the key `model`. `constructs/start` with `play` is refused with `RUN_HELD_MESSAGE`.
3. The hashes of the product folder equal those before the start.
4. Restore the file: in 5 s (expected under 1 s) the part is loaded, and `constructs/start` gives `running` for `play` in 10 s (expected 2 s).
5. A start with a broken `definitions/coin.json` gives the same lines with that file, the row of `definitions/coin.json` under the key `model`, `product-load` `{ loaded: false }`, and the same folder hashes.
6. A start with a broken workbench `state.json` and a correct product stops with exit code 1 and the line `wishem: the model is not correct, so the workbench did not start`.
7. A start with `--product` of a folder that does not exist stops with exit code 1.

### Step 3: a wish is refused

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/call-tools.bad-model.guide.test.ts` (new). `call-tools.ts` with the broken copy and one `addEntity` call with the target `product`: the line starts with `wishem: call 1 addEntity: error: The store refused the change.` and holds `HELD_STORE_MESSAGE`; the folder hashes are the same.

### Step 4: the page

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=bad-model` (new spec `tests/bad-model.guide.spec.ts`, new e2e server `--bad-model`: the fixture of `--problems` with the comma of line 17 of `state.json` removed (the problem is at 18:5), in `.e2e-bad-model-product-<id>/`; the route `/__bad-model-folders` gives the folder). One test, steps in order; Each wait 10 s (expected 2 s), except the load after the repair (5.): 5 s, the limit of AC4 (expected under 1 s: the quiet time of 50 ms and one read). Timeout 90 s.

1. The product panel shows the select `Model` at `Game`, the callout `The model on the disk is not correct`, and `Show problems`; no `nav` `Entities`.
2. `Run` is disabled, and its accessible description is the reason line.
3. Press `Show problems`: the tab `Problems` is selected and has the focus; the panel shows the row `state.json` `18:5` and the message row; the tab shows `1 error`.
4. Select `Workbench (tools)`: the callout of the workbench model and the workbench entities show. Select `Game` again.
5. Copy the fixture `state.json` into the folder: in 5 s, with no reload, the entity list shows 2 entities, the rows of `model` leave, and `Run` is enabled. Press `Run`: the status is `Running`.
6. No text of the panel holds the folder as an absolute path.

### Step 5: `wishem start` and `wishem build`

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-command exec vitest run src/cli.test.ts src/cli.build.test.ts`: the tests that exist pass with no change. The scenario "A product file that is not valid JSON" of `wishem/host-nodejs/cli` still prints `wishem: the model is not correct, so the hub did not start` and exits with 1.

## Risks / Trade-offs

- [A rewind across the load] → The part is in the record (D1), the storage is held (D7), and the loader loads again. Step 1.7 tests it.
- [The workbench model is checked with no product targets while the product is held] → A component reference of the workbench to the product gives warnings in the terminal only. They go at the next read of the workbench folder after the load.
- Open Bug #1647 touches `scripts/start.ts` (the stop message of the workbench scripts). This change does not touch it.
- [Many byte entries at a load send many inputs] → The same as `addEntries` of the storage today.
- [Two sources write the key `model`] → Only one at a time: the loader while held, the storage after the load; the loader sets the warning rows at the load (D5 step 5), so no row of the loader stays.

## Migration Plan

No migration. A correct product starts as before. A product model that is not correct now starts held, with rows.
