# Design

## Context

`entityName` (`workbench-app/src/components/entity-name.ts`) and `assetLabel` (`src/components/assets.ts`) make the text only from the labels of the component types. `assetText`, `assetItems`, `assetFieldView` (`asset-field.ts`), `assetListView` (`asset-list-field.ts`), and `componentFieldView` (`component-field.ts`) build on them, and `ProductPanel.tsx` gives the entity names to the list, the inspector, and the `reference` options. `FieldRow.tsx` makes the accessible name `Remove <text>` from the text of an item, so a correct text gives a correct name.

The asset file names exist only on the host. The storage subsystem (`host-nodejs/src/model-folder-storage.ts`) plans the asset files with the file table of `asset-files.ts` (`AssetPlan.entries`: path, asset, component, field, in the order of the values of the model) and writes `asset-files.json`. The hub of the workbench construct (`start-construct.ts`) has the parts `bytes`, `store`, `product-bytes`, `product`, the code parts, and more. The page reads parts with `usePart` (`src/tools/use-part.ts`).

The IDs `files` and `product-files` are already the IDs of the input subsystems of the two storage subsystems, so the new parts use the IDs `asset-files` and `product-asset-files`.

The ruling of #1434 (R1 to R4) is binding. This design does not repeat its reasons.

## Goals / Non-Goals

Goals: each place of the product panel that shows an entity or an asset shows a name that tells two items apart; the asset label follows the files after a new asset, a new version, a removal, a rewind, and a rename while no construct runs.

Non-Goals: a name field in the core schema; a name for a component; a rename of an asset file while a construct runs (the storage subsystem writes a removed asset file again, `wishem/host-nodejs/byte-storage`); a change of the agent tools; a change of a product construct, of the product build, or of Godot.

## Decisions

### D1: One name rule

`nameOf(owner, definitions)` in `src/components/entity-name.ts` gives the name of an entity or an asset, or `undefined`. It walks the components in order (a disabled component counts), finds the definition of each, and walks its fields in order. A field matches when `field.type === 'string'`, `field.label.trim().toLowerCase() === 'name'`, and the value is a string that is not empty after `trim()`. It gives the trimmed value of the first match. A component whose type has no definition is skipped. `entityName` gives `nameOf(...) ?? <labels> ?? 'No components'`. `assetLabel` gives `nameOf(...) ?? stem(paths[0]) ?? <labels> ?? 'Asset'`. Both use `nameOf`; no other file has a name rule.

### D2: The stem of a path

`fileStem(path)` in `entity-name.ts`: the part after the last `/`, with the part from the last `.` removed when that `.` is not the first character. `assets/iron-ring.png` gives `iron-ring`, `assets/my.ring.png` gives `my.ring`, `assets/ring` gives `ring`. An empty stem gives `undefined`, and the label falls back to the type labels.

### D3: The part of the asset files

`@thrashplay/wishem-core` gets `src/asset-files-part.ts` (exported from `index.ts`), next to the byte index:

- `ASSET_FILES_ID = 'asset-files'`, `PRODUCT_ASSET_FILES_ID = 'product-asset-files'`.
- `AssetFilesPart`: a frozen record from an asset ID to a frozen list of paths.
- `createAssetFilesPart({ id, paths? })`: a model subsystem with the one input type `<id>/set`. The payload `{ paths }` is checked by `assetFilesProblems`. A refused payload throws `InputRefusedError` with the problems. A payload equal to the part (same keys, same lists in the same order) gives the same part object. A first part that is not correct throws a `ModelError`, as `createByteIndex` does.
- `assetFilesProblems(paths)`: problems for a value that is not a plain object, a key that is an empty string, a value that is not a non-empty array, an item that is not a string matching `^assets\/[^./\\][^/\\]*$`, or a path two times in one list.
- `readAssetFilesPart(value: unknown): AssetFilesPart`: the value when it has no problem, else `{}`. The page uses it for the part from the link.

