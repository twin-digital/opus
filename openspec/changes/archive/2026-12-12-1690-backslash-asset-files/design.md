# Design

## Context

- `parseAssetFileMap(text, values)` in `host-nodejs/src/asset-files.ts` gives `undefined` for the full map when one entry has a path that `SAFE_PATH` refuses. `readModelBytes` (`host-nodejs/src/model-bytes.ts`) then prints `the map of the asset files is not valid, so it is ignored` and finds each file by its hash only. A map entry of a missing file, or of a file that changed while no construct ran, is then lost.
- `parseAssetFileMap` also reads the map in `assetFilesByHash` (`host-nodejs/src/model-files.ts`). It uses `?? []` and prints no warning. Today a map with one refused entry gives no asset file path. After D2, `assetFilesByHash` gives the good entries of that map, with no warning. `createModelBytesReader` (subpath `@thrashplay/wishem-host-nodejs/model-files`) uses it. Its callers are `product-build/src/build/build-product.ts`, `product-build/src/run/product-process.ts`, `three-renderers/src/sample-construct.ts`, and `pixi-page/tests/sample-construct.ts`. A product build then reads the asset files of the good entries.
- `SAFE_PATH` (host-nodejs) and `ASSET_PATH` (`core/src/asset-files-part.ts`) are the same rule `/^assets\/[^./\\][^/\\]*$/` in two copies. `groupPaths` checks each path with `assetFilesProblems({ [asset]: [path] })`.
- Two map entries of the same hash with two files: the start puts both paths in the file table. `createFileTable(...).plan` gives one path for each hash (the first path of the file table with that hash, in the order of the map). `removes` holds each path of the file table that no value uses, so the first write job removes the other file. The spec requirement "Each bytes value of an asset has an asset file" says "Values with the same hash SHALL share one file", so this behavior is correct and stays.

## Goals / Non-Goals

**Goals:**

- One path rule, exported by core, used by core and host-nodejs.
- A refused path drops only its own entry, with one warning for each entry.
- A scenario and a test state the behavior of two asset files with the same bytes.

**Non-Goals:**

- No change of the map format, of the names of new asset files, or of `plan`.
- No warning in `assetFilesByHash`: it is a read for the tools and gives no warning. Its result changes as stated in "Context".
- A file in `assets/` with a refused name stays a file that no asset has (requirement "A file in assets that no asset has is ignored").

## Decisions

### D1: Core exports the path rule

`core/src/asset-files-part.ts` exports `isAssetFilePath(path: string): boolean`, which tests `ASSET_PATH`. `assetFilesProblems` calls it in place of `ASSET_PATH.test`. The barrel `core/src/index.ts` exports it next to `assetFilesProblems`. The core README section "The part of the asset files" names it, with one example line for a good path and one for a path with `\`.

Alternative: export the regular expression. Rejected: a `RegExp` with flags can keep state (`lastIndex`), and a function is the smaller contract.

### D2: The map read leaves out an entry with a refused path

`parseAssetFileMap` gets a third, optional parameter `onRefused?: (path: string) => void`. For an entry whose four fields are strings and whose path fails `isAssetFilePath`, it calls `onRefused(path)` and goes to the next entry. It gives `undefined` only for text that is not JSON, a `files` that is not a list, or an entry with a field that is not a string (unchanged). The check of the path comes before the check that the entry names a value of the model, so each refused entry gives a call, also an entry of a value that does not exist.

`readModelBytes` passes a callback that adds one warning for each call:

```ts
{ severity: 'warning', message: `the path "${path}" is not a path "assets/<name>", so its entry is ignored`, path: [], source: MAP_FILE }
```

`rawList` (the raw list for the index of a missing entry) stays the full list of the file, so the index of a missing entry is its place in the file. `assetFilesByHash` passes no callback, so it leaves out a refused entry with no warning. Its doc comment states this. `SAFE_PATH` is removed.

Alternative: return `{ entries, refused }`. Rejected: each caller changes, and `assetFilesByHash` does not use `refused`.

### D3: groupPaths uses the rule

`groupPaths` keeps an entry when `isAssetFilePath(path)` is true. The asset IDs come from the values of a model that the store checked, so they are not empty. The import of `assetFilesProblems` in `host-nodejs/src/asset-files.ts` goes away.

### D4: Two asset files with the same bytes

No code change. The new scenario "Two asset files with the same bytes" states the current behavior: the file of the first map entry stays, the other file is removed by the first write job, and both entries name the kept file. The hidden store keeps the bytes, so no bytes are lost.

## Interfaces

Owner `@thrashplay/wishem-core` (new export):

```ts
/**
 * Whether a path is `assets/<name>`, with no folder, no `\`, and no `.` at the start of `<name>`.
 */
