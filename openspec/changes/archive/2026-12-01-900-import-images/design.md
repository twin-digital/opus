# Design

## Context

The plan builds on #897 and #898, which are merged and archived (`openspec/changes/archive/2026-11-30-897-serve-bytes/`, `2026-11-30-898-draw-images/`; `main` 44d040b7). The record of the review and of the probes is in `design-record.md`. Names that the tasks use:

- `workbench-app`: `ProductTool` (`src/tools/ProductTool.tsx`), `ProductPanel`, `EntityList`, `FieldRow` (`groups`, `reference`, the branch `field.type === 'component'`), `componentFieldView` (`src/components/component-field.ts`), `EntityInspector` (`InspectedComponent.componentFields`), `entityName` and `shortId` (`entity-name.ts`), `outcomeText`, `connectHub` and `HubPorts` (`src/hub-client.ts`), `startWorkbench` (`scripts/start.ts`), `scripts/e2e-server.ts`, `playwright.config.ts`, `tests/refs-support.ts`, `src/style-guide/sections/components/ProductPanelSpecimens.tsx`.
- `core`: `acceptsMediaType`, `isBytesHash`, `validateModel`, the payload `AddAssetPayload`. The store runs `validateModel` on the result of each input. The store `product` also refuses a `bytes` value whose hash has no entry in `product-bytes`, or whose entry the field does not accept (`checkBytes` of `core/src/store.ts`). An `asset` value with no asset, or with an asset that does not meet `requires`, is an error, so a model never holds such a value.
- `host-nodejs`: `Construct.bytes.product.put(data, { name })` (a `StoredBytes`), `describeBytes`, `isAllowedOrigin` (`/link-server`). `put` writes the blob, keeps the name for the asset file, and submits `product-bytes/add` when the index does not have the hash. It gives `{ ok: true, hash, entry }` or `{ ok: false, reason, problems }`, and it can reject.
- #897: `RemotePort.bytesUrl(hash)`, `GET /bytes/<hash>` at the page address (Vite proxy key `'^/(?:link$|bytes/)'`), `scripts/product-bytes.ts` (a Vite plugin with `configureServer`), the e2e mode `--bytes` (port 4194). `RING` (`H1`, 75 bytes, 2 by 2) and `RING2` (`H2`, 70 bytes, 3 by 1) are in three helpers: `src/test/start-bytes-guide.ts` (Vitest: `setupBytesGuide`, `partWhen`, `hasEntry`, `get`, `welcomeSeq`), `tests/bytes-support.ts` (Playwright: `putRing`, `endState`, `assetHash`, `until`, `within`, `openWorkbench`, `startPlay`), and `bytes-guide.ts` of `command` (`makeFolders`, `writeProduct`, `writeMap`), which only the test guide uses.
- #898: the sample product has 4 types and no asset. `Image` (`ct_2835dcbe-2648-4881-90d5-75a8893d41c2`) has the only `bytes` field; `Sprite` (`ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93`) has the `asset` field `image` (`fld_f2d89e57-4d4d-40a1-83b6-872b605cb182`). `writeProduct(product, value, second?)` adds a `Sprite` component to the entity and writes no definition. The mode `--bytes` has product views and product scripts, so the stage draws the image when `play` runs (`<img>` of 2 by 2 pixels). `PortReader` of `renderer-react` has an optional `bytesUrl`. The page reloads by itself after a new start of the workbench, so the results of an import go then.

The stage draws in the page itself, not in an iframe, so a drop on it reaches the window of the page.

## Goals / Non-Goals

Goals: import a PNG with a drop or a button; see the assets; select an asset in a field; undo an import with a rewind.

Non-goals: "Not in this change" of the proposal.

## Approaches

One change or two: the lead decided on one change with seven tasks. The parts change the same panel, page, style guide baselines, and specs, and a split costs about 14 weighted units.

How the bytes go to the workbench:

1. **HTTP `POST` to the workbench process (selected).** The link needs no change, a body has no size limit of a frame, and the route puts the bytes in the store that serves them.
2. An input with base64 bytes. The history of the hub would hold each file.
3. A write of the file in `assets/` by the server. It needs a second path that makes an asset, and no undo.

Who makes the asset:

1. **The page, with `product/add-asset` through its input port (selected).** The input has the source of the page, the store checks it, and a rewind removes it.
2. The route. It would need the selection of a type and an input port in the server.

## Decisions

### D1. The select of an asset field

`src/components/asset-field.ts` has `assetFieldView(model, field, value)`, with the result type of `componentFieldView`. `FieldRow` uses its select branch for `component` and for `asset`. `InspectedComponent.componentFields` becomes `targetFields`, filled for both types; `EntityInspector` passes it on.