`host-nodejs` re-exports the two IDs with its other part IDs. The subsystem is in `core` because the page code cannot import `host-nodejs` (Node.js modules), and the page and the host need the same IDs and check.

### D4: The storage subsystem keeps the part

- `startConstruct` puts `createAssetFilesPart({ id: ASSET_FILES_ID, paths })` directly after the store `store` (after the last subsystem of `wrapStore`), and `createAssetFilesPart({ id: PRODUCT_ASSET_FILES_ID, paths })` directly after the store `product`. The order is `bytes`, the subsystems that `wrapStore` puts before the store, `store`, `asset-files`, `product-bytes`, `product`, `product-asset-files`, then the code parts and the rest. With scripts, the order is `bytes`, `update`, `store`, `asset-files`, `product-bytes`, `product`, `product-asset-files`, then the code parts and the rest.
- The first `paths` comes from `firstAssetPaths(model, bytes)` (new, `asset-files.ts`): it makes the file table from `bytes.files`, `bytes.map`, and `bytes.restores`, makes one plan with `existing` = `bytes.existing` (the path of each name in `assets/` that the start found; a restored file is not there) and the media types of `bytes.entries`, and groups `plan.entries` by asset (D5). It writes nothing and changes no table of the storage.
- `attachModelFolderStorage` gets the option `assetFilesPart?: string` (the ID of the part). With no `byteIndex`, the option has no effect.
- At the end of each write job that did not hold (after `state.json`, or after the step where the job finds all files current), the storage groups the entries of the committed plan, compares them with `hub.read()[assetFilesPart]`, and when they differ submits `<id>/set` through its input port (`files` or `product-files`). A refusal of that input prints `wishem: the paths of the asset files are not published: <problems>` and stops nothing. A job that holds (`writeAssets` gives `false`) sends nothing; the next job compares again.
- A rewind restores the part through the hub. The write job of the rewind compares as above, so the part equals the map after it.
- The input is not a later change for the undo of a wish: `agent/src/runner/undo.ts` counts only the prefixes `store/`, `product/`, `code/`, `product-code/`, and `bytes/`. No agent change.

### D5: The grouping of the paths