export const isAssetFilePath: (path: string) => boolean
```

Owner `@thrashplay/wishem-host-nodejs` (internal; the root entry does not export it):

```ts
export const parseAssetFileMap: (
  text: string,
  values: readonly AssetValue[],
  onRefused?: (path: string) => void,
) => AssetFileEntry[] | undefined
```

## Examples

The start of a product whose map has `assets/a\b.png` for one entry and `assets/ring-two.png` (missing, with bytes in the hidden store) for another:

```text
wishem: warning in /home/me/game/model/asset-files.json: the path "assets/a\b.png" is not a path "assets/<name>", so its entry is ignored
wishem: /home/me/game/model/assets/ring-two.png does not exist, so it is written again from the hidden store
```

A map with `"files": 3` gives the warning of a map that is not valid, as before:

```text
wishem: warning in /home/me/game/model/asset-files.json: the map of the asset files is not valid, so it is ignored
```

## Package Impact

| Package                                       | Published | Bump  | Why                                                                                                                               |
| --------------------------------------------- | --------- | ----- | --------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`                     | private   | minor | New export `isAssetFilePath`.                                                                                                     |
| `@thrashplay/wishem-host-nodejs`              | private   | patch | A start leaves out only a map entry with a refused path, with a warning. `assetFilesByHash` gives the good entries of such a map. |
| Each package that depends on host-nodejs (13) | private   | patch | Their start of a construct and their read of the asset files get the fix: see the list in Task 1.                                 |

The other dependents of core get no bump: a new export changes no behavior of theirs. Task 2 changes no code and adds an empty changeset.

## Rules of the tests

- Each new test fails before its code change. Task 2 changes no code: its implementer breaks `plan` on purpose (for example, `removes` gives `[]`), shows the failing run, and restores the code.
- The start tests use the helpers of `describe('at the start, state.json is the truth')` in `host-nodejs/src/start-construct.bytes.test.ts` (`makeProduct`, `put`, `blob`, `start`, `writeAfter`, `lines`). They run a real `startConstruct` on a folder in the temporary folder, so they test `readModelBytes`. `model-folder-storage.assets.test.ts` gives `firstBytes` by hand and does not read the map, so it is not the place for them.
- A path with `\` is a JSON string `"assets/a\\b.png"` in the map file. Do not make a file with that name.

## The test guide

The expected results are the results after the change, except where a step says "on `main`". Each step uses the repository root as the working folder and Node.js 26, and runs in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. On `main`, add only the test of scenario "An entry with a path that is not valid" and run `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/start-construct.bytes.test.ts -t "path that is not valid"`. Expected on `main` (the old code of `asset-files.ts`, `model-bytes.ts`, and `model-files.ts`): the test fails with `AssertionError: expected [] to deeply equal [ Array(1) ]`, because the map is ignored as a whole and the line of the refused path does not come.
2. After Task 1, run the same command. Result: the test passes. The terminal lines of the test hold the warning of `assets/a\b.png` one time and the line of `assets/ring-two.png`.
3. After Task 2, run `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/start-construct.bytes.test.ts -t "same bytes"`. Result: the test passes, `assets/` holds only `ring.png`, and the first write job removed `assets/ring-copy.png`.

These steps are automated tests that wait for no signal of a process and start no server, so they need no hold point. The waits use the limits of the helpers of the file (each limit at least 3 times the expected time, below the test timeout). Run each new test 5 times: 3 plain, 2 under load.

## Open Bug issues on the same files

- #1689 (the closed asset select cuts the short ID): a UI issue, not changed.
- In-flight change `1650-import-jpeg-webp` names #1691 in its ledger. This change closes #1691 through #1690; that change does not need an edit.

## Risks / Trade-offs

- [A hand edit puts a path with a folder in the map] → The entry is left out with a warning, and the value is found by its hash. The first write job writes the map with a good path.
- [Many refused entries give many warnings] → One warning for each entry is the rule of the issue; a map has one entry for each `bytes` value, so the count is small.

## Migration Plan

No migration. The map format does not change. A map that the old code ignored is now read, except its refused entries.
