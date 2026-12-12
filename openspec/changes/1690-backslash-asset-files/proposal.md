---
issue: https://github.com/twin-digital/opus/issues/1690
milestone: https://github.com/twin-digital/opus/milestone/52
---

# Proposal

## Why

When one entry of `asset-files.json` has a path with `\` (for example `assets/a\b.png`), the start ignores the full map. Each other asset file then loses its entry: a missing file gets a new name, and a file that changed while no construct ran is not found. The start must leave out only the entry with the refused path. The host and core also hold two copies of the path rule (#1688). The spec does not state what a start does with two asset files that hold the same bytes (#1691).

## What Changes

- `@thrashplay/wishem-core` exports the path rule of an asset file: `isAssetFilePath(path)`. The part of the asset files uses it.
- `@thrashplay/wishem-host-nodejs` uses `isAssetFilePath` when it reads `asset-files.json` and when it makes the part of the asset files. It has no copy of the rule.
- At the start, the storage subsystem leaves out each map entry whose path is not `assets/<name>`, and keeps each other entry. The terminal shows one warning for each entry that it leaves out. The read of the asset files for the tools (`assetFilesByHash`, `createModelBytesReader`) gives the good entries of such a map, with no warning. A product build and a product run use this read. A map that is not JSON of the form of the map stays not valid as a whole.
- The spec states that a start keeps one of two asset files with the same bytes, and removes the other. A test confirms the current behavior. The code of this behavior does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/host-nodejs/byte-storage`: the map of the asset files leaves out only an entry with a refused path, with a warning; a value with no map entry gets the scenario of two asset files with the same bytes.

## Impact

- `nodejs/wishem/core`: `src/asset-files-part.ts`, `src/index.ts`, `README.md`, and their tests.
- `nodejs/wishem/host-nodejs`: `src/asset-files.ts`, `src/model-bytes.ts`, `src/model-files.ts`, `README.md`, and the tests `src/asset-files.test.ts`, `src/model-bytes.test.ts`, `src/model-files.test.ts`, `src/start-construct.bytes.test.ts`.
- The format of `asset-files.json` does not change. No package and no dependency is added or removed.
