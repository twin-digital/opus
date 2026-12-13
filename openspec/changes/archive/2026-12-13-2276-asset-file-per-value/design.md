# Design

## Context

See proposal.md "Why". The rules (a) to (f) are in issue #2276 and in the delta spec of `wishem/host-nodejs/byte-storage`.

Three parts of `@thrashplay/wishem-host-nodejs` give one file for each hash:

- `src/asset-files.ts`, `createFileTable().plan`: the map `assigned` is keyed by hash, so the first value of a hash takes a path, and each other value of that hash gets the same path. `commit` keeps `lastPaths` by hash. A new hash of a value keeps its path only when no other value holds the old hash (`free`).
- `src/model-bytes.ts`, `readModelBytes`: the search by hash keeps only the first file of each hash (`searched: Map<hash, path>`). `findFile` lets a missing entry, or a value with no entry, take a file that a different value already holds.
- `src/model-folder-storage.ts`, `scan`: the holders of a save are `values.filter((value) => value.hash === known)`, so a save changes each value of the hash.

The hidden store (`.wishem/blobs/`) and the byte files (`bytes/`) keep one file for each hash. This change does not touch them.

## Goals / Non-Goals

**Goals:**

- One asset file for each `bytes` value of an asset, by rules (a) to (f).
- A project folder with shared files, or with a map that names one path in two entries, gets one file for each value at its first write job, and no value loses its file.

**Non-Goals:**

- No change of the byte files, the hidden store, or the byte index. The part of the asset files (`AssetFilesPart`) keeps its shape. Its content changes: an asset with two equal files has two paths in its list.
- No change of the name rules of `assetFileName` (slug, reserved names, 64 characters).

## Decisions

### D1: The plan assigns a path to each value

`plan` works on values, not on hashes. It has two passes over `values` (model order).

Pass 1, a value with a path in `valuePaths` (from the map, the restores, or the last commit):

0. When the path exists in `assets/` but the file table does not hold it, the value goes to pass 2.
1. When an earlier value of this plan already took that path, the value goes to pass 2 (an old map with one path in two entries: the first entry in model order keeps the path).
2. Else the value keeps the stem of the path (rule c). The extension is `extensionOf(mediaTypeOf(hash))`. When the extension is the same, the path is the old path. When the media type is `application/octet-stream` and the file holds the hash of the value, the path stays. When it differs, the path is `assets/<stem><new extension>`, or the next free `-2`, `-3` path when another file or value holds it (`uniquePath`). The old path is then named by no entry, so rule d removes it.

Pass 2, a value with no usable path, in model order:

1. The last path of the value in this session (`lastPaths`, keyed by the value key), when no file and no taken path holds it. This keeps "a rewind that restores a removed value gives its file the same name again". The path can differ from the path of rule (b): a value that was renamed in the map gets its renamed path back.
2. Else the first file of the file table (`files`) with the hash of the value that no value of this plan took (pass 1 runs first, so it took each kept path) (rule f: the first value in model order takes the file with its hash, each other value takes another unused file with the hash).
3. Else a new path by `assetFileName` with the name of `put` for the hash (`names`), else the stem of an old path of the value, and the `taken` set (rule b).

`taken` is the union of the paths of `files`, `existing`, `valuePaths`, and the paths that this plan gave. A path is given to one value only.

Results:

- `entries`: one entry for each value, in the order of the values, each with its own path.
- `writes`: each entry whose path is not in `existing`, or whose `files` hash differs from the hash of the value.
- `removes`: each path of `files` that no entry names (rule d).
- `paths` becomes `ReadonlyMap<string, string>` from the value key to the path. `commit` sets `lastPaths` by value key and `valuePaths` from `entries`.

Alternative: keep a map by hash and copy the file only after a change. Rejected: the copy case changes the hash of B to the hash of A, and the file of B must stay. Only a map by value gives that.

### D2: The start keeps each file of a hash

In `readModelBytes`:

