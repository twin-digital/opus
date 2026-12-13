# Design

## Context

- Each storage subsystem with a byte index writes the bytes of each hash to `.wishem/blobs/<hash>` before the input that names the hash, and never removes a file there (`host-nodejs/byte-storage`, "The hidden store keeps the bytes of each hash"). So the bytes of each earlier picture exist on the computer of the designer.
- No record ties an earlier hash to the value that had it. The byte index is joined state. A start rebuilds it only from the hashes of the model (`addEntries` in `model-folder-storage.ts`). After a restart, an earlier hash has no byte index entry: the bytes handler does not serve it, and the store refuses a `set-field` input with it (`checkBytes` in `core/src/store.ts`).
- The page shows the picture of an asset in the header of the asset inspector (`AssetHeader`, `assetImageHash`: the first `bytes` field that accepts an image).
- A `set-field` input from the page is a change that no wish made, so the bar `Changes` undoes it. A `set-field` input of a wish is removed by the undo of the wish.
- The secret routes (`workbench-app/scripts/secret-routes.ts`) are the pattern for a workbench route of local data that is not in the joined state.
- `1907-asset-row-actions` (planned, not built) adds `Replace image` to the asset inspector. This change does not depend on it. Each new picture from `Replace image` is a `set-field` input, so the picture history records it with no extra work.

## Goals / Non-Goals

**Goals:**

- A person lists the earlier versions of the picture of an asset in the asset inspector and restores one.
- The in-app agent lists and restores an earlier version of a picture.
- Each source of a new picture adds to the history: the page, a wish, a hand edit of an asset file, an undo, a rewind, and a change while no construct ran.
- Tests cover the restore at each layer: the storage, the route, the panel, and the tool.

**Non-Goals:**

- The earlier versions of a `bytes` value of an entity, and of an item image of an `image-list` value.
- A history of the versions from before this change. No record ties an old hash to a value, so the change does not guess.
- A history that is shared through git. The bytes of the versions are in the local hidden store only.
- A removal of a version or of a file of the hidden store.
- A compare view of two versions side by side.

## Decisions

### D1. The history is one local file of each model folder

The storage subsystem writes `.wishem/picture-history.json` next to `.wishem/blobs/`. It is local, as the hidden store is (`.wishem/` is in the `.gitignore` of a project).

- Alternative: a part of the joined state with an input `record-version`. Rejected: the record of the hub holds no time, a rewind would rewind the history while the file stays, and the page would get each version of each asset over the link at each change.
- Alternative: a committed file in the model folder. Rejected: the hashes would go to git while the bytes stay local, so a clone has versions with no bytes.

### D2. One entry for each hash, with the last time

A list holds each hash of the value one time, with the last time that the value got it, newest first. A restore of `H1` moves `H1` to the top. An undo of a change also moves the old hash to the top. A person sees each picture one time, and the order is the order of use.

- Alternative: one entry for each change (a log). Rejected: a restore and its undo make two rows of the same picture, and the list grows with no new picture.

### D3. The writer follows the applied inputs

The writer subscribes to the applied events of the hub, as the storage subsystem does. After each applied input, it compares the `bytes` values of the assets of the store with the values at the last event. It records each value whose hash changed. This catches each source of a change with one code path. A clear and a removal record nothing.

### D4. The start fills in what the history does not have

At the start, the writer records the hash of each value whose list does not hold that hash, with the time of the start. A file that a person saved while no construct ran becomes the newest version, and the version of the last run stays in the list.

### D5. A read of the versions adds the byte index entries

`versions` adds the byte index entry of each listed hash whose bytes the hidden store holds and whose entry is missing (through the same path as `put`). After that, the bytes handler serves the thumbnail, and the store accepts a `set-field` with the hash. The byte index grows only for the versions that a person or the agent reads.

- Alternative: add the entries of each listed hash at the start. Rejected: the byte index, which goes to the page over the link, would grow by up to 50 entries for each value at each start.
- Alternative: a separate bytes route for versions. Rejected: two routes would serve bytes, and a restore would still need the entry.

### D6. A restore is a set-field input that exists

The page and the tool send one `<store>/set-field` input with the old hash. No new input type, no store change, and the undo paths work as they do now.

### D7. The page reads the versions through a route

`GET /@wishem/picture-versions` in a Vite plugin of the workbench process (`picture-versions-routes.ts`), next to the secret routes, with the same origin check. The page reads it when the asset or the hash of its picture changes.

### D8. The agent tools default to the picture of the asset

`listPictureVersions` and `restorePictureVersion` take the asset, and optional `component` and `field` (both or neither). With neither, they use the picture of the asset, with the same rule as the header. The asset tools of `agent/src/tools/assets.ts` hold them. They read through `ByteWriter.versions`, which `StoredBytes` of `host-nodejs` meets.

