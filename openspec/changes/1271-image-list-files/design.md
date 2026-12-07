# Design

## Context

See `proposal.md` "Why". The facts of `main` (78f2dcb4) that the design uses:

- `modelHashes(model)` of `core` gives each hash of a `bytes` value and of an item image, with `list` (`entities` or `assets`) and `item` (the index, only for an item image).
- `readModelBytes(folder, model)` (`host-nodejs/src/model-bytes.ts`) finds the bytes of each hash: the asset files (steps 1 and 2), then `.wishem/blobs/<hash>` (step 3). It writes no file. An item image with no bytes gives a warning. Another value with no bytes gives a problem, and the start fails.
- `keepFiles` (`start-construct.ts`) writes the bytes of each asset file that the start found to the hidden store.
- The write job (`runJob` in `model-folder-storage.ts`) writes the asset files after the early definitions and before `state.json`, and removes the asset files last. The quiet read that `watch()` starts calls `requestWrite`, so a job runs after each start with no input. The job returns early when the store, the disk definitions, and the asset plan did not change.
- `addEntries` finds the bytes of a new hash of a read of `state.json` in the hidden store, then in `assets/`.
- `buildProduct` copies the product folder to `model/` with no root `.wishem/`, and `writeByteFiles` writes `bytes/<hash>` for each hash that no asset file of the copy gives, from an asset file of the product or from the hidden store.
- The watch of the model folder (`observe(folder, …)`) gives `false` (no read) for `assets`, `.wishem`, and the map files.

## Goals / Non-Goals

**Goals:**

- A clone of a project (git, with `.wishem/` ignored) starts with each item image and each `bytes` value of an entity, and builds.
- An existing project gets its byte files at its first start, from its hidden store.

**Non-Goals:**

- A hand edit of a byte file. A byte file is not an asset file: the storage does not watch it and sends no input for it.
- A change of the asset files, of `asset-files.json`, or of the hidden store.
- The recovery of an item image whose bytes are already lost (a clone made before this change). It keeps the warning of #973.

## Decisions

### D1: Byte files in `bytes/`, by hash

Each model folder gets `bytes/`. A **byte file** is `bytes/<hash><extension>`. The extension is the extension of an asset file of the media type of the byte index entry (`.png`, `.jpg`, `.gif`, `.webp`, `.svg`, `.wav`, `.ogg`, `.mp3`, else `.bin`). A file whose name before the first `.` is a hash (`isBytesHash`) is the byte file of that hash, whatever its extension. A name that starts with `.` is a temporary file and is ignored.

The **needed hashes** of a model (`byteFileHashes`) are the hashes of `modelHashes(model)` with `item !== undefined` or `list === 'entities'`.

Reason: the name by hash needs no map and no name rule, and two values share one file. The extension lets git hosts and image viewers show the file.

Alternatives: see `design-record.md` "D1".

### D2: A byte file for each needed hash, also when an asset file has the same bytes

A needed hash gets a byte file also when an asset file holds the same bytes. Reason: a person can save an asset file with new bytes. The item still names the old hash, and only the hidden store would keep it. The cost is a second copy of a candidate image in git.

### D3: `bytes` values of entities get the same treatment

See `proposal.md` "What Changes". Asset `bytes` values keep only their asset files.

### D4: The start

`readModelBytes` gets the step 3a: for a hash that no asset file gave, it reads the byte files of the hash (sorted by name) before `.wishem/blobs/<hash>`. It lists `bytes/` once. It reads only the files of needed hashes. A file whose bytes do not agree with its name gives the warning `the bytes do not agree with the hash, so they are ignored`, with the source `bytes/<name>`, and the start goes on to the hidden store. The result gets `byteFiles`: the path and hash of each byte file whose bytes agree. The messages of a hash with no bytes say "no asset file, no byte file, and no file of the hidden store". `keepFiles` also writes the bytes of each file of `byteFiles` to the hidden store.