- The search by hash keeps each file of a hash, in name order (`Map<hash, path[]>`), not only the first.
- A value with no entry takes, by `findFile`, the first file with its hash that no other value claimed in this read. When no such file exists and a claimed file has the hash, the value gets no file here: the plan gives it a new file by rule b, with the bytes from the hidden store (`keepFiles` of `start-construct.ts` writes the bytes of each claimed file to the hidden store).
- `findFile` claims a file for one value only. A file that an entry of the map names is never claimed for a different value.
- An entry whose path an earlier value in model order holds is no entry of its value.
- `readModelBytes` returns `held`: for each value, the file of its entry, the moved file, the file that `findFile` claimed, or the path of a restore.

### D3: A missing entry file

For a map entry whose file does not exist:

1. When a file of `assets/` that no entry names holds the hash of the value, and no other value claimed it, that file becomes the file of the value. The person moved the file. `readModelBytes` gives the entry with the new path in `map`, so the plan keeps it.
2. Else, when bytes of the hash are in the hidden store or in a different asset file, the entry is a restore: the start prints the line of the restore, and the first write job writes the file at the path of the entry. A different asset file does not become the file of the value.
3. Else the start gives the problem of a missing file.

The search by hash of D2 does the step 1 search. It already leaves out the paths that an entry names. The order of the claims is: the missing entries in model order first, then the values with no entry in model order.

### D4: A save changes only the values of its file

In `scan`, the holders of a save of `file` are the values `v` with `table.pathOf(v.asset, v.component, v.field) === file`. `submitSave` then sends one `set-field` for each holder (rule e). After the change of D1, a file has at most one holder. The check `missing` for a file that does not exist uses the same test: a value whose entry names the file. Before the first commit, `pathOf` gives the paths of `held`, so a value that the start found by its hash follows its file from the first scan.

### D5: The docs and the entity diagram

- `docs/concepts.md`: the asset file holds the current bytes of one `bytes` value of an asset.
- `docs/architecture/README.md`: the paragraph of the entity diagram of the model folder says that each `bytes` value of an asset has its own asset file, and that two values with the same hash have two files with equal bytes. The `ByteFile` sentence about one file for each hash stays.
- `docs/architecture/render.mjs`: the link from `FieldValue` to `AssetFile` gets the mark `one` at `FieldValue` (it is `one-or-many`). Run the render script, and look at both SVG files, per the `diagrams` skill.
- `docs/designer-guide.md`: an import of bytes that an asset file already holds writes a new file for the new asset, with `-2` when the name is taken.
- `host-nodejs/README.md`: the list of the asset file rules, the watch, and the start agree with rules (a) to (f) and D3.
- `docs/glossary.md`: "Asset file" holds the current bytes of one `bytes` value of an asset, and an import of equal bytes writes a new asset file. "Asset file map" ties each `bytes` value of an asset to its own asset file.
- `command/README.md`: `assets/` holds one asset file for each `bytes` value of an asset.
- `agent/guide/assets.md`: `name` names each new asset file of the image. A second file gets `-2`, `-3`, and so on.

## Interfaces

Package `@thrashplay/wishem-host-nodejs`, `src/asset-files.ts` (internal, not exported from `src/index.ts`):

```ts
export interface AssetPlan {
  entries: AssetFileEntry[]
  text: string
  writes: { path: string; hash: string }[]
  removes: string[]
  /** The path of each value, keyed by the value key `<asset>|<component>|<field>`. */
  paths: ReadonlyMap<string, string>
}
```

No other signature changes. `FileTable` and `PlanOptions` keep their shapes. `FileTableStart` gets `held?: readonly AssetFileEntry[]`: the file that each value holds at the start. `pathOf` gives these paths until the first commit, and then the paths of the committed entries. `ModelBytes` gets `held: AssetFileEntry[]`: the file that each `bytes` value of an asset holds, in model order, also a missing file that a restore writes.

## Data Model

`asset-files.json` keeps its format. Each entry now names a different path.