### D9. The limit is 50 versions of each value

A value keeps at most 50 entries. The write removes the oldest. The limit bounds the file and the byte index entries that a read adds. It does not remove a file of the hidden store.

### Owner decisions (recommendations)

The owner has not ruled on these. Each one is a recommendation that this plan takes.

- **O1. Local or committed history.** Recommendation: local (D1). A committed history needs committed bytes, and the byte files are only for values with no asset file.
- **O2. Which values have a history.** Recommendation: only the `bytes` values of assets, and the panel shows only the picture of the asset. The issue asks for "one picture". Entity values and item images can come later with the same file form.
- **O3. The limit.** Recommendation: 50 versions of each value (D9). A trial designer makes tens of versions of a picture, not hundreds.
- **O4. Versions from before this change.** Recommendation: no backfill. No record ties an old hash to a value. A list of each unreferenced file of the hidden store would show pictures of other assets.
- **O5. The look of the section.** The `proposal` rule asks to brainstorm UI with the owner. The plan records three options and takes option A (see UI). The owner can pick B or C in the review of this plan.

## Interfaces

`host-nodejs` (`src/picture-history.ts`, and `StoredBytes` in `src/byte-store.ts`):

```ts
/** One version of a `bytes` value of an asset. */
export interface PictureVersion {
  hash: string
  /** ISO 8601 time of the last change to this hash. */
  at: string
  /** Whether the value has this hash now. */
  current: boolean
  /** The byte index entry, or `missing: true` when the hidden store has no bytes. */
  entry?: ByteEntry
  missing?: true
}

export interface StoredBytes {
  put(data: Uint8Array, options?: PutBytesOptions): Promise<PutBytesResult>
  read(hash: string): Promise<Uint8Array | undefined>
  fileOf(asset: string, component: string, field: string): string | undefined
  /** The versions of a value, newest first. Adds the missing byte index entries of the versions with bytes. */
  versions(asset: string, component: string, field: string): Promise<PictureVersion[]>
}

/** The form of `.wishem/picture-history.json`. */
export interface PictureHistoryFile {
  version: 1
  /** Key: `<asset>/<component>/<field>`. Newest first, at most 50. */
  values: Record<string, { hash: string; at: string }[]>
}

export interface PictureHistoryOptions {
  hub: Hub
  storeId: string
  folder: string
  /** Default `() => new Date()`. For tests. */
  now?: () => Date
  log: (line: string) => void
}

/** Attaches the writer. The storage subsystem calls it when it has a byte index. */
export const attachPictureHistory: (options: PictureHistoryOptions) => PictureHistory

export interface PictureHistory {
  list(asset: string, component: string, field: string): readonly { hash: string; at: string }[]
  /** Resolves when each pending write ended. For tests. */
  idle(): Promise<void>
}
```

`agent` (`src/tools/types.ts`, `src/tools/schemas.ts`):

```ts
export interface ByteWriter {
  put(data: Uint8Array, options?: PutBytesOptions): Promise<PutBytesResult>
  fileOf(asset: string, component: string, field: string): string | undefined
  versions(asset: string, component: string, field: string): Promise<PictureVersion[]>
}

export const listPictureVersionsSchema = z.object({
  target: targetSchema,
  asset: idSchema('the asset'),
  component: idSchema('the component').optional(),
  field: idSchema('the field').optional(),
})

export const restorePictureVersionSchema = listPictureVersionsSchema.extend({
  hash: z.string().describe('A hash that listPictureVersions gave for the same value.'),
})
```

`workbench-app` (`scripts/picture-versions-routes.ts`, `src/components/PictureVersions.tsx`):

```ts
export const PICTURE_VERSIONS_PATH = '/@wishem/picture-versions'

export const pictureVersionsPlugin: (
  bytes: (store: 'product' | 'store') => StoredBytes | undefined,
  options: { pageOrigin: () => string },
) => Plugin

export interface PictureVersionsProps {
  /** `loading`, `error`, or the versions without the current one. */
  state: { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; versions: readonly PictureVersion[] }
  bytesUrl: (hash: string) => string
  /** The hash whose restore is in flight, and the outcome of the last restore. */
  restoring?: string
  failed?: { hash: string; text: string }
  disabled: boolean
  onRestore: (hash: string) => void
  onRetry: () => void
}
```

## Data Model

The picture history is a new entity of the hidden byte store. `Bytes` is not changed.

```mermaid
erDiagram
  Bytes {
    string hash PK
  }
  PictureVersion {
    string value PK "asset/component/field"
    string hash PK
    string at
  }
  PictureVersion }o--|| Bytes : "names by hash"
```

A `PictureVersion` can name a hash whose file a person removed. `versions` gives it with `missing: true`.

