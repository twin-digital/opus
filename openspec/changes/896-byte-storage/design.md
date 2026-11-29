# Design

## Context

See `proposal.md` for the reason. The marker issue #894 gives the decisions of the owner (**Agreed**), the **Proposed** items, and four open questions. The issue #896 gives the scope of this change. Its two comments from #895 ask this change to plan the extension point of the store for a hash that has no bytes, and to normalize a media type before `acceptsMediaType`.

`main` has #895 (commit 3023a65d). The facts below come from the code of `main`:

- The model has `assets`. A `bytes` value is a string `sha256-<64 hex digits>` (`isBytesHash`). A `bytes` field has `accept`. `acceptsMediaType(accept, mediaType)` compares only `<type>/<subtype>` in lowercase with no parameters, and does not normalize (`core/src/media-types.ts`).
- The store of `core` is a model subsystem. Its `apply(part, input, context)` gets `context.read()`, which holds the new parts of the model subsystems that are earlier in the order of the hub (`hub/src/types.ts`, `ApplyContext`). The store of `main` does not use `context`. The update subsystem gives `context` to the store that it wraps (`update/src/update.ts`).
- `startConstruct` (`host-nodejs/src/start-construct.ts`) makes the hub with `[createStore(store), createStore(product), ...subsystems]` and one storage subsystem for each model folder (`attachModelFolderStorage`).
- The storage subsystem (`host-nodejs/src/model-folder-storage.ts`) watches the model folder by name (not recursive) and the folder `definitions`. It reads `state.json` and the definitions after a quiet time of 50 milliseconds, and sends one `replace-model`. Its write job writes `state.json` with a temporary file and a rename, and compares the store with `synced`, the model of the last read or write. It holds the write while the definitions of the store differ from the disk.
- A product construct (`construct-manager/src/product-construct.ts`) has the parts `time` and `store` (the update subsystem of a store). The construct manager sends each change of the part `product` as part inputs (`productChanges`), and replays the changes after the `hub/rewind` of a step back (`construct-manager.ts`, `stepBack`).
- The workbench archive lists each third-party dependency of the Wishem packages that it bundles (`workbench-archive/src/archive/packages.ts`), so a new dependency of `host-nodejs` goes into the archive with no change of the writer.
- No package of the repository reads the size of an image. The catalog of `pnpm-workspace.yaml` has no image library.

The later changes of the milestone use this change: #897 serves `read` of `Construct.bytes` over HTTP and puts the bytes in a product build; #898 and #899 draw an image; #900 calls `put` for a dropped PNG and gives the name of the file; #901 calls `put` for an image of the agent and gives a name. This change does none of their work.

## Goals / Non-Goals

**Goals:**

- Each **Agreed** item of #894 that belongs to the bytes, the byte index, and the storage is a requirement (the table "What the Agreed items give").
- The bytes of each hash are in the hidden store before an input names the hash, and each store that `startConstruct` makes refuses a hash with no bytes.
- A person can open, edit, and save the image of an asset, and an undo gives back the old image in the file.
- The later changes get one API for the bytes: `put` and `read` of `Construct.bytes`.

**Non-Goals:**