`groupPaths(entries)` (`asset-files.ts`): for each entry in order, append its path to the list of its asset when the list does not hold it. A path that `assetFilesProblems` refuses (a file name with `\`) is in no list. An asset with no path in its list has no key. The result is the payload of D3 and the first part of D4.

### D6: The link refuses the input

`startConstruct` adds `<ASSET_FILES_ID>/set` and, with a product, `<PRODUCT_ASSET_FILES_ID>/set` to `refusedInputs`, as for `set-files` of the code parts. A client gets the reason `not-permitted`.

### D7: The page reads the parts

- `ProductTool` reads `asset-files` and `product-asset-files` with `usePart` and `readAssetFilesPart` (with `useMemo` on the raw part), and gives `files: { store, product }` to `ProductPanel`.
- `ProductPanel` gets the prop `files?: AssetFilesByStore` (a record from the store ID of the scope to a part). The files of the model of the panel are `files?.[scope[0].store]`.
- `assetLabel` and `assetText` get the optional `paths?: readonly string[]` of the asset. `assetItems`, `assetFieldView`, and `assetListView` get the optional `files?: AssetFilesPart` of the model. `componentFieldView` gets `files?: AssetFilesByStore` and finds the part of the owner by the store of its scope entry. The owner of an asset reads `in asset <assetText>`.
- With no prop `files` (the style guide, older tests), each label falls back to the name and the type labels.

### D8: The e2e mode `--names` and its fixture

- `scripts/e2e-server.ts --names [--names-root <folder>]` runs a workbench with the model folder `<root>/workbench/model` and the product folder `<root>/product/model`, in the way of `--tasks`: with no `--names-root` the folder is new (`.e2e-names-<id>/`) and the server removes it at its end; with `--names-root` the server copies the fixture only when `<root>/product/model/state.json` does not exist, overwrites no file, and does not remove the folder. No product scripts and no product views. The comment block at the top of the file describes the mode.
- The fixture `tests/fixtures/names/` has `workbench/model` (the base model of the workbench, with the type `Image` and one asset `a_5f607182-…` whose file is `assets/moon.png`, the bytes of `tests/fixtures/image-list/model/assets/first.png`) and `product/model`:
  - types: `Room` (`Name` string, `width` number), `Door` (`locked` boolean), `Image` (`image` bytes that accepts `image/png`, then `Name` string), `Palette` (`colors` string);
  - entities: `e_0a1b2c3d-…` Room `First room`, `e_1b2c3d4e-…` Room `Second room`, `e_2c3d4e5f-…` Door;
  - assets: `a_3d4e5f60-…` Image with the bytes of `tests/fixtures/import/product/assets/ring.png` and no `Name`, its file `assets/ring.png`, and its entry in `asset-files.json`; `a_4e5f6071-…` Palette.
  - Each ID is a version 4 UUID with its prefix, so the short IDs are `e_0a1b2c3d`, `e_1b2c3d4e`, `e_2c3d4e5f`, `a_3d4e5f60`, `a_4e5f6071`, and `a_5f607182`.
- `tests/e2e-urls.ts` gets `names` in `E2E_SERVERS`. `playwright.config.ts` gets the project `names` (`testMatch: 'names.guide.spec.ts'`) and starts no server for it: the spec starts its own server, as the project `tasks` does.

### D9: The documents

- `workbench-app/README.md` "The product panel": the name rule, the parts that `ProductTool` reads, the text of the options, and the line of the project `names`.
- `host-nodejs/README.md`: the order of the parts (lines of `subsystems`, `wrapProduct`, the product folder), the parts of the asset files and when they change, the refused input, and the exported IDs.
- `core/README.md`: the part of the asset files, next to "The byte index".
- `docs/architecture/README.md`: the row "Workbench construct" holds the parts of the asset files; the row "Storage subsystems" and the paragraph of `attachModelFolderStorage` say that they send the paths of the asset files to the hub. In `render.mjs`, the label `'Sends the model [port]'` of the relation from the storage subsystems to the workbench construct, in the component diagram of the workbench process, becomes `'Sends the model\nand the paths\nof the asset\nfiles [port]'`. In the description of that diagram in `render.mjs`, and in its alt text in `docs/architecture/README.md`, the words `and send the model to the workbench construct` become `and send the model and the paths of the asset files to the workbench construct`. Render the SVG files again. No package, process, or import changes.
- `docs/designer-guide.md`: the entity list and the assets section show a name; give a component type a `string` field with the label `Name` to name your entities and assets.

## Interfaces

```ts
// @thrashplay/wishem-core, src/asset-files-part.ts
export const ASSET_FILES_ID = 'asset-files'
export const PRODUCT_ASSET_FILES_ID = 'product-asset-files'
export type AssetFilesPart = Readonly<Record<Id, readonly string[]>>
export interface SetAssetFilesPayload {
  paths: AssetFilesPart
}
export const setAssetFilesType: (id: string) => string // `${id}/set`
export const createAssetFilesPart: (options: { id: string; paths?: AssetFilesPart }) => ModelSubsystem<AssetFilesPart>
export const assetFilesInputs: (id: string) => { set(paths: AssetFilesPart): Input }
export const assetFilesProblems: (paths: unknown) => InputProblem[]
export const readAssetFilesPart: (value: unknown) => AssetFilesPart

// @thrashplay/wishem-host-nodejs
export { ASSET_FILES_ID, PRODUCT_ASSET_FILES_ID } // re-export
// asset-files.ts (internal)
export const groupPaths: (entries: readonly AssetFileEntry[]) => AssetFilesPart
export const firstAssetPaths: (model: Model, bytes: ModelBytes) => AssetFilesPart
// ModelFolderStorageOptions
assetFilesPart?: string

// @thrashplay/wishem-workbench-app, src/components/
export type AssetFilesByStore = Readonly<Partial<Record<string, AssetFilesPart>>>
export const nameOf: (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]) => string | undefined
export const fileStem: (path: string) => string | undefined
export const entityName: (entity: Entity, definitions: readonly ComponentTypeDefinition[]) => string
export const assetLabel: (asset: Asset, definitions: readonly ComponentTypeDefinition[], paths?: readonly string[]) => string
export const assetText: (asset: Asset, definitions: readonly ComponentTypeDefinition[], paths?: readonly string[]) => string
export const assetItems: (model: Model, files?: AssetFilesPart) => AssetItem[]
export const assetFieldView: (model: Model, field: FieldDefinition, value: FieldValue | undefined, files?: AssetFilesPart) => ...
export const assetListView: (model: Model, field: FieldDefinition, files?: AssetFilesPart) => { assets: AssetOption[] }
export const componentFieldView: (scope: ReferenceScope, field: FieldDefinition, value: FieldValue | undefined, files?: AssetFilesByStore) => ...
// ProductPanelProps
files?: AssetFilesByStore
```

## Data Model

The part is new state of the hub, not persisted data: `asset-files.json` holds the same paths and does not change its form. New: `AssetFilesPart`. Not changed: `Asset`, `AssetFileEntry`.

```mermaid
classDiagram
  class Asset {
    id: Id
    components: Component[]
  }
  class AssetFilesPart {
    [assetId]: string[]
  }
  class AssetFileEntry {
    path: string
    asset: Id
    component: Id
    field: Id
  }
  AssetFilesPart "1" --> "*" Asset : keys name
  AssetFileEntry "*" --> "1" Asset : asset
  AssetFilesPart ..> AssetFileEntry : grouped from
