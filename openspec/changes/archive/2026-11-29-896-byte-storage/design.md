# Design

## Context

See `proposal.md` for the reason. The marker issue #894 gives the decisions of the owner (**Agreed**), the **Proposed** items, and four open questions. The issue #896 gives the scope of this change. Its two comments from #895 ask this change to plan the extension point of the store for a hash that has no bytes, and to normalize a media type before `acceptsMediaType`.

`main` has #895, #843 (scripts in the product construct), #844 (the reload of a script), and #874 (the tool server of the agent), commit 37173325. Their archives are in `openspec/changes/archive/` (`2026-11-29-843-scripts-product-construct`, `2026-11-29-844-script-reload`, `2026-11-29-874-agent-tool-server`). Each name of #843, #844, or #874 in this file is the name of the code of `main`. The facts below come from the code of `main`:

- The model has `assets`. A `bytes` value is a string `sha256-<64 hex digits>` (`isBytesHash`). A `bytes` field has `accept`. `acceptsMediaType(accept, mediaType)` compares only `<type>/<subtype>` in lowercase with no parameters, and does not normalize (`core/src/media-types.ts`).
- The store of `core` is a model subsystem. Its `apply(part, input, context)` gets `context.read()`. `applyTo` of `hub/src/hub.ts` gives in it the new parts of the model subsystems that are earlier in the order of the hub and the current parts of the later ones (`hub/src/types.ts`, `ApplyContext`). The store of `main` does not use `context`. The update subsystem gives `context` to the store that it wraps (`update/src/update.ts`).
- `startConstruct` (`host-nodejs/src/start-construct.ts`) makes the hub with `[createStore(store), createStore(product), ...subsystems]` and one storage subsystem for each model folder (`attachModelFolderStorage`). `ConstructOptions` has no test option of the storage subsystem.
- The storage subsystem (`host-nodejs/src/model-folder-storage.ts`) watches the model folder by name (not recursive) and the folder `definitions`. Each event of the model folder watcher (each name, also the name of a temporary file) schedules a read of `state.json` and the definitions after a quiet time of 50 milliseconds, and the read sends one `replace-model`. The option `first` is the first `Model`. `synced` is the folder of the last read or write, and `disk` holds its definitions.
- The write job of #874 (`write` in `model-folder-storage.ts`) writes the definition files and `state.json` in steps (`Step`: `definition`, `state`, `remove`): first the added definitions and the changed definitions that remove no field (`early`, in the order of `orderSteps`), then `state.json`, then the changed definitions that remove a field and the removals of definition files (`late`). Each step uses `writeAtomic` (a temporary file `.<name>.<8 hex>.tmp` in the same folder, and a rename). `known` holds the folder after each step, so a read in the middle of a job (`overlapped`) that finds a known folder sends no input. While a job waits between two steps, a read runs in `windowReads`. `checked` holds the store and `disk` of the last complete job, and a job with the same store and `disk` returns at once. The hold (`held`, the line `the definitions of the store differ from the files in definitions, so state.json is not written`) starts only when a write of an `early` step fails, for example in a read-only `definitions` folder. The spec `wishem/host-nodejs/model-folder` gives the order ("The storage subsystem writes in an order that keeps the model folder correct").
- A product construct (`construct-manager/src/product-construct.ts`) has the parts `time`, `update`, and `store`: `createProductHub` makes `[createTime(…), ...createUpdate({ store: createStore({ model }), scripts | library })]`. The construct manager sends each change of the part `product` as part inputs (`productChanges`), and replays the changes after the `hub/rewind` of a step back in a second batch (`construct-manager.ts`, `stepBack`).
- The update subsystem (`update/src/update.ts`): `UpdateOptions` has `store`, `scripts`, and `library`. `runHandlers` makes the lookups with `createLookups(model, propMapOf)` for each input, makes them again after each write of a handler, and applies each write with `store.apply(model, writeInput(input, write), context)`, with the `context` of the input. The wrapped store applies the input and then the `writes` of the part `update`, also with `context`.
- `@thrashplay/wishem-scripts`: `ScriptContext` (`src/types.ts`) is frozen and holds `event`, `self`, `random`, and the four lookups of `Lookups` (`entity`, `component`, `components`, `entitiesWith`), which `createLookups(model, propMapOf)` of `src/lookups.ts` makes. No lookup reads a part other than the store. `checkScripts(sources)` (`src/check.ts`) checks the scripts of a bundle, and `loadScriptSet(folder)` (`src/node.ts`) loads a folder.
- A product construct process (`construct-manager/src/product-construct-process.ts`) gets the IPC message `start` with `id`, `model`, `running`, `stepMs`, and `productScripts`, and loads the scripts itself. It runs with `--permission` (`scriptProcessOptions` of `src/script-process.ts`). Its read paths are the folder of `construct-manager`, the folder of each package of the closure of its `dependencies`, and the product scripts folder, and no model folder (D18 of #843). `childProcessLauncher({ productScripts })` forks it and starts a reaper (`src/reaper.ts`) next to it. `inProcessLauncher({ scripts, productScripts, onScriptsScan })` runs a product construct in the test process. `checkProductScripts` loads the product scripts in a short check process.
- #844 watches the product scripts folder in the product construct process (`watchScripts` of `scripts/src/watch.ts`, `watchProductScripts` of `construct-manager/src/watch-product-scripts.ts`). This watch shares no file and no option with the watch of `model-folder-storage.ts`.
- The tool server of the agent (#874, `agent/`) reads the parts `store` and `product` through a port of the workbench construct and sends store inputs (`agent/src/tools/`). `query` (`src/tools/query.ts`) gives the definitions and the entities of a target and no asset (spec `wishem/agent/tool-server`, "The tool query gives the keys of each field and no asset"). A change tool gives the result of the store. The guide topics are in `agent/guide/`: `script-api.md` gives the context of a handler with "four lookups", and `model-contract.md` gives the field type `bytes` and the files of a model folder.
- `wishem new` writes the `.gitignore` `.wishem/` and `build/` at the root of a project (`workbench-archive/src/launcher/new-project.ts`). A pattern with only a trailing slash matches a folder of that name at each level, so git ignores `product/model/.wishem/` and `workbench/model/.wishem/`. Git holds `asset-files.json` at the root of a model folder (D6). The blueprint calls `.wishem/` the cache of the workbench (`docs/glossary.md`, **Project folder**; `docs/concepts.md`; `workbench-archive/src/launcher/workbench.ts` writes `<project>/.wishem/vite`).
- `buildProduct` (`product-build/src/build/build-product.ts`) copies the whole product folder into `model/` of the build with `cp`. A build has two bundles (#843): `run.mjs` (the product process, `src/run/main.ts`) and `construct.mjs` (the construct process, `src/run/construct.ts`). `run.mjs` starts `construct.mjs` with `--permission` and one read path, the build folder (`src/run/construct-options.ts`). The construct process calls `startProductProcess` (`src/run/product-process.ts`), which reads `model/` of the build and starts the product construct. `product-process.ts` imports `readModelFolder` and `withSource` from the root entry of `host-nodejs`, and `construct-manager/src/product-construct.ts` imports `serveHub` from the root entry of `host-nodejs`. `ProductBuild.modules` holds `page`, `run`, and `construct`. The builder writes `THIRD-PARTY-NOTICES.txt` from the modules of the bundles.
- The workbench archive lists each third-party dependency of the Wishem packages that it bundles (`workbench-archive/src/archive/packages.ts`), so a new dependency of `host-nodejs` goes into the archive with no change of the writer.
- No package of the repository reads the size of an image. The catalog of `pnpm-workspace.yaml` has no image library. `image-size` 2.0.2 gives `imageSize(input: Uint8Array)` with `width`, `height`, `type`, and `orientation`. It throws a `TypeError` or a `RangeError` for bytes that it does not know, detects 20 types (also `bmp`, `tga`, `ico`, `psd`, `tiff`), and gives the type strings `png`, `jpg`, `gif`, `webp`, and `svg`. It throws `TypeError: Invalid SVG` for an SVG with no `width`, no `height`, and no `viewBox`, and finds an SVG only when the `<svg` tag is in the first 1000 bytes.

#845 (scripts in the workbench) is in apply on the branch `origin/worktree-845-workbench-scripts`, from `main` with #844 and with no #874. "Changes of the same files" gives each file and requirement that the two changes share.

The later changes of the milestone use this change: #897 serves `read` of `Construct.bytes` over HTTP and serves the bytes of a product build; #898 and #899 draw an image; #900 calls `put` for a dropped PNG and gives the name of the file; #901 calls `put` for an image of the agent and gives a name. This change does none of their work.

## Goals / Non-Goals

**Goals:**

- Each **Agreed** item of #894 that belongs to the bytes, the byte index, and the storage is a requirement (the table "What the Agreed items give").
- The bytes of each hash are in the hidden store before an input names the hash, and each store that `startConstruct` makes refuses a hash with no bytes.
- A person can open, edit, and save the image of an asset, and an undo gives back the old image in the file.
- A copy of a project with no `.wishem/` (a clone of a git repository) starts with a correct model: `state.json`, `assets/`, and `asset-files.json` are sufficient.
- A person can edit an asset file in an image editor also while no construct runs. The next start sends the new bytes as a new version.
- A script reads the media type, the size, the width, and the height of the bytes of a hash.
- A product build of a product with an asset starts, and its store accepts its model.
- The later changes get one API for the bytes: `put` and `read` of `Construct.bytes`.

**Non-Goals:**

- The serving of bytes over HTTP, `bytesUrl`, and the serving of the bytes of a product build (#897).
- The removal of old bytes from the hidden store (#902).
- The import of a dropped file, and a change of the name of an asset file in the workbench (#900).
- A copy of a file into `assets/` as an import. Such a file gets a warning and no asset (see D8).
- A rename of an asset file by a person while the construct runs. The watch writes the old file again and gives the warning of D8 for the new name.
- A rename of an asset file by a person while no construct runs. The start writes the file again at the path of its entry from the hidden store, and gives the warning of D8 for the new name. When the hidden store does not have the bytes, the start gives a problem for the path of its entry (D9).

## What the Agreed items give

| **Agreed** item of #894                                                                     | Where                                                                                                                 |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| The storage subsystem keeps a byte index: media type, size, width and height of an image    | `wishem/core/byte-index`; D1, D3; the storage subsystem is its only writer (D8, D11)                                  |
| The byte index is a part of the joined state; a script, a view, and the agent read it       | D1 (workbench construct), D13 (each product construct), D16 (the lookup `bytes` of a handler)                         |
| The byte index holds no address and no path                                                 | "The byte index is a model subsystem that holds one entry for each hash"                                              |
| The model and the record hold only hashes                                                   | D1: the input `add` holds the entry, not the bytes; D11: the name of `put` is not in the record                       |
| The current bytes of each asset as a file with a readable name (`assets/iron-ring.png`)     | `wishem/host-nodejs/byte-storage` "Each bytes value of an asset has an asset file", D5, D6                            |
| The earlier versions in a hidden store by hash (`.wishem/blobs/<hash>`)                     | "The hidden store keeps the bytes of each hash", D4                                                                   |
| Undo restores the file from the hidden store                                                | "A change of a value writes its asset file" (a rewind), D7                                                            |
| A save of an asset file: the watch finds the bytes, calculates the hash, and sends an input | "The storage subsystem watches the asset files", D8                                                                   |
| A new version keeps the ID of the asset and gets new bytes                                  | D8: the save sends `set-field` on the `bytes` field; the asset keeps its ID                                           |
| A renderer draws the media types that it knows                                              | D3: each entry has a normalized media type that a renderer of #898 and #899 compares                                  |
| A script, a view, and the agent can read the size of an image without the bytes             | D16 (a script), D13 (a view of `play` reads the part `bytes`); #901 gives the agent the entries through `query` (D19) |

The items of the serving, the renderers, the import, the assets section, and the tools belong to #897 to #901.

## Approaches

1. **The byte index in the store part.** The model holds a key `bytes` with the entries. This changes the **Agreed** form of the model (definitions, entities, assets) and puts I/O facts in the authored state, which the workbench writes to `state.json`. Rejected.
2. **A gate in the storage subsystem only.** The storage subsystem checks the hashes of its own inputs. A client of the link, the construct manager, and a script send inputs past it, and the store accepts a hash with no bytes. Rejected.
3. **A byte index model subsystem, and a store that reads it (selected).** The byte index is a part of the joined state, so the record, the rewind, and the replay hold it. The store reads the part through `context.read()` of the same input, so it stays a pure function of its inputs and of the earlier parts. Each input from each source is checked in one place.

## Decisions

Each decision here (D1 to D19) is a decision of the lead agent, not of the owner. None is **Agreed**. Each one obeys the **Agreed** items of #894.

### D1. The byte index is a model subsystem of core

`createByteIndex({ id, entries? })` of `core` makes a model subsystem whose part is `Readonly<Record<string, ByteEntry>>`, with one key for each hash. An entry is `{ mediaType, size, width?, height? }`: the **Proposed** JSON form of #894, with `width` and `height` only for bytes with a known picture size (settled). The one input is `<id>/add` with `{ hash, ...entry }`. An entry of a hash does not change: the same entry again gives the same part, and a different entry is refused (the content of a hash does not change). The part is frozen, and an `add` keeps each other entry as the same object.

The IDs: `bytes` for the store `store`, and `product-bytes` for the store `product` of the workbench construct; `bytes` in a product construct. Each model folder has its own hidden store, so each store has its own byte index.

The first part holds only the entries of the hashes that the first model names (D9). An entry comes into the part later only through an input: a save (D8), a read of `state.json` (D10), `put` (D11), or the construct manager (D13). Thus the part grows with the model and the inputs of the session, not with the history in the hidden store. A rewind to an earlier hash of the session finds the entry in the part, because the `add` of that hash is before the input that set the hash.

- Alternative: one byte index for the two stores of the workbench construct. Rejected: a hash of the product would then pass the check of the store `store` with no bytes in the model folder of the workbench, and the product folder must start alone (`wishem/workbench/mount`).
- Alternative: the byte index in an I/O subsystem. Rejected: R1 puts all state in model subsystems, and the joined state must hold the index (**Agreed**).
- Alternative: a first part with an entry for each file of the hidden store. Rejected: the start then reads and hashes each earlier version, and each `welcome`, each IPC message `start`, and each checkpoint holds them. After a new start the record is empty, so no undo needs an earlier version.

### D2. The gate of the store: the option byteIndex (the extension point of #895)

`createStore({ id, model, byteIndex })` takes the ID of a byte index. After each input, the store with a byte index calls `bytesProblems(next, context.read()[byteIndex], byteIndex)` of `core` on the new part, and refuses the input when it gives a problem. The check covers each `bytes` value of the entities and of the assets, also of `replace-model` and of a tick of the update subsystem, which gives its `context` to the store. When the joined state has no part with the ID `byteIndex`, the store refuses the input with a problem that names the byte index.

The code that makes the hub puts the byte index earlier than the store. Then `context.read()` gives the new part of the byte index of the same input. The hub does not check this order: a byte index after the store gives its current part, with no refusal. `startConstruct` and the product construct make the order, and their tests check the order of the parts.

The store stays a pure function: the byte index is an earlier part of the same joined state, and the record holds its inputs. Thus "The same inputs give the same model" stays true when the two hubs have the same parts before the store (`wishem/core/store`, MODIFIED).

- The store with no option does not check. Each test and each consumer of `main` that makes a store keeps its behavior: the three renderers, the sample construct, and each unit test.
- The check runs on the whole new part. Reason: one rule for each input type, and a model of the size of a product has a small number of `bytes` values.
- Alternative: a new hook of the hub before a model subsystem. Rejected: the hub has `ApplyContext` already, and a hook would add a new concept to the hub for one check.
- Alternative: check only the values that the input changed. Rejected: it needs a rule for each input type, and `replace-model` changes all values.

### D3. The media type: normalized, and found from the bytes

`normalizeMediaType(text)` of `core` removes each parameter (`;` and the text after it), removes the spaces at the two ends, and changes the text to lowercase. It gives `undefined` when the result is not `<type>/<subtype>`. Each writer of an entry calls it (the note of #895 on #896). The byte index refuses an entry whose media type is not in this form.

The storage subsystem finds the entry with `describeBytes(data, hint)` of `host-nodejs`:

1. `describeBytes` calls `imageSize` of `image-size` in a `try`. It catches each error. It keeps the result only when its `type` is in this table:

   | `type` of `imageSize` | Media type      |
   | --------------------- | --------------- |
   | `png`                 | `image/png`     |
   | `jpg`                 | `image/jpeg`    |
   | `gif`                 | `image/gif`     |
   | `webp`                | `image/webp`    |
   | `svg`                 | `image/svg+xml` |

   Each other type (`bmp`, `tga`, `ico`, and so on) is not kept. The entry gets `width` and `height` only when the two values are positive integers. Else the entry has no `width` and no `height`.

2. When `imageSize` throws or gives no kept type, `describeBytes` calls `SVG.validate` of `image-size/types/svg`. When it gives `true`, the media type is `image/svg+xml`, with no `width` and no `height` (an SVG with no size and no `viewBox`).
3. Else the media type is the normalized media type of the writer (`put`), when it is not one of the five above.
4. Else, for a saved asset file, the media type of its extension (`.wav` `audio/wav`, `.ogg` `audio/ogg`, `.mp3` `audio/mpeg`), when it is not one of the five above.
5. Else `application/octet-stream`.

A media type of the five images comes only from the bytes. Thus text saved in `iron-ring.png` is `application/octet-stream`, and the store refuses it for a field that accepts `image/*`. Random bytes that `imageSize` finds as `tga`, and a BMP with the width 0, are `application/octet-stream` with no `width` and no `height`.

The `width` and the `height` of a JPEG are the values of `imageSize`. `describeBytes` does not swap them for the EXIF orientation. A renderer of #898 or #899 that turns a picture for its orientation reads the bytes.

- Alternative: a parser of our own for the five formats. Rejected: SVG needs an XML parser, and `image-size` has no dependencies and is the common library for this job. It goes into the catalog (`image-size` 2.0.2).
- Alternative: the media type of the extension for each file. Rejected: an image editor can save a JPEG in `iron-ring.png`, and the renderers need the real type.
- Alternative: keep each type of `imageSize` with a media type. Rejected: random bytes can then be an image, and the renderers know only the five types.

### D4. The hidden store

- The bytes of a hash are in `.wishem/blobs/<hash>` of the model folder, for example `.wishem/blobs/sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228`. The file name is the hash, so a reader needs no index file.
- The hidden store is a local cache of the bytes, in the cache folder `.wishem/` of the workbench. The `.gitignore` of `wishem new` ignores it, as it ignores the other files of the cache. No file that the start needs is in `.wishem/`. The start needs only `state.json`, `definitions/`, `assets/`, and `asset-files.json` (D6, D9). The hidden store holds the earlier versions for an undo, and the bytes of a `bytes` value of an entity, which has no asset file.
- A write uses a temporary file in `.wishem/blobs/` and a rename, so that a reader never gets part of a file. A hash that has a file is not written again.
- The storage subsystem writes the bytes before it sends the input that names the hash (the **Proposed** item of #894, settled). The gate of D2 then refuses each other order.
- The storage subsystem never changes or removes a file of the hidden store. #902 removes old bytes.
- The storage subsystem does not watch `.wishem/`. An event of the model folder watcher for the name `.wishem`, `assets`, or `asset-files.json`, or for a temporary file of the map (a name that starts with `.asset-files.json.`), schedules no read of `state.json` (D8). The watch of `assets/` ignores each name that starts with `.`.

### D5. Question 1 of #894: the name of an asset file

An asset has no label: the **Agreed** form is an ID and an ordered list of components, and #895 (D1) gave it no key for a name. Thus the readable name is a fact of the storage, as the name of a definition file is (`wishem/host-nodejs/model-folder`, "The name of a definition file has no meaning").

- **The source of the name.** `put(data, { name })` gives a name for a hash. #900 gives the name of the dropped file (`iron-ring.png` gives `iron-ring`), and #901 gives the name that the agent selects. The storage subsystem keeps the last name of each hash in memory (D6). When a hash gets its first file, the name is the name of that hash. With no name, it is the label of the component type and the first eight hexadecimal digits of the UUID of the asset of the first value with that hash: `image-5f0e1d2c`.
- **The form.** The storage subsystem changes the name to lowercase, changes each run of characters that are not a letter or a digit to one hyphen, removes the hyphens at the two ends, and keeps at most 64 characters. An empty result uses the name with no `put` name. A name that is a reserved device name of Windows (`con`, `prn`, `aux`, `nul`, `com1` to `com9`, `lpt1` to `lpt9`) gets the suffix `-asset`: `con` gives `con-asset`. The extension follows the media type (the table of the spec).
- **Two names that are the same.** When a path is in the file table (D6) for a different hash, or a file of that path exists, the storage subsystem adds `-2`, `-3`, and so on, before the extension: `iron-ring.png`, then `iron-ring-2.png`.
- **Two values with the same hash share one file.** The file of a value is the file whose bytes have the hash of the value. Thus two `bytes` values of assets with equal bytes have one asset file. This is also the rule of the start (D9).
- **The name does not change.** A new version keeps the name: when a value changes from `H1` to `H2` and no other value holds `H1`, the file of `H1` becomes the file of `H2`. When another value still holds `H1`, the file of `H1` stays, and `H2` gets a new name by the rules above, from the name of `H2` or else from the name of the file of `H1`. A new version of a different media type keeps the name and changes the extension: the storage subsystem writes the new file, then removes the old file.
- A `bytes` value of an entity has no asset file: the **Agreed** item names the bytes of each asset. Its bytes are only in the hidden store.

Reason: the name of an asset is readable when a person or the agent gives one, and it does not need a change of the **Agreed** form. No question for the owner.

- Alternative: a key `name` on the asset. Rejected: it changes the **Agreed** form of an asset, and then needs the owner.
- Alternative: a `string` field with the label `name` in a component. Rejected: the storage subsystem would then give a meaning to a label, which the model can change.
- Alternative: the ID of the asset in the file name (`iron-ring.a_5f0e1d2c.png`). Rejected: the name is longer, and a person who renames the file breaks it.

### D6. The file table and the map of the asset files

The storage subsystem keeps two tables in memory:

- `files`: the hash of each path in `assets/` that was last read from or written to it. Each path of `files` is the asset file of each value of the store that has its hash.
- `names`: the last name of each hash, from `put` (D5), and the last path of each hash that had a file in this session.

The map of the asset files is the file `asset-files.json` at the root of the model folder, next to `state.json`. Git holds it, so a clone has it. It ties each asset file to the values that it holds:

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

- The map has one entry for each `bytes` value of an asset, in the order of the model. Two values with the same hash have two entries with the same path. A `bytes` value of an entity has no entry.
- The map holds no hash. `state.json` holds the hash of each value, and the start compares it with the hash of the file (D9). Thus the two files cannot disagree about a hash.
- The write job of D7 writes the map with a temporary file and a rename, and only when its content differs from the content that the storage subsystem last read or wrote. `readModelFolder` does not read it, and it is not model data.
- At the start, `files` gets, for each entry whose file exists, the path and the hash of the value in `state.json` (D9). For a value with no entry, `files` gets the hash of the file that D9 finds by its hash. `names` starts with the path of each entry whose file does not exist and whose bytes the start found (`restores` of D9, step 1), so that the first write job writes the file at the same path. `names` holds no other entry at the start, because the record is empty after a new start.
- An entry whose asset, component, or field is not in the model (a hand edit of `state.json`, or a crash between the steps of D7) is ignored by the start, and the next write job removes it.

- Alternative: the map in `.wishem/asset-files.json`. Rejected: `.wishem/` is a local cache that the `.gitignore` of `wishem new` ignores, so a clone has no map, and the start cannot find an edit of an asset file that a person made while no construct ran.
- Alternative: the hash of each file in the map. Rejected: a second record of a hash can disagree with `state.json`. The map holds only the tie of a file to its values.
- Alternative: no map, and a search by the hash of each file. Rejected: a file that a person edited while no construct ran has a hash that no value holds, so the edit is lost. The search stays as the fallback for a value with no entry (D9).

### D7. The write job: the asset files, the map, state.json, then the removals

The write job of #874 keeps its rules: `synced`, `disk`, `checked`, one job for each burst of inputs, the steps `early`, `state`, and `late` with `known`, the reads in `windowReads`, and the hold when an `early` step fails. A job of a storage subsystem with a byte index runs the steps in this order:

1. the `early` steps of #874 (the added definitions, and the changed definitions that remove no field);
2. it gives a path to each hash of a `bytes` value of an asset that has no path in `files` (D5);
3. it writes each asset file whose hash differs from `files`, or whose file does not exist, from the hidden store, with `writeAtomic` in `assets/` (the storage subsystem makes `assets/` when it does not exist), and sets `files`;
4. it writes `asset-files.json` (D6) with `writeAtomic` when its content differs from the content that the job last read or wrote;
5. the step `state` of #874 (`state.json`);
6. the `late` steps of #874 (the changed definitions that remove a field, and the removals of definition files);
7. it removes each asset file whose hash no value of the store holds, and each old file of a changed extension, and removes it from `files`.

Steps 2 to 4 and step 7 are not items of `Step`, and `orderSteps` does not move them. They do not change the `Snapshot` that `readModelFolder` reads (the definitions, the entities, and the assets of `state.json`), so `known` stays correct, and a read of the model folder between two steps sends no input. When an `early` step fails, the job stops before step 2, as it stops before `state` on `main`. The check `checked` also compares the file table: a job with the same store and `disk` runs steps 2 to 7 when an asset file of a value is missing or differs from `files` (D8, "The file does not exist").

At the end of each run, the job calls the test option `onAssetWrite` with the paths that it wrote and removed (D18), also when it wrote nothing. A job that the hold stops (a failed `early` step) calls it with `held: true`.

A rewind is an input, so a rewind writes the old bytes to the file: "Undo restores the file from there" (**Agreed**). The order of the steps keeps the folder correct after each step (the order rule of #874 in `wishem/host-nodejs/model-folder`, which "The write order of the asset files" of `wishem/host-nodejs/byte-storage` extends). A stop or a crash between two steps leaves a folder that starts:

- After step 3, an asset file holds new bytes and `state.json` names the old hash. The start finds the file through the map as an edit, and sends its bytes (D9). The model gets the state that the job was to write.
- After step 4, the map names the same files and values, or has an entry that the start ignores (D6).
- After step 5, `state.json` is complete. An old file that step 7 was to remove gives the warning of D8 at the next start.

A value whose hash is not in the hidden store (only possible with a store with no byte index, such as a test) gets the line `wishem: the hidden store has no bytes for <hash>, so <path> is not written`, and the job continues.

### D8. The watch of the asset files

- The storage subsystem watches `assets/` by name, not recursive, as it watches `definitions` on `main`: the watch of the model folder attaches it again when `assets` appears.
- An event of the model folder watcher for `assets`, `.wishem`, `asset-files.json`, or a name that starts with `.asset-files.json.` (the temporary file of `writeAtomic` for the map) attaches the watch of `assets/` when necessary, and schedules no read of `state.json`. On `main`, each name schedules a read (`observe` in `model-folder-storage.ts`). Thus the first write of an asset file and each write of the map do not print the warnings of the model again.
- After the quiet time of `main` (50 milliseconds with no event), the read job reads each asset file of the names of the events. For each path of `files` whose hash a value of the store holds:
  - The hash equals `files`: no input (a write of D7 that comes back, or a save with no change).
  - The file does not exist: the job writes it again from the hidden store (D7, step 3), and sends no input.
  - New bytes: the job writes them to the hidden store, sends `<index>/add` when the byte index has no entry, then sends `<store>/set-field` for each value that holds the hash of `files`, in the model order. The source is the input subsystem of the storage subsystem (`files` or `product-files`). On `ok`, `files` holds the new hash.
  - The store refuses a `set-field`: the job prints each problem with the path of the file, and the line that the last correct model stays. It keeps the refused hash for the path, and does not send it again until the file has a different hash. The file is not changed.
- A file in `assets/` whose path is not in `files`, or whose hash no value of the store holds, gives one warning for each name: `no asset has this file, so it is ignored`. A missing file of a hash that no value holds is not written again. A file whose name starts with `.` is ignored with no line (the temporary files of D7 and of an editor).
- The first scan reads each path of `edits` of the start (D9, step 1), and sends its new bytes as the case "New bytes" above gives. The values of that path are the values of its entries in the map.
- At the end of each scan, the job calls the test option `onAssetScan` with the paths that it read and the inputs that it sent (D18).
- Reason for `set-field` and not `replace-model`: the save changes one value, and the construct manager then sends one `set-field` to each product construct, so the live state stays. A refusal of `set-field` names the value of the asset.

### D9. The start

`startConstruct` (with each storage subsystem) does these steps for each model folder, before the hub starts. `readModelBytes(folder, model)` of `host-nodejs` (`src/model-bytes.ts`) does steps 1 to 4 and writes no file. The builder of a product build also calls it (D17).

1. Read `asset-files.json` when it exists. A map that is not valid gives the warning `the map of the asset files is not valid, so it is ignored`, and the start goes on as with no map. For each entry that names a `bytes` value of an asset of the first model, read the file at its path:
   - The file does not exist (a person removed or renamed it while no construct ran): the value is a value with no file, and steps 2 and 3 look for the bytes of its hash in `state.json`. When the file of a different value has that hash, that file is the file of the value (D5), and the first write job writes the map with its path. Else, when `.wishem/blobs/<hash>` holds correct bytes (step 3), `restores` holds the entry, the start prints one line that names the file (the text of "Examples"), and the first write job writes the file again at the path of the entry from the hidden store (D6, `names`). Else, the start gives a problem with the source `asset-files.json` that names the path, the asset, the component, the field, and the hash (the text of "Examples"), and no problem of step 4 for that value. This is the ruling of the lead agent for the apply: the start fails only when the bytes are nowhere.
   - The hash of the file equals the value in `state.json`: the file is the file of the value.
   - The hash of the file differs from the value: the file changed while no construct ran. `edits` holds the path and the new hash, `files` holds the path with the hash of `state.json`, and the start prints one line that names the file (the text of "Examples"). The first scan of the watch sends the new bytes as the watch does (D8), so the value gets the new hash.
2. For each value of an asset that has no entry in the map (a project of an earlier version, or a lost map), hash each file of `assets/` whose name does not start with `.` and that is not the path of an entry. The file whose hash a value holds is the file of each value with that hash. When two files have the same hash, the first name in the order of the names is the file of the values. `files` holds each such path.
3. For each other hash of a `bytes` value of the first model (an asset value with no file, and each entity value), read `.wishem/blobs/<hash>` when it exists. Bytes whose hash differs from the name give the warning `the bytes do not agree with the hash, so they are ignored`. The start reads no other file of the hidden store.
4. Find the entry of each hash with bytes (D3). A hash with no bytes in a file of step 1 or 2 and no correct file in the hidden store gives a problem that names the owner (the asset or the entity), the component, the field, and the hash, with the source `state.json` (the text of "Examples"). A hash of a value whose file is an edit of step 1 gives no problem when it has no bytes: the first scan replaces it.
5. When step 1 or step 4 gives a problem, the start rejects with a `ModelError` with each problem. Else, `startConstruct` writes to the hidden store the bytes of each file of steps 1 and 2 whose hash a value holds and that the hidden store does not have, makes the byte index with the entries of the hashes of the first model that have bytes, and makes the store with the option `byteIndex`.

The order of the hub is `bytes`, `store`, `product-bytes`, `product`, and then the other subsystems. The first scan of the watch sends the new bytes of each edit of step 1, and gives the warning of D8 for each file of `assets/` that no value has. The first write job writes the file of each asset value with no file (for example after a crash between steps 3 and 5 of D7, or a file of `restores`), and writes `asset-files.json` when its content differs. A project with no map gets its map in this job.

Thus a clone of a project, which has `state.json`, `assets/`, and `asset-files.json` and no `.wishem/`, starts with the same model. A project with no map starts through the search of step 2. When a person saves an asset file while no construct runs, the next start prints the line of step 1, and the first scan sends the new bytes. A file that a person removed or renamed while no construct ran has no file at the path of its entry: the start writes it again from the hidden store with one line, and gives the warning of D8 for a renamed file. Only when the hidden store does not have the bytes does the start give the problem of step 1.

### D10. A read of state.json adds the entries of its hashes

A hand edit of `state.json` can name a hash that the byte index does not have: an earlier version, or a hash of a file that a person copied into `assets/` or `.wishem/blobs/`. Before the `replace-model`, the read job finds the bytes of each such hash in a file of `assets/` or in the hidden store, writes them to the hidden store when necessary, and sends `<index>/add`. A hash with no bytes gives the refusal of D2 and the lines of "The last correct model stays".

### D11. The bytes API

`ModelFolderStorage.bytes` and `Construct.bytes[storeId]` give `put` and `read`:

- `put(data, { mediaType?, name? })` writes the bytes to the hidden store (D4), finds the entry (D3), keeps the name (D5), and sends `<index>/add` when the byte index has no entry. It gives `{ ok: true, hash, entry }`, or the rejection of the hub (`{ ok: false, reason, problems }`, the form of `SubmitResult`) when the hub refuses the input (for example the reason `stopped`). Equal bytes give the same hash and at most one `add`.
- `read(hash)` gives the bytes of the file `.wishem/blobs/<hash>`, or `undefined` when the hash is not a content hash or the file does not exist.

#897 serves `read` over HTTP. #900 and #901 call `put` and then send `add-asset` or `set-field`. The name of `put` is not in the record (it is a fact of the storage, D5).

### D12. A storage subsystem with no byte index keeps the behavior of main

`attachModelFolderStorage` takes the options `byteIndex` (the ID of the byte index of its store) and `firstBytes` (the result of `readModelBytes` for the first model, D9). With no `byteIndex`, the storage subsystem writes no asset file and no file of the hidden store, does not watch `assets/`, and has no `bytes`. Each test of `main` that attaches a storage subsystem keeps its result. `startConstruct` always gives the two options.

A storage subsystem with a byte index and a model with no `bytes` value writes no `assets/`, no `asset-files.json`, and no `.wishem/`. Thus each model folder of the repository stays as it is.

### D13. The byte index in each product construct

A view on the stage reads `play`, and a script of #843 runs in a product construct, so `play` needs the byte index (**Agreed**: "A script, a view, and the agent can read the size of an image without the bytes").

- `ProductConstructStart`, `ProductConstructOptions`, and `ProductHubOptions` get `bytes?: ByteIndexPart`. With it, `createProductHub` makes `[createTime(…), createByteIndex({ id: 'bytes', entries: bytes }), ...createUpdate({ store: createStore({ model, byteIndex: 'bytes' }), scripts | library, byteIndex: 'bytes' })]`: `time`, `bytes`, `update`, and `store`. The byte index is directly after `time`, so that the update subsystem and the wrapped store read its new part. With no `bytes`, `createProductHub` makes the hub of `main` (`time`, `update`, `store`).
- The update subsystem applies the writes of a handler with `store.apply` and the `context` of its input (`runHandlers`), so the gate checks each write of a handler. The wrapped store gives `context` to the inner store (Context).
- A reload of #844 (`update/reload`) changes only the part `update`. The part `bytes` stays the same object.
- `createProductHub` and `startProductConstruct` import `createByteIndex` from `core`. `product-construct.ts` and `product-construct-process.ts` import `serveHub` (and the type `HubServer`) from the subpath `@thrashplay/wishem-host-nodejs/serve-hub`, so that a product construct process and `construct.mjs` load no module of `image-size` (D17).
- The construct manager gives `bytes` at the start when the workbench construct has the part `product-bytes`. Before it sends the inputs of a change of the product, and after the `hub/rewind` of a step back, it sends `bytes/add` for each entry of `product-bytes` that the part `bytes` of the product construct does not have (read through its reader port). It also sends them after an input that changes only `product-bytes`. The source is `construct-manager`.
- A rewind of the workbench can remove an entry from `product-bytes`. The product construct keeps it. Reason: a product construct has its own record, and an extra entry names bytes that exist.
- The step back replays `bytes/add` in the second batch of `main`, before the replayed store inputs, so no tick comes between them.
- The IPC message `start` of `product-construct-process.ts` carries `bytes` next to `productScripts`. `childProcessLauncher({ productScripts })` puts the `bytes` of `ProductConstructStart` in the message, and `inProcessLauncher({ scripts, productScripts, onScriptsScan })` gives them to `startProductConstruct`. A product construct process reads no file of the hidden store, so its read paths (`scriptProcessOptions`) do not change.

### D14. The test guide of #895 uses real bytes

`command/src/cli.assets.guide.test.ts` of #895 uses hashes with no bytes (the hash of empty bytes and of `abc`). With D9 and D2, `wishem start` refuses those hashes. The test writes two PNG files to `.wishem/blobs/` of its product folder before the start, and uses their hashes in place of `H1` and `H2`. The steps and the lines of the test stay the same, with the new hashes. Step 5 sends `product-bytes/add` for `H2` before `addAsset`. D2 makes the store refuse an `addAsset` with a hash that has no entry in the byte index.

### D15. The Proposed items of #894 that this change settles

- "The bytes go to the hidden store before the input that refers to them. An input that refers to a hash that the store does not have is refused." Settled by D2 and D4: the hidden store gets the bytes first, and the store refuses a hash that the byte index of its hidden store does not have.
- The JSON form of an entry of the byte index. Settled by D1, with `width` and `height` only for bytes with a known picture size.
- Open question 1 (the name of an asset file). Settled by D5.

The **Proposed** items of the sample product and the assets section stay with #898 and #900.

### D16. The lookup bytes of a handler

`ScriptContext` gets the lookup `bytes(hash)`. It gives the frozen `ByteEntry` of the hash from the part of the byte index, or `undefined` when the part has no entry, or when the product construct has no byte index. The lookup belongs to `Lookups`, so a later view of #608 can use it too.

- `createLookups(model, propMapOf, byteIndex?)` of `@thrashplay/wishem-scripts` (`src/lookups.ts`) gets the optional third argument `byteIndex?: ByteIndexPart`.
- `UpdateOptions` of `createUpdate` (`update/src/update.ts`) gets `byteIndex?: string`, the ID of a byte index that is earlier in the order of the hub. For each input, `runHandlers` reads `context.read()[byteIndex]` and gives it to each call of `createLookups` (also to the new lookups after a write of a handler). With no option, `bytes(hash)` gives `undefined`.
- The update subsystem stays a pure function of its inputs and the earlier parts, as the store does (D2).

A script can then read the size of an image, for example `context.bytes(props.image)?.width`. The interfaces of `main` that this change changes: `Lookups` and `ScriptContext` (`scripts/src/types.ts`), `createLookups` (`scripts/src/lookups.ts`), and `UpdateOptions` (`update/src/update.ts`). The guide topic `script-api` of the agent (`agent/guide/script-api.md`, "The context") names the lookup `bytes` (D19).

- Alternative: the lookup in #898 or #901. Rejected: the scope of #898 is the renderers and the scope of #901 is the tools of the agent, and no later issue of the milestone holds the scripts.
- Alternative: the whole part `bytes` in the context. Rejected: the lookups of #843 give one record for one key, and a function keeps the context frozen with no copy of the part.

### D17. A product build of a product with an asset

The builder (`buildProduct`) copies the product folder into `model/` of the build with no `.wishem/`. Thus the build holds `model/assets/` with the current bytes of each asset, `model/asset-files.json`, and no earlier version. An asset file that differs from `state.json` (an edit while no construct ran, D9), and an entry of `restores` (a missing asset file), give a problem that names the file, and the builder writes no build: a start of the construct sends the edit or writes the file first. When the model has a `bytes` value, the builder calls `readModelBytes` (D9) and writes `bytes.json` at the root of the build: the entries of the hashes of the model, in the form of `ByteIndexPart`. A hash with no bytes gives the problem of D9, and the builder writes no build (the rule of "The command does not build a product that is not correct").

The construct process `construct.mjs` holds the hub (#843). Its `startProductProcess` (`src/run/product-process.ts`) reads `bytes.json` of the build when it exists, next to `model/`, and gives its entries as `bytes` to `startProductConstruct`. The read path of the construct process is the build folder (`constructProcessOptions`), so it can read `bytes.json`, and the permission model does not change. Then its store has a byte index, and it accepts the model. With no `bytes.json`, the construct process starts as on `main`. The product process `run.mjs` does not read `bytes.json`. No process of a build writes a file or has a storage subsystem.

`image-size` does not get into `run.mjs` or `construct.mjs`. `product-process.ts` and `product-construct.ts` import only the subpaths of `host-nodejs` that do not reach `describe-bytes.ts`: `@thrashplay/wishem-host-nodejs/read-model-folder` and `@thrashplay/wishem-host-nodejs/serve-hub` (the subpath export `./*` of `main`; `format` is a subpath already). A test of `build-product.test.ts` checks that `build.modules.run` and `build.modules.construct` hold no module of `image-size`.

The serving of the bytes of a build stays in #897. A `bytes` value of an entity has no file in the build; #897 decides how a build serves it.

### D18. The known events of the asset files for the tests

- `ModelFolderStorageOptions` gets `onAssetScan(scan)` (D8) and `onAssetWrite(write)` (D7). Each one is called at the end of its job, also when the job sent nothing or wrote nothing.
- `ConstructOptions` gets `onAssetScan(store, scan)` and `onAssetWrite(store, write)`, with the ID of the store (`store` or `product`), and gives them to each storage subsystem.
- For the tests of the command, `wishem start` prints one line for each call when the environment variable `WISHEM_TEST_ASSET_EVENTS` is `1`: `wishem: test: asset scan of <store>: read <n>, sent <m>`, and `wishem: test: asset write of <store>: wrote <n>, removed <m>` (or `held`). Only a test sets the variable.
- A negative check across processes ("no input") waits for the scan line of that change with `sent 0`. A check of the content of an asset file waits for the write line of that change.

Reason: a test of a file change waits for a known event, never for a delay or a poll. The `applied` message of a rewind reaches a client before the write job writes the file, so it is not the event of a file.

- Alternative: the `onIdle` of #845. Rejected for now: #845 is not on `main`. "What to reconcile" joins them when #845 merges.

### D19. The tools and the guide of the agent

The tool server of #874 reads the model and sends store inputs through a port of the workbench construct. This change touches these tools and topics:

- The change tools `setField`, `addEntity`, and `addComponent` (`agent/src/tools/change.ts` and `entities.ts`) send a store input. With the gate of D2, the store refuses a `bytes` value whose hash has no entry, and the tool gives that problem ("A change tool sends one input and gives the result of the store", `wishem/agent/tool-server`). No code of `agent` changes.
- The guide topic `model-contract` (`agent/guide/model-contract.md`): the row of the field type `bytes` and its text say that the store refuses a hash that has no entry in the byte index of the store. The list of the files of a model folder stays: it gives the files of the model data, and the asset files and the map are not model data.
- The guide topic `script-api` (`agent/guide/script-api.md`, "The context"): the context has five lookups, and `bytes(hash)` gives the entry of a hash (D16).
- `query` (`agent/src/tools/query.ts`) gives the hash of a `bytes` value of an entity, and no entry of the byte index. It gives no asset (spec of `main`). The entries of the byte index in `query` and a tool that calls `put` are the scope of #901 ("Follow-up"). This change adds no tool and changes no tool.

Reason: the guide must agree with the code that it describes, and a refusal of the gate must not surprise the agent. The code of the tools needs no change.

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
 * `indexId` is the ID of the byte index in the problem texts.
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
// @thrashplay/wishem-scripts, src/types.ts and src/lookups.ts
export interface Lookups {
  // … the four lookups of main …
  /** The entry of the bytes of a hash, or `undefined`. */
  bytes(hash: string): ByteEntry | undefined
}
export const createLookups: (
  model: Model,
  propMapOf: (componentType: Id) => PropMap | undefined,
  byteIndex?: ByteIndexPart,
) => Lookups

// @thrashplay/wishem-update, src/update.ts
export interface UpdateOptions {
  store: ModelSubsystem<Model>
  scripts?: readonly LoadedScript[]
  /** The ID of a byte index that is earlier in the order of the hub. It gives the lookup `bytes`. */
  byteIndex?: string
}
```

```ts
// @thrashplay/wishem-host-nodejs (host-nodejs)

// src/describe-bytes.ts (new; not in the root entry)
export const contentHash: (data: Uint8Array) => string
export const describeBytes: (data: Uint8Array, hint?: { mediaType?: string; extension?: string }) => ByteEntry

// src/model-bytes.ts (new; the subpath export `@thrashplay/wishem-host-nodejs/model-bytes`)
export interface AssetFileEntry {
  path: string
  asset: string
  component: string
  field: string
}
export interface AssetFileEdit {
  path: string
  /** The hash of the new bytes of the file. */
  hash: string
}
export interface ModelBytes {
  /** The entry of each hash of the model that has bytes. */
  entries: ByteIndexPart
  /** The hash of each path of `assets/` that is the file of a value, for example `assets/iron-ring.png`. For an edit, the hash of `state.json`. */
  files: ReadonlyMap<string, string>
  /** The entries of `asset-files.json` that name a `bytes` value of the model (D6). */
  map: AssetFileEntry[]
  /** The asset files that changed while no construct ran (D9, step 1). */
  edits: AssetFileEdit[]
  /** The entries whose file does not exist and whose bytes are in the hidden store (D9, step 1). The first write job writes each file again. */
  restores: AssetFileEntry[]
  /** The missing asset files whose bytes are nowhere, and the hashes with no bytes (D9, steps 1 and 4). */
  problems: Problem[]
  /** The files of the hidden store that do not agree with their name. */
  warnings: Problem[]
}
/** D9, steps 1 to 4. Writes no file. */
export const readModelBytes: (folder: string, model: Model) => Promise<ModelBytes>

// src/byte-store.ts (new): the hidden store of one model folder
export interface PutBytesOptions {
  /** The media type that the writer knows. A media type of the bytes of an image wins. */
  mediaType?: string
  /** The name of the asset file of a hash that gets a file first, for example `iron-ring`. */
  name?: string
}
export type PutBytesResult =
  { ok: true; hash: string; entry: ByteEntry } | { ok: false; reason: RejectionReason; problems: InputProblem[] }

export interface StoredBytes {
  put(data: Uint8Array, options?: PutBytesOptions): Promise<PutBytesResult>
  /** The bytes of a hash, or `undefined` when the hidden store does not have them. */
  read(hash: string): Promise<Uint8Array | undefined>
}

// src/asset-files.ts (new)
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
  /** The result of `readModelBytes` for `first`. Necessary with `byteIndex`. */
  firstBytes?: ModelBytes
  /** For tests: called when each scan of the asset files ends. */
  onAssetScan?: (scan: AssetScan) => void
  /** For tests: called when each run of the write job of the asset files ends. */
  onAssetWrite?: (write: AssetWrite) => void
}
export interface AssetScan {
  /** The paths that the scan read, for example `assets/iron-ring.png`. */
  read: string[]
  /** The inputs that the scan sent, with their results. */
  submitted: { input: Input; result: SubmitResult }[]
}
export interface AssetWrite {
  written: string[]
  removed: string[]
  /** `true` when a failed write of a definition file stopped the job (the hold of #874). */
  held: boolean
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
export interface ConstructOptions {
  // … the options of main …
  /** For tests. `store` is `store` or `product`. */
  onAssetScan?: (store: string, scan: AssetScan) => void
  onAssetWrite?: (store: string, write: AssetWrite) => void
}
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

The IPC message `start` of `product-construct-process.ts` (`StartMessage`) carries `bytes` next to `productScripts` when the launcher gets it. `startProductProcess` of `product-build` (in the construct process `construct.mjs`) reads `bytes.json` of the build (D17).

## Data Model

The entities that this change adds: `AssetFile` (the readable file in `assets/` of the model folder), and `Bytes` in the hidden byte store. `FieldValue` and `Component` are neighbors for context. The byte index is not a store of persisted data: it is a part of the joined state, made at each start from `assets/` and the hidden store. The file table of D6 is in memory. The map of the asset files (`asset-files.json`) is a file of the model folder.

```mermaid
erDiagram
  Component ||--o{ FieldValue : "has"
  FieldValue }o--o| Bytes : "names by hash (bytes field)"
  AssetFile |o--|{ FieldValue : "holds the bytes of (bytes field of an asset)"
  Component {
    string id PK
    string Asset_id FK
  }
  FieldValue {
    string Component_id FK
    string FieldDefinition_id FK
    string hash "bytes field"
  }
  AssetFile {
    string path PK "assets/iron-ring.png"
    string hash "the hash of its bytes"
  }
  Bytes {
    string hash PK "file .wishem/blobs/hash"
  }
```

`AssetFile` is in the model folder (the entity diagram of the model folder), and the map `asset-files.json` ties it to each value. One asset file holds the bytes of one or more `bytes` values of assets with the same hash (D5). `Bytes` is in the hidden byte store (its new entity diagram). The map ties each `AssetFile` to the asset, the component, and the field of each value that it holds (D6). The start compares the hash of its bytes with the value in `state.json` (D9).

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
  class ModelBytes {
    entries: ByteIndexPart
    files: Map~path, hash~
    map: AssetFileEntry[]
    edits: AssetFileEdit[]
    restores: AssetFileEntry[]
    problems: Problem[]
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
  ModelBytes "1" *-- "1" ByteIndexPart
  ModelFolderStorage "1" *-- "0..1" StoredBytes
  Construct "1" o-- "1..2" StoredBytes
```

The life of the asset file of one hash of a `bytes` value of an asset:

```mermaid
stateDiagram-v2
  [*] --> Named: an input adds the value, the hash gets a path (D5)
  Named --> Current: the write job writes the file
  Current --> Current: an input or a rewind changes the hash, the job writes the file
  Current --> Current: a save, the watch sends set-field
  Current --> Refused: a save that the store refuses
  Refused --> Current: a save that the store accepts, or an input that changes the hash
  Current --> Missing: a person removes the file
  Missing --> Current: the watch writes the file again
  Current --> Removed: no value holds the hash, the job removes the file
  Removed --> Current: a rewind restores the value, the same path (names)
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

The path of an undo: `hub/rewind` to the sequence number before the `set-field`. The store gives `H1` again, and the byte index keeps `H2` (the `add` is before the target). The writer finds that `H1` differs from `files[assets/iron-ring.png]`, reads `.wishem/blobs/H1`, writes the file with a temporary file and a rename, writes `asset-files.json` when it differs, writes `state.json`, and calls `onAssetWrite`. The watch reads the file, finds `H1` in `files`, and sends no input. The construct manager sends `store/set-field` with `H1` to `play`.

The path of `put` (for #900 and #901):

```mermaid
sequenceDiagram
  participant A as Caller (import of #900, tool of #901)
  participant B as StoredBytes of product
  participant H as Workbench hub
  participant O as Storage product-files-writer
  A->>B: put(bytes, { name: "iron-ring" })
  B->>B: hash, describeBytes, write .wishem/blobs/hash, names[hash] = iron-ring
  B->>H: product-bytes/add (only when new)
  H-->>B: accepted
  B-->>A: { ok: true, hash, entry }
  A->>H: product/add-asset (an Image component with the hash)
  H-->>A: accepted
  H->>O: applied
  O->>O: the hash gets assets/iron-ring.png, write the file, then asset-files.json, then state.json
```

## The container diagram

The change adds one store of persisted data and two relationships to the container diagram of `main` (with the reaper, the check process, the product scripts folder, the construct process, and the reaper of a build of #843 and #844, and the tool server text of #874). New: the hidden byte stores ("Files by content hash, a local cache", `.wishem/blobs/` of each model folder), the relationship "Reads and writes [file system]" from the workbench process, and the same from the Wishem command process. Changed: the model folder and the product model folder hold the asset files (`assets/`) and the map `asset-files.json`, so the label of each relationship from the designer to them is "Edits files [text editor, image editor]", and their type is "JSON files and asset files". The product scripts folder keeps "Edits files [text editor]". Each element from the workbench process down moves 60 px down, and the diagram is 140 px wider (1020 px) and 60 px taller, so that the new arrows have lanes and the chips have a clear place. No element goes. No other process reads or writes the hidden byte stores: a product construct process, the check process, a reaper, and the construct process of a build read no file of them (D13, D17). The diagram below is the whole container level after this change.

```mermaid
flowchart TB
  designer["Designer<br/>[Person]"]
  enduser["End user<br/>[Person]"]
  subgraph wishem["Wishem"]
    page["Page<br/>[Container: React, web browser]"]
    wbp["Workbench process<br/>[Container: Node.js]"]
    pcp["Product construct process<br/>[Container: Node.js]"]
    reaper["Reaper<br/>[Container: Node.js]"]
    check["Check process<br/>[Container: Node.js]"]
    cmd["Wishem command process<br/>[Container: Node.js]"]
    model[("Model folder<br/>[Container: JSON files and asset files]")]
    product[("Product model folder<br/>[Container: JSON files and asset files]")]
    scripts[("Product scripts folder<br/>[Container: .ts and JSON files]")]
    blobs[("Hidden byte stores<br/>[Container: files by content hash, local cache]")]
    rpage["React page<br/>[Container: React, web browser]"]
    rserver["React page server<br/>[Container: Node.js]"]
    sample["Sample construct process<br/>[Container: Node.js]"]
    pixip["PixiJS process<br/>[Container: Node.js]"]
    pixipage["PixiJS page<br/>[Container: PixiJS, web browser]"]
    gapp["Godot application<br/>[Container: GDScript, Docker]"]
    grunner["Godot runner<br/>[Container: Node.js]"]
    gexport["Godot export<br/>[Container: Godot, Docker]"]
    build[("Product build<br/>[Container: files]")]
    ppage["Product page<br/>[Container: React, web browser]"]
    cproc["Construct process<br/>[Container: Node.js]"]
    reaperrun["Reaper of a build<br/>[Container: Node.js]"]
    pproc["Product process<br/>[Container: Node.js]"]
    bgodot["Godot app of a build<br/>[Container: GDScript, Godot]"]
    writer["Archive writer<br/>[Container: Node.js]"]
    archive[("Workbench archive<br/>[Container: files]")]
  end
  designer -->|Looks at - web browser| page
  designer -->|Starts and stops - terminal| wbp
  designer -->|Edits files - text editor, image editor| model
  designer -->|Edits files - text editor, image editor| product
  designer -->|Edits files - text editor| scripts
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
  wbp -->|Reads - file system| scripts
  wbp -->|Starts - child process, detached| reaper
  wbp -->|Starts - child process| check
  reaper -->|Kills - SIGKILL| pcp
  reaper -->|Kills - SIGKILL| check
  pcp -->|Reads and watches - file system| scripts
  check -->|Reads - file system| scripts
  cmd -->|Starts, stops, and reaches the hub - IPC| pcp
  cmd -->|Reads, watches, and writes - file system| model
  cmd -->|Reads, watches, and writes - file system| product
  cmd -->|Reads and writes - file system| blobs
  cmd -->|Reads - file system| scripts
  cmd -->|Starts - child process, detached| reaper
  cmd -->|Starts - child process| check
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
  pproc -->|Starts - child process| cproc
  pproc -->|Starts - child process, detached| reaperrun
  reaperrun -->|Kills - SIGKILL| cproc
  cproc -->|Reads - file system| build
  ppage -->|Gets page code - HTTP| cproc
  ppage -->|Connects to the hub - WebSocket link| cproc
  pproc -->|Starts - child process| bgodot
  bgodot -->|Connects to the hub - WebSocket link| cproc
  writer -->|Writes - file system| archive
  enduser -->|Runs - terminal| pproc
  enduser -->|Looks at - web browser| ppage
  enduser -->|Looks at| bgodot
```

The Wishem command process also reads the hidden byte store of the product folder in `wishem build` (`readModelBytes`, D17). The relationship "Reads and writes [file system]" covers it.

The system context diagram changes the label of the relationship from the designer to Wishem from "Edits the model files [text editor]" to "Edits the model files [text editor, image editor]", so that it agrees with the container level. The row of the product build in the table says that the build holds `model/assets/` and `bytes.json`, and no `.wishem/`.

The component diagram of the workbench process (with the tool server of #874 on `main`) gets the hidden byte stores outside the boundary, with the relationship "Reads and writes [file system]" from the storage subsystems. The row of the workbench construct names the byte indexes `bytes` and `product-bytes`. The row of the storage subsystems says that they keep the asset files and the hidden byte stores, and give `put` and `read`. The text of the diagram (the description of the component diagram in `render.mjs`, which says that the storage subsystems "write the definition files and state.json of each one") also names the asset files and the map.

The places in `docs/architecture/render.mjs` of `main` that Task 8 changes: the system context arrow (`contextArrow(100, 'Edits the model files [text editor]')`), the cards `cModel` and `cProduct` (`[Container: JSON files]`), the designer arrows 2 and 3 (`'Edits files [text editor]'`; arrow 11 of `cScripts` stays), the `items` of the container diagram (a new store card for the hidden byte stores, and the two relationships from `cProcess` and `cCommand`), the component `wStorage`, the stores `wModel` and `wProduct` and the lanes `WP_LANE` of the component diagram, the text of the component diagram, and the entity diagram of the model folder. The container diagram of `main` is dense (the lanes of the reapers, the check process, and the product scripts folder). The fix of #843 placed the labels with `placeLabels`, and a checker counted the lines that cross each label. Task 8 runs a label checker of its own (`.superpowers/label-check.mjs` of the worktree): for each changed SVG file, in each theme, it counts the lines that cross each label, and compares the result with the same file of `origin/main` (`git show origin/main:<path>`). Task 8 is complete only when no label is crossed that `origin/main` does not cross.

## Examples

The product folder of the test guide, after the start (the component types `Image` and `Picture` and the use of the example of #895):

```text
product/
  definitions/          (color.json, counter.json, image.json, picture.json)
  state.json            (the asset a_5f0e1d2c-… with the hash sha256-e10544b4…dd228)
  assets/
    image-5f0e1d2c.png  (75 bytes, a PNG of 2 by 2 pixels)
  asset-files.json      (the map: the path, the asset, the component, and the field of each file)
  .wishem/              (the local cache; `wishem new` ignores it in `.gitignore`)
    blobs/
      sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228
```

A product build of that folder:

```text
build/
  run.mjs  product.json  README.txt  NOTICE.txt  THIRD-PARTY-NOTICES.txt
  bytes.json            ({ "sha256-e10544b4…dd228": { "mediaType": "image/png", "size": 75, "width": 2, "height": 2 } })
  model/
    definitions/  state.json  asset-files.json
    assets/
      image-5f0e1d2c.png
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

A script of #843 that reads the size of an image (D16):

```js
export default {
  start: (props, context) => ({ width: context.bytes(props.image)?.width ?? 0 }),
}
```

A terminal session after this change (the folder names are examples):

```text
$ node nodejs/wishem/command/dist/cli.js start /tmp/896/model --product /tmp/896/product
wishem: model /tmp/896/model
wishem: product /tmp/896/product
wishem: /tmp/896/product/assets/ring.png changed while no construct ran, so its new bytes are sent
wishem: 1 component type, 1 entity
wishem: product: 4 component types, 1 entity, 1 asset
wishem: link at ws://127.0.0.1:4747/link
wishem: warning in /tmp/896/product/assets/notes.png: no asset has this file, so it is ignored
wishem: problem in /tmp/896/product/assets/image-5f0e1d2c.png: Asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the value "sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" for the field "bytes" of "Image", which is bytes of the media type "application/octet-stream", and the field accepts only "image/*"
wishem: product: the last correct model stays
```

An error case at the start: neither `assets/` nor the hidden store holds the bytes of the hash.

```text
$ node nodejs/wishem/command/dist/cli.js start /tmp/896/model --product /tmp/896/product
wishem: problem in /tmp/896/product/state.json: Asset a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f has the value "sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228" in the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a for the field "bytes" of "Image", and no asset file and no file of the hidden store holds bytes with that hash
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

- The start (D9), with the source `state.json` and the path of the value:

  ```text
  <Owner> has the value "<hash>" in the component <component ID> for the field "<label>" of "<type label>", and no asset file and no file of the hidden store holds bytes with that hash
  ```

- The start (D9), with the source `asset-files.json` and the path of the entry:

  ```text
  The asset file "<path>" of the asset <asset ID>, the component <component ID>, and the field "<label>" of "<type label>" does not exist, and no file of the hidden store holds bytes with the hash "<hash>"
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
  wishem: warning in asset-files.json: the map of the asset files is not valid, so it is ignored
  wishem: assets/ring.png changed while no construct ran, so its new bytes are sent
  wishem: assets/ring.png does not exist, so it is written again from the hidden store
  wishem: cannot write assets/iron-ring.png: <reason>
  wishem: cannot read assets/iron-ring.png: <reason>
  wishem: the hidden store has no bytes for <hash>, so assets/iron-ring.png is not written
  ```

- The test lines of `wishem start` with `WISHEM_TEST_ASSET_EVENTS=1` (D18):

  ```text
  wishem: test: asset scan of product: read 1, sent 2
  wishem: test: asset write of product: wrote 1, removed 0
  wishem: test: asset write of product: held
  ```

## UI

This change adds no screen, no component, no token, and no state. The workbench page gets the part `product-bytes` in the joined state and does not show it. #900 designs the assets section with the owner.

## Failure Modes

| Failure                                                                                 | Behavior                                                                                                                                                                                        | Recovery                                                         |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| An image editor writes an asset file in more than one step                              | The quiet time of 50 ms reads the file after the last event. A read of part of the file gives a hash that the next read replaces                                                                | The next read sends the final hash                               |
| A save of text or a format that the field does not accept                               | The store refuses the `set-field`; the problem names the file; the file and the store keep their values                                                                                         | Save a correct file, or undo the edit in the editor              |
| A person removes an asset file                                                          | The watch writes it again from the hidden store; no input                                                                                                                                       | None needed                                                      |
| A person removes `.wishem/`, or clones the project                                      | The running construct keeps its parts; the next write of a new hash writes the bytes again. A start reads the file of each entry of the map, and writes the bytes to the hidden store           | None needed for an asset value                                   |
| A project has no map (a project of an earlier version, or a lost map)                   | The start finds the file of each value by its hash (D9, step 2). The first write job writes the map                                                                                             | None needed                                                      |
| A person removes `.wishem/`, and a `bytes` value of an entity names a hash              | The start fails with the problem of D9 that names the entity, the component, and the field                                                                                                      | Restore the bytes, or change the value                           |
| A person saves an asset file while no construct runs                                    | The start finds the file through the map. Its hash differs from `state.json`, so the start prints one line that names the file, and the first scan sends the new bytes as a new version         | None needed                                                      |
| A person removes or renames an asset file while no construct runs                       | The start prints one line, and the first write job writes the file again at the path of the entry from the hidden store. A renamed file gets the warning of D8                                  | None needed                                                      |
| A person removes an asset file and `.wishem/` while no construct runs                   | The start gives the problem of D9 for the path of the entry, and does not start                                                                                                                 | Restore the file, or edit the map and `state.json`               |
| A write of a file of the hidden store fails (disk full)                                 | `put` rejects with the error, or the watch prints `cannot write`; no input is sent, so no value names the hash                                                                                  | Free space, save again                                           |
| A write of an asset file fails                                                          | The line `cannot write`; `files` keeps the old hash, so the next write tries again                                                                                                              | The next change of the store                                     |
| A crash between the write of an asset file and `state.json`                             | The file holds the new bytes and `state.json` names the old hash. At the next start, the map finds the file as an edit and the first scan sends its bytes, so the model gets the new state (D7) | None needed                                                      |
| Two saves in a short time                                                               | One read after the quiet time, with the last bytes                                                                                                                                              | None needed                                                      |
| The product construct refuses `bytes/add` or a store input                              | The manager reports the message for that construct and sends the next change, as on `main`                                                                                                      | A new start of the construct                                     |
| A client of the link names a hash of the hidden store that the byte index does not have | The store refuses it with the problem of D2                                                                                                                                                     | Save the file again, `put` the bytes again, or edit `state.json` |
| A product build of a model with a hash that has no bytes                                | The builder prints the problem of D9 and writes no build                                                                                                                                        | Restore the bytes in `assets/`                                   |

Idempotency: `put` of equal bytes writes the file one time and sends at most one `add`. `add` of an equal entry gives the same part. A write of an asset file whose hash equals `files` is skipped. A save with the same bytes sends no input.

## Package Impact

The version of each package is `0.0.0`. A break before `1.0.0` is a `minor` bump. This change adds no package and publishes no package.

| Package                                | Published | Bump  | Why                                                                                                                                            |
| -------------------------------------- | --------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`              | No        | minor | The byte index, `normalizeMediaType`, `bytesProblems`, and the option `byteIndex` of `createStore`                                             |
| `@thrashplay/wishem-scripts`           | No        | minor | The lookup `bytes(hash)` of the context of a handler (`createLookups` gets `byteIndex`)                                                        |
| `@thrashplay/wishem-update`            | No        | minor | The option `byteIndex` of `createUpdate` gives the lookup `bytes`                                                                              |
| `@thrashplay/wishem-host-nodejs`       | No        | minor | The hidden store, the asset files, the watch of the asset files, `readModelBytes`, the byte indexes of `startConstruct`, and `Construct.bytes` |
| `@thrashplay/wishem-construct-manager` | No        | minor | Each product construct holds the part `bytes`, and the manager sends the entries of the byte index of the product                              |
| `@thrashplay/wishem-product-build`     | No        | patch | A build holds `assets/` and `bytes.json` and no `.wishem/`, and its construct process gives the entries to its store                           |
| `@thrashplay/wishem-command`           | No        | patch | `wishem start` keeps the bytes and the asset files of a model folder, and refuses a start with a hash that has no bytes                        |
| `@thrashplay/wishem-workbench-app`     | No        | patch | The workbench keeps the bytes and the asset files of the product folder                                                                        |
| `@thrashplay/wishem`                   | No        | patch | The archive holds the dependency `image-size`                                                                                                  |
| `@thrashplay/wishem-agent`             | No        | patch | The guide topics `script-api` and `model-contract` name the lookup `bytes` and the refusal of a hash with no entry (D19)                       |

The packages `hub`, `clock`, `three-renderers`, `pixi-page`, the renderers, `sample-product`, `workbench`, and `docs-check` do not change, or change only tests, and get no bump.

The changesets, one for each distinct change:

1. `core` minor: the byte index, a model subsystem with one entry for each content hash, and its input `add`.
2. `core` minor: `normalizeMediaType` gives the media type of a text in lowercase with no parameters.
3. `core` minor: `bytesProblems` gives the problems of each `bytes` value whose hash has no entry, or whose media type its field does not accept.
4. `core` minor: the option `byteIndex` of `createStore`: the store refuses a hash that the byte index does not have.
5. `scripts`, `update` minor: a handler reads the entry of the bytes of a hash with `context.bytes(hash)`.
6. `host-nodejs` minor: the storage subsystem keeps the bytes of each hash in the hidden store `.wishem/blobs/`.
7. `host-nodejs` minor: the storage subsystem keeps the current bytes of each asset as a readable file in `assets/`.
8. `host-nodejs` minor: a rewind writes the asset file of each changed value again from the hidden store.
9. `host-nodejs` minor: the storage subsystem watches the asset files, and sends a new hash when a person saves one.
10. `host-nodejs` minor: `startConstruct` gives each store a byte index from `assets/` and the hidden store, and refuses a start with a hash that has no bytes.
11. `host-nodejs` minor: `Construct.bytes` gives `put` and `read` of the bytes of each store.
12. `construct-manager` minor: each product construct holds the byte index of the product.
13. `product-build` patch: a product build holds the asset files and the entries of its hashes, and no hidden store; its construct process gives the entries to its store.
14. `command`, `workbench-app` patch: `wishem start` and the workbench keep the bytes and the asset files of a model folder.
15. `workbench-archive` patch: the workbench archive holds the dependency `image-size`.
16. `agent` patch: the guide of the agent names the lookup `bytes` of a handler and the refusal of a hash that has no bytes.

The plan of this change has its own empty changeset.

## The parts of a welcome in the specs of main

After this change, each joined state of the workbench construct and of a product construct has more parts: `bytes`, `product-bytes`, and `bytes` of `play` (and of the construct process of a build with `bytes.json`). These specs of `main` list parts: `wishem/host-nodejs/cli` (play "with the parts `time` and `store`"), `wishem/host-nodejs/server` ("the parts `time` and `store`"), `wishem/workbench/start` (play, and "store and product"), `wishem/workbench/construct-list`, and `wishem/distribution/product-process` ("The hub of the product runs in the construct process": "`welcome` with the parts `time`, `update`, and `store`"). Each of these texts names the parts that the client gets and does not say "only", so it is a subset, and it stays true. This change does not modify them. Where a spec gives an exact list, it uses "only", as the MODIFIED scenario "A workbench construct with no byte index" of `wishem/workbench/construct-manager` does. The tests of `main` that assert the exact keys of a joined state get the new parts (Tasks 7 and 10): `host-nodejs/src/start-construct.test.ts` (`['store']`), `workbench-app/src/start.test.ts` (three assertions of `['constructs', 'product', 'store']` and one of `play`, `['store', 'time', 'update']`), `src/start.guide.test.ts` (the workbench and `play`), `src/start.child.guide.test.ts`, and `workbench-archive/tests/project.guide.test.ts`. The assertions of a product construct with no `bytes` (`construct-manager/src/product-construct.test.ts`, `product-construct.scripts.test.ts`, `product-construct-process.test.ts`) and of a build of the sample product (`product-build/src/build/build-product.test.ts`, `src/run/main.test.ts`, `src/run/product-process.test.ts`) stay `time`, `update`, and `store`.

## Changes of the same files

#843, #844, and #874 are on `main`, and this plan uses their code (Context). One planned change is not on `main`: #845 (scripts in the workbench), in apply on the branch `origin/worktree-845-workbench-scripts` (from `main` with #844, and with no #874). The change that merges second merges `main` first and does the edits of "What to reconcile".

| Change | Shared files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Shared requirements                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #845   | `host-nodejs/src/start-construct.ts` (#845 Task 6: `wrapStore`, `onStart`, and the link that serves after `onStart`; this change: the byte indexes, the order of the hub, `readModelBytes` before the hub, `Construct.bytes`, `onAssetScan`, and `onAssetWrite`), `src/start-construct.test.ts`, `src/model-folder-storage.ts` (#845: `onIdle`; this change: the asset steps of D7, the watch of `assets/`, and `bytes`), `src/model-folder-storage.test.ts`, `host-nodejs/README.md`; `update/src/update.ts` (#845 Task 4: `createUpdateSubsystem`, `createWritesStore` in the new `src/write-store.ts`, `update/send`, and `update/resume`; this change: `UpdateOptions.byteIndex` in `runHandlers`), `update/src/index.ts`, `update/src/update.test.ts`, `update/README.md`; `scripts/src/types.ts` (#845: `ScriptContext<E extends ScriptEvent \| CustomEvent>` and `Script<P, Custom>`; this change: `Lookups.bytes`), `scripts/README.md`; `workbench-app/src/start.test.ts` and `src/start.guide.test.ts` (#845 Task 12 adds the part `update` to the workbench construct; this change adds `bytes` and `product-bytes`); `workbench-archive/tests/project.guide.test.ts`, `workbench-archive/README.md`; `docs/architecture/render.mjs`, `README.md`, and the SVG files of the container diagram, of the component diagram of the workbench process, and of the package dependency view; `docs/glossary.md`, `docs/concepts.md`; `nodejs/wishem/CLAUDE.md` | `wishem/host-nodejs/server`: #845 adds "startConstruct can wrap the store", whose scenario "No option" says that the store `store` is the first model subsystem, and this change puts `bytes` first. `wishem/host-nodejs/model-folder`: #845 adds "The storage subsystem can tell a test that it is idle"; this change modifies "The store follows the model files", and its requirement "The write order of the asset files" (`wishem/host-nodejs/byte-storage`) extends "The storage subsystem writes in an order that keeps the model folder correct". `wishem/scripts/script-contract`: #845 modifies "The default export of a script holds its handlers" and "The generator writes a type of the props of each script"; this change adds "The context gives the entry of the bytes of a hash", which names the byte index of the product construct. `wishem/update/update-subsystem`: #845 modifies "The two subsystems of the update declare the same input types" and "A held fault stops the handlers until the time runs again"; this change adds "The update subsystem can read a byte index". `wishem/architecture/diagrams`: both changes modify "The container diagram of the runtime units" and "The component diagram of the workbench process" |

## What to reconcile

The lead agent does the reconcile with #845 before the apply or before the merge of the change that merges second. No task of this change does it.

When #845 merges first, this change needs these edits:

- Task 7: the order of the hub is `bytes`, then the subsystems of `wrapStore(store)`, then `product-bytes` and `product`, and then the other subsystems. The store that `wrapStore` gets has `byteIndex: 'bytes'`. The scenario "No option" of `wishem/host-nodejs/server` becomes "the byte index `bytes` and then the store `store`": add it to the delta of this change as a MODIFIED requirement with the text of `main` and each scenario of `main`.
- Task 7: with `onStart`, `startConstruct` makes the first byte index before `onStart` (D9), so `onStart` can call `put`.
- Task 2: `byteIndex` of `UpdateOptions` also goes to `createUpdateSubsystem` of #845. The workbench construct of #845 gives `byteIndex: 'bytes'` to its update subsystem, so that a script of the workbench reads `context.bytes(hash)`. The request of the synchronous call of #845 (D3 of #845: "the parts `store` and `time` when they exist, and no other part") also holds the part of the byte index when the update subsystem has `byteIndex`. The store that the script process makes has `byteIndex: 'bytes'`, so that a write of a handler with a hash that has no entry is refused as in a product construct. The spec scenario of #845 that names the parts of the request, and "The context gives the entry of the bytes of a hash" (the byte index of the product construct or of the workbench construct), change with it.
- Tasks 5 and 6: the storage subsystem calls `onIdle` also after the asset steps of a write job and after each scan of the asset files. `onAssetScan` stays, because it gives the inputs of the scan. `onAssetWrite` can become `onIdle` when the tests need no paths.
- Tasks 7 and 10: the exact keys of the workbench construct are `['bytes', 'constructs', 'product', 'product-bytes', 'store', 'update']` when the workbench has scripts.
- Task 8: the container diagram has the workbench script process, its reaper, and the workbench scripts folder of #845, and the component diagram has the script host and the script bridge. Add the hidden byte stores to them, render again, and run the label checker of Task 8 against `origin/main`.

When this change merges first, #845 needs these edits:

- `wrapStore` and its scenario "No option" keep `bytes` first.
- `onIdle` covers the asset steps of the write job and the scans of the asset files.
- The edits of the update subsystem, the request, and the store of the script process above.
- The exact keys of the workbench construct hold `bytes` and `product-bytes`.
- The diagrams keep the hidden byte stores and their relationships; the label checker runs against `origin/main`.

## Issues of the same files

No open issue of the type `Bug` with the label `app:wishem` touches the same files or behavior (checked on 2026-11-29: #941 and #943 are open `Bug` issues, and the table gives their relation). These issues touch the same files or behavior:

| Issue | What this change does                                                                                                                                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| #905  | Closed on `main` (the cleanup of `start` of `workbench-archive/tests/support.ts`). The new step of Task 12.5 still ends each process group that it starts.                                                                     |
| #902  | Not done. The hidden store never removes bytes (D4). #902 can remove each file that no state of the record reaches.                                                                                                            |
| #568  | Not done. Its item "A hand edit of `state.json` during an input" (last write wins) also applies to an asset file: a rewind writes the file over a save that the watch did not read yet. The quiet time keeps the window short. |
| #577  | Closed by #874. D7 puts the asset steps in the write order of #874.                                                                                                                                                            |
| #886  | Not done. Its items are in `validate-model.ts` and `store.ts`; an implementer does not fix them.                                                                                                                               |
| #711  | Not done. The provenance of a save of an asset file (the source `product-files`) follows the provenance of a hand edit of `state.json`.                                                                                        |
| #492  | Not done. The recipe of a generated sprite stays in the workbench (**Agreed**); `put` gives no place for it.                                                                                                                   |
| #941  | Not done. The state of the update subsystem after a failure of the script process during a replay or a reload. The call of the script process gets the part `bytes`. The change does not fix the issue.                        |
| #943  | Not done. The label `Starts [child process, detached]` crosses a group boundary in the container diagram. The bug is on `main`. The change does not fix it.                                                                    |
| #947  | Not done. A test of #845 fails under load. The change does not touch the test.                                                                                                                                                 |
| #901  | Not done. The entries of the byte index in `query` and a tool that calls `put` (D19).                                                                                                                                          |

## The test guide

The expected results are the results **after this change**. No step has a result on `main`: on `main`, no part of Wishem writes `assets/` or `.wishem/blobs/`, and the gate does not exist. Each step uses real processes and real files. Run each command from the root of the repository. Terminal 1 runs the command. Terminal 2 runs the other commands. `RING` and `RING2` are the base64 texts of "Examples".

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
# Prints one part of the welcome of the output of $RAW as JSON: node $RAW --once | node -e "$PART" <part>
PART='const l=require("fs").readFileSync(0,"utf8").split("\n").find(x=>x.includes("\"t\":\"welcome\""));console.log(JSON.stringify(JSON.parse(l.slice(l.indexOf("{"))).state[process.argv[1]]))'
# Writes the types Image and Picture, the asset, and the use of the example of #895 into a product folder: node -e "$WRITE" <product> <hash>
WRITE='const f=require("fs"),p=require("path"),[d,h]=process.argv.slice(1),w=(n,v)=>f.writeFileSync(p.join(d,n),JSON.stringify(v,null,2));w("definitions/image.json",{id:"ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b",label:"Image",fields:[{id:"fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",label:"bytes",type:"bytes",accept:["image/*"]}]});w("definitions/picture.json",{id:"ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f",label:"Picture",fields:[{id:"fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a",label:"image",type:"asset",requires:"ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b"}]});const s=JSON.parse(f.readFileSync(p.join(d,"state.json"),"utf8"));s.entities[0].components.push({id:"c_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b",type:"ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f",enabled:true,fields:{"fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a":"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f"}});s.assets=[{id:"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f",enabled:true,components:[{id:"c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a",type:"ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b",enabled:true,fields:{"fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d":h}}]}];w("state.json",s)'
# Writes base64 bytes to a file in one step: node -e "$SAVE" <file> <base64>
SAVE='const f=require("fs"),p=require("path"),[t,b]=process.argv.slice(1),x=p.join(p.dirname(t),".tmp-save");f.mkdirSync(p.dirname(t),{recursive:true});f.writeFileSync(x,Buffer.from(b,"base64"));f.renameSync(x,t)'
```

1. Write the component types `Image` and `Picture`, the asset, and the use of the example of #895 into `$G/product` with the hash `$H1` in the `Image` component of the asset: `node -e "$WRITE" "$G/product" $H1`. Result: `ls "$G/product/definitions"` prints four files: the two files of the sample product, `image.json`, and `picture.json`. Write the bytes of `RING` to the asset file: `node -e "$SAVE" "$G/product/assets/ring.png" <RING>`.
2. Terminal 1: `WISHEM_TEST_ASSET_EVENTS=1 node nodejs/wishem/command/dist/cli.js start "$G/model" --product "$G/product"`. Result: the five lines of the session of "Examples", with no problem line. Then terminal 1 prints the test lines of the first scans and of the first write jobs: one scan line and one write line for each of the stores `store` and `product`. After the line `wishem: test: asset write of product: wrote 0, removed 0`, terminal 2: `ls "$G/product/assets"` prints `ring.png` (the start found the file by its hash), and `ls "$G/product"` prints `asset-files.json assets definitions state.json` (the first write job wrote the map, because the product had none), and `ls "$G/product/.wishem/blobs"` prints `$H1`.
3. `node $RAW --once | node -e "$PART" product-bytes`. Result: `{"sha256-e10544b4…dd228":{"mediaType":"image/png","size":75,"width":2,"height":2}}` (the full hash).
4. Save a new image as an image editor does, in one step: `node -e "$SAVE" "$G/product/assets/ring.png" <RING2>`. Result: terminal 1 shows `wishem: test: asset scan of product: read <n>, sent 2`. `<n>` is 1, or more when the scan also reads a file that a write job wrote. A write line with `wrote 0, removed 0` for the product follows. `node $RAW --once | node -e "$PART" product-bytes` prints the two entries, and the entry of `$H2` is `{"mediaType":"image/png","size":70,"width":3,"height":1}`. `grep -c $H2 "$G/product/state.json"` prints `1` after the write line that follows the scan line. `ls "$G/product/.wishem/blobs"` prints the two hashes. Note the `seq` of the `welcome` (`node $RAW --once | grep -o '"seq":[0-9]*' | head -1`) as `S`: the last input is the `set-field` of the save.
5. Undo: `node $REWIND --seq <S-1>`. Result: `"ok":true`, and terminal 1 shows `wishem: test: asset write of product: wrote 1, removed 0`. `cmp "$G/product/assets/ring.png" "$G/product/.wishem/blobs/$H1"` prints nothing, and `grep -c $H1 "$G/product/state.json"` prints `1`: the file has the old content again, and the restored hash differs from the hash of step 4.
6. A save that the store refuses: write the text `abc` in one step (`node -e "$SAVE" "$G/product/assets/ring.png" YWJj`). Result: terminal 1 shows the problem line of "Examples" for `ring.png` (`application/octet-stream` and `image/*`) and `wishem: product: the last correct model stays`. The file holds `abc`, and `state.json` holds `$H1`. The part `product-bytes` has an entry for the hash of `abc` (`application/octet-stream`, size 3), because the entry is added before the refused `set-field`, and no value has that hash.
7. Write `RING` to the file again in one step. Result: terminal 1 shows `wishem: test: asset scan of product: read <n>, sent 0` (`<n>` is 1 or more), and the `seq` of the `welcome` does not change (the file has the hash of the store again). Remove the file: `rm "$G/product/assets/ring.png"`. Result: terminal 1 shows `wishem: test: asset write of product: wrote 1, removed 0`, and `cmp` of the file with `.wishem/blobs/$H1` prints nothing.
8. A file that no asset has: `node -e "$SAVE" "$G/product/assets/notes.png" <RING2>`. Result: terminal 1 shows `wishem: warning in <G>/product/assets/notes.png: no asset has this file, so it is ignored` one time, and then `wishem: test: asset scan of product: read <n>, sent 0` (`<n>` is 1 or 2). Remove `notes.png`.
9. Start the product construct: `node $RAW --once --send '{"type":"constructs/start","payload":{"construct":"play","running":false}}' | grep '"result"'`. Terminal 1 prints `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`. Set `PLAY` to that address. `node $RAW --url $PLAY --once | node -e "$PART" bytes` prints the part `bytes` of `play` with the keys `$H1`, `$H2`, and the hash of `abc` of step 6 (the three entries of the byte index of the session; a session with no step 6 has two keys). Set the count of `play` to `25`: `node $RAW --once --send '{"type":"constructs/send","payload":{"construct":"play","input":{"type":"store/set-field","payload":{"component":"c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73","field":"fld_ef085a2e-22ef-4409-bac4-9cd5648d0705","value":25}}}}' | grep '"result"'`. Result: `"ok":true`.
10. Save `RING2` to the asset file again in one step. Result: `node $RAW --url $PLAY --once | node -e "$PART" store` prints the count `25` and `$H2`: `play` got a `store/set-field`, and no `store/replace-model`.
11. Stop terminal 1 with Ctrl+C. Result: `wishem: construct play stopped`, exit code 0. Copy the project with the map and with no cache: `cp -r "$G/product" "$G/clone"` and `rm -r "$G/clone/.wishem"`. Start terminal 1 again with the command of step 2 and `--product "$G/clone"`. Result: the five lines, with no problem line and no line that a file changed. `ls "$G/clone/.wishem/blobs"` prints only `$H2`, and `node $RAW --once | node -e "$PART" product-bytes` prints only the entry of `$H2`: a clone with the map and with no `.wishem/` starts with the same model.
12. Stop terminal 1. While no construct runs, save `RING` to the asset file of `$G/product` in one step: `node -e "$SAVE" "$G/product/assets/ring.png" <RING>`. Start terminal 1 again with the command of step 2 (with `--product "$G/product"`). Result: the lines `wishem: model` and `wishem: product`, then `wishem: <G>/product/assets/ring.png changed while no construct ran, so its new bytes are sent`, then the count lines and the link line, and `wishem: test: asset scan of product: read <n>, sent 2`. `grep -c $H1 "$G/product/state.json"` prints `1`, and `grep -c $H2 "$G/product/state.json"` prints `0`: the value has the new hash. `node $RAW --once | node -e "$PART" product-bytes` prints the entries of `$H1` and `$H2` (the first model has the hash `$H2`).
13. Stop terminal 1. Remove only the asset file: `rm "$G/product/assets/ring.png"`. Start again with the command of step 2. Result: the lines `wishem: model` and `wishem: product`, then `wishem: <G>/product/assets/ring.png does not exist, so it is written again from the hidden store`, then the count lines and the link line, and `wishem: test: asset write of product: wrote 1, removed 0`. `cmp "$G/product/assets/ring.png" "$G/product/.wishem/blobs/$H1"` prints nothing. Stop terminal 1. Remove `$G/product/.wishem` and `$G/product/assets/ring.png`. Start again with the command of step 2. Result: the problem line of "Examples" for the missing asset file `assets/ring.png` (no file of the hidden store holds the bytes of `$H1`), then the line `wishem: the model is not correct, so the hub did not start`, and exit code 1.
14. Write `RING` to `$G/product/assets/ring.png` in one step, and remove the map: `rm "$G/product/asset-files.json"`. Start again with the command of step 2. Result: the five lines, with no problem line (the start found the file by its hash). `ls "$G/product"` prints `asset-files.json` again: a project with no map starts, and the first write job writes the map. Stop terminal 1.

The automated tests of the guide:

- Five files of `command/src/` run the steps with real processes: `cli.bytes.guide.test.ts` (steps 1 to 5), `cli.bytes-refusal.guide.test.ts` (steps 6 to 8), `cli.bytes-play.guide.test.ts` (steps 9 and 10, and the stop of step 11), `cli.bytes-restart.guide.test.ts` (steps 11 and 12), and `cli.bytes-missing.guide.test.ts` (steps 13 and 14). They share `src/test/bytes-guide.ts`. Each test uses the command `dist/cli.js start` with `--port 0` and `WISHEM_TEST_ASSET_EVENTS=1` on a `mkdtemp` folder, the exact lines and texts of the guide, and a link client of the hub library. A test that starts at a later step writes the state of the earlier steps to the files before its start (the map, the files of the hidden store). Each test writes each file that the watch reads with a temporary file and a rename. Each wait is for a known event: a line of the output of the command (also the test lines of D18, found after the position of the change), a `welcome` message of a new link client, an event of a port whose part holds the new value, or the exit of the command. No wait is a fixed delay or a poll. A check of an asset file waits for the write line of that change. A check that no input was sent waits for the scan line of that change with `sent 0`. Margin: each wait has its own limit of 10 seconds (the measured times are less than 0.1 second). Each file holds one test with at most 9 waits, and a test timeout of 110 seconds or less: more than the sum of its waits and of its other actions (the starts, the writes, and the cleanup). `afterEach` closes each link client, sends `SIGTERM` to the process group of each command that did not end and waits for its exit, checks that no process group of a command and no process of a line `runs in the process <pid>` stays, and then sends `SIGKILL` to what stays. Each port is port 0.
- The undo of step 5 restores `H1` after `H2`; the step back of Task 10 restores a tick count and keeps `H2`; each restored value differs from the current value.
- `host-nodejs` tests the watch and the write job with the known events `onAssetScan` and `onAssetWrite`, and the result of each `submit`. A negative check ("no input", "no file changes") waits for the `onAssetScan` or the `onAssetWrite` of that change and checks its content, never for a fixed time. The new tests use no `eventually()` and no `pause()`. Each wait has a limit of at least 3 times the expected time, and less than the test timeout.
- `workbench-archive/tests/project.guide.test.ts` has the step 10: a project of `wishem new` gets the type `Image`, the asset, and the asset file with the bytes of `RING`, `wishem workbench` starts, a save of the asset file gives the new hash in the part `product`, and the hidden store, the map, and the install hold the bytes, the entry, and `image-size`. This is the layout "the installed workbench" of "The byte storage works in each layout where a construct runs". The file ends in about 9 seconds with the step. The checkout is the layout of the `cli.bytes*.guide.test.ts` files. The product build is the layout of the test of Task 11.
- No test of this change sends a signal or an event during a start: each test waits for the line of the link, or for the end of the start, before its first input or its first file change, and the stop is after the start. The saves of steps 11 to 14 are before the start of the command, not during it. Thus no hold point is necessary.

## Risks / Trade-offs

- [The start reads and hashes each file of `assets/`] → `assets/` holds only the current bytes, so the cost grows with the model, not with the history. The start reads a file of the hidden store only for a hash that no asset file holds.
- [The map and `state.json` can disagree after a hand edit] → The map holds no hash, so only the ties can differ. The start ignores an entry that names no `bytes` value of the model, and finds a value with no entry by the hash of the files (D6, D9).
- [A save of an asset file while no construct runs] → The map ties the file to its values, so the next start sends the new bytes as a new version (D9). A person who renames or removes the file while no construct runs gets the file again from the hidden store, with one line. Only when the hidden store does not have the bytes does the start give the problem of D9.
- [The byte index of the workbench construct can lose an entry in a rewind, while its bytes stay in the hidden store] → A save, a `put`, or a hand edit of `state.json` adds it again (D8, D10, D11). A client that types the hash gets the problem of D2.
- [An image editor that writes the file in more than one step] → The quiet time of 50 milliseconds. A read of part of a file gives at most one more `set-field`, and the next read gives the final hash.
- [The name of an asset file is not in the model] → A replay of the record in a different folder gives the names of D5 again, with no `put` name. This is a fact of the storage, as the names of the definition files.
- [The new dependency `image-size`] → It has no dependencies, and the archive lists it (Task 12 checks the installed workbench). The test of Task 11 keeps it out of `run.mjs`.
- [An SVG whose `<svg` tag is after the first 1000 bytes] → `imageSize` and `SVG.validate` do not find it, and its entry is `application/octet-stream`. An `image/*` field refuses it. #901 writes SVG with a short prolog.
- [The hidden store is a local cache that the `.gitignore` of `wishem new` ignores] → The `.gitignore` of `wishem new` ignores `.wishem/` at each level, so a clone has no earlier version and no bytes of an entity value. A `bytes` value of an entity then fails the start (D9). Each `bytes` value of the milestone is in an asset, so this is a limit for a later change.

## Migration Plan

1. No model folder of the repository holds a `bytes` value, so each one starts with no change, and `startConstruct` writes no `assets/`, no `asset-files.json`, and no `.wishem/` for it (D12).
2. A model folder with a `bytes` value and no map starts through the search by hash (D9, step 2), and its first write job writes `asset-files.json`. Commit the map with `state.json`.
3. A model folder that a person made with #895 and a hash with no bytes does not start after this change. The problem names the hash, the asset, the component, and the field. The fix: put the bytes in a file of `assets/`, or remove the asset.
4. Rollback: revert the merge commit. `main` then ignores `assets/`, `asset-files.json`, and `.wishem/blobs/`, and keeps the hashes in `state.json`.

## Blueprint changes

- `glossary.md`:
  - **Byte index** (new): "The model subsystem that holds, for each content hash, the media type, the size, and, for an image, the width and the height of the bytes. It holds no address and no path. The storage subsystem of each store writes it. Each store of the workbench construct has one (`bytes`, `product-bytes`), and each product construct has one (`bytes`). A handler reads it with `context.bytes(hash)`."
  - **Hidden store** (new): "The folder `.wishem/blobs/` of a model folder, in the cache of the workbench: the bytes of each hash in `blobs/<hash>`. Only the storage subsystem reads and writes it. It is a local cache: a start needs only `state.json`, `definitions/`, and `assets/`."
  - **Asset file** (new): "The file in `assets/` of a model folder that holds the current bytes of the `bytes` values of assets with one hash, with a name that a person can read. A person can edit it, also while no construct runs, and the storage subsystem sends the new hash."
  - **Asset file map** (new): "The file `asset-files.json` at the root of a model folder, next to `state.json`. It ties each asset file to the asset, the component, and the field of each value that it holds. Git holds it."
  - **Storage subsystem**: "It also keeps the bytes of the assets."
  - **Project folder**: "The workbench writes its cache in `.wishem/` of the folder and of each model folder (the hidden store)."
  - **Product build**: the list of files names `bytes.json` (with a `bytes` value) and `model/assets/`.
- `concepts.md`: the section "Assets" says where the bytes are (the asset files, the hidden store as a cache, the byte index), the rule of the gate of D2, that `state.json` is the truth at a start, that the map of the asset files ties each file to its values, and that a save of an asset file is a new version, also while no construct runs; the section "Storage" names the asset files and the hidden store; the text on the cache `.wishem/` names the hidden store.
- `architecture/README.md` and `render.mjs`: the system context diagram, the container diagram, the component diagram of the workbench process, the entity diagram of the model folder, and the new entity diagram of the hidden byte store (Task 8).
- `nodejs/wishem/CLAUDE.md`: the lines of `core` ("the byte index"), `host-nodejs` ("keeps the bytes of the assets"), and `product-build` (the build holds `bytes.json`).
- The guide of the agent (`nodejs/wishem/agent/guide/`): `script-api.md` ("The context": five lookups, with `bytes(hash)`) and `model-contract.md` (the store refuses a `bytes` value whose hash has no entry in the byte index) (D19).
- No text with the label **Agreed** changes. The **Proposed** items that this change settles are in D15.

## Open Questions

None for the owner. No decision of this change changes an **Agreed** item.

## Follow-up

- The finisher adds a comment to #897: `Construct.bytes[storeId].read(hash)` gives the bytes; `readModelBytes(folder, model)` of `@thrashplay/wishem-host-nodejs/model-bytes` gives the entries and the asset files of a model folder, and writes no file. A product build holds `model/assets/` (the current bytes of each asset), `bytes.json` (the entries), and no `.wishem/` (D17). A product construct process of #843 runs with `--permission` and has no read path for a model folder, so it cannot read the hidden store: the workbench process serves the bytes of `play`. A `bytes` value of an entity has no file in a build.
- The finisher adds a comment to #900 and #901: `put(data, { name })` stores the bytes and the name of the asset file; the caller sends `add-asset` or `set-field` after `ok`.
- The finisher adds a comment to #901: the tool `query` of #874 (`agent/src/tools/query.ts`) gives the hash of a `bytes` value and no entry of the byte index, and gives no asset; the store refuses a hash with no entry, so a tool needs `put` before `setField` (D19). The guide topics `model-contract` and `script-api` name the refusal and the lookup `bytes`.
- The finisher adds a comment to #898 and #899: the part `bytes` of `play` holds the media type and the size of each hash.
- The finisher adds a comment to #902: the hidden store is `.wishem/blobs/<hash>`, a local cache; the start reads only the hashes of the model.
- The finisher adds a comment to #608: `Lookups.bytes(hash)` gives the entry of a hash.