- The serving of bytes over HTTP, `bytesUrl`, and the bytes and the byte index of a product build (#897).
- The removal of old bytes from the hidden store (#902).
- The import of a dropped file, and a change of the name of an asset file in the workbench (#900).
- A copy of a file into `assets/` as an import. Such a file gets a warning and no asset (see D8).
- A rename of an asset file by a person while the construct runs. The map keeps the name (D6).

## What the Agreed items give

| **Agreed** item of #894                                                                     | Where                                                                                           |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The storage subsystem keeps a byte index: media type, size, width and height of an image    | `wishem/core/byte-index`; D1, D3; the storage subsystem is its only writer (D8, D11)            |
| The byte index is a part of the joined state; a script, a view, and the agent read it       | D1 (workbench construct), D13 (each product construct)                                          |
| The byte index holds no address and no path                                                 | "The byte index is a model subsystem that holds one entry for each hash"                        |
| The model and the record hold only hashes                                                   | D1: the input `add` holds the entry, not the bytes; D11: the name of `put` is not in the record |
| The current bytes of each asset as a file with a readable name (`assets/iron-ring.png`)     | `wishem/host-nodejs/byte-storage` "Each bytes value of an asset has an asset file", D5, D6      |
| The earlier versions in a hidden store by hash (`.wishem/blobs/<hash>`)                     | "The hidden store keeps the bytes of each hash", D4                                             |
| Undo restores the file from the hidden store                                                | "A change of a value writes its asset file" (a rewind), D7                                      |
| A save of an asset file: the watch finds the bytes, calculates the hash, and sends an input | "The storage subsystem watches the asset files", D8                                             |
| A new version keeps the ID of the asset and gets new bytes                                  | D8: the save sends `set-field` on the `bytes` field; the asset keeps its ID                     |
| A renderer draws the media types that it knows                                              | D3: each entry has a normalized media type that a renderer of #898 and #899 compares            |

The items of the serving, the renderers, the import, the assets section, and the tools belong to #897 to #901.

## Approaches

1. **The byte index in the store part.** The model holds a key `bytes` with the entries. This changes the **Agreed** form of the model (definitions, entities, assets) and puts I/O facts in the authored state, which the workbench writes to `state.json`. Rejected.
2. **A gate in the storage subsystem only.** The storage subsystem checks the hashes of its own inputs. A client of the link, the construct manager, and a script send inputs past it, and the store accepts a hash with no bytes. Rejected.
3. **A byte index model subsystem, and a store that reads it (selected).** The byte index is a part of the joined state, so the record, the rewind, and the replay hold it. The store reads the part through `context.read()` of the same input, so it stays a pure function of its inputs and of the earlier parts. Each input from each source is checked in one place.

## Decisions

Each decision here is a decision of the lead agent, not of the owner. None is **Agreed**. Each one obeys the **Agreed** items of #894.

### D1. The byte index is a model subsystem of core

`createByteIndex({ id, entries? })` of `core` makes a model subsystem whose part is `Readonly<Record<string, ByteEntry>>`, with one key for each hash. An entry is `{ mediaType, size, width?, height? }`: the **Proposed** JSON form of #894, with `width` and `height` only for bytes with a known picture size (settled). The one input is `<id>/add` with `{ hash, ...entry }`. An entry of a hash does not change: the same entry again gives the same part, and a different entry is refused (the content of a hash does not change). The part is frozen, and an `add` keeps each other entry as the same object.

The IDs: `bytes` for the store `store`, and `product-bytes` for the store `product` of the workbench construct; `bytes` in a product construct. Each model folder has its own hidden store, so each store has its own byte index.

- Alternative: one byte index for the two stores of the workbench construct. Rejected: a hash of the product would then pass the check of the store `store` with no bytes in the model folder of the workbench, and the product folder must start alone (`wishem/workbench/mount`).
- Alternative: the byte index in an I/O subsystem. Rejected: R1 puts all state in model subsystems, and the joined state must hold the index (**Agreed**).

### D2. The gate of the store: the option byteIndex (the extension point of #895)

`createStore({ id, model, byteIndex })` takes the ID of a byte index. After each input, the store with a byte index calls `bytesProblems(next, context.read()[byteIndex], definitions)` of `core` on the new part, and refuses the input when it gives a problem. The check covers each `bytes` value of the entities and of the assets, also of `replace-model` and of a tick of the update subsystem, which gives its `context` to the store. A missing part of the byte index gives a refusal that names the byte index, so a wrong order of the hub fails at the first input and not later.

The store stays a pure function: the byte index is an earlier part of the same joined state, and the record holds its inputs. Thus "The same inputs give the same model" stays true when the two hubs have the same parts before the store (`wishem/core/store`, MODIFIED).

- The store with no option does not check. Each test and each consumer of `main` that makes a store keeps its behavior: the three renderers, the sample construct, a product build, and each unit test.
- The check runs on the whole new part. Reason: one rule for each input type, and a model of the size of a product has a small number of `bytes` values.
- Alternative: a new hook of the hub before a model subsystem. Rejected: the hub has `ApplyContext` already, and a hook would add a new concept to the hub for one check.
- Alternative: check only the values that the input changed. Rejected: it needs a rule for each input type, and `replace-model` changes all values.

### D3. The media type: normalized, and found from the bytes

`normalizeMediaType(text)` of `core` removes each parameter (`;` and the text after it), removes the spaces at the two ends, and changes the text to lowercase. It gives `undefined` when the result is not `<type>/<subtype>`. Each writer of an entry calls it (the note of #895 on #896). The byte index refuses an entry whose media type is not in this form.

The storage subsystem finds the entry with `describeBytes(data, hint)` of `host-nodejs`:

1. `imageSize` of the library `image-size` reads the type and the size of PNG, JPEG, GIF, WebP, and SVG from the bytes. The media types are `image/png`, `image/jpeg`, `image/gif`, `image/webp`, and `image/svg+xml`. `width` and `height` come from the result. An SVG with no size gives no `width` and no `height`.
2. Else the media type is the normalized media type of the writer (`put`), when it is not one of the five above.
3. Else, for a saved asset file, the media type of its extension (`.wav` `audio/wav`, `.ogg` `audio/ogg`, `.mp3` `audio/mpeg`), when it is not one of the five above.
4. Else `application/octet-stream`.

A media type of the five images comes only from the bytes. Thus text saved in `iron-ring.png` is `application/octet-stream`, and the store refuses it for a field that accepts `image/*`.

- Alternative: a parser of our own for the five formats. Rejected: SVG needs an XML parser, and `image-size` has no dependencies and is the common library for this job. It goes into the catalog (`image-size` 2.0.2).
- Alternative: the media type of the extension for each file. Rejected: an image editor can save a JPEG in `iron-ring.png`, and the renderers need the real type.

### D4. The hidden store

- The bytes of a hash are in `.wishem/blobs/<hash>` of the model folder, for example `.wishem/blobs/sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228`. The file name is the hash, so a reader needs no index file.
- A write uses a temporary file in `.wishem/blobs/` and a rename, so that a reader never gets part of a file. A hash that has a file is not written again.
- The storage subsystem writes the bytes before it sends the input that names the hash (the **Proposed** item of #894, settled). The gate of D2 then refuses each other order.
- The storage subsystem never changes or removes a file of the hidden store. #902 removes old bytes.
- The storage subsystem does not watch `.wishem/`. The watch of the model folder ignores the name `.wishem`, and each name that starts with `.` in `assets/`.

### D5. Question 1 of #894: the name of an asset file

An asset has no label: the **Agreed** form is an ID and an ordered list of components, and #895 (D1) gave it no key for a name. Thus the readable name is a fact of the storage, as the name of a definition file is (`wishem/host-nodejs/model-folder`, "The name of a definition file has no meaning").

- **The source of the name.** `put(data, { name })` gives a name for a hash. #900 gives the name of the dropped file (`iron-ring.png` gives `iron-ring`), and #901 gives the name that the agent selects. The storage subsystem keeps the last name of each hash in memory. When a `bytes` value of an asset gets its first file, the name is the name of its hash. With no name, it is the label of the component type and the first eight hexadecimal digits of the UUID of the asset: `image-5f0e1d2c`.
- **The form.** The storage subsystem changes the name to lowercase, changes each run of characters that are not a letter or a digit to one hyphen, removes the hyphens at the two ends, and keeps at most 64 characters. An empty result uses the name with no `put` name. The extension follows the media type (the table of the spec).
- **Two assets with the same name.** When a path is in the map for a different value, or a file of that path exists, the storage subsystem adds `-2`, `-3`, and so on, before the extension: `iron-ring.png`, then `iron-ring-2.png`. An asset with two `bytes` values gets two files by the same rule.
- **The name does not change.** A new version keeps the name. A new version of a different media type keeps the name and changes the extension: the storage subsystem writes the new file, then removes the old file, and the map holds the new path.
- A `bytes` value of an entity has no asset file: the **Agreed** item names the bytes of each asset. Its bytes are only in the hidden store.

Reason: the name of an asset is readable when a person or the agent gives one, and it does not need a change of the **Agreed** form. No question for the owner.

- Alternative: a key `name` on the asset. Rejected: it changes the **Agreed** form of an asset, and then needs the owner.
- Alternative: a `string` field with the label `name` in a component. Rejected: the storage subsystem would then give a meaning to a label, which the model can change.
- Alternative: the ID of the asset in the file name (`iron-ring.a_5f0e1d2c.png`). Rejected: the map is not needed then, but the name is longer and a person who renames the file breaks it.

### D6. The map of the asset files

`.wishem/asset-files.json` ties each path to its value:

```json
{
  "files": [
    {
      "path": "assets/iron-ring.png",
      "asset": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f",
      "component": "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a",
      "field": "fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"
    }
  ]
}
```

- The map is in the hidden store folder, because the storage subsystem owns it and a person does not edit it.
- An entry of a value that is removed stays in the map. A rewind that restores the value gives it the same file name again. A name of a removed value is not given to a new value.
- The storage subsystem reads the map at the start and writes it with a temporary file and a rename. A map that is not valid JSON gives the warning `the map of the asset files is not valid JSON, so each asset file gets a new name` and an empty map.
- A person can rename an asset file only while no construct runs, with the same change in the map. The README of `host-nodejs` says this.

### D7. The write job: the map, the asset files, state.json, then the removals

The write job of `main` keeps its rules (the hold of the definitions, `synced`, one write for each burst of inputs). It adds `files`, the hash of each path that was last read from or written to an asset file. When the store has the definitions of the disk, the job:

1. gives a path to each `bytes` value of an asset that has no entry in the map (D5), and writes the map when it changed;
2. writes each asset file whose value differs from `files`, from the hidden store, with a temporary file in `assets/` and a rename (the storage subsystem makes `assets/` when it does not exist);
3. writes `state.json`, as on `main`;
4. removes each asset file of a value that the store does not hold, and each old file of a changed extension.

Thus a stop or a crash between two steps leaves a folder that starts: after step 2, `state.json` names the old hash and the file holds the new bytes, and the start takes the file as a save (D9). A rewind is an input, so a rewind writes the old bytes to the file: "Undo restores the file from there" (**Agreed**).

A value whose hash is not in the hidden store (only possible with a store with no byte index, such as a test) gets the line `wishem: the hidden store has no bytes for <hash>, so <path> is not written`, and the job continues.

### D8. The watch of the asset files

- The storage subsystem watches `assets/` by name, not recursive, as it watches `definitions` on `main`: the watch of the model folder attaches it again when `assets` appears.
- After the quiet time of `main` (50 milliseconds with no event), the read job reads each asset file of the names of the events, or each file of the map at the first scan (D9). For each file of the map:
  - The hash equals `files`: no input (a write of D7 that comes back, or a save with no change).
  - The file does not exist: the job writes it again from the hidden store (D7, step 2), and sends no input.
  - New bytes: the job writes them to the hidden store, sends `<index>/add` when the byte index has no entry, then sends `<store>/set-field` for the component and the field of the map entry. The source is the input subsystem of the storage subsystem (`files` or `product-files`). On `ok`, `files` holds the new hash.
  - The store refuses the `set-field`: the job prints each problem with the path of the file, and the line that the last correct model stays. It keeps the refused hash for the path, and does not send it again until the file has a different hash. The file is not changed.
- A file in `assets/` that the map does not name gives one warning for each name: `no asset has this file, so it is ignored`. A file whose name starts with `.` is ignored with no line (the temporary files of D7 and of an editor).
- The test option `onAssetScan(scan)` is called when each scan of the asset files ends, with the paths that it read and the inputs that it sent. It is the known event of the watch for the tests.
- Reason for `set-field` and not `replace-model`: the save changes one value, and the construct manager then sends one `set-field` to each product construct, so the live state stays. A refusal of `set-field` names the value of the asset.

### D9. The start

`startConstruct` (with each storage subsystem) does these steps for each model folder, before the hub starts:

1. Read the map. Read each file of `.wishem/blobs/`, calculate its hash, and find its entry (D3). A file whose hash differs from its name gives the warning `the bytes do not agree with the hash, so they are ignored` and no entry.
2. For each `bytes` value of the first model whose hash has no entry: when the asset file of the value holds bytes with that hash, write them to the hidden store and add the entry. Else the start rejects with a `ModelError` with the problem of D2, which names `state.json`.
3. Make the byte index with these entries (all the files of the hidden store, not only the hashes of the model, so that a client can name an earlier version), and the store with the option `byteIndex`.

The order of the hub is `bytes`, `store`, `product-bytes`, `product`, and then the other subsystems. The first scan of the watch compares each asset file with the first model, so a save made while no construct ran becomes a `set-field` after the start, as a change of `state.json` between the first read and the watch becomes a `replace-model` on `main`.

### D10. A read of state.json adds the entries of its hashes

A hand edit of `state.json` can name a hash that the hidden store has and the byte index does not have (an earlier version after a rewind, or a hash of a different model folder that a person copied with its file in `.wishem/blobs/`). Before the `replace-model`, the read job sends `<index>/add` for each such hash. A hash that the hidden store does not have gives the refusal of D2 and the lines of "The last correct model stays".

### D11. The bytes API

`ModelFolderStorage.bytes` and `Construct.bytes[storeId]` give `put` and `read`:

- `put(data, { mediaType?, name? })` writes the bytes to the hidden store (D4), finds the entry (D3), keeps the name (D5), and sends `<index>/add` when the byte index has no entry. It gives `{ ok: true, hash, entry }`, or `{ ok: false, problems }` when the hub refuses the input (for example `not-running`). Equal bytes give the same hash and at most one `add`.
- `read(hash)` gives the bytes of the file `.wishem/blobs/<hash>`, or `undefined` when the hash is not a content hash or the file does not exist.

#897 serves `read` over HTTP. #900 and #901 call `put` and then send `add-asset` or `set-field`. The name of `put` is not in the record (it is a fact of the storage, D5).

### D12. A storage subsystem with no byte index keeps the behavior of main

`attachModelFolderStorage` takes the option `byteIndex` (the ID of the byte index of its store) and `first` (the first entries). With no option, the storage subsystem writes no asset file, no map, and no file of the hidden store, does not watch `assets/`, and has no `bytes`. Each test of `main` that attaches a storage subsystem keeps its result. `startConstruct` always gives the option.

### D13. The byte index in each product construct

The scripts of #843 run in a product construct, and a view on the stage reads `play`, so `play` needs the byte index (**Agreed**: "A script, a view, and the agent can read the size of an image without the bytes").

- `ProductConstructStart`, `ProductConstructOptions`, and `ProductHubOptions` get `bytes?: ByteIndexPart`. With it, the hub of the product construct has `time`, `bytes`, and `store`, and the store has `byteIndex: 'bytes'`. With no `bytes`, the hub of `main` is made.
- The construct manager gives `bytes` at the start when the workbench construct has the part `product-bytes`. Before it sends the inputs of a change of the product, and after the `hub/rewind` of a step back, it sends `bytes/add` for each entry of `product-bytes` that the part `bytes` of the product construct does not have (read through its reader port). It also sends them after an input that changes only `product-bytes`. The source is `construct-manager`.
- A rewind of the workbench can remove an entry from `product-bytes`. The product construct keeps it. Reason: a product construct has its own record, and an extra entry names bytes that exist.
- The step back replays `bytes/add` in the second batch of `main`, before the replayed store inputs, so no tick comes between them.

### D14. The test guide of #895 uses real bytes

`command/src/cli.assets.guide.test.ts` of #895 uses hashes with no bytes (the hash of empty bytes and of `abc`). With D9 and D2, `wishem start` refuses those hashes. The test writes two PNG files to `.wishem/blobs/` of its product folder before the start, and uses their hashes in place of `H1` and `H2`. The steps and the lines of the test stay the same, with the new hashes.

### D15. The Proposed items of #894 that this change settles

- "The bytes go to the hidden store before the input that refers to them. An input that refers to a hash that the store does not have is refused." Settled by D2 and D4: the hidden store gets the bytes first, and the store refuses a hash that the byte index of its hidden store does not have.
- The JSON form of an entry of the byte index. Settled by D1, with `width` and `height` only for bytes with a known picture size.
- Open question 1 (the name of an asset file). Settled by D5.

The **Proposed** items of the sample product and the assets section stay with #898 and #900.

## Interfaces

All in `@thrashplay/wishem-core` (`core`) unless named.

```ts
// core/src/byte-index.ts (new)
export interface ByteEntry {
  /** `<type>/<subtype>` in lowercase with no parameters. */
  readonly mediaType: string
  /** The number of bytes. */
  readonly size: number
  /** Only for bytes with a known picture size, with `height`. */
  readonly width?: number
  readonly height?: number
}

/** The part of a byte index: one entry for each content hash. */
export type ByteIndexPart = Readonly<Record<string, ByteEntry>>

export interface AddBytesPayload extends ByteEntry {
  hash: string
}

export interface ByteIndexOptions {
  /** For example `bytes` or `product-bytes`. */
  id: string
  /** Default: no entries. */
  entries?: ByteIndexPart
}

/** Throws a `ModelError` when a first entry is not correct. */
export const createByteIndex: (options: ByteIndexOptions) => ModelSubsystem<ByteIndexPart>

export interface ByteIndexInputs {
  add(payload: AddBytesPayload): Input
}
export const byteIndexInputs: (id: string) => ByteIndexInputs

/** `Image/PNG; x=1` gives `image/png`. Gives `undefined` when the text is not `<type>/<subtype>`. */
export const normalizeMediaType: (text: string) => string | undefined

/**
 * The problems of each `bytes` value of the entities and the assets of a correct model whose hash has no entry in
 * `index`, or whose media type the `accept` list of its field does not accept. Each problem has the path of the value.
 */
export const bytesProblems: (model: Model, index: ByteIndexPart, indexId: string) => Problem[]

// core/src/store.ts
export interface StoreOptions {
  id?: string
  model?: unknown
  /** The ID of a byte index that is earlier in the order of the hub. With it, the store checks each hash. */
  byteIndex?: string
}
```

```ts
// @thrashplay/wishem-host-nodejs (host-nodejs)

// src/describe-bytes.ts (new)
export const contentHash: (data: Uint8Array) => string
export const describeBytes: (data: Uint8Array, hint?: { mediaType?: string; extension?: string }) => ByteEntry

// src/byte-store.ts (new): the hidden store of one model folder
export interface PutBytesOptions {
  /** The media type that the writer knows. A media type of the bytes of an image wins. */
  mediaType?: string
  /** The name of the asset file of a value that gets this hash first, for example `iron-ring`. */
  name?: string
}
export type PutBytesResult = { ok: true; hash: string; entry: ByteEntry } | { ok: false; problems: InputProblem[] }

export interface StoredBytes {
  put(data: Uint8Array, options?: PutBytesOptions): Promise<PutBytesResult>
  /** The bytes of a hash, or `undefined` when the hidden store does not have them. */
  read(hash: string): Promise<Uint8Array | undefined>
}

/** Reads `.wishem/blobs/` of a model folder: one entry for each file whose bytes agree with its hash. */
export const readByteEntries: (folder: string) => Promise<{ entries: ByteIndexPart; warnings: Problem[] }>

// src/asset-files.ts (new)
export interface AssetFileEntry {
  path: string
  asset: string
  component: string
  field: string
}
export const assetFileName: (options: {
  name?: string
  componentTypeLabel: string
  assetId: string
  mediaType: string
  taken: ReadonlySet<string>
}) => string

// src/model-folder-storage.ts
export interface ModelFolderStorageOptions {
  // … the options of main …
  /** The ID of the byte index of the store. With it, the storage subsystem keeps the bytes (D12). */
  byteIndex?: string
  /** For tests: called when each scan of the asset files ends. */
  onAssetScan?: (scan: AssetScan) => void
}
export interface AssetScan {
  /** The paths that the scan read, for example `assets/iron-ring.png`. */
  read: string[]
  /** The inputs that the scan sent, with their results. */
  submitted: { input: Input; result: SubmitResult }[]
}
export interface ModelFolderStorage {
  watch(): void
  close(): Promise<void>
  /** Present when the options give `byteIndex`. */
  readonly bytes?: StoredBytes
}

// src/start-construct.ts
export const PRODUCT_BYTES_ID = 'product-bytes'
export const BYTES_ID = 'bytes'
export interface Construct {
  // … the members of main …
  /** One entry for each store: `store`, and `product` when a product is mounted. */
  readonly bytes: Readonly<Record<string, StoredBytes>>
}
```

```ts
// @thrashplay/wishem-construct-manager (construct-manager)
export interface ProductConstructStart {
  id: string
  model: Model
  running: boolean
  /** The entries of `product-bytes`. With it, the product construct has the byte index `bytes`. */
  bytes?: ByteIndexPart
}
// ProductConstructOptions and ProductHubOptions get the same optional `bytes`.
```

The IPC message `start` of `product-construct-process.ts` carries `bytes` when the launcher gets it.

## Data Model

The entities that this change adds: `AssetFile` (the readable file in `assets/` of the model folder), and the hidden byte store with `Bytes` and `AssetFileEntry`. `FieldValue` and `Component` are neighbors for context. The byte index is not a store of persisted data: it is a part of the joined state, made at each start from the hidden store.

```mermaid
erDiagram
  Component ||--o{ FieldValue : "has"
  FieldValue }o--o| Bytes : "names by hash (bytes field)"
  FieldValue ||--o| AssetFile : "has the current bytes in (bytes field of an asset)"
  AssetFileEntry ||--|| AssetFile : "names by path"
  AssetFileEntry }o--|| FieldValue : "ties the file to"
  Component {
    string id PK
    string Asset_id FK
  }
  FieldValue {
    string Component_id FK
    string FieldDefinition_id FK
  }
  AssetFile {
    string path PK "assets/iron-ring.png"
  }
  Bytes {
    string hash PK "file .wishem/blobs/hash"
  }
  AssetFileEntry {
    string path PK
    string Asset_id
    string Component_id
    string FieldDefinition_id
  }
```

`AssetFile` is in the model folder (the entity diagram of the model folder). `Bytes` and `AssetFileEntry` are in the hidden byte store (its new entity diagram). An `AssetFileEntry` of a removed value stays, with no `FieldValue` (D6); the diagram shows the mark "exactly one" for a value that the store holds.

The types in code:

```mermaid
classDiagram
  class ByteEntry {
    mediaType: string
    size: number
    width?: number
    height?: number
  }
  class ByteIndexPart {
    [hash]: ByteEntry
  }
  class StoredBytes {
    put(data, options) PutBytesResult
    read(hash) Uint8Array
  }
  class ModelFolderStorage {
    watch()
    close()
    bytes?: StoredBytes
  }
  class Construct {
    hub: Hub
    bytes: Record~string, StoredBytes~
  }
  ByteIndexPart "1" o-- "0..*" ByteEntry
  ModelFolderStorage "1" *-- "0..1" StoredBytes
  Construct "1" o-- "1..2" StoredBytes
```

The life of the asset file of one `bytes` value of an asset:

```mermaid
stateDiagram-v2
  [*] --> Named: an input adds the value, the map gets a path (D5)
  Named --> Current: the write job writes the file
  Current --> Current: an input or a rewind changes the hash, the job writes the file
  Current --> Current: a save, the watch sends set-field
  Current --> Refused: a save that the store refuses
  Refused --> Current: a save that the store accepts, or an input that changes the hash
  Current --> Missing: a person removes the file
  Missing --> Current: the watch writes the file again
  Current --> Removed: an input removes the value, the job removes the file
  Removed --> Current: a rewind restores the value, the same path
```

## The path of a save of an asset file

```mermaid
sequenceDiagram
  participant P as Person (image editor)
  participant W as Storage product-files
  participant B as Hidden store (.wishem/blobs)
  participant H as Workbench hub
  participant X as Byte index product-bytes
  participant S as Store product
  participant O as Storage product-files-writer
  participant M as Construct manager
  participant C as Product construct play
  P->>W: saves assets/iron-ring.png (watch event)
  W->>W: quiet time 50 ms, read the file, hash H2
  W->>B: write .wishem/blobs/H2 (temporary file, rename)
  W->>H: product-bytes/add (H2, image/png, 70, 3, 1)
  H->>X: apply
  X-->>H: new part
  W->>H: product/set-field (component, field, H2)
  H->>S: apply (context holds product-bytes with H2)
  alt the media type is not accepted
    S-->>H: refused, the problem names the asset, the media type, and accept
    H-->>W: rejected, invalid
    W->>W: print the problem with the path of the file, keep the file
  else correct
    S-->>H: new part
    H-->>W: accepted
    H->>O: applied
    O->>O: files[assets/iron-ring.png] equals H2: no write of the file
    O->>O: write state.json
    H->>M: applied (product and product-bytes changed)
    M->>C: bytes/add (H2)
    M->>C: store/set-field (H2)
  end
```

The path of an undo: `hub/rewind` to the sequence number before the `set-field`. The store gives `H1` again, and the byte index keeps `H2` (the `add` is before the target). The writer finds that `H1` differs from `files[assets/iron-ring.png]`, reads `.wishem/blobs/H1`, writes the file with a temporary file and a rename, and then writes `state.json`. The watch reads the file, finds `H1` in `files`, and sends no input. The construct manager sends `store/set-field` with `H1` to `play`.

The path of `put` (for #900 and #901):

```mermaid
sequenceDiagram
  participant A as Caller (import of #900, tool of #901)
  participant B as StoredBytes of product
  participant H as Workbench hub
  participant O as Storage product-files-writer
  A->>B: put(bytes, { name: "iron-ring" })
  B->>B: hash, describeBytes, write .wishem/blobs/hash
  B->>H: product-bytes/add (only when new)
  H-->>B: accepted
  B-->>A: { ok: true, hash, entry }
  A->>H: product/add-asset (an Image component with the hash)
  H-->>A: accepted
  H->>O: applied
  O->>O: the map gets assets/iron-ring.png, write the map, the file, then state.json
```

## The container diagram

The change adds one store of persisted data and two relationships. New: the hidden byte stores ("Files by content hash", `.wishem/` of each model folder: the bytes and the map of the asset files), the relationship "Reads and writes [file system]" from the workbench process, and the same from the Wishem command process. Changed: the model folder and the product model folder hold the asset files (`assets/`), so the label of each relationship from the designer is "Edits files [text editor, image editor]", and their type is "JSON files and asset files". No element moves and no element goes. The diagram below is the whole container level after this change, on `main`.

```mermaid
flowchart TB
  designer["Designer<br/>[Person]"]
  enduser["End user<br/>[Person]"]
  subgraph wishem["Wishem"]
    page["Page<br/>[Container: React, web browser]"]
    wbp["Workbench process<br/>[Container: Node.js]"]
    pcp["Product construct process<br/>[Container: Node.js]"]
    cmd["Wishem command process<br/>[Container: Node.js]"]
    model[("Model folder<br/>[Container: JSON files and asset files]")]
    product[("Product model folder<br/>[Container: JSON files and asset files]")]
    blobs[("Hidden byte stores<br/>[Container: files by content hash]")]
    rpage["React page<br/>[Container: React, web browser]"]
    rserver["React page server<br/>[Container: Node.js]"]
    sample["Sample construct process<br/>[Container: Node.js]"]
    pixip["PixiJS process<br/>[Container: Node.js]"]
    pixipage["PixiJS page<br/>[Container: PixiJS, web browser]"]
    gapp["Godot application<br/>[Container: GDScript, Docker]"]
    grunner["Godot runner<br/>[Container: Node.js]"]
    gexport["Godot export container<br/>[Container: Godot, Docker]"]
    build[("Product build<br/>[Container: files]")]
    ppage["Product page<br/>[Container: React, web browser]"]
    pproc["Product process<br/>[Container: Node.js]"]
    bgodot["Godot app of a build<br/>[Container: GDScript, Godot]"]
    writer["Archive writer<br/>[Container: Node.js]"]
    archive[("Workbench archive<br/>[Container: files]")]
  end
  designer -->|Looks at - web browser| page
  designer -->|Starts and stops - terminal| wbp
  designer -->|Edits files - text editor, image editor| model
  designer -->|Edits files - text editor, image editor| product
  designer -->|Starts and stops - terminal| cmd
  designer -->|Looks at - web browser| rpage
  designer -->|Starts and stops - terminal| rserver
  designer -->|Starts and stops - terminal| sample
  designer -->|Starts and stops - terminal| pixip
  designer -->|Looks at and presses keys - web browser| pixipage
  designer -->|Starts and looks at the screenshots - terminal| grunner
  designer -->|Installs - npm| archive
  page -->|Gets page code - HTTP| wbp
  page -->|Connects to the hub and to each product construct - WebSocket| wbp
  wbp -->|Starts, stops, and reaches the hub - child process, link over IPC| pcp
  wbp -->|Passes the product links - WebSocket| pcp
  wbp -->|Reads, watches, and writes - file system| model
  wbp -->|Reads, watches, and writes - file system| product
  wbp -->|Reads and writes - file system| blobs
  cmd -->|Starts, stops, and reaches the hub - child process, link over IPC| pcp
  cmd -->|Reads, watches, and writes - file system| model
  cmd -->|Reads, watches, and writes - file system| product
  cmd -->|Reads and writes - file system| blobs
  cmd -->|Writes - file system| build
  cmd -->|Exports the Godot pack - Docker| gexport
  rpage -->|Gets page code - HTTP| rserver
  rpage -->|Connects to the hub - WebSocket link| rserver
  rserver -->|Passes the link - WebSocket| sample
  sample -->|Reads - file system| product
  pixip -->|Passes the link - WebSocket| sample
  pixipage -->|Gets page code - HTTP| pixip
  pixipage -->|Connects to the hub - WebSocket link| pixip
  grunner -->|Starts and copies the screenshots - Docker| gapp
  gapp -->|Connects to the hub - WebSocket link| grunner
  grunner -->|Carries the link - TCP| sample
  pproc -->|Reads - file system| build
  ppage -->|Gets page code - HTTP| pproc
  ppage -->|Connects to the hub - WebSocket link| pproc
  pproc -->|Starts - child process| bgodot
  bgodot -->|Connects to the hub - WebSocket link| pproc
  writer -->|Writes - file system| archive
  enduser -->|Runs - terminal| pproc
  enduser -->|Looks at - web browser| ppage
  enduser -->|Looks at| bgodot
```

The component diagram of the workbench process gets the hidden byte stores outside the boundary, with the relationship "Reads and writes [file system]" from the storage subsystems. The row of the workbench construct names the byte indexes `bytes` and `product-bytes`. The row of the storage subsystems says that they keep the asset files and the hidden byte stores, and give `put` and `read`.

## Examples

The product folder of the test guide, after the start (the component types `Image` and `Picture` and the use of the example of #895):

```text
product/
  definitions/          (color.json, counter.json, image.json, picture.json)
  state.json            (the asset a_5f0e1d2c-… with the hash sha256-e10544b4…dd228)
  assets/
    image-5f0e1d2c.png  (75 bytes, a PNG of 2 by 2 pixels)
  .wishem/
    asset-files.json
    blobs/
      sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228
```

The two PNG files of the tests and of the guide (the bytes in base64, made with `zlib.deflateSync` at level 9; the hashes were calculated on 2026-11-29):

| Name    | Picture           | Size | Hash                                                                      | Base64                                                                                                 |
| ------- | ----------------- | ---- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `RING`  | 2 by 2, `#c8a028` | 75   | `sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228` | `iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC` |
| `RING2` | 3 by 1, `#2850c8` | 70   | `sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0` | `iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg==`     |

The entry of `RING` in the part `product-bytes`:

```json
{
  "sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228": {
    "mediaType": "image/png",
    "size": 75,
    "width": 2,
    "height": 2
  }
}
```

A terminal session after this change (the folder names are examples):

```text
$ node nodejs/wishem/command/dist/cli.js start /tmp/896/model --product /tmp/896/product
wishem: model /tmp/896/model
wishem: product /tmp/896/product
wishem: 1 component type, 1 entity
wishem: product: 4 component types, 1 entity, 1 asset
wishem: link at ws://127.0.0.1:4747/link
wishem: warning in /tmp/896/product/assets/notes.png: no asset has this file, so it is ignored
wishem: problem in /tmp/896/product/assets/image-5f0e1d2c.png: Asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the value "sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" for the field "bytes" of "Image", which is bytes of the media type "application/octet-stream", and the field accepts only "image/*"
wishem: product: the last correct model stays
```

An error case at the start: the hidden store and the asset file do not hold the bytes of the hash.

```text
$ node nodejs/wishem/command/dist/cli.js start /tmp/896/model --product /tmp/896/product
wishem: problem in /tmp/896/product/state.json: Asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the value "sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228" for the field "bytes" of "Image", and the byte index "product-bytes" has no bytes with that hash
$ echo $?
1
```

An input through the link, and its refusal:

```jsonc
// sent
{ "t": "submit", "request": 1, "subsystem": "raw-1234",
  "input": { "type": "product/set-field", "payload": { "component": "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a",
    "field": "fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
    "value": "sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" } } }
// received
{ "t": "result", "request": 1, "result": { "ok": false, "reason": "invalid", "problems": [
  { "message": "Asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the value \"sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\" for the field \"bytes\" of \"Image\", and the byte index \"product-bytes\" has no bytes with that hash",
    "path": ["assets", 0, "components", 0, "fields", "fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"] } ] } }
```

The exact texts of the problems and the lines. Each text is in a code block, so that Prettier does not change it. `<Owner>` is `Entity <ID>` or `Asset <ID>`, as in the problems of `main`.

- The store (D2):

  ```text
  <Owner> has the value "<hash>" for the field "<label>" of "<type label>", and the byte index "<index>" has no bytes with that hash
  <Owner> has the value "<hash>" for the field "<label>" of "<type label>", which is bytes of the media type "<media type>", and the field accepts only "<accept 1>", "<accept 2>"
  The byte index "<index>" of the store "<store>" is not a part of the joined state
  ```

- The byte index (D1), with the path in the payload:

  ```text
  The hash <value> is not "sha256-" and 64 hexadecimal digits in lowercase
  The media type <value> is not "<type>/<subtype>" in lowercase with no parameters
  The size <value> is not an integer of 0 or more
  The width <value> is not a positive integer
  The height <value> is not a positive integer
  The entry has a width and no height
  The entry has a height and no width
  The byte index "<index>" has the bytes "<hash>" with a different entry
  The byte index "<index>" does not apply the input type "<type>"
  ```

  `<value>` is the value in the form of `describeValue` of `validate-model.ts`: a string in quotation marks, a number as it is, and each other value as JSON.

- The storage subsystem (the relative path for the store `store`, the absolute path for the store `product`, and the prefix `wishem: product: ` for a line with no file, as on `main`):

  ```text
  wishem: problem in assets/iron-ring.png: <problem of the store>
  wishem: warning in assets/notes.png: no asset has this file, so it is ignored
  wishem: warning in .wishem/blobs/<hash>: the bytes do not agree with the hash, so they are ignored
  wishem: warning in .wishem/asset-files.json: the map of the asset files is not valid JSON, so each asset file gets a new name
  wishem: cannot write assets/iron-ring.png: <reason>
  wishem: cannot read assets/iron-ring.png: <reason>
  wishem: the hidden store has no bytes for <hash>, so assets/iron-ring.png is not written
  ```

## UI

This change adds no screen, no component, no token, and no state. The workbench page gets the part `product-bytes` in the joined state and does not show it. #900 designs the assets section with the owner.

## Failure Modes

| Failure                                                                                         | Behavior                                                                                                                                                         | Recovery                                                         |
| ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| An image editor writes an asset file in more than one step                                      | The quiet time of 50 ms reads the file after the last event. A read of part of the file gives a hash that the next read replaces                                 | The next read sends the final hash                               |
| A save of text or a format that the field does not accept                                       | The store refuses the `set-field`; the problem names the file; the file and the store keep their values                                                          | Save a correct file, or undo the edit in the editor              |
| A person removes an asset file                                                                  | The watch writes it again from the hidden store; no input                                                                                                        | None needed                                                      |
| A person removes `.wishem/`                                                                     | The running construct keeps its parts; the next write of a new hash writes the bytes again. A start fails for each hash whose asset file does not hold its bytes | Restore `.wishem/` from version control, or save the asset files |
| A write of a file of the hidden store fails (disk full)                                         | `put` rejects with the error, or the watch prints `cannot write`; no input is sent, so no value names the hash                                                   | Free space, save again                                           |
| A write of an asset file fails                                                                  | The line `cannot write`; `files` keeps the old hash, so the next write tries again                                                                               | The next change of the store                                     |
| A crash between the write of an asset file and `state.json`                                     | The file holds the new bytes; at the next start the first scan sends `set-field` with the hash of the file (D9)                                                  | None needed                                                      |
| Two saves in a short time                                                                       | One read after the quiet time, with the last bytes                                                                                                               | None needed                                                      |
| The product construct refuses `bytes/add` or a store input                                      | The manager reports the message for that construct and sends the next change, as on `main`                                                                       | A new start of the construct                                     |
| A client of the link names a hash of the hidden store that a rewind removed from the byte index | The store refuses it with the problem of D2                                                                                                                      | Save the file again, or `put` the bytes again                    |

Idempotency: `put` of equal bytes writes the file one time and sends at most one `add`. `add` of an equal entry gives the same part. A write of an asset file whose hash equals `files` is skipped. A save with the same bytes sends no input.

## Package Impact

Each package is private. The version of each is `0.0.0`. A break before `1.0.0` is a `minor` bump.

| Package                                | Bump  | Why                                                                                                                          |
| -------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | minor | The byte index, `normalizeMediaType`, `bytesProblems`, and the option `byteIndex` of `createStore`                           |
| `@thrashplay/wishem-host-nodejs`       | minor | The hidden store, the asset files, the watch of the asset files, the byte indexes of `startConstruct`, and `Construct.bytes` |
| `@thrashplay/wishem-construct-manager` | minor | Each product construct holds the part `bytes`, and the manager sends the entries of the byte index of the product            |
| `@thrashplay/wishem-command`           | patch | `wishem start` keeps the bytes and the asset files of a model folder, and refuses a start with a hash that has no bytes      |
| `@thrashplay/wishem-workbench-app`     | patch | The workbench keeps the bytes and the asset files of the product folder                                                      |
| `@thrashplay/wishem-workbench-archive` | patch | The archive holds the dependency `image-size`                                                                                |

The packages `hub`, `update`, `clock`, `product-build`, `three-renderers`, `pixi-page`, the renderers, `sample-product`, `workbench`, and `docs-check` do not change, or change only tests, and get no bump.

The changesets, one for each distinct change:

1. `core` minor: the byte index, a model subsystem with one entry for each content hash, and its input `add`.
2. `core` minor: `normalizeMediaType` gives the media type of a text in lowercase with no parameters.
3. `core` minor: `bytesProblems` gives the problems of each `bytes` value whose hash has no entry, or whose media type its field does not accept.
4. `core` minor: the option `byteIndex` of `createStore`: the store refuses a hash that the byte index does not have.
5. `host-nodejs` minor: the storage subsystem keeps the bytes of each hash in the hidden store `.wishem/blobs/`.
6. `host-nodejs` minor: the storage subsystem keeps the current bytes of each asset as a readable file in `assets/`, and writes it again after a rewind.
7. `host-nodejs` minor: the storage subsystem watches the asset files, and sends a new hash when a person saves one.
8. `host-nodejs` minor: `startConstruct` gives each store a byte index, and refuses a start with a hash that has no bytes.
9. `host-nodejs` minor: `Construct.bytes` gives `put` and `read` of the bytes of each store.
10. `construct-manager` minor: each product construct holds the byte index of the product.
11. `command`, `workbench-app` patch: `wishem start` and the workbench keep the bytes and the asset files of a model folder.
12. `workbench-archive` patch: the workbench archive holds the dependency `image-size`.

The plan of this change has its own empty changeset.

## Changes of the same files

Four planned changes are not on `main`. Each one changes files or requirements of this change. The change that merges second merges `main` first and reconciles its plan with "What to reconcile".

| Change | Shared files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Shared requirements                                                                                                                                                                                                                                                                                                                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #843   | `construct-manager/src/product-construct.ts` (#843 changes `createProductHub` to `[time, ...createUpdate()]` and adds `scripts`), `product-construct-process.ts`, `launchers.ts` (`ProductConstructStart`), `construct-manager.test.ts`, `construct-manager.child.test.ts`, `product-construct.test.ts`, `construct-manager/README.md`; `core/src/index.ts`, `core/README.md`; `command/src/cli.test.ts`; `docs/architecture/render.mjs` and `README.md` (the container diagram and its table, the component diagram of the workbench process); `docs/glossary.md`, `docs/concepts.md`; `nodejs/wishem/CLAUDE.md` | `wishem/workbench/construct-manager` "A product construct holds the product and no storage" (#843 modifies it to `time`, `update`, and `store`); `wishem/architecture/diagrams` "The container diagram of the runtime units" and "The component diagram of the workbench process" (both changes modify them)                                                                                             |
| #844   | `construct-manager/src/product-construct.ts`, `product-construct-process.ts`, `launchers.ts` (`productScripts`, `onScriptsScan`), `construct-manager.child.test.ts`, `construct-manager/README.md`; `command/README.md`; `docs/architecture/render.mjs` and `README.md` (the container diagram: the product scripts folder)                                                                                                                                                                                                                                                                                       | `wishem/architecture/diagrams` "The container diagram of the runtime units" (both modify it); `wishem/workbench/construct-manager` (other requirements). The watch of #844 is a separate watch of the scripts folder, in the product construct process; it shares no file with the watch of `model-folder-storage.ts`                                                                                    |
| #845   | `host-nodejs/src/start-construct.ts` (`wrapStore`, `onStart`: the order of the hub and of the start), `model-folder-storage.ts` (`onIdle`), `start-construct.test.ts`, `model-folder-storage.test.ts`, `host-nodejs/README.md`; `docs/architecture/render.mjs` and `README.md`                                                                                                                                                                                                                                                                                                                                    | `wishem/host-nodejs/server` "startConstruct can wrap the store" (its scenario "No option" says that the store `store` is the first model subsystem, and this change puts `bytes` first); `wishem/host-nodejs/model-folder` (#845 adds "The storage subsystem can tell a test that it is idle"); `wishem/architecture/diagrams` (the two diagrams)                                                        |
| #874   | `host-nodejs/src/model-folder-storage.ts` (#874 writes the definition files in the order of its D8, with the folders of the steps known to the write job), `model-folder-storage.test.ts`, `model-folder-storage.controlled.test.ts`, `start-construct.test.ts`, `host-nodejs/README.md`; `core/src/store.ts`, `store.test.ts`, `store.hub.test.ts`, `core/src/index.ts`, `core/README.md`; `docs/architecture/render.mjs` and `README.md` (the text of the storage subsystems in the two diagrams); `nodejs/wishem/CLAUDE.md`                                                                                    | `wishem/host-nodejs/model-folder` (#874 modifies "A change of the entities is written to state.json", "A write of the model folder does not come back as a change", and removes "The storage subsystem writes no definition file"); `wishem/core/store` (#874 adds inputs, and each one is checked by D2 with no change); `wishem/architecture/diagrams` (#874 adds "The diagrams show the tool server") |

## What to reconcile

The lead agent does each reconcile before the apply or before the merge. No task of this change does it.

### #843 (scripts in the product construct)

When #843 merges first, this change needs these edits:

- Task 7: the hub of a product construct is `[time, bytes, ...createUpdate({ store })]`: the byte index directly after `time`, so that each part of the update pair reads it. The delta `wishem/workbench/construct-manager` copies the text of #843 for "A product construct holds the product and no storage" (`time`, `update`, and `store`), with each scenario of #843, and adds "MAY have the byte index `bytes` directly after `time`".
- Task 7: `bytes` goes through the launchers of #843 (`childProcessLauncher({ productScripts })`, `inProcessLauncher({ scripts })`) and the IPC message `start` of its `product-construct-process.ts`.
- `scripts/src/lookups.ts` of #843 gives no byte index. No edit: #898 or #901 adds one when a script needs the size of an image.
- Task 4: the container diagram of #843 is the base; add the hidden byte stores to it.

When this change merges first, #843 needs these edits:

- Its modified requirement "A product construct holds the product and no storage" keeps the sentence of the byte index and the scenarios "A product with an asset" and "A workbench construct with no byte index" of this change.
- `createProductHub` of #843 keeps `bytes` directly after `time`.

### #844 (the reload of a script)

When #844 merges first, this change needs these edits:

- Task 7: the start message and the options of `startProductConstruct` hold `productScripts` and `bytes` together; the tests of Task 7 use the launchers of #844.
- Task 4: the container diagram has the product scripts folder of #844; add the hidden byte stores to it.

When this change merges first, #844 needs these edits:

- Its container diagram keeps the hidden byte stores and their two relationships.
- A reload of a script keeps the part `bytes` (no edit of code; a test that the part `bytes` is the same object after a reload).

### #845 (scripts in the workbench)

When #845 merges first, this change needs these edits:

- Task 6: the order of the hub is `bytes`, then the subsystems of `wrapStore(store)`, then `product-bytes` and `product`. The store that `wrapStore` gets has `byteIndex: 'bytes'`. The scenario "No option" of `wishem/host-nodejs/server` becomes "the byte index `bytes` and then the store `store`"; add it to the delta of this change as a MODIFIED requirement with the text of #845.
- Task 6: with `onStart`, the first byte index is read before `onStart` (D9, step 1), so `onStart` can send a `put`.
- Tasks 4 and 5: the storage subsystem calls `onIdle` also after the write of the asset files and after each scan of the asset files. `onAssetScan` stays, because it gives the inputs of the scan.

When this change merges first, #845 needs these edits:

- `wrapStore` and its scenario "No option" keep `bytes` first.
- `onIdle` covers the jobs of the asset files.

### #874 (the tool server of the agent)

When #874 merges first, this change needs these edits:

- Task 4: the write job of #874 (D8 of #874: the definitions that are added, then `state.json`, then the definitions that remove a field) gets the steps of D7 of this change: the map and the asset files before `state.json`, and the removal of the asset files after it, with the removals of #874. The write job of #874 knows the folders of its own steps; the paths of the asset files are part of each step, so a read of an intermediate step sends no input.
- Task 4: the hold of the definitions is true only when a write of a definition file fails (#874). The scenario "Definitions that differ" of "A change of a value writes its asset file" then uses a read-only `definitions` folder, as the scenario "A change of a definition and an asset" of #895 does.
- `agent/src/tools/`: `query` shows the byte index entries in #901, not in this change.

When this change merges first, #874 needs these edits:

- The write order of D8 of #874 keeps the steps of D7 of this change.
- The new inputs of #874 (`add-component-type`, `add-field`, `add-component`, …) pass the check of D2 with no change: `add-component` with a `bytes` value needs an entry.

## Issues of the same files

No open issue of the type `Bug` with the label `app:wishem` touches the same files or behavior (checked on 2026-11-29: #904 is in the page driver of the milestone A4, and #905 is in a test of `workbench-archive`). These open issues touch the same files or behavior:

| Issue | What this change does                                                                                                                                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| #902  | Not done. The hidden store never removes bytes (D4). #902 can remove each file that no state of the record and no map entry reaches.                                                                                           |
| #568  | Not done. Its item "A hand edit of `state.json` during an input" (last write wins) also applies to an asset file: a rewind writes the file over a save that the watch did not read yet. The quiet time keeps the window short. |
| #577  | Not done. #874 plans it. "What to reconcile" gives the write order.                                                                                                                                                            |
| #886  | Not done. Its items are in `validate-model.ts` and `store.ts`; an implementer does not fix them.                                                                                                                               |
| #711  | Not done. The provenance of a save of an asset file (the source `product-files`) follows the provenance of a hand edit of `state.json`.                                                                                        |
| #492  | Not done. The recipe of a generated sprite stays in the workbench (**Agreed**); `put` gives no place for it.                                                                                                                   |

## The test guide

The expected results are the results **after this change**. No step has a result on `main`: on `main`, no part of Wishem writes `assets/` or `.wishem/`, and the gate does not exist. Each step uses real processes and real files. Run each command from the root of the repository. Terminal 1 runs the command. Terminal 2 runs the other commands. `RING` and `RING2` are the base64 texts of "Examples".

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
G=$(mktemp -d)
cp -r nodejs/wishem/workbench/model "$G/model"
cp -r nodejs/wishem/sample-product/model "$G/product"
RAW=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
REWIND=nodejs/wishem/docs/milestones/a2-time/rewind-client.mjs
H1=sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228
H2=sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0
```

1. Write the component types `Image` and `Picture`, the asset, and the use of the example of #895 into `$G/product` with a `node -e` command, with the hash `$H1` in the `Image` component of the asset. Write the bytes of `RING` to `$G/product/.wishem/blobs/$H1` (`node -e "require('fs').mkdirSync(process.argv[1]+'/.wishem/blobs',{recursive:true});require('fs').writeFileSync(process.argv[1]+'/.wishem/blobs/'+process.argv[2],Buffer.from(process.argv[3],'base64'))" "$G/product" $H1 <RING>`).
2. Terminal 1: `node nodejs/wishem/command/dist/cli.js start "$G/model" --product "$G/product"`. Result: the five lines of the session of "Examples", with no problem line. Terminal 2: `ls "$G/product/assets"` prints `image-5f0e1d2c.png`, and `cmp "$G/product/assets/image-5f0e1d2c.png" "$G/product/.wishem/blobs/$H1"` prints nothing (exit code 0). `cat "$G/product/.wishem/asset-files.json"` holds the path `assets/image-5f0e1d2c.png` with the asset `a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f`, the component `c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a`, and the field `fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d`.
3. `node $RAW --once | grep -o '"product-bytes":{[^}]*}'`. Result: `"product-bytes":{"sha256-e10544b4…dd228":{"mediaType":"image/png","size":75,"width":2,"height":2}` (the full hash).
4. Save a new image as an image editor does, in one step: write `RING2` to `$G/product/assets/.tmp.png` and rename it to `image-5f0e1d2c.png` (`node -e` with `writeFileSync` and `renameSync`). Result: in less than 2 seconds, `node $RAW --once | grep -o "$H2\"[^}]*}"` prints the entry `{"mediaType":"image/png","size":70,"width":3,"height":1}`, and `grep -c $H2 "$G/product/state.json"` prints `1`. `ls "$G/product/.wishem/blobs"` prints the two hashes. Note the `seq` of the `welcome` (`node $RAW --once | grep -o '"seq":[0-9]*' | head -1`) as `S`: the last input is the `set-field` of the save.
5. Undo: `node $REWIND --seq <S-1>`. Result: `"ok":true`. `cmp "$G/product/assets/image-5f0e1d2c.png" "$G/product/.wishem/blobs/$H1"` prints nothing, and `grep -c $H1 "$G/product/state.json"` prints `1`: the file has the old content again, and the restored hash differs from the hash of step 4.
6. A save that the store refuses: write the text `abc` in one step to `image-5f0e1d2c.png`. Result: terminal 1 shows the problem line of "Examples" (`application/octet-stream` and `image/*`) and `wishem: product: the last correct model stays`. The file holds `abc`, and `state.json` holds `$H1`.
7. Write `RING` to the file again in one step. Result: no new line in terminal 1, the `seq` of the `welcome` does not change (the file has the hash of the store again). Remove the file: `rm "$G/product/assets/image-5f0e1d2c.png"`. Result: in less than 2 seconds, the file exists again and `cmp` with `.wishem/blobs/$H1` prints nothing.
8. A file that no asset has: copy `.wishem/blobs/$H1` to `$G/product/assets/notes.png`. Result: terminal 1 shows `wishem: warning in <G>/product/assets/notes.png: no asset has this file, so it is ignored` one time. Remove `notes.png`.
9. Start the product construct: `node $RAW --once --send '{"type":"constructs/start","payload":{"construct":"play","running":false}}' | grep '"result"'`. Terminal 1 prints `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`. Set `PLAY` to that address. `node $RAW --url $PLAY --once | grep -o '"bytes":{"sha256-[0-9a-f]*'` prints the part `bytes` of `play` with `$H1` and `$H2`. Set the count of `play` to `25` with `constructs/send` and `store/set-field` (the count component `c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`, the field `fld_ef085a2e-22ef-4409-bac4-9cd5648d0705`), as in step 7 of the guide of #895.
10. Save `RING2` to the asset file again in one step. Result: `node $RAW --url $PLAY --once | grep -o '"fld_ef085a2e-22ef-4409-bac4-9cd5648d0705":[0-9]*\|"fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d":"[^"]*"'` prints the count `25` and `$H2`: `play` got a `store/set-field`, and no `store/replace-model`.
11. Stop terminal 1 with Ctrl+C. Result: `wishem: construct play stopped`, exit code 0. While no construct runs, save `RING` to the asset file in one step. Start terminal 1 again with the command of step 2. Result: the five lines, and in less than 2 seconds `grep -c $H1 "$G/product/state.json"` prints `1`: the first scan sent the hash of the file.
12. Stop terminal 1. Remove `$G/product/.wishem/blobs` and `$G/product/assets/image-5f0e1d2c.png`. Start again with the command of step 2. Result: the error case of "Examples" with the hash `$H1`, and exit code 1.

The automated tests of the guide:

- `command/src/cli.bytes.guide.test.ts` (new, Task 8) does steps 1 to 8 with real processes: the command `dist/cli.js start` with `--port 0` on a `mkdtemp` folder, a link client of the hub library, the exact lines and texts of the guide. `command/src/cli.bytes-play.guide.test.ts` (new, Task 8) does steps 9 to 12. Each test writes each file that the watch reads with a temporary file and a rename. Each wait is for a known event: a line of the output of the command, an `applied` message of the link client whose part holds the new value, or the exit of the command. No wait is a fixed delay. Margin: each wait has its own limit of 10 seconds. The implementer measures the time of the start of `play` and of the reaction to a save on `main` plus this change (expected less than 3 seconds), and gives it in the report: each limit is at least 3 times that time. Each file has at most 9 waits, and its test timeout is 120 seconds, more than the sum of its waits (90 seconds) and less than the limit of 150 seconds of a command. `afterEach` closes each link client, sends `SIGKILL` to each command that did not end and waits for its exit, sends `SIGKILL` to each process ID of a line `runs in the process <pid>` of the output, and checks that no process of the command stays, as `command/src/cli.constructs.guide.test.ts` does.
- The undo of step 5 restores `H1` after `H2`; the step back of Task 7 restores a tick count and keeps `H2`; each restored value differs from the current value.
- `host-nodejs` tests the watch with the known event `onAssetScan` and the waits of `model-folder-storage.test.ts` (each one at least 3 times the expected time, and less than the test timeout). A negative check ("no input") waits for the `onAssetScan` of that save and checks its `submitted`, never for a fixed time.
- `workbench-archive/tests/project.guide.test.ts` gets one more step (Task 8): in the installed workbench, a project of `wishem new` with the asset of step 1, `wishem workbench`, a save of the asset file, and the new hash in the part `product`. This is the layout "the installed workbench" of "The byte storage works in each layout where a construct runs". The checkout is the layout of `cli.bytes.guide.test.ts`. A product build has no storage subsystem.
- No test of this change sends a signal or an event during a start: each test waits for the line of the link, or for the end of the start, before its first input or its first file change, and the stop is after the start. The save of step 11 is before the start of the command, not during it. Thus no hold point is necessary.

## Risks / Trade-offs

- [The start reads and hashes each file of the hidden store] → For a product with many large files, the start takes longer. #902 removes the bytes that nothing reaches. The read is one time for each start.
- [The byte index of the workbench construct can lose an entry in a rewind, while its bytes stay in the hidden store] → A save, a `put`, or a hand edit of `state.json` adds it again (D8, D10, D11). A client that types the hash gets the problem of D2.
- [An image editor that writes the file in more than one step] → The quiet time of 50 milliseconds. A read of part of a file gives at most one more `set-field`, and the next read gives the final hash.
- [The name of an asset file is in the hidden store, not in the model] → A replay of the record in a different folder gives the names of D5 again, with no `put` name. This is a fact of the storage, as the names of the definition files.
- [The new dependency `image-size`] → It has no dependencies, and the archive lists it (Task 8 checks the installed workbench).
- [`.wishem/blobs/` in version control] → A product folder in git holds each version of each image. This change does not write a `.gitignore`. #902 and the project setup of a later change decide it.

## Migration Plan

1. No model folder of the repository holds an asset, so each one starts with no change, and `startConstruct` writes no `assets/` and no `.wishem/` for it.
2. A model folder that a person made with #895 and a hash with no bytes does not start after this change. The problem names the hash. The fix: put the bytes in the asset file of the map or in `.wishem/blobs/<hash>`, or remove the asset.
3. Rollback: revert the merge commit. `main` then ignores `assets/` and `.wishem/`, and keeps the hashes in `state.json`.

## Blueprint changes

- `glossary.md`:
  - **Byte index** (new): "The model subsystem that holds, for each content hash, the media type, the size, and, for an image, the width and the height of the bytes. It holds no address and no path. The storage subsystem of each store writes it. Each store of the workbench construct has one (`bytes`, `product-bytes`), and each product construct has one (`bytes`)."
  - **Hidden store** (new): "The folder `.wishem/` of a model folder: the bytes of each hash in `blobs/<hash>`, and the map of the asset files. Only the storage subsystem reads and writes it."
  - **Asset file** (new): "The file in `assets/` of a model folder that holds the current bytes of one `bytes` value of an asset, with a name that a person can read. A person can edit it, and the storage subsystem sends the new hash."
  - **Storage subsystem**: "It also keeps the bytes of the assets."
- `concepts.md`: the section "Assets" says where the bytes are (the hidden store, the asset files, the byte index), the rule of the gate of D2, and that a save of an asset file is a new version; the section "Storage" names the asset files and the hidden store.
- `architecture/README.md` and `render.mjs`: the container diagram, the component diagram of the workbench process, the entity diagram of the model folder, and the new entity diagram of the hidden byte store (Task 4 and Task 6).
- `nodejs/wishem/CLAUDE.md`: the lines of `core` ("the byte index") and of `host-nodejs` ("keeps the bytes of the assets").
- No text with the label **Agreed** changes. The **Proposed** items that this change settles are in D15.

## Open Questions

None for the owner. No decision of this change changes an **Agreed** item.

## Follow-up

- The finisher adds a comment to #897: `Construct.bytes[storeId].read(hash)` gives the bytes; `readByteEntries(folder)` gives the entries of a model folder; a product build needs the bytes and the byte index of the product (`ProductConstructOptions.bytes`), and #897 gives both.
- The finisher adds a comment to #900 and #901: `put(data, { name })` stores the bytes and the name of the asset file; the caller sends `add-asset` or `set-field` after `ok`.
- The finisher adds a comment to #898 and #899: the part `bytes` of `play` holds the media type and the size of each hash.
- The finisher adds a comment to #902: the hidden store is `.wishem/blobs/<hash>`, and the map keeps the entries of removed values.