```mermaid
erDiagram
  FieldValue ||--o| AssetFile : "Holds the bytes of"
  AssetFile {
    string path PK
    string hash
  }
  FieldValue {
    string asset
    string component
    string field
  }
```

Modified: the cardinality at `FieldValue` is exactly one (it was one or more).

## Failure Modes

| Failure                                                | Behavior                                                                                                       | Recovery                                                                                   |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The write of one of two new files of equal bytes fails | The job logs the write and returns `false`, as for each asset file write.                                      | The next write job plans the same paths and writes the file again. The plan is idempotent. |
| An old map names one path in two entries               | The first entry in model order keeps the path. The other value gets another file with the hash, or a new file. | None needed. The next map has one path for each entry.                                     |
| A hand save while the job writes a copy                | The hand edit stays (`commitChange` gives `edit`). The scan sends the save for the one value of the file.      | As today.                                                                                  |

## Package Impact

| Package                                                  | Published | Bump  | Why                                                               |
| -------------------------------------------------------- | --------- | ----- | ----------------------------------------------------------------- |
| `@thrashplay/wishem-host-nodejs`                         | private   | minor | One asset file for each value; the start and the watch follow it. |
| `@thrashplay/wishem-host-nodejs`                         | private   | patch | A save of an asset file changes only the values of that file.     |
| Each dependent package of `host-nodejs`                  | private   | patch | The package uses the changed storage subsystem.                   |
| `@thrashplay/wishem-agent`, `@thrashplay/wishem-command` | private   | patch | The agent guide and the README of the command state the rules.    |

`nodejs/wishem/docs` is not a package of a changeset. No dependent package changes its behavior through an API.

## The test guide

The expected results are the results after the change. Each step uses the root of the worktree as the working folder and Node.js 26, and runs in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`). Each test uses real files in a temporary model folder and a real construct of `startConstruct` or of the storage subsystem.

1. Run `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/model-folder-storage.assets.test.ts -t "copies the picture"`. Result: the test passes. After the copy of the hash of asset A to asset B, `assets/` holds the file of A with its old bytes and the file of B with its old name and the bytes of A, and no `-2` file.
2. Run `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/model-folder-storage.assets.test.ts -t "two imports"`. Result: the test passes, and `assets/` holds `iron-ring.png` and `iron-ring-2.png` with equal bytes.
3. Run `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/model-folder-storage.watch-assets.test.ts -t "of two equal files"`. Result: the test passes, and the scan of the saved file sends one `bytes/add` and one `store/set-field`, for the value of the saved file only.
4. Run `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/start-construct.bytes.test.ts -t "two values with the same hash"`. Result: the test passes. A project with no map, two values of `H1`, and one file gets a second file with the bytes of `H1` after the first write job.
5. Run `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/start-construct.bytes.test.ts -t "two files with the same bytes"`. Result: the test passes, and `ring.png` and `ring-copy.png` both stay.

6. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/import-files.guide.spec.ts`. Result: the test passes. After round 1, `assets/` holds `button-<STAMP>.png`. After round 2, it holds `button-<STAMP>.png` and `button-<STAMP>-2.png`.

Steps 1 to 5 are automated tests that start no server, so they need no hold point. Step 6 starts the page server and a browser: it needs no hold point either, because no signal comes during the start. Each wait (a scan, a write job, a record entry, a poll of the page) has its own limit of at least 3 times its expected time and less than the test timeout. Each test stops its construct and its watch in `afterEach`, on a pass and on a failure, and leaves no process behind. Run each new or changed test 5 times: 3 plain, 2 under load with `node nodejs/wishem/docs/flow-scripts/under-load.mjs`.

## Risks / Trade-offs

- [More files in `assets/` and in git for equal pictures] → The bytes are small, and git stores equal bytes one time.
- [An old project with shared files gets new files at its first write job] → The files are new; no file is removed that an entry names, so the designer loses no file.

## Migration Plan

No step. The first write job of an old project writes the new map and the new files.