- Options: each asset of `model.assets` with a component whose `type` is `field.requires` (no `requires`: each asset). `enabled` has no effect, as in `validateModel`. One group with no label; no option: no group.
- Text: the labels of the definitions of the components, joined with `, `, then `·` and the short ID (`splitText` of `FieldRow` cuts at the last `·`). An asset with no component: `Asset · <short ID>`. A type with no definition is skipped.
- `reference`: for a string value whose asset exists, `{ text }`. There is no `problem`: the store refuses a value that is not valid. For a string with no asset (a render between two parts), `{ text: shortId(value) }`.
- A value that no option has: for `asset`, `selected` is `known` (also with no `reference`). When `selected` is not empty and not listed, the branch draws one disabled option with the value `selected`. Its text is `reference.text` when `known === value` and there is a reference, else `shortId(selected)`. Without this option, React selects the first enabled option: the row would show a different asset, and a choice of that asset would give no change event. Example: a selection of `B` is refused because a different client removed `B`, so the draft `B` stays, and `reference` describes the stored `A`. The condition of the `component` branch does not change.
- The model is the model of the panel only. An asset of the product is not an option for the workbench.

**Correction of the outline**: the outline had a state "not valid" with a specimen. `validateModel` makes that state unreachable. A refusal shows the alert of the row.

### D2. The assets section

`src/components/assets.ts` (pure): `assetLabel(asset, definitions)`, `assetUses(model): Map<Id, number>`, `assetImageHash(asset, definitions): string | undefined`.

- `assetUses` counts each value of a field with the type `asset` in each component of each entity and of each asset, with each value of `enabled`. Two fields of one component that name the asset are two uses. Values under an unknown field are not counted.
- `assetImageHash` gives the first string value, in the order of the components and of the fields of the definition, of a `bytes` field with an item of `accept` that is `*/*` or starts with `image/`, when `isBytesHash(value)`.

`AssetList` is a list (`ul`) with no control in an item. `ProductPanel` puts it in a `<section aria-label='Assets' data-assets>` in the left column below `EntityList`. In `ProductTool`, `track` uses `target.closest('nav, [data-assets]')`, so the removal of the selected entity does not move the focus out of the import controls.

### D3. The thumbnail

`Thumbnail` gets `hash` and `bytesUrl`. It does not read a byte index: a hash that the workbench does not have gives status 404, and the `error` event gives the state `not shown`. `ProductTool` gives `useCallback((hash) => port.bytesUrl(hash), [port])`, so the function changes with each new link.

- The states loading and not shown are kept for a pair (`hash`, `bytesUrl`). A new pair starts again, and in the state not shown there is no `img`, so a new pair makes a new one.
- `<img alt='' loading='lazy' draggable={false}>` with `object-contain` and `image-rendering: pixelated`. SVG runs no script in an `img`.
- `bytesUrl` that throws (no address) counts as not shown.

A probe with Chromium: status 404 gives `error`; a PNG cut after 26 bytes gives `error`; a correct PNG gives `load`.

### D4. The import route

`scripts/import-bytes.ts` has `importPlugin(source, options)`, a Vite plugin with `configureServer` and no path argument, in `startWorkbench` after `productBytesPlugin`. The plugin compares the pathname with `/import` exactly. A URL that `URL` cannot parse goes to `next()`. No proxy key is needed.

The checks, in the order of the spec:

| #   | Check                                                                                     | Status             |
| --- | ----------------------------------------------------------------------------------------- | ------------------ |
| 1   | `POST`                                                                                    | 405, `Allow: POST` |
| 2   | `Origin` is present and `isAllowedOrigin`                                                 | 403                |
| 3   | `Content-Type` is exactly `image/png` (no case difference, no parameter)                  | 415                |
| 4   | `name`: 1 to 255 UTF-16 units, no character of `\p{Cc}`                                   | 400                |
| 5   | `Content-Length` (when present) is digits and at most 33 554 432                          | 413                |
| 6   | a product (`source()` gives a store)                                                      | 503                |
| 7   | fewer than 2 imports run                                                                  | 429                |
| 8   | the body has at most 33 554 432 bytes                                                     | 413                |
| 9   | the body is complete in 30 s                                                              | 408                |
| 10  | `describeBytes` gives `image/png`, width and height 1 to 16384, at most 67 108 864 pixels | 415                |