```mermaid
classDiagram
  class StoredBytes {
    put(data, options)
    read(hash)
    fileOf(asset, component, field)
    versions(asset, component, field)
  }
  class PictureHistory {
    list(asset, component, field)
    idle()
  }
  class PictureVersion {
    hash
    at
    current
    entry?
    missing?
  }
  StoredBytes --> PictureHistory : reads
  StoredBytes --> PictureVersion : gives
```

New: `PictureHistory`, `PictureVersion`, `PictureHistoryFile`. Modified: `StoredBytes` (`versions`), `ByteWriter` (`versions`).

## Main flows

```mermaid
sequenceDiagram
  participant Page
  participant Route as picture-versions route
  participant Storage as storage subsystem
  participant Hist as picture history
  participant Hub

  Page->>Route: GET /@wishem/picture-versions?store=product&asset=a_1&component=c_1&field=fld_image
  Route->>Storage: versions(a_1, c_1, fld_image)
  Storage->>Hist: list(...)
  Storage->>Storage: read .wishem/blobs/H1
  alt H1 has bytes and no entry
    Storage->>Hub: product-bytes/add H1
  end
  Route-->>Page: 200 { versions }
  Page->>Hub: product/set-field fld_image = H1 (Restore)
  Hub-->>Storage: applied (asset file written)
  Hub-->>Hist: applied (H1 moves to the top)
  Hist->>Hist: write .wishem/picture-history.json in one step
  Page->>Route: GET again (hash of the picture changed)
```

Error paths: the route answers `400` for a bad argument and `404` with no byte storage, and the section shows the error callout. A store refusal of the restore shows on the row as `Not saved` with the problem, as a field row does.

## Failure Modes

| Failure                                               | Behavior                                                                                         | Recovery                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| The history file is not JSON or not the form          | One warning in the log. The writer starts with an empty history and records the current values.  | The next write replaces the file.                           |
| A write of the history file fails                     | One warning. The hub applies the next input. The list in memory stays correct.                   | The next change writes the whole file again.                |
| Two changes in a short time                           | The writes go in one queue. Each write writes the whole file from memory in one step (temp, rename). | None needed. The last write holds each change.           |
| A file of the hidden store is gone                    | `versions` gives `missing: true`. `Restore` is disabled. `restorePictureVersion` refuses.        | The designer imports the picture again.                     |
| The hub refuses the `add` input of a version          | `versions` gives the version with no entry and `missing: true`.                                   | None. The version cannot be restored.                       |
| The hub refuses the restore                           | The row shows `Not saved` and the problem. The tool gives the error result of the store.         | The designer or the agent tries again.                      |
| Two workbenches on one model folder                   | Not supported now (the storage subsystem has the same limit). The last write wins.               | None.                                                       |

Idempotence: a read of the versions is idempotent (an `add` for a hash that has an entry is not sent). A restore of the current hash sends an input that changes nothing. The page hides `Restore` on the current version, and the tool refuses the current hash with the text `This version is the picture now.`.

## Examples

Request and answer of the route:

```http
GET /@wishem/picture-versions?store=product&asset=a_3f9c21d0&component=c_77ab0e12&field=fld_image HTTP/1.1
Origin: http://127.0.0.1:5173

HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: no-store

{"versions":[
  {"hash":"sha256-9d1c…","at":"2026-12-13T14:02:11.000Z","current":true,"entry":{"mediaType":"image/png","size":812,"width":32,"height":32}},
  {"hash":"sha256-41ae…","at":"2026-12-13T13:47:55.000Z","current":false,"entry":{"mediaType":"image/png","size":790,"width":32,"height":32}},
  {"hash":"sha256-07bb…","at":"2026-12-12T18:20:03.000Z","current":false,"missing":true}
]}
```

```http
GET /@wishem/picture-versions?store=product&asset=a_3f9c21d0 HTTP/1.1

HTTP/1.1 400 Bad Request
Cache-Control: no-store

{"error":"The argument component is missing."}
```

Tool calls of a wish ("give the ship the picture from before the last change"):

```json
{ "tool": "listPictureVersions", "args": { "target": "product", "asset": "a_3f9c21d0" } }
→ { "component": "c_77ab0e12", "field": "fld_image", "versions": [
    { "hash": "sha256-9d1c…", "at": "2026-12-13T14:02:11.000Z", "current": true, "mediaType": "image/png", "width": 32, "height": 32 },
    { "hash": "sha256-41ae…", "at": "2026-12-13T13:47:55.000Z", "current": false, "mediaType": "image/png", "width": 32, "height": 32 } ] }

{ "tool": "restorePictureVersion", "args": { "target": "product", "asset": "a_3f9c21d0", "hash": "sha256-41ae…" } }
→ { "ok": true, "seq": 412 }

{ "tool": "restorePictureVersion", "args": { "target": "product", "asset": "a_3f9c21d0", "hash": "sha256-ffff…" } }
→ error: "hash: This hash is not a version of the picture. Call listPictureVersions."
```