### D5: The write job

`model-folder-storage.ts` gets a byte file plan in each run of the job, when the storage has a byte index:

1. `needed`: `byteFileHashes(store)`.
2. `listed`: the names of `bytes/` now (`readdir`; none when it does not exist), grouped by hash. A table `knownGood` (from `firstBytes.byteFiles`, and each file that a job wrote) holds the files whose bytes agree.
3. `writes`: each needed hash with no listed file in `knownGood`. The target is a listed file of the hash, or else `bytes/<hash><extension>`.
4. `removes`: each listed file whose hash is not needed.

The job writes the byte files in the same place as the asset files (before `state.json`), each one from the hidden store, with a temporary file and a rename in `bytes/`. It makes `bytes/` when necessary. A hash with no bytes in the hidden store gets the line of the spec one time in each session, and the job goes on. A failed write prints `wishem: cannot write <path>: <error>` and stops the job before `state.json`, as a failed asset file does. The job removes the byte files after the asset file removals. A failed removal prints `wishem: cannot remove <path>: <error>` and the job goes on.

The early return of `runJob` also checks that the byte plan is empty. So the first job after a start writes each missing byte file (the move of an existing project, see "Migration Plan"), and a byte file that a person removed is written at the next job.

`AssetWrite` gets `bytesWritten` and `bytesRemoved`. The line of `WISHEM_TEST_ASSET_EVENTS` does not change.

### D6: The read of `state.json` and the watch

`addEntries` looks for the bytes of a missing hash in the hidden store, then in `assets/`, then in the byte files of the hash, and writes them to the hidden store. The callback of the watch of the model folder gives `false` for the name `bytes`.

### D7: The product build

`writeByteFiles` (`build-product.ts`) looks for the bytes of a hash in the asset files of the product, then in the byte files of the product (`readByteFile`), then in the hidden store. The filter of the copy also leaves out the root `bytes/` of the product. So the layout of a build does not change, and `bytes/` of the build holds each hash that `model/assets/` does not give.

### D8: The module `byte-files.ts`

The new module holds the folder name, the needed hashes, the name of a new file, the list of `bytes/`, the verified read, and the write in one step. `model-files.ts` re-exports `readByteFile` for `product-build`. `extensionOf` of `asset-files.ts` becomes an export. Reason: the module does not touch `writeAssets` and `commitChange`, which PR #1296 changes.

## Interfaces

All in `@thrashplay/wishem-host-nodejs` (private).

```ts
// src/byte-files.ts
export const BYTE_FILES_FOLDER = 'bytes'
/** The hashes that need a byte file: each item image, and each `bytes` value of an entity. */
export const byteFileHashes: (model: Model) => ReadonlySet<string>
/** For example `bytes/sha256-….png`. */
export const byteFileName: (hash: string, mediaType: string) => string
/** The files of `bytes/` whose name is a hash, by hash, sorted by name. Empty when the folder does not exist. */
export const listByteFiles: (folder: string) => Promise<ReadonlyMap<string, readonly string[]>>
/** The bytes and the path of the first byte file of the hash whose bytes agree with it. */
export const readByteFile: (
  folder: string,
  hash: string,
  onWarning?: (problem: Problem) => void,
) => Promise<{ path: string; data: Uint8Array } | undefined>
/** Writes the bytes in one step to `path` (relative to the folder). Makes `bytes/`. */
export const writeByteFile: (folder: string, path: string, data: Uint8Array) => Promise<void>

// src/model-bytes.ts
export interface ModelBytes {
  // ...the current keys...
  /** The path of each byte file whose bytes agree with its hash, and that hash. */
  byteFiles: ReadonlyMap<string, string>
}

// src/model-folder-storage.ts
export interface AssetWrite {
  written: string[]
  removed: string[]
  /** The byte files that the job wrote, for example `bytes/sha256-….png`. */
  bytesWritten: string[]
  /** The byte files that the job removed. */
  bytesRemoved: string[]
  held: boolean
}

// src/model-files.ts
export { readByteFile } from './byte-files.js'
```