- Each check of the request line and the headers is before the first byte, so a request that fails costs no memory.
- Each refusal before the end of the body has `Connection: close`, and the route reads no more. A probe: Chromium gets the status and the body of a 413 in each form (40 MB body, with and with no `Content-Length`).
- `image/png` is not a type of a simple request, so a page of a foreign origin needs a preflight. A probe with Vite 8.3.4: the preflight names only loopback origins. A request that needs no preflight still reaches the plugin, so checks 2 and 3 are required. Check 2 permits each port of the loopback hosts, as the link does.
- `image-size` accepts a PNG whose header has a width of 0 or 4 294 967 295. A browser decodes 4 bytes for each pixel: 16384 by 16384 pixels is 1 GiB for one thumbnail, and the panel cannot remove the asset. 67 108 864 pixels (8192 by 8192, or 16384 by 4096) is 256 MiB. A PNG with a correct header and no picture passes; its thumbnail shows `not shown`.
- The name is data only. The route gives `put` the stem of `name`: the part after the last `/` or `\`, with no last `.png` (one time, any case). An empty stem (`.png`, `x/`) gives `put` no `name`. `slug` of `asset-files.ts` makes the asset file name from the stem (`a-z0-9-`, at most 64 characters) and adds the extension of the media type. So `Gold Ring.png`, `../../x/../Gold Ring.png`, and `C:\x\Gold Ring.PNG` each give `assets/gold-ring.png`. With the extension, `slug` would give `gold-ring-png.png`.
- A slot (check 7) is free when the work of the request ends: after `put`, also when the client went away. So at most 2 bodies, 64 MiB, are in memory. After a refusal or an `aborted` body, the chunks are released.
- `put` after the body: `ok: false` → 503 `{"error":"The workbench does not run"}`; a rejection → 500 `{"error":"The import failed"}` and one line `wishem: error: the import failed (<message>)`; a 503 of `put` also writes one line with the reason. A client that closes during `put`: `put` continues, and the write of the answer is skipped.
- The handler is an async function. The plugin calls it with `.catch` (500 when no header is sent, else `destroy`), because Vite does not catch a rejection. `request` and `response` have an `error` listener.
- `limits` (`maxBytes`, `bodyMs`, `maxActive`) are options of the plugin for the tests. `startWorkbench` uses the defaults.

### D5. The import in the page

Three modules:

- `src/tools/import-type.ts`: `importTarget(definitions)` gives `{ type, field } | undefined`: the first definition with a `bytes` field for which `acceptsMediaType(field.accept, 'image/png')`, and its first such field.
- `src/tools/upload.ts`: `uploadPng(file, options)` posts the file to `/import?name=<encodeURIComponent(file.name.toWellFormed())>` with `Content-Type: image/png` and the signal of `AbortSignal.any([end of the panel, AbortSignal.timeout(60 000)])`. It gives `{ ok: true, hash } | { ok: false, text }` and never rejects. The answer is checked: status 200 and `isBytesHash(body.hash)`. A name of a lone surrogate would throw in `encodeURIComponent` (probe), so `toWellFormed` is required.
- `src/tools/import-queue.ts`: `createImportQueue({ upload, add, onResults })`, with no React. `useImport` (`src/tools/use-import.ts`) connects it to `ProductTool`.

Each file, in order: `file.type` is `image/png` (a folder and an unknown file have a different type); `file.size` is 1 to 32 MiB; a target type; an input port; the upload; `product/add-asset` with

```ts
{ asset: { id: `a_${crypto.randomUUID()}`, components: [{ id: `c_${crypto.randomUUID()}`, type, fields: { [field]: hash } }] } }
```

The type and the input port are read at the time of the file, through refs. `crypto.randomUUID` works at `http://127.0.0.1` (probe). With no input port after the upload, the result is the text `not-running` of `outcomeText`. The page sends no retry.

- The queue runs one file at a time. Waiting and running files are at most 20; the rest of a drop is one line with their number. The queue is empty → a new import clears the results.
- `input.value = ''` after a selection permits the same file again. It empties the live `FileList` (probe), so the page copies the files to an array first.
- Unmount: `abort`, the waiting files go, and no result is set after it. An upload that ended before the abort can leave bytes with no asset (see D7).

### D6. The drop target

`useFileDrop(onFiles)` (`src/tools/use-file-drop.ts`) adds `dragenter`, `dragover`, `dragleave`, and `drop` to `window` while `ProductTool` draws a product.

