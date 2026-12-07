# Design

## Context

See `proposal.md` "Why". `design-record.md` holds the facts of `main` (78f2dcb4) that the design uses and the open work in the same files. The names that the design uses: `modelHashes`, `readModelBytes` (steps 1 and 2: asset files, step 3: `.wishem/blobs/<hash>`), `keepFiles`, `runJob` (the write job), `addEntries`, `buildProduct`, and `writeByteFiles`.

## Goals / Non-Goals

**Goals:**

- A clone of a project (git, with `.wishem/` ignored) starts with each item image and each `bytes` value of an entity, and builds.
- An existing project gets its byte files at its first start, from its hidden store.

**Non-Goals:**

- A hand edit of a byte file. The storage does not watch it and sends no input for it.
- A change of the asset files, of `asset-files.json`, or of the hidden store.
- The recovery of an item image whose bytes are already lost (a clone made before this change). It keeps the warning of #973.

## Decisions

### D1: Byte files in `bytes/`, by hash

Each model folder gets `bytes/`. A **byte file** is `bytes/<hash><extension>`. The extension is the extension of an asset file of the media type of the byte index entry (`.png`, `.jpg`, `.gif`, `.webp`, `.svg`, `.wav`, `.ogg`, `.mp3`, else `.bin`). A file whose name before its first `.` is a hash (`isBytesHash`) is the byte file of that hash, whatever its extension. A name that starts with `.` is not a byte file: the list ignores it. A temporary file has the name `.<name>.<8 hex digits>.tmp`.

The **needed hashes** of a model (`byteFileHashes`) are the hashes of `modelHashes(model)` with `item !== undefined` or `list === 'entities'`.

### D2: A byte file for each needed hash, also when an asset file has the same bytes

A needed hash gets a byte file also when an asset file holds the same bytes. A person can save an asset file with new bytes, and the item still names the old hash.

### D3: `bytes` values of entities get the same treatment

See `proposal.md` "What Changes". Asset `bytes` values keep only their asset files.

### D4: The start

`readModelBytes` gets the step 3a: for a hash that no asset file gave, it reads the byte files of the hash (sorted by name) before `.wishem/blobs/<hash>`. It lists `bytes/` once and reads only the files of needed hashes. A file whose bytes do not agree with its name gives the warning `the bytes do not agree with the hash, so they are ignored`, with the source `bytes/<name>`, and the start goes on to the hidden store. The result gets `byteFiles`: the path and hash of each byte file whose bytes agree. The messages of a hash with no bytes say "no asset file, no byte file, and no file of the hidden store". `keepFiles` also writes the bytes of each file of `byteFiles` to the hidden store.

### D5: The write job

`model-folder-storage.ts` gets a byte file plan in each run of the job, when the storage has a byte index:

1. `needed`: `byteFileHashes(store)`.
2. `listed`: the names of `bytes/` now (`readdir`; none when it does not exist), grouped by hash. A table `knownGood` (from `firstBytes.byteFiles`, and each file that a job wrote or checked) holds the files whose bytes agree.
3. `writes`: each needed hash with no listed file in `knownGood`. Before it plans a write, the job reads each listed file of the hash that is not in `knownGood` (a file next to an asset file, see D2) and adds it to `knownGood` when its bytes agree. The target of a write is a listed file of the hash, or else `bytes/<hash><extension>`.
4. `removes`: each listed file whose hash is not needed. The first job of a session also removes each temporary file of D1.
5. `attributes`: `bytes/.gitattributes` with the line `* -text`, when `bytes/` exists or `writes` is not empty, and the file does not exist. The job never changes an existing file. The line stops git from changing the line ends of an SVG file or of a `.bin` file with text bytes on a clone.