## Package Impact

| Package                              | Published or private | Bump  | Why                                                                                         |
| ------------------------------------ | -------------------- | ----- | ------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-host-nodejs`     | private              | minor | The picture history writer and file, `StoredBytes.versions`, the type `PictureVersion`.      |
| `@thrashplay/wishem-agent`           | private              | minor | The tools `listPictureVersions` and `restorePictureVersion`, `ByteWriter.versions`, guide, system prompt. |
| `@thrashplay/wishem-workbench-app`   | private              | minor | The route, the section `Earlier versions`, the component `PictureVersions`, the style guide. |
| `@thrashplay/wishem-docs-check`      | private              | patch | The entity diagram of the hidden byte store changes (the check of the architecture document). |

No published package changes. No package and no dependency between packages is added, so the package dependency view does not change. The architecture document and the designer guide are in `nodejs/wishem/docs/`.

## UI

### Options

- **A. A section `Earlier versions` below the header (chosen).** A vertical list in the inspector, one row for each version: a small thumbnail, the time, the size, and `Restore`. It is in view with the picture that it changes, and it reuses `Thumbnail`, `Button`, `Spinner`, and `Callout`.
- **B. A strip of thumbnails in the header.** Small thumbnails in one row below the large picture, with `Restore` in a menu of each. Rejected for now: a menu on a thumbnail is hard to find, and the time does not fit.
- **C. A dialog `Versions` from a button in the header.** Rejected for now: it hides the stage and the picture of the asset while the person compares.

### Wireframe (option A)

```
┌ Inspector ───────────────────────────────────────────┐
│ ship                                                 │
│ a_3f9c21d0                                           │
│ ┌────────┐  MEDIA TYPE  image/png                    │
│ │ (128px)│  SIZE        32 × 32 px                   │
│ │        │  USES        2 uses                       │
│ └────────┘                                           │
│ EARLIER VERSIONS                                     │
│ ┌──┐ 13 Dec, 13:47   32 × 32 px          [Restore]   │
│ └──┘                                                 │
│ ┌──┐ 12 Dec, 18:20   Bytes missing       [Restore]░  │
│ └──┘                                                 │
│ [x] Asset enabled                                    │
│ ▸ Image  c_77ab…                                     │
└──────────────────────────────────────────────────────┘
```

### Components and tokens

- New: `PictureVersions` in `workbench-app/src/components/`. It uses `Thumbnail` (`size='small'`, and `initial='not-shown'` for missing bytes), `Button` (`variant` secondary, `loading` while the restore is in flight), `Spinner`, and `Callout` (`tone` error). The section label uses the label style of the header terms (`font-mono text-label text-fg-muted uppercase`). No new token.
- The time format is `D MMM, HH:mm` in the local time of the page (`Intl.DateTimeFormat('en-GB', …)`), for example `13 Dec, 13:47`.
- The style guide gets `PictureVersionsSpecimens.tsx` with each state in the spec, in light and dark.

### States

| State         | Look                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| loading       | The label and a `Spinner` with the text `Reading versions`.                                            |
| ready         | One row for each earlier version.                                                                      |
| empty         | The text `No earlier versions. Each new picture of this asset adds one.` in `fg-muted`.                |
| error         | `Callout` error `The earlier versions could not be read.` and a secondary button `Try again`.          |
| bytes missing | Thumbnail `not shown`, the text `Bytes missing` in place of the size, and a disabled `Restore`.        |
| restoring     | `Restore` of the row in the loading state. Each other `Restore` is disabled.                           |
| not saved     | The row shows `Not saved` and the problem in the danger role, as a field row does.                     |
| disabled      | No input port: each `Restore` is disabled.                                                             |

Light and dark use the roles of the theme. No raw colour.

### Narrow viewport

At 320 pixels, a row keeps the thumbnail on the left and `Restore` on the right. The time and the size wrap below each other in the middle column.

### Keyboard and focus

The section is a `ul` with `aria-label="Earlier versions"`. Tab goes to each `Restore` in order. Each `Restore` has the name `Restore the version of <time>`. After a restore, the focus goes to the first `Restore` of the new list, or to the heading of the inspector when the list is empty. `Try again` takes the focus after an error shows only when the focus was in the section.

## Risks / Trade-offs

- The history is per computer. A designer who clones a project on a second computer sees no versions there. The topic `assets` and the designer guide say so.
- A history file and the model can disagree after a person edits `.wishem/` by hand. The start fills in the current values, and a version with no bytes shows as missing.
- A read of the versions sends `add` inputs, which go in the record. They are entries of the byte index only and change no model value.
- The writer compares the asset values at each applied input. The cost is one pass over the assets of the store for each input that changes the store part. The writer skips an input that does not change the store part.