- It acts only when `dataTransfer.types` includes `Files`, the event is not `defaultPrevented`, and the drag did not start in the page. A drag of text or of a link keeps its behavior.
- A drag of an image of the page (a view on the stage) can carry `Files`. A `dragstart` of the window sets a flag, and `dragend`, `drop`, and `pointermove` clear it. The `pointermove` is for a source element that the page removes during the drag: it gets no `dragend`, and the browser sends no pointer event during a drag.
- For `Files`, `dragenter`, `dragover`, and `drop` call `preventDefault`, also with no input port: else the browser opens the file (a probe with a trusted drag: in a new page of Chromium; the URL of the old page stays). With no `preventDefault` of `dragover`, no `drop` comes. `dragover` sets `dropEffect = 'copy'`.
- The overlay shows from `dragenter` to `drop`, or to the `dragleave` with `relatedTarget === null`. It has `pointer-events: none` and is in a portal of the page. A `dragend` and a `blur` of the window also hide it.
- A thumbnail is not draggable.

### D7. The bytes of an import with no asset

After a refused `product/add-asset`, a lost connection, or an unmount between the two steps:

- the blob stays in `.wishem/blobs/<hash>`, and the entry stays in `product-bytes`;
- `assets/` has no new file, and no part `product` changed;
- the storage subsystem keeps the name in memory until the hash gets an asset file, or until the process ends.

It does no harm and needs no cleanup: the same file gives the same hash, the hub records no second `product-bytes/add`, and a new `add-asset` uses the bytes. A request that checks 1 to 10 refuse leaves nothing: `put` is the only write. `put` writes the blob and keeps the name before it submits `product-bytes/add`. So a 503 of `put` leaves the blob and the name in memory, with no entry, and the same file later adds the entry. `put` of a hash that the byte index has gives `ok: true` with no submit, also when the hub is stopped.

A rewind to the sequence number before `add-asset` removes the asset and its file. When the number is before `product-bytes/add`, the entry goes too, and `GET /bytes/<hash>` gives 404 until the next import. The blob stays in both cases.

### D8. The results

`ImportControls` shows one line for each file of the current import in a `role='status'` element that is always in the page. It has `aria-atomic='false'`: the role sets `true`, and a screen reader would read each of 20 lines again at each change. Texts for a status of the route:

| Cause                         | Text                                                                |
| ----------------------------- | ------------------------------------------------------------------- |
| type                          | `Only a PNG file can be imported.`                                  |
| 415                           | `The file is not a PNG image, or the image is too large.`           |
| an empty file                 | `The file is empty.`                                                |
| size, or 413                  | `The file has more than 32 MiB.`                                    |
| 400                           | `The file name cannot be used.`                                     |
| 408, or 60 s                  | `The upload took too long. Try again.`                              |
| 429                           | `The workbench imports other files. Try again.`                     |
| 503                           | `The workbench does not run. Start it, and try again.`              |
| rejection of `fetch`          | `The connection to the workbench ended. Try again.`                 |
| other status, or a bad answer | `The workbench did not import the file.`                            |
| refused `add-asset`           | `The asset is not added. ` and `outcomeText(outcome, 'the assets')` |
| `unknown` of `add-asset`      | `outcomeText(outcome, 'the assets')` alone                          |

## Interfaces

`workbench-app`:

```ts
// src/hub-client.ts
export interface HubPorts { output: RemotePort; input: Port }

// src/tools/page-port.ts
export type PagePort = PortReader & Pick<RemotePort, 'bytesUrl'>   // the prop `port` of Page, Content, Below, ProductTool

// src/components/asset-field.ts
export const assetFieldView: (
  model: Model, field: FieldDefinition, value: FieldValue | undefined,
) => { groups: ComponentOptionGroup[]; reference?: ReferenceState }

// src/components/assets.ts
export interface AssetItem { id: Id; label: string; shortId: string; enabled: boolean; uses: number; hash?: string }
export const assetUses: (model: Model) => Map<Id, number>
export const assetItems: (model: Model) => AssetItem[]

// src/components/Thumbnail.tsx
export interface ThumbnailProps { hash?: string; bytesUrl: (hash: string) => string; initial?: 'loading' | 'not-shown' }

// src/components/AssetList.tsx
export interface AssetListProps { items: readonly AssetItem[]; bytesUrl: (hash: string) => string }

// src/components/ImportControls.tsx
export interface ImportResult {
  id: number; name: string; state: 'waiting' | 'importing' | 'imported' | 'failed'; text?: string
}
export interface ImportControlsProps {
  results: readonly ImportResult[]
  /** The number of files that were not read. */
  skipped: number
  note?: string
  onFiles?: (files: File[]) => void      // no value: disabled
  onClear: () => void
}
// src/components/DropOverlay.tsx: DropOverlay({ contained?: boolean })   // contained: the frame of a specimen

// ProductPanel: new props `bytesUrl: (hash: string) => string` and `imports: ImportControlsProps` (Task 5)

// src/tools/import-queue.ts
export interface ImportQueue { add(files: readonly File[]): void; clear(): void; close(): void }
export interface ImportState { results: readonly ImportResult[]; skipped: number; running: boolean }
export interface ImportQueueOptions {
  /** A text: the file fails with no upload. */
  precheck: () => string | undefined
  upload: (file: File, signal: AbortSignal) => Promise<{ ok: true; hash: string } | { ok: false; text: string }>
  addAsset: (hash: string) => Promise<{ ok: true } | { ok: false; text: string }>
  onState: (state: ImportState) => void
}

// scripts/import-bytes.ts (Node.js)
export interface ImportLimits { maxBytes: number; bodyMs: number; maxActive: number }
export const importPlugin: (
  source: () => Pick<StoredBytes, 'put'> | undefined,
  options: { log: (line: string) => void; limits?: Partial<ImportLimits> },
) => Plugin
export const createImportHandler: (…the same) => (request: IncomingMessage, response: ServerResponse) => Promise<boolean>  // false: not its path
```

