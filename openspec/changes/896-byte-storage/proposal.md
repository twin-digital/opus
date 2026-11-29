---
issue: https://github.com/twin-digital/opus/issues/896
milestone: https://github.com/twin-digital/opus/milestone/26
---

# Proposal

## Why

The milestone `[WSH] Assets` (#894) gives a product binary content, such as a PNG. The change #895 gave the model the collection `assets` and the field type `bytes`, whose value is a content hash. No part of Wishem keeps the bytes of a hash now: a `bytes` value can name bytes that do not exist, a person cannot open an asset in an image editor, an undo cannot give back the old image, and no reader can get the size of an image. This change keeps the bytes, so that the later changes of the milestone (#897 to #901) can serve them, draw them, import them, and make them with the agent.

## What Changes

- **The byte index.** A new model subsystem of `core`, the byte index, holds one entry for each hash: the media type, the size, and, for an image, the width and the height. It holds no address and no path. It is a part of the joined state, so a script, a view, and the agent read the size of an image without the bytes. Its one input `<id>/add` adds an entry. `core` gives `createByteIndex`, `byteIndexInputs`, `normalizeMediaType`, and `bytesProblems`.
- **The gate of the store.** `createStore` gets the option `byteIndex`, the ID of a byte index that is earlier in the order of the hub. With it, the store refuses each input after which a `bytes` value names a hash that the byte index does not have, or bytes of a media type that the `accept` list of the field does not accept. The store stays a pure function of its inputs and the earlier parts.
- **The hidden store.** The storage subsystem keeps the bytes of each hash in `.wishem/blobs/<hash>` of its model folder. It is a local cache in the cache folder `.wishem/`, which the `.gitignore` of a project of `wishem new` ignores: a start needs no file of it, and the map of the asset files is not in it. The storage subsystem writes the bytes before the input that names the hash. It never removes bytes.
- **The asset files.** The storage subsystem keeps the current bytes of each `bytes` value of an asset as a file in `assets/` of the model folder, with a name that a person can read, for example `assets/iron-ring.png`. The hash of its bytes ties each file to each value with that hash, so values with the same hash share one file. The name comes from the name that the writer of the bytes gives, or from the label of the component type and the ID of the asset. Two assets with the same name get `-2`, `-3`, and so on. A name does not change when the value gets a new version.
- **The file watch.** When a person saves an asset file, the storage subsystem calculates the hash, stores the bytes, adds the entry to the byte index, and sends `set-field` for the `bytes` field.
- **Undo and rewind.** A rewind writes the asset file of each changed value from the hidden store.
- **The map of the asset files.** The file `asset-files.json` at the root of the model folder, next to `state.json`, ties each asset file to its asset, its component, and its field. Git holds it. The storage subsystem writes it in the same write job as the asset files and `state.json`, in an order that keeps the folder correct after each step.
- **The start.** `state.json` is the truth. For each entry of the map, a file whose hash differs from the value in `state.json` changed while no construct ran: the start sends its bytes as a new version, as the file watch does, and prints one line that names the file. A file that does not exist is written again from the hidden store, with one line; when the hidden store does not have the bytes, the start gives a problem. A value with no entry in the map (a project of an earlier version, or a lost map) falls back to the search by hash of the files of `assets/`. The start reads the hidden store only for a hash that no asset file holds. It gives each store a byte index (`bytes` for the store `store`, `product-bytes` for the store `product`) with an entry for each hash of the first model that has bytes, and no other entry. A clone of a project with the map and with no `.wishem/` starts. A start whose model names a hash with no bytes fails, and the problem names `state.json`, the asset, the component, and the field.
- **The bytes API.** `Construct.bytes` gives, for each store, `put` (write bytes and add their entry) and `read` (the bytes of a hash). #897 serves `read` over HTTP, and #900 and #901 call `put`.
- **The product constructs.** Each product construct gets the part `bytes` before its store, and its store checks each hash. The construct manager sends each entry of the byte index of the product before the inputs that need it, also after a step back.
- **The scripts.** The context of a handler gets the lookup `bytes(hash)`, which gives the entry of the hash from the byte index. A script reads the size of an image without the bytes.
- **The guide of the agent.** The guide topics `script-api` and `model-contract` of the tool server name the lookup `bytes` and the refusal of a hash that has no entry. No tool changes: the entries of the byte index in `query` and a tool that calls `put` belong to #901.
- **The product build.** A product build holds `model/assets/` and `bytes.json` (the entries of the hashes of the model), and no `.wishem/`. Its construct process `construct.mjs` gives the entries to its store, so the store accepts the model. `image-size` does not get into `run.mjs` or `construct.mjs`.
- **The tests.** The storage subsystem gives a known event at the end of each scan and each write of the asset files, also through `ConstructOptions` and a test line of `wishem start`.
- **New dependency.** `host-nodejs` uses `image-size` to read the media type and the size of an image.

## Capabilities

### New Capabilities

- `wishem/core/byte-index`: the byte index model subsystem, the form of an entry, its input, and the rule for a media type.
- `wishem/host-nodejs/byte-storage`: the hidden store, the asset files and their names, the file watch of the asset files, the rewind of an asset file, the start from `state.json` and `assets/`, the first byte index of a start, the known events of the tests, the layouts, and the bytes API of a construct.

### Modified Capabilities

- `wishem/core/store`: the option `byteIndex`, the refusal of a hash with no entry and of a media type that a field does not accept, and the rule "The same inputs give the same model" with the parts that are earlier in the order.
- `wishem/host-nodejs/model-folder`: the layout holds `assets/`, `asset-files.json`, and `.wishem/`, and "The store follows the model files" names only `state.json` and the definition files.
- `wishem/workbench/construct-manager`: a product construct holds the part `bytes` directly after `time`, and the construct manager sends the entries of the byte index of the product.
- `wishem/scripts/script-contract`: the lookup `bytes(hash)` of the context of a handler.
- `wishem/update/update-subsystem`: the option `byteIndex` of the update subsystem, and the check of each write of a handler.
- `wishem/distribution/product-build`: the build holds `bytes.json`, `model/assets/`, and `model/asset-files.json`, and no `.wishem/`.
- `wishem/distribution/product-process`: the construct process of a build gives the byte index of the build to its store.
- `wishem/architecture/diagrams`: the container diagram and the component diagram of the workbench process show the hidden byte stores, the entity diagram of the model folder shows the asset files, and a new entity diagram shows the hidden byte store.

## Impact

- Packages with a change of code: `core`, `scripts`, `update`, `host-nodejs`, `construct-manager`, `product-build`, and `command` (the test lines, and its test guide of #895 uses real bytes). `workbench-archive` holds the new third-party dependency `image-size` in its archive. `agent` gets text in two guide topics.
- The catalog of `pnpm-workspace.yaml` gets `image-size`.
- No package and no dependency between Wishem packages is added or removed. A store of persisted data is added: the hidden byte store of each model folder.
- Each model folder of the repository stays correct: none holds an asset.
- #843, #844, and #874 are on `main`, and the plan uses their code. One planned change touches the same files: #845 (scripts in the workbench). `design.md` ("Changes of the same files" and "What to reconcile") gives each shared file and requirement.