The job writes `.gitattributes` first, then the byte files, in the same place as the asset files (before `state.json`). Each file is a temporary file and a rename in `bytes/`, from the hidden store. The job makes `bytes/` when necessary. A hash with no bytes in the hidden store gets the line of the spec one time in each session, and the job goes on. A failed write prints `wishem: cannot write <path>: <error>` and stops the job before `state.json`, as a failed asset file does. The job removes the byte files after the asset file removals. A failed removal prints `wishem: cannot remove <path>: <error>` and the job goes on.

The early return of `runJob` also checks that the byte plan is empty. So the first job after a start writes each missing byte file (the move of an existing project), and a byte file that a person removed is written at the next job.

`AssetWrite` gets `bytesWritten` and `bytesRemoved`. `.gitattributes` is in neither key. The line of `WISHEM_TEST_ASSET_EVENTS` does not change.

### D6: The read of `state.json` and the watch

`addEntries` looks for the bytes of a missing hash in the hidden store, then in `assets/`, then in the byte files of the hash, and writes them to the hidden store. The callback of the watch of the model folder gives `false` for the name `bytes`.

### D7: The product build

`writeByteFiles` (`build-product.ts`) looks for the bytes of a hash in the asset files of the product, then in the byte files of the product (`readByteFile`), then in the hidden store. The filter of the copy also leaves out the root `bytes/` of the product. The layout of a build does not change.

### D8: The module `byte-files.ts`

The new module holds the folder name, the needed hashes, the name of a new file, the list of `bytes/`, the verified read, and the write in one step. `model-files.ts` re-exports `readByteFile` for `product-build`. `extensionOf` of `asset-files.ts` becomes an export. The module does not touch `writeAssets` and `commitChange`, which PR #1296 changes.

### D9: The sample constructs

`sample-construct.ts` of `three-renderers` and of the `pixi-page` tests pass `files: new Map([...bytes.files, ...bytes.byteFiles])` to `createModelBytesReader`, so that they serve the entries of the byte files.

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

The model folder gets one entity, `ByteFile` (new). `FieldValue` and `AssetFile` do not change. A byte file has no state of its own: the needed hashes of the store give it.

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
  W->>F: bytes/.gitattributes, then each missing byte file from .wishem/blobs/
  W->>F: state.json (only when it differs)
  W->>F: remove each byte file of a hash that is not needed