## Data Model

No change of a stored form. The import makes values of the existing types:

```mermaid
erDiagram
  ASSET ||--o{ COMPONENT : has
  DEFINITION ||--o{ COMPONENT : "is the type of"
  COMPONENT }o--o| BYTE_ENTRY : "names by hash in a bytes field"
  COMPONENT }o--o| ASSET : "names by ID in an asset field (a use)"
  BYTE_ENTRY ||--|| BLOB : describes
```

## Sequence

```mermaid
sequenceDiagram
  actor Designer
  participant Page
  participant Vite as Vite server (importPlugin)
  participant Bytes as Construct.bytes.product
  participant Hub
  Designer->>Page: drops ring.png
  Page->>Page: check type and size, find the type of the asset
  Page->>Vite: POST /import?name=ring.png
  Vite->>Vite: checks 1 to 10
  Vite->>Bytes: put(data, { name: "ring" })
  Bytes->>Hub: product-bytes/add (a new hash only)
  Bytes-->>Vite: hash, entry
  Vite-->>Page: 200 { hash, entry }
  Page->>Hub: product/add-asset (input port, WebSocket)
  Hub-->>Page: outcome; applied event of the part product
  Hub->>Bytes: the storage subsystem writes assets/ring.png
  Page->>Vite: GET /bytes/hash (the thumbnail)
```

## Container diagram

The set of containers does not change. The relations of the page change:

```mermaid
flowchart LR
  designer((Designer)) -->|"Looks at, and imports files [web browser]"| page[Page]
  page -->|"Gets page code and bytes, sends imported files [HTTP]"| wp[Workbench process]
  page -->|"Connects to the hub and to each product construct [WebSocket]"| wp
  wp -->|"Reads, watches, and writes [file system]"| pm[(Product model folder)]
  wp -->|"Reads and writes blobs [file system]"| hs[(Hidden byte stores)]
```

Component diagrams: the workbench process has "Gets page code and bytes, sends imported files [HTTP]" (page to Vite server) and "Keeps imported bytes" (Vite server to the storage subsystems); the page has "Gets thumbnails, sends imported files [HTTP]" (product panel to the workbench process) and `add-asset` in the label of the product panel to the client of the hub. Task 4 changes the container diagram and the workbench process. Task 5 changes the page. The two #897 scenarios with the old label are MODIFIED in the delta.

## Examples

```
POST /import?name=Gold%20Ring.png HTTP/1.1
Host: 127.0.0.1:5173
Origin: http://127.0.0.1:5173
Content-Type: image/png
Content-Length: 75

200 OK
Content-Type: application/json
Cache-Control: no-store

{"hash":"sha256-e105…d228","entry":{"mediaType":"image/png","size":75,"width":2,"height":2}}
```

```
POST /import?name=ring.png, Origin: https://example.com
403 Forbidden   {"error":"The origin is not permitted"}

POST /import?name=ring.png, body: an SVG
415 Unsupported Media Type   {"error":"The body is not a PNG image"}
```

Other `error` texts: 405 `Use POST`; 415 of the header `Use Content-Type image/png`; 400 `The name is not correct`; 413 `The body has more than 33554432 bytes`; 408 `The body did not arrive in time`; 429 `Too many imports run`; 503 with no product `The workbench has no product`.

## UI

Options for the place of the section: (a) below the entity list, (b) a tab beside `Entities`, (c) a panel of its own. Selected: (a). It is visible with no action, it needs no new control, and the inspector keeps its place. A tab hides the result of a drop. A third column does not fit 1200 pixels with the run area.