## Data Model

The model folder gets one entity, `ByteFile` (new). `FieldValue` and `AssetFile` do not change.

```mermaid
erDiagram
  FieldValue }|--o| AssetFile : "Holds the bytes of"
  FieldValue }|--o| ByteFile : "Holds the bytes of"
  ByteFile {
    string hash PK
  }
  AssetFile {
    string path PK
    string hash
  }
```

```mermaid
classDiagram
  class ModelBytes {
    entries
    files
    byteFiles
    problems
    warnings
  }
  class AssetWrite {
    written
    removed
    bytesWritten
    bytesRemoved
    held
  }
  ModelBytes ..> AssetWrite : first table of the job
```

A byte file has no state of its own: the needed hashes of the store give it.

## The start and the first write job

```mermaid
sequenceDiagram
  participant S as startConstruct
  participant R as readModelBytes
  participant F as model folder
  participant W as write job
  S->>R: folder, first model
  R->>F: asset files (steps 1, 2)
  R->>F: bytes/<hash>.* (step 3a)
  R->>F: .wishem/blobs/<hash> (step 3)
  R-->>S: entries, files, byteFiles, problems, warnings
  alt a problem
    S-->>S: reject with ModelError
  end
  S->>F: keepFiles: blobs of asset files and byte files
  S->>W: watch() → quiet read → requestWrite
  W->>F: readdir bytes/
  W->>F: write each missing byte file from .wishem/blobs/
  W->>F: state.json (only when it differs)
  W->>F: remove each byte file of a hash that is not needed
```

## Failure Modes

| Failure                                                   | Behavior                                                              | Recovery                                                                                                       |
| --------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| The hidden store has no bytes for a needed hash           | One line for each hash and session. No file. Other files are written. | The warning of the start stays. Run the step again.                                                            |
| A write of a byte file fails (disk full, read-only)       | The line `cannot write`. The job stops before `state.json`.           | The next input runs the job again.                                                                             |
| A removal fails                                           | The line `cannot remove`. The job goes on.                            | The next job removes it.                                                                                       |
| The process stops between a byte file and `state.json`    | The folder holds a byte file that `state.json` does not name yet.     | The next start: the first job removes it, or the next input writes `state.json`.                               |
| A byte file with wrong bytes (a hand edit, a bad merge)   | The start warns and uses the hidden store.                            | The first job writes it again from the hidden store. With no hidden store, the item gives the warning of #973. |
| A clone of a project that never started after this change | No byte files in git.                                                 | Start the project once where its `.wishem/` is, and commit `bytes/`.                                           |
| Two processes write one byte file                         | Each write is a temporary file and a rename, with the same bytes.     | None needed.                                                                                                   |

Each operation is idempotent: the plan compares the folder with the store, and a file holds the bytes of its name.

## Examples

A clone of a project with an item image starts (`wishem start`):

```
$ git clone ../my-game my-game-copy && cd my-game-copy
$ ls workbench/model/bytes
sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0.png
$ wishem start workbench/model
wishem: the model is correct: 6 component types, 4 entities, 2 assets
```

A byte file with wrong bytes:

```
$ wishem start workbench/model
wishem: warning in bytes/sha256-41ac…07d0.png: the bytes do not agree with the hash, so they are ignored
wishem: the model is correct: 6 component types, 4 entities, 2 assets
```

A needed hash with no bytes anywhere (an item image):

```
wishem: warning in /home/dev/my-game-copy/workbench/model/state.json: Entity e_6fff… has the image "sha256-41ac…07d0" at the index 0 in the component c_6fff… for the field "images" of "Step", and no asset file, no byte file, and no file of the hidden store holds bytes with that hash
wishem: the hidden store has no bytes for sha256-41ac…07d0, so its byte file is not written
```

