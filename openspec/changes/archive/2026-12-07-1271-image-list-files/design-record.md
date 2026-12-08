# Design record

Text that no implementer needs. The design refers to it.

## D1: rejected alternatives

- Commit `.wishem/blobs/`: it holds each earlier version, and `.wishem/` holds `replaced/` too.
- Give item images asset files with readable names and map entries: an item has no asset and no field key of its own, a person must not edit a derived image, and an asset file changes on a hand edit, so an item that shares its hash loses its bytes.
- The name by hash needs no map and no name rule, and two values share one file. The extension lets git hosts and image viewers show the file.

## D2: reason

A person can save an asset file with new bytes. The item still names the old hash, and only the hidden store would keep it. The cost is a second copy of a candidate image in git. The plan review accepted this.

## D3: reason

A `bytes` value of an entity has the same loss as an item image (and a clone of it does not start at all) and the same code path (`modelHashes` gives both). One rule ("each value with no asset file has a byte file") is simpler than two.

## D5: the git rule

Git treats a file with no NUL byte in its first 8000 bytes as text. With `core.autocrlf=true` (the default of Git for Windows) or a `* text=auto` rule, a checkout changes the line ends of an SVG file (`image/svg+xml`) or of a `.bin` file with text bytes. A changed byte file gives the warning of D4 and is ignored. With no hidden store (a clone), an entity value then fails the start, and an item image is lost. Decision of the lead: the write job writes `bytes/.gitattributes` with `* -text`, also in an existing project. A root `.gitattributes` from `wishem new` would not cover a project that exists. The asset files have the same gap on `main` (out of scope).

## Examples of a start

A clone of a project with an item image starts (`wishem start`):

```
$ git clone ../my-game my-game-copy && cd my-game-copy
$ ls workbench/model/bytes
sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0.png
$ wishem start workbench/model
wishem: the model is correct: 6 component types, 4 entities, 2 assets
```

A needed hash with no bytes anywhere (an item image):

```
wishem: warning in /home/dev/my-game-copy/workbench/model/state.json: Entity e_6fff… has the image "sha256-41ac…07d0" at the index 0 in the component c_6fff… for the field "images" of "Step", and no asset file, no byte file, and no file of the hidden store holds bytes with that hash
wishem: the hidden store has no bytes for sha256-41ac…07d0, so its byte file is not written
```

The counts in these lines are an example. The lines that a start prints before the change are the lines of `main`.

## Open work in the same files

- PR #1296 (#1213, `1213-asset-save`, open): `host-nodejs/src/model-folder-storage.ts` (`writeAssets`, `commitChange`, no `writeAtomic`), its asset tests (`model-folder-storage.assets.test.ts` too, where this change adds `bytesWritten: [], bytesRemoved: []` to 17 expected objects), the callback of the folder watch (it adds `HIDDEN_PROBE` where D6 changes it), the call of `holdWrite` for asset files, and one line of the main spec `byte-storage` ("A change of a value writes its asset file"). This change modifies other requirements of that spec. The byte files use their own write (D8), so the code merge is in `runJob`, the watch callback, and the text of the tests. The order test of this change holds only the call of `holdWrite` with `['state.json']`. The change that merges second rebases and runs the `host-nodejs` tests.
- #951 (`951-task-status`, apply): ADDED requirements in `wishem/architecture/diagrams` (the entity diagram of the task facts in `.wishem/tasks.json`) and `render.mjs`. Its `tasks.md` also changes `host-nodejs/src/start-construct.ts`, `host-nodejs/README.md`, `docs/designer-guide.md`, `docs/architecture/README.md`, and `workbench-app/README.md`. The second to merge rebases these files and runs `render.mjs --check`.
- #1264 (PR #1347): `docs/concepts.md` and `docs/glossary.md`. Text merge.
- The open pull requests of the milestone `[WSH] CI Stability` that touch nearby files: #1331 (#1308: `model-folder-storage.test.ts`, `model-folder-storage.controlled.test.ts`, `start-construct.test.ts`), #1322 (#1301: `workbench-app/README.md`). This change edits none of these test files. Text merge of the README.
- Open bugs: #1297 (a removal of an asset file can delete a save of a person): not changed, because a byte file is not for a hand edit and a removal removes only a hash that no value needs. #1213: see PR #1296 above. #1183 (a test of the asset watch reads the wrong write): the new keys keep `written` for asset files only, so the test does not change; the new tests wait for the write that holds their file, not for the next write.

## Facts of main (78f2dcb4)

- `modelHashes(model)` of `core` gives each hash of a `bytes` value and of an item image, with `list` (`entities` or `assets`) and `item` (the index, only for an item image).
- `readModelBytes(folder, model)` (`host-nodejs/src/model-bytes.ts`) finds the bytes of each hash: the asset files (steps 1 and 2), then `.wishem/blobs/<hash>` (step 3). It writes no file. An item image with no bytes gives a warning. Another value with no bytes gives a problem, and the start fails.
- `keepFiles` (`start-construct.ts`) writes the bytes of each asset file that the start found to the hidden store.
- The write job (`runJob` in `model-folder-storage.ts`) writes the asset files after the early definitions and before `state.json`, and removes the asset files last. The quiet read that `watch()` starts calls `requestWrite`, so a job runs after each start with no input. The job returns early when the store, the disk definitions, and the asset plan did not change.
- `addEntries` finds the bytes of a new hash of a read of `state.json` in the hidden store, then in `assets/`.
- `buildProduct` copies the product folder to `model/` with no root `.wishem/`, and `writeByteFiles` writes `bytes/<hash>` for each hash that no asset file of the copy gives.
- The watch of the model folder (`observe(folder, …)`) gives `false` (no read) for `assets`, `.wishem`, and the map files.

## Class diagram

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