Wide (the left column has 288 pixels):

```
+----------------------+--------------------------------+
| Model [Product    v] |  Sprite · e_1a2b3c4d           |
+----------------------+                                |
| ENTITIES           2 |  image     asset               |
|  Sprite   e_1a2b3c4d |  [Image · a_5f0e1d2c        v] |
|  Counter  e_9f8e7d6c |                                |
+----------------------+                                |
| ASSETS             2 |                                |
| [+ Import PNG]       |                                |
| ring.png    Imported |                                |
| notes.txt            |                                |
|  Only a PNG file can |                                |
|  be imported.        |                                |
| Clear results        |                                |
| [img] Image          |                                |
|       a_5f0e1d2c     |                                |
|       2 uses         |                                |
| [img] Image Disabled |                                |
|       a_77aa12bc     |                                |
|       0 uses         |                                |
+----------------------+--------------------------------+
```

A drag of files over the page:

```
+-------------------------------------------------------+
|  - - - - - - - - - - - - - - - - - - - - - - - - - -  |
| |   Drop PNG files to add assets to the product    |  |
|  - - - - - - - - - - - - - - - - - - - - - - - - - -  |
+-------------------------------------------------------+
```

Narrow (below 768 pixels): the list, the assets section, then the inspector, each with the full width. The import button has the full width.

- **Reused**: `Button` (maker for `Import PNG`, quiet for `Clear results`), `Badge`, `ZeroState`, `FieldRow`, the mono label class of `EntityList`.
- **New**: `AssetList`, `Thumbnail`, `ImportControls`, `DropOverlay`.
- **Tokens**: `surface`, `ground`, `line`, `fg`, `fg-muted`, `maker`, `success-text`, `danger-text`. No raw colour.
- **States**: loading (the square of the thumbnail; a file `Waiting`, `Importing`), empty (`No assets yet.`), error (`not shown`, a failed result, the alert of the row, a value that no option has), disabled (no input port), light and dark for each specimen.
- **Keyboard and focus**: `Import PNG` is a button that opens a hidden file input (`tabIndex=-1`, `aria-hidden`); Enter and Space open the dialog; the focus stays on the button. `Clear results` moves the focus to `Import PNG`. The items of the list are not in the tab order. The drop has the button as its keyboard form.
- **Screen reader**: the thumbnail has an empty `alt`, because the item has the text. The results are one `status` region that is not atomic. The overlay is `aria-hidden`.
- **Motion**: none.

## Failure Modes

| Failure                                                                       | Result                                                                                                                                                                                                          | Again                                                         |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| A different client removes the selected asset                                 | the store refuses; the alert; the short ID of the removed asset is a disabled option (D1)                                                                                                                       | select again                                                  |
| A foreign page posts                                                          | 403 or a failed preflight; nothing is stored                                                                                                                                                                    | —                                                             |
| A file is not a PNG, too large, or empty                                      | a result; at the route 415 or 413; nothing is stored                                                                                                                                                            | select a different file                                       |
| A body stops                                                                  | 408 after 30 s; the slot is free                                                                                                                                                                                | idempotent                                                    |
| The client goes away in the body                                              | the chunks are released; nothing is stored                                                                                                                                                                      | idempotent                                                    |
| The client goes away during `put`                                             | the bytes are stored; D7                                                                                                                                                                                        | idempotent                                                    |
| `put` refuses new bytes (the hub is stopped)                                  | 503 and one line; the blob stays, with no entry; D7                                                                                                                                                             | idempotent: the hash is the same                              |
| `put` rejects (disk full, no permission)                                      | 500, one line; the process continues                                                                                                                                                                            | idempotent: the hash is the same                              |
| The hub is stopped during the upload                                          | 503 or a rejected `fetch`; a result                                                                                                                                                                             | idempotent                                                    |
| The hub is stopped before the outcome of `add-asset`                          | `unknown`: the asset is there, or not                                                                                                                                                                           | a new import can add a second asset; the designer looks first |
| The store refuses `add-asset`                                                 | a result with the reason; D7                                                                                                                                                                                    | idempotent for the bytes                                      |
| A different client changes the definitions between the upload and `add-asset` | the type is found before the upload and used as it is; the store refuses when it is gone                                                                                                                        | import again                                                  |
| Two pages import at the same time                                             | each page has one request; both pass                                                                                                                                                                            | —                                                             |
| A third client imports                                                        | 429 and a result                                                                                                                                                                                                | import again                                                  |
| A rewind during an import                                                     | when the rewind removes the entry of the hash before `add-asset`, the store refuses `add-asset` (the byte index has no bytes with that hash), and the result shows it; when the entry stays, the asset is added | import again: `put` adds the entry again                      |
| The bytes of a thumbnail are gone                                             | `not shown`                                                                                                                                                                                                     | a new link, or a new hash                                     |
| An error of a listener in the page                                            | the queue catches each rejection; the file fails with the general text, and the next file runs                                                                                                                  | —                                                             |