```

## The flow

```mermaid
sequenceDiagram
  participant Page
  participant Hub as Workbench construct (hub)
  participant Storage as Storage subsystem (product)
  participant Disk as Product folder
  Page->>Hub: product/add-asset (import)
  Hub-->>Storage: applied input
  Storage->>Disk: assets/gold-ring.png, asset-files.json, state.json
  Storage->>Hub: product-asset-files/set (source product-files)
  Hub-->>Page: part product-asset-files
  Note over Page: the label becomes gold-ring
  Page-xHub: product-asset-files/set
  Hub-->>Page: refused, not-permitted
  Note over Storage,Disk: a held write job sends no set; the next job compares again
```

## Failure Modes

| Failure                                                      | Behavior                                                                                            | Recovery                                             |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| A write of an asset file or of the map fails (the job holds) | No `set`. The part keeps the last published paths. The page shows the old label or the type labels. | The next write job compares and sends `set`.         |
| A rewind to between an input and its `set`                   | The part has no key for the asset.                                                                  | The write job of the rewind sends `set`.             |
| The store refuses `set` (a bug)                              | One terminal line; nothing stops.                                                                   | None needed; the page falls back to the type labels. |
| A part from the link that is not valid                       | `readAssetFilesPart` gives `{}`.                                                                    | The labels fall back to the name or the type labels. |
| A client sends `set`                                         | Refused with `not-permitted`, nothing recorded.                                                     | None.                                                |

`set` is idempotent: a payload equal to the part keeps the same part, and the storage does not send it when the part is equal.

## UI

The option of the ruling is R3, option 3a: the name replaces the type labels, the short ID stays. The ruling decided it with the owner check, so no visual options are shown again.

```text
ENTITIES                 3        ASSETS                         2
First room    e_0a1b2c3d          [img] ring     a_3d4e5f60  0 uses
Second room   e_1b2c3d4e          [   ] Palette  a_4e5f6071  0 uses
Door          e_2c3d4e5f
```

No component, token, state, or layout changes: the same spans (`data-entity-name`, `data-asset-label`) get a different text, and they already wrap (`break-words`). The style guide specimens get no prop `files`. The owner of a component option of an asset reads `in asset <asset text>` in the component field specimens and in `Product panel, workbench`, so the screenshot baselines of the section `components-product` change. Narrow viewport, keyboard, and focus do not change. A long name wraps as a long label does now.

## Package Impact

| Package                                                                      | Published or private | Bump  | Why                                                                                                                       |
| ---------------------------------------------------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`                                                    | private              | minor | The part of the asset files: subsystem, input, check, IDs.                                                                |
| `@thrashplay/wishem-host-nodejs`                                             | private              | minor | The parts `asset-files` and `product-asset-files`, the `set` after a write job, the link refusal, the order of the parts. |
| `@thrashplay/wishem-workbench-app`                                           | private              | minor | The name rule in the product panel, the reads of the parts, the e2e mode `names`.                                         |
| Each other package that depends on `core`, `host-nodejs`, or `workbench-app` | private              | patch | Dependents. Task 4.4 writes their changeset. The gate runner checks it.                                                   |