The counts in these lines are an example. The lines that a start prints before the change are the lines of `main`; the implementer of Task 3 copies the real lines of steps 4 and 6 into `command/README.md`.

## Package Impact

| Package                                    | Published | Bump  | Why                                                                     |
| ------------------------------------------ | --------- | ----- | ----------------------------------------------------------------------- |
| `@thrashplay/wishem-host-nodejs`           | no        | minor | the byte files (`1271-01-byte-files`)                                   |
| `@thrashplay/wishem-product-build`         | no        | minor | a build reads the byte files (`1271-02-build-byte-files`)               |
| `@thrashplay/wishem-command`               | no        | patch | `wishem start` writes `bytes/` (`1271-03-byte-files-consumers`)         |
| `@thrashplay/wishem-workbench-app`         | no        | patch | the workbench writes `bytes/` (`1271-03-byte-files-consumers`)          |
| `@thrashplay/wishem` (`workbench-archive`) | no        | patch | an installed workbench writes `bytes/` (`1271-03-byte-files-consumers`) |

No change is breaking. A model folder of `main` stays correct.

## Tests and fixtures

- Each wait in a test with real processes has its own limit of at least 3 times the expected time, and the sum of the limits is less than the timeout of the test. A test leaves no process behind on a pass or a failure.
- The hold point of "after the first write job" is an event: `onStorageIdle` of `startWorkbench`, or `onAssetWrite` of `startConstruct`. No delay and no poll.
- A rewind targets the sequence number BEFORE the input to undo, and each restored value differs from the current one (`[H1, H2]` against `[H3]`).
- The tests with real processes run with Node.js 24 and Node.js 26.
- An implementer that writes a test of real processes after its code breaks the code on purpose once, shows the failing run, and restores the code.
- Constants: `H1` and `H2` of `workbench-app/src/test/start-bytes-guide.ts` (the asset files of the fixture `image-list`); `H3` and `H4`, two PNG files that the test makes with `putImage` (two different grids).
- A git step runs `git` with `-c user.name=wishem -c user.email=wishem@example.invalid -c commit.gpgsign=false`, with each `GIT_*` variable removed from the environment, in the temporary folder of the test.

## The test guide

The results are the results after the change, except where a step says "On `main`". Automated tests: `workbench-app/src/start.byte-files.guide.test.ts` (steps 1 to 6, `startWorkbench` with copies of the fixture `image-list` and the sample product, a tool client, a link client, and `git`; Node.js 24 and 26) and `product-build/src/build/build-product.bytes.test.ts` (step 7). Limits (expected time in brackets): a start 15 s (3 s); a tool call 5 s (0.5 s); a wait for a write job 5 s (0.5 s); a `git` command 10 s (0.5 s); a close 10 s (2 s); a build `BUILD_MS` of the file (about 20 s); a request 5 s (0.2 s).