## Package Impact

| Package                                                                         | Bump  | Why                                                                 |
| ------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app` (private)                                    | minor | asset select (Task 1), assets section (2, 3), route (4), import (5) |
| `@thrashplay/wishem` (workbench archive)                                        | minor | the archive holds the workbench with the import                     |
| `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem-docs-check` (private) | patch | dependents                                                          |

`core`, `hub`, `host-nodejs`, `renderer-react`, and the sample packages do not change.

## Issues of the same files

- #1007: the branch `component` of `FieldRow` after a refused selection. Not changed.
- #943: the label `Starts [child process, detached]` in `render.mjs`. Not changed.
- The thumbnails send requests for `/bytes/<hash>`, and `images.guide.spec.ts` and `bytes.guide.spec.ts` count requests by the end of the URL. See Task 3.3.
- `run.guide.spec.ts` (server 4186) has screenshots of the panel. They change in Tasks 3 and 5.
- The server 4194 is shared: `tests/bytes.guide.spec.ts` (#897), `tests/images.guide.spec.ts` (#898), and `tests/assets.spec.ts` (Task 3). See Task 3.
- #911 (deferred) changes `start.ts` and `render.mjs`.

## The test guide

Setup: a checkout with `pnpm install` and a build. From the root of the worktree:

```sh
R=$PWD; RAW=$R/nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
G=$(node -e "import('$R/nodejs/wishem/command/src/test/bytes-guide.ts').then(g=>{const f=g.makeFolders();g.writeProduct(f.product,g.H1);g.writeMap(f.product);g.save(f.product+'/assets/ring.png',g.bytesOf(g.RING));g.save(f.folder+'/Gold Ring.png',g.bytesOf(g.RING2));console.log(f.folder)})")
echo text > "$G/notes.txt"; mkdir "$G/many"; for i in $(seq 21); do cp "$G/Gold Ring.png" "$G/many/$i.png"; done
```

Start `pnpm --filter @thrashplay/wishem-workbench-app start --model "$G/model" --product "$G/product" --product-scripts $R/nodejs/wishem/sample-product/scripts --product-views $R/nodejs/wishem/sample-product/views/react` and open the page.

1. Look at the left column: `Assets`, `1`, a thumbnail, `Image`, `a_5f0e1d2c`, `1 use`.
   - a. Select `Workbench` in `Model`: `No assets yet.` and `An import adds an asset to the product.` Select `Product`.
   - b. Make the window narrow: the list, the assets, the inspector.
2. Select the entity with the field of the type `asset`: a select with one option.
3. `node $RAW --once` (it connects to the link at `ws://127.0.0.1:4747/link`): note `seq` of the `welcome` line as `SEQ3`. Drag `Gold Ring.png` over the page: the overlay. Move it out: no overlay. Drop it: `Imported`, a second item with `0 uses`, and `$G/product/assets/gold-ring.png`.
   - a. `node $RAW --once`: note `seq` as `SEQ3A`. Drop the same file again: a third item, and no new file in `assets/`.
   - b. Select the second asset in the row of step 2: `1 use` and `0 uses` change.
   - c. Save an image of a different size over `assets/gold-ring.png`: the thumbnail changes with no reload.
   - d. Open a second page: the same list, and no result.
4. Undo: `node $RAW --once --send '{"type":"hub/rewind","payload":{"seq":SEQ3A}}'`, with the number: on both pages the third item goes, the first item has `1 use` again, and the thumbnail of the second is 3 by 1 again.
   - a. The same command with `SEQ3`: the second item and `assets/gold-ring.png` are gone. Drop the file again: it is there again.
5. Press `Import PNG` with the keyboard, and select a file. Select the same file again.
6. Drop `notes.txt` and `Gold Ring.png` together: one refusal, and one import.
   - a. Drop the 21 files: 20 results and `1 file was not imported. At most 20 files at a time.`
   - b. Press `Clear results`: the focus is on `Import PNG`.
7. Drag a selected text to a text field: the text moves, no overlay.
   - a. Press Run. Drag the image of the stage over the page and drop it: no overlay, no result, and the page stays. Press Stop.