```

## Failure Modes

| Failure                                                   | Behavior                                                                  | Recovery                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| The hidden store has no bytes for a needed hash           | One line for each hash and session. No file. Other files are written.     | The warning of the start stays.                                  |
| A write fails (disk full, read-only, `bytes` is a file)   | The line `cannot write`. The job stops before `state.json`, each session. | Fix the folder. The next input runs the job again.               |
| A removal fails                                           | The line `cannot remove`. The job goes on.                                | The next job removes it.                                         |
| The process stops between a byte file and `state.json`    | The folder holds a byte file that `state.json` does not name yet.         | The first job of the next start removes it.                      |
| The process stops in a write                              | `bytes/` holds a temporary file.                                          | The first job of the next session removes it.                    |
| A byte file with wrong bytes (a hand edit, a bad merge)   | The start warns and uses the hidden store.                                | The first job writes it again. With no hidden store: warning.    |
| A clone of a project that never started after this change | No byte files in git.                                                     | Start the project once where its `.wishem/` is, commit `bytes/`. |
| Two processes write one byte file                         | Each write is a temporary file and a rename, with the same bytes.         | None needed.                                                     |

A write that fails also loses the entity changes at the stop, because `close()` prints the loss line only when the definitions differ. The asset files on `main` have the same behavior. A follow-up issue can extend the stop line. The rule stays: a clone must not name a hash with no file.

Each operation is idempotent: the plan compares the folder with the store, and a file holds the bytes of its name.

## Package Impact

| Package                                    | Published | Bump  | Why                                                                     |
| ------------------------------------------ | --------- | ----- | ----------------------------------------------------------------------- |
| `@thrashplay/wishem-host-nodejs`           | no        | minor | the byte files (`1271-01-byte-files`)                                   |
| `@thrashplay/wishem-three-renderers`       | no        | patch | the sample construct serves them (`1271-01-byte-files`)                 |
| `@thrashplay/wishem-product-build`         | no        | minor | a build reads the byte files (`1271-02-build-byte-files`)               |
| `@thrashplay/wishem-command`               | no        | patch | `wishem start` writes `bytes/` (`1271-03-byte-files-consumers`)         |
| `@thrashplay/wishem-workbench-app`         | no        | patch | the workbench writes `bytes/` (`1271-03-byte-files-consumers`)          |
| `@thrashplay/wishem` (`workbench-archive`) | no        | patch | an installed workbench writes `bytes/` (`1271-03-byte-files-consumers`) |

No change is breaking. A model folder of `main` stays correct.

## Tests and fixtures

- Each automated `it` of the test guide sets up its own state: one helper does the steps before it (as `start.image-list.guide.test.ts` does).
- The rules of the preamble of `tasks.md` apply. The hold point of "after the first write job" is `onStorageIdle` of `startWorkbench`, or `onAssetWrite` of `startConstruct`.
- The tests with real processes run with Node.js 24 (the default `node`) and with Node.js 26 (`$HOME/.nvm/versions/node/v26.13.1/bin` first in the path). Each report gives `node --version` of each run.
- Constants: `H1` and `H2` of `workbench-app/src/test/start-bytes-guide.ts` (the asset files of the fixture `image-list`); `H3` and `H4`, two PNG files that the test makes with `putImage` (two different grids); `H5`, an SVG with `\r\n` line ends that the test makes with `putImage`.
- A git step runs `git` with `-c user.name=wishem -c user.email=wishem@example.invalid -c commit.gpgsign=false -c init.defaultBranch=main -c core.autocrlf=false`, with each `GIT_*` variable removed and `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1` set, in the temporary folder of the test. The `git add` of step 4 uses `-c core.autocrlf=true`. The `git clone` of step 4 uses `-c core.autocrlf=false`.

## The test guide

The results are the results after the change, except where a step says "On `main`". Automated tests: `workbench-app/src/start.byte-files.guide.test.ts` (steps 1 to 6, `startWorkbench` with copies of the fixture `image-list` and the sample product, a tool client, a link client, and `git`; Node.js 24 and 26) and `product-build/src/build/build-product.bytes.test.ts` (step 7). Limits (expected time in brackets): a start 15 s (3 s); a tool call 5 s (0.5 s); a wait for a write job 5 s (0.5 s); a `git` command 10 s (0.5 s); a close 10 s (2 s); a request 5 s (0.2 s).

The limits of the steps (the sum of one step, with its close at the end of the `it`): step 1: start and wait, 20 s; step 2: 4 tool calls and a wait, 25 s; step 3: a rewind, a wait, 2 tool calls, a wait, 25 s; step 4: close, 4 `git` commands, start, request, wait, 75 s; steps 5 and 6: close, start, wait, 30 s each. Each `it` runs the steps up to its own and one final close (10 s). The timeouts are the sums plus 20 %: step 1, 36 s; step 2, 66 s; step 3, 96 s; step 4, 186 s; step 5, 222 s; step 6, 258 s.

1. Copy the fixture model, the fixture scripts, and the sample product to a temporary folder `A`, and start the workbench with them. Result: after the first write job, `A/model/bytes/` holds `.gitattributes` with the line `* -text`, and `<H1>.png` and `<H2>.png` with the bytes of `assets/first.png` and `assets/second.png`, and no other file; `state.json` has the same text as before the start; `assets/` and `asset-files.json` do not change; the product folder has no `bytes/`.
2. Call `putImage` (target `workbench`) two times, for `H3` and `H4`. Call `setField` for `images` of `still` (a `bytes` field of an entity) with `H4`, then for `images` of `snap` with `[{ image: H3, candidate: first, notes: {} }]`. Result: `bytes/` holds `<H2>.png`, `<H3>.png`, and `<H4>.png`, and no file of `H1`; `.wishem/blobs/` still holds `H1`.
3. Send `hub/rewind` to the sequence number before the `set-field` of `snap`. Result: `snap` holds the two items of `H1` and `H2` again; after the write job, `bytes/` holds `<H1>.png`, `<H2>.png`, and `<H4>.png`, and no file of `H3`. Call `putImage` with `H5` and `setField` for `images` of `snap` with the two items and an item of `H5`. Result: `bytes/` also holds `<H5>.svg`.
4. Stop the workbench. Write `A/.gitignore` with the lines `.wishem/`, `build/`, and `node_modules/`. Run `git init`, `git add -A`, and `git commit -m clone` in `A`, then `git clone A B` with `-c core.autocrlf=false`. (With no `bytes/.gitattributes`, `<H5>.svg` of `B` has `\n` line ends, and the step fails.) Result: `B/model/bytes/` holds the files of step 3 and `.gitattributes`, `<H5>.svg` of `B` has the bytes of `<H5>.svg` of `A` (`\r\n` line ends), and `B` has no `.wishem/`. Start the workbench with the folders of `B`. Result: the start has no problem and no warning line; the part `bytes` holds `H1`, `H2`, `H4`, and `H5`; `GET /bytes/<H4>` at the address of the page gives the bytes of `H4`; `B/model/.wishem/blobs/` holds `H4`. On `main`: the start of `B` (with no `bytes/`) fails with a problem that names `still`, `images`, and `H4` (spec "No bytes for a hash"; `start-construct.bytes.test.ts` "rejects with a problem that names the absolute path of state.json"); with only an item image, it starts with the warning of step 6 of the test guide of #973.
5. Stop it. Remove `A/model/bytes/` (a project of `main`) and start the workbench with the folders of `A`. Result: after the first write job, `A/model/bytes/` holds the four files and `.gitattributes` again, with no line about a byte file, and `state.json` does not change.
6. Stop it. Write the bytes of `H1` into `A/model/bytes/<H4>.png` and start again. Result: one warning line that names `bytes/<H4>.png` and `the bytes do not agree with the hash, so they are ignored`; the part `bytes` holds `H4`; after the first write job the file holds the bytes of `H4`.
7. Make a product folder with an entity that has a `bytes` value `H2` and an `image-list` value with `H3`, with `bytes/<H2>.png` and `bytes/<H3>.png` and no `.wishem/`. Run `wishem build --product <folder> --out <out> --product-views nodejs/wishem/sample-product/views/react`, then `node <out>/run.mjs --port 0`. Result: the build holds `bytes/<H2>` and `bytes/<H3>`, `model/` has no `bytes/`, and `GET /bytes/<H3>` gives the bytes of `H3`. On `main`: the build fails with a problem for `H2`. Limits: a build 15 s (under 1 s); the start of `run.mjs` until its address line 15 s (1 s); a request 5 s (0.2 s); the kill and the wait for the process group 10 s (0.5 s); the timeout of the `it` 54 s.

The tests of the other packages (no real process): `host-nodejs` (`byte-files.test.ts`, `model-bytes.test.ts`, `model-folder-storage.byte-files.test.ts`, `start-construct.bytes.test.ts`: each scenario of the delta of `wishem/host-nodejs/byte-storage`).

## Risks / Trade-offs

- [The repository gets a second copy of a candidate image (D2)] → The images of the milestone are small sprites. Only the current hashes are in `bytes/`.
- [A person commits a clone before the first start after this change] → The designer guide and `command/README.md` say to commit `bytes/` after one start.
- [The folder name `bytes/` is also the name of a folder of a product build] → The two are in different roots. The copy `model/` of a build holds no `bytes/`.

## Migration Plan

No step by hand for a project whose hidden store exists: the first start after the update writes `bytes/` and `bytes/.gitattributes`, and the designer commits them. Rollback: an older workbench ignores `bytes/` and reads the hidden store as before.