No published package changes. Changesets: one for each of the three rows above, and one for the dependents.

## Tests and fixtures

- `core`: `src/asset-files-part.test.ts`: first part; a correct `set`; an equal `set` keeps the same object; each refused payload of D3 (not an object, empty key, empty list, `../state.json`, `assets/.hidden`, `assets/a/b.png`, a path two times, a number); a wrong input type; a hub rewind restores the part; `readAssetFilesPart`.
- `host-nodejs`: unit tests of `groupPaths` and `firstAssetPaths` in `asset-files.test.ts`; a new file `start-construct.asset-files.test.ts` with real folders: the order of the parts in `hub.read()`; the first part with a map, with no map (found by hash), and after a rename with the map changed while stopped (two starts, D4); no input in the record after the first write job; a new asset (`set` after the input, source `product-files`, path from the `put` name); a shared file and a new hash (`ring-2.png`); a new version that keeps the name (no `set`); a removal; a rewind before the asset (no `set` after the rewind); the workbench store (`asset-files`, source `files`); a WebSocket client gets `not-permitted`. Waits use the events `onAssetWrite` and `onStorageIdle`, each with its own limit of at least 3 times the expected time, below the test timeout. The rewind test restores a part that differs from the current part.
- `workbench-app`: `entity-name.test.ts` (each case of D1 and D2, the scenarios "A name of only spaces" and "The label of the name field"), `assets.test.ts`, `asset-field.test.ts`, `asset-list-field.test.ts`, `component-field.test.ts` (`in asset <text>` with and with no files), `ProductPanel.test.tsx` (the heading, the `Remove` names, the prop `files`), `ProductTool.test.tsx` (the panel follows a change of each part; a part that is not valid).
- Existing tests that read the old text change with the rule: `tests/asset-list.guide.spec.ts` (the option `first · a_3fffffff`, because files with the same bytes share one file), `tests/image-list.guide.spec.ts` (the candidate `first`), `tests/refs.guide.spec.ts` (`SPRITE_OPTION` with the asset text), `src/start.workbench-assets.guide.test.ts`, and each unit test of the files above. `src/test/replay-record.ts` gets the two parts from `record.start.state` when they exist, so a record with `set` inputs replays.
- Playwright: `tests/names.guide.spec.ts` (project `names`) does steps 1 to 8 of the test guide. It starts its own server in a new folder from `mkdtemp`, stops it with SIGTERM and kills its process group in a `finally`, on a pass and on a failure. Each wait has its own limit of at least 3 times the expected time; `test.setTimeout` is the sum of the limits plus 20 %, written in a comment. The rename step restores no value, so no restore rule applies; the Name hand edit removes a value that differs from the current one. No step sends an event during a start, so no hold point is needed.
- Five runs: each new or changed test with real processes or a browser runs 5 times, 3 plain and 2 with `under-load.mjs`, and the report gives each result line. A test of real processes written after its code is broken once on purpose (for example no `set` after the write job), and the report shows the failing run.

## The test guide