8. Stop the workbench (Ctrl+C) and drop a file: the page stays open, and the result says `The connection to the workbench ended. Try again.` Start it again: the page reloads by itself, the results of the page go, and the assets and their thumbnails are there. Drop the file: `Imported`.
9. `curl -i -X POST --data-binary @"$G/Gold Ring.png" -H 'Content-Type: image/png' 'http://127.0.0.1:5173/import?name=x.png'`: 403. With `-H 'Origin: http://127.0.0.1:5173'`: 200 and the hash. With `-H 'Origin: https://example.com'`: 403. With `-H 'Content-Type: text/plain'` and the correct origin: 415. With `--data-binary @"$G/notes.txt"`: 415.
10. Open the style guide: the specimens of "The style guide shows the asset components" in light and dark mode.

| Steps                    | Automated in                                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1, 1a, 2                 | `src/components/assets.test.ts`, `asset-field.test.ts`, `src/tools/ProductTool.assets.test.tsx`, `tests/assets.spec.ts`                        |
| 1b, 10                   | `tests/style-guide.spec.ts` (screenshots, axe)                                                                                                 |
| 3, 3a, 3b, 3c, 3d, 4, 4a | `tests/import.guide.spec.ts` (real processes, two pages), `src/start.import.guide.test.ts`                                                     |
| 7a                       | `tests/assets.spec.ts` (a trusted drag with the mouse of Playwright), `use-file-drop.test.tsx`                                                 |
| 5, 6, 6a, 6b, 7          | `tests/import-files.guide.spec.ts`, `src/tools/import-queue.test.ts`, `use-file-drop.test.tsx`                                                 |
| 8                        | `src/start.import.guide.test.ts` (restart), `src/tools/import-queue.test.ts` (texts), `tests/import-files.guide.spec.ts` (the page stays open) |
| 9                        | `src/import-bytes.test.ts`, `src/start.import.guide.test.ts`                                                                                   |

Tests that join features: drop, hand edit, rewind to before the drop, and drop again (one test, two pages); drop, restart of the process, and a hand edit after the restart; drop of the same bytes on two pages at the same time; rewind between the upload and `add-asset` (the test holds `add-asset`; the store refuses it); import with the model `Workbench` and a `component` field of the workbench open; a drop while a text field has a draft (the draft stays); the link ended between the upload and `add-asset` (`ProductTool.import.test.tsx`: `startWorkbench` gives no stop of its hub).

## Limits of the result

- Only PNG. A PNG with a correct header and broken data is imported, and its thumbnail shows `not shown`. A rewind removes it.
- The designer cannot select the type of the asset, and cannot rename or remove an asset in the panel.
- An import of equal bytes makes a second asset.
- The bytes of an undone or refused import stay in the hidden store.
- Each local web page at a loopback host can post to the route, as it can open the link.
- A large product shows each asset in one list. The images load when they come into view.
- The drop is off on a page with no product.
- An image of more than 67 108 864 pixels, or of more than 16384 pixels on a side, is not imported.

## Risks / Trade-offs

- [A drop of a file outside the conditions opens the file in the browser] → window listeners, a test that checks `defaultPrevented`, and the Playwright test with a trusted drop that no new page opens and the URL stays the same.
- [A synthetic drop is not a real drag] → one test makes a trusted drop of a file of the browser container with CDP (`Input.dispatchDragEvent`; probe: `isTrusted`, `types` is `['Files']`, the file has its name, type, and 70 bytes). The other tests make a `DragEvent` with a `DataTransfer` (probe: the same `types`, one file). The guide has the drag by hand.
- [An early 413 can reset the connection of a Node.js client] → tests send the headers or the exact bytes with `http.request`, and wait for `response`.
- [`dragleave` with `relatedTarget` null differs in browsers] → `dragend`, `drop`, and `blur` hide the overlay also. The tests run in Chromium only.

## Migration Plan

No stored data changes. An older workbench shows an imported asset as each other asset.

## Blueprint changes

- `docs/glossary.md`: new **Import** and **Assets section**; **Product panel** (assets section), **Use**, **Asset file**, and **Hidden store** name the import.
- `docs/concepts.md`: how an image comes into a product (import, hand edit, tool).
- `docs/designer-guide.md`: a section on images.
- `docs/architecture/README.md` and `render.mjs`: "Container diagram".
- `workbench-app/README.md`: the panel, the route, the limits, the fields, the `--import` mode.

## Open Questions

None.

## Follow-up

- Other media types, and the selection of the type (no issue; the retrospective decides).
- The main spec `workbench/start` "The page address also carries the link" stays: a plugin answers `/import`, so the page server passes no new path to the construct.