1. Copy the fixture model, the fixture scripts, and the sample product to a temporary folder `A`, and start the workbench with them. Result: after the first write job, `A/model/bytes/` holds `<H1>.png` and `<H2>.png` with the bytes of `assets/first.png` and `assets/second.png`; `state.json` has the same text as before the start; `assets/` and `asset-files.json` do not change; the product folder has no `bytes/`.
2. Call `putImage` (target `workbench`) two times, for `H3` and `H4`. Call `setField` for `images` of `still` (a `bytes` field of an entity) with `H4`, then for `images` of `snap` with `[{ image: H3, candidate: first, notes: {} }]`. Result: `bytes/` holds `<H2>.png`, `<H3>.png`, and `<H4>.png`, and no file of `H1`; `.wishem/blobs/` still holds `H1`.
3. Send `hub/rewind` to the sequence number before the `set-field` of `snap`. Result: `snap` holds the two items of `H1` and `H2` again; after the write job, `bytes/` holds `<H1>.png`, `<H2>.png`, and `<H4>.png`, and no file of `H3`.
4. Stop the workbench. Write `A/.gitignore` with the lines `.wishem/`, `build/`, and `node_modules/`. Run `git init`, `git add -A`, and `git commit -m clone` in `A`, then `git clone A B`. Result: `B/model/bytes/` holds the three files of step 3, and `B` has no `.wishem/`. Start the workbench with the folders of `B`. Result: the start has no problem and no warning line; the part `bytes` holds `H1`, `H2`, and `H4`; `GET /bytes/<H4>` at the address of the page gives the bytes of `H4`; `B/model/.wishem/blobs/` holds `H4`. On `main`: the start of `B` (with no `bytes/`) fails with a problem that names `still`, `images`, and `H4` (spec "No bytes for a hash"; `start-construct.bytes.test.ts` "rejects with a problem that names the absolute path of state.json"); with only an item image, it starts with the warning of step 6 of the test guide of #973.
5. Stop it. Remove `A/model/bytes/` (a project of `main`) and start the workbench with the folders of `A`. Result: after the first write job, `A/model/bytes/` holds the three files again, with no line about a byte file, and `state.json` does not change.
6. Stop it. Write the bytes of `H1` into `A/model/bytes/<H4>.png` and start again. Result: one warning line that names `bytes/<H4>.png` and `the bytes do not agree with the hash, so they are ignored`; the part `bytes` holds `H4`; after the first write job the file holds the bytes of `H4`.
7. Make a product folder with an entity that has a `bytes` value `H2` and an `image-list` value with `H3`, with `bytes/<H2>.png` and `bytes/<H3>.png` and no `.wishem/`. Run `wishem build --product <folder> --out <out>`, then `node <out>/run.mjs --port 0`. Result: the build holds `bytes/<H2>` and `bytes/<H3>`, `model/` has no `bytes/`, and `GET /bytes/<H3>` gives the bytes of `H3`. On `main`: the build fails with a problem for `H2`.

The tests of the other packages (no real process): `host-nodejs` (`byte-files.test.ts`, `model-bytes.test.ts`, `model-folder-storage.byte-files.test.ts`, `start-construct.bytes.test.ts`: each scenario of the delta of `wishem/host-nodejs/byte-storage`).

## Open work in the same files

- PR #1296 (#1213, `1213-asset-save`, open): `host-nodejs/src/model-folder-storage.ts` (`writeAssets`, `commitChange`, no `writeAtomic`), its asset tests, and one line of the main spec `byte-storage` ("A change of a value writes its asset file"). This change modifies other requirements of that spec. The byte files use their own write (D8), so the code merge is in `runJob` only. The change that merges second rebases and runs the `host-nodejs` tests.
- #951 (`951-task-status`, apply): ADDED requirements in `wishem/architecture/diagrams` (the entity diagram of the task facts in `.wishem/tasks.json`) and `render.mjs`. The second to merge rebases `render.mjs` and the architecture README, and runs `render.mjs --check`.
- #1264 (PR #1347), #1331, #1322, and the open bugs #1297 and #1213: see `design-record.md` "Other open work". #1183: the new keys keep `written` for asset files only, and the new tests wait for the write that holds their file, not for the next write.

## Risks / Trade-offs

- [The repository gets a second copy of a candidate image (D2)] → The images of the milestone are small sprites. Only the current hashes are in `bytes/`.
- [A person commits a clone before the first start after this change] → The designer guide and `command/README.md` say to commit `bytes/` after one start.
- [The folder name `bytes/` is also the name of a folder of a product build] → The two are in different roots. The copy `model/` of a build holds no `bytes/`.

## Migration Plan

No step by hand for a project whose hidden store exists: the first start after the update writes `bytes/`, and the designer commits it. Rollback: an older workbench ignores `bytes/` and reads the hidden store as before.