The results are the results after the change: on `main` the panel shows the type labels, and `--names` does not exist. Automated: steps 1 to 8 are `tests/names.guide.spec.ts`; steps 9 and 10 are in `host-nodejs/src/start-construct.asset-files.test.ts`. Run from `nodejs/wishem/workbench-app`, with `ROOT=$(mktemp -d)` and with `PORT` set to a free port, for example `PORT=4802`.

1. Start `node scripts/e2e-server.ts --names --names-root "$ROOT" --port "$PORT"` and open `http://127.0.0.1:$PORT/`. Result: the entity list shows `First room` `e_0a1b2c3d`, `Second room` `e_1b2c3d4e`, and `Door` `e_2c3d4e5f`. The assets section shows `ring` `a_3d4e5f60` and `Palette` `a_4e5f6071`.
2. Select `Second room`. Result: the inspector heading is `Second room`, and the group legend is `Room` with the short ID `c_3c4d5e6f`.
3. Press `Import PNG` and select `tests/fixtures/import/drop/Gold Ring.png`. Result: the result line shows `Gold Ring.png` imported, `$ROOT/product/model/assets/gold-ring.png` exists, and the assets section shows a third item `gold-ring` with its short ID, with no reload.
4. In `$ROOT/product/model/state.json`, set the value of the `Name` field of the `Image` component of the asset `a_3d4e5f60-…` to `Bright ring`, and save. Result: the item `a_3d4e5f60` shows `Bright ring`. Remove the value and save. Result: it shows `ring` again.
5. In `state.json`, set the `Name` of `Second room` to three spaces, and save. Result: its item shows `Room`. Set it to `Second room` again. Result: its item shows `Second room`.
6. Select `Workbench` in `Model`. Result: the assets section shows `moon` `a_5f607182`. Select `Product` again.
7. Stop the server with Ctrl+C. Run `mv "$ROOT/product/model/assets/gold-ring.png" "$ROOT/product/model/assets/bridge.png"`, and in `$ROOT/product/model/asset-files.json` change `assets/gold-ring.png` to `assets/bridge.png`. Start the server again with the command of step 1, and open the page. Result: the terminal shows no line about a missing or a changed asset file, `assets/gold-ring.png` does not exist, and the item of the imported asset shows `bridge`.
8. In `$ROOT/product/model/state.json`, remove the imported asset from `assets`, and save. Result: the assets section shows `ring` and `Palette` only, and after the write `assets/bridge.png` does not exist and `asset-files.json` does not name it.
9. (Program step.) A WebSocket client of the link sends `product-asset-files/set` with a path. Result: the reason is `not-permitted`, and the record does not change.
10. (Program step.) Two assets share `assets/ring.png`, and an input sets on the second one the hash of a PNG with no `put` name. Result: the part maps the first asset to `["assets/ring.png"]` and the second asset to `["assets/ring-2.png"]`. (The label of an asset with no name is the stem of its first path, as the unit tests of `assets.test.ts` show, so this part gives the label `ring-2`.)

Stop the server with Ctrl+C and remove `$ROOT`.

## Open work in the same files

- PR #1418 (`1358-tasks-guide`) changes `workbench-app/README.md` in a different section. Text merge: the second change to merge rebases and keeps both texts.
- No other open pull request or OpenSpec change touches these files. No open `Bug` issue touches them (#1305 and #1058 are about other files).

## Risks / Trade-offs

- [More inputs in the record: one `set` after each change of the asset files] → `set` is sent only when the paths differ, and a new version that keeps its name sends none. A test that counts the inputs after an add of an asset gets one more; the implementer updates such a test and reports it.
- [The order of the parts changes] → A test that lists the keys of the joined state in order changes with it. `construct-manager` reads parts by ID.
- [The default file name holds the ID, for example `image-5f0e1d2c`] → The ruling accepts it: it still differs for each asset, and a `put` name or a `Name` value gives a better text.

## Migration Plan

None. No file of a model folder changes its form. A project with assets gets the parts at the next start.
