---
issue: https://github.com/twin-digital/opus/issues/2280
milestone: https://github.com/twin-digital/opus/milestone/58
---

# Proposal

## Why

A person cannot go back to an earlier version of the picture of an asset in the workbench. The hidden store `.wishem/blobs/` keeps the bytes of each earlier version, but no record ties a hash to the picture that had it. A trial designer found an old hash by hand in the hidden store, outside the workbench. The in-app agent has no tool that reads the earlier versions of a picture.

## What Changes

- Each storage subsystem with a byte index keeps a picture history: the file `.wishem/picture-history.json` of its model folder. For each `bytes` value of an asset, it records each hash that the value had, with the last time that the value had it. One entry for each hash. At most 50 entries for each value. The file is local, as the hidden store is.
- The storage subsystem records a new hash for each change of a `bytes` value of an asset, from each source: an import, a field row, a wish, a hand edit of an asset file, an undo, and a rewind. At the start, it records the hash of each value that the history does not have.
- `Construct.bytes` of each store gets `versions(asset, component, field)`. It gives the entries of the value, newest first. It adds the byte index entry of each version whose bytes the hidden store holds, so that the bytes handler serves the version and the store accepts the hash.
- The workbench process gets the route `GET /@wishem/picture-versions`, which gives the versions of one value of one store to the page.
- The asset inspector gets the section `Earlier versions` below the header. It lists the earlier versions of the picture of the asset, each with a thumbnail, the time, the size, and `Restore`. `Restore` sends one `<store>/set-field` input with the old hash. The bar `Changes` undoes it.
- The agent gets the tools `listPictureVersions` and `restorePictureVersion`. `restorePictureVersion` sends one `<store>/set-field` input of the wish, so the undo of the wish removes it. The topic `assets` of the guide and the system prompt name the tools.
- The entity diagram of the hidden byte store shows the picture history.

## Capabilities

### New Capabilities

- `wishem/host-nodejs/picture-history`: the record of the earlier hashes of each `bytes` value of an asset, its file, and the read of the versions.

### Modified Capabilities

- `wishem/workbench/product-panel`: the section `Earlier versions` of the asset inspector, its route, and the restore.
- `wishem/agent/tool-server`: the tools `listPictureVersions` and `restorePictureVersion`.
- `wishem/agent/guide`: the topic `assets` and the system prompt give the two tools.
- `wishem/design-system/component-catalog`: the component `PictureVersions` in the style guide.
- `wishem/architecture/diagrams`: the entity diagram of the hidden byte store shows `PictureVersion`.

## Impact

- `host-nodejs`: the picture history writer and its file, `StoredBytes.versions`.
- `workbench-app`: the route `/@wishem/picture-versions`, the component `PictureVersions` in the asset inspector, the style guide.
- `agent`: the two tools, their schemas, `ByteWriter.versions`, the guide topic `assets`, the system prompt.
- `docs/architecture/`: the entity diagram of the hidden byte store and its text, the text of the workbench process (the route `/@wishem/picture-versions` and its script), and the label of the relationship from the product panel to the workbench process. No container, no new relationship, and no package dependency changes.
- No change to the model, to the store, or to the record. A restore is a `set-field` input that exists.
