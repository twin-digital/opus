---
issue: https://github.com/twin-digital/opus/issues/1271
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

#973 keeps the bytes of each item image of an `image-list` value only in the hidden store `.wishem/blobs/`. The bytes of a `bytes` value of an entity are also only there. Git does not keep `.wishem/`, because the `.gitignore` of a project of `wishem new` has the line `.wishem/`. So a clone of a project opens with no item images that no asset file holds: each such item gives a warning and shows `not shown`. A clone with a `bytes` value of an entity does not start: the start fails with a problem for the hash (`wishem/host-nodejs/byte-storage`, "A start with a hash that has no bytes fails").

The milestone `[WSH] Static sprite pipeline` makes lists of derived images the normal case: each step after the generator holds images that no asset file holds. The test guide of the milestone (#976) needs a project that a clone opens with its images.

## What Changes

- Each model folder (of the workbench and of the product) gets the folder `bytes/`. It holds one **byte file** `bytes/<hash><extension>` for each hash of a value that has no asset file: the image of each item of an `image-list` value (of an entity or of an asset), and each `bytes` value of an entity. Values with the same hash share one file. Git keeps the folder.
- The write job of the storage subsystem writes each missing byte file from the hidden store before `state.json`, and removes each byte file whose hash no value needs, after `state.json`. It never removes a file whose hash a value needs.
- The start reads the bytes of a hash from its asset file, then from its byte file, then from the hidden store. It keeps the bytes of each byte file that it reads in the hidden store. A byte file with bytes that do not agree with its name gives a warning and is ignored. The next write job writes it again.
- A read of `state.json` (a hand edit) also finds the bytes of a new hash in a byte file.
- The move of an existing project: the first write job after the start writes each missing byte file from the hidden store. So a project whose item images are only in `.wishem/blobs/` gets its byte files at its first start after this change, and no image is lost. The designer commits `bytes/`.
- A `bytes` value of an entity gets the same treatment as an item image. Reason: it has the same loss (and a clone of it does not start at all), the same code path (`modelHashes` gives both), and one rule ("each value with no asset file has a byte file") is simpler than two.
- The write job also writes `bytes/.gitattributes` with the line `* -text` when the file is missing, also in an existing project. So git keeps the bytes of a byte file of a text media type (an SVG file) on a clone.
- The first job of a session removes each temporary file that a stopped write left in `bytes/`.
- The hidden store `.wishem/blobs/` stays a local cache. It still holds each earlier version. The byte files hold only the hashes that the current model needs.
- `wishem build` reads the bytes of a hash from a byte file of the product before the hidden store, so a build of a clone works. The copy `model/` of the build holds no `bytes/`. The layout of a build does not change.
- The storage subsystem does not watch `bytes/`. A change in `bytes/` starts no read of `state.json`.
- The test option `onAssetWrite` gives the byte files that a job wrote and removed in the new keys `bytesWritten` and `bytesRemoved`.
- The entity diagram of the model folder gets the entity `ByteFile`. The text of the hidden byte store, the container table, `concepts.md`, the glossary, the designer guide, and the READMEs describe the byte files.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/host-nodejs/byte-storage`: the byte files, their write and their removal, the start that reads them, the move of an existing project, and a read of `state.json` that finds them.
- `wishem/host-nodejs/model-folder`: the folder `bytes/` is not model data, and the commit step does not apply to a byte file.
- `wishem/distribution/product-build`: a build reads a byte file of the product, and its copy of the model holds no `bytes/`.
- `wishem/architecture/diagrams`: the entity `ByteFile` of the entity diagram of the model folder, and the text of the entity diagram of the hidden byte store.

## Impact

- `host-nodejs`: new `src/byte-files.ts`; `src/model-bytes.ts`, `src/model-files.ts`, `src/start-construct.ts`, `src/model-folder-storage.ts`, their tests, `README.md`.
- `product-build`: `src/build/build-product.ts`, `src/build/build-product.bytes.test.ts`, `README.md`.
- `three-renderers` (`src/sample-construct.ts`) and `pixi-page` (`tests/sample-construct.ts`): the sample constructs serve the bytes of a byte file.
- `workbench-app`: a new real-process test `src/start.byte-files.guide.test.ts`, and step 6 of `src/start.image-list.guide.test.ts`.
- Docs: `docs/architecture/render.mjs`, its SVG files, `docs/architecture/README.md`, `docs/concepts.md`, `docs/glossary.md`, `docs/designer-guide.md`, `command/README.md`, `workbench-archive/README.md`.
- No new package, no new dependency between packages, no new process, no new container, no new input type, and no new store. The model folder gets one new entity.
