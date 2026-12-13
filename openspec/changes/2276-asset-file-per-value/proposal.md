---
issue: https://github.com/twin-digital/opus/issues/2276
milestone: https://github.com/twin-digital/opus/milestone/58
---

# Proposal

## Why

The storage subsystem keeps one asset file for each hash. When a tool copies the picture of asset A to asset B, B moves to the file of A, and the file that the designer knows for B goes away. A later save of that one file changes both assets. A copy and then an edit is the normal way to make a variant, so each `bytes` value of an asset must keep its own file. The hidden store (`.wishem/blobs/`) and the byte files (`bytes/`) keep one file for each hash.

## What Changes

- Each `bytes` value of an asset has its own file in `assets/`. Two values with the same hash have two files with equal bytes (rule a).
- A new file takes the name that `put` gave for its hash, else `<type label>-<8 digits of the asset UUID>`. When another value or an existing file holds that path, the name gets `-2`, `-3`, and so on (rule b).
- A value that gets a new hash keeps its path, also when a different value holds the new hash. Only the extension follows the media type (rule c).
- The storage subsystem removes an asset file only when no map entry names it (rule d).
- A save of an asset file sends `set-field` only for the values whose map entry names that file (rule e).
- With no map entry, the first value in model order takes the file with its hash. Each other value with that hash takes another unused file with the hash, else a new file by rule b (rule f).
- A map entry whose file does not exist is written again at its own path, also when a different asset file holds its hash.
- A map from an earlier version can name one path in two entries. The first entry in model order keeps the path. Each other value gets a file by rule f.
- `concepts.md`, `glossary.md`, `architecture/README.md` (with the entity diagram of the model folder), `designer-guide.md`, `agent/guide/assets.md`, the README of `command`, and the README of `host-nodejs` state the rules.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/host-nodejs/byte-storage`: one asset file for each `bytes` value of an asset; names, removal, the start, and the watch follow rules (a) to (f).
- `wishem/workbench/import`: two imports of the same file give two assets with two asset files.
- `wishem/workbench/change-undo`: one save of an asset file changes the value of that file only.
- `wishem/architecture/diagrams`: in the entity diagram of the model folder, an `AssetFile` holds the bytes of exactly one `FieldValue`.

## Impact

- `@thrashplay/wishem-host-nodejs` (private): `src/asset-files.ts` (the file table), `src/model-bytes.ts` (the start), `src/model-folder-storage.ts` (the scan of the watch), and their tests.
- `nodejs/wishem/docs`: `concepts.md`, `glossary.md`, `architecture/README.md`, `architecture/render.mjs` and the two SVG files of the entity diagram, `designer-guide.md`. Also `command/README.md` and `agent/guide/assets.md`.
- `@thrashplay/wishem-workbench-app` (private): the UI guide test `tests/import-files.guide.spec.ts` expects one shared file after two imports. The test changes to one file for each import. No source file of the package changes.
- Bug #2272 concerns `readModelBytes` (the requirement "A file that changed while no construct ran is a new version"). This change does not fix it. D2 and D3 keep the path of a changed file (its hash differs from `state.json`) as the file of its entry. The change that lands second rebases on the start code of the first.
- No public API changes. No new package and no new dependency.
- A project folder with shared files gets one file for each value at its first write job. No file of a value is lost.
