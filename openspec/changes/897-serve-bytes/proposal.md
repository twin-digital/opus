---
issue: https://github.com/twin-digital/opus/issues/897
milestone: https://github.com/twin-digital/opus/milestone/26
---

# Proposal

## Why

The change #896 keeps the bytes of each content hash, but only the process that holds the storage subsystem can read them. A renderer in a page or in a Godot application gets the hash through the link and has no way to get the bytes. #898 (images in React and PixiJS), #899 (images in Godot), and #900 (the assets of the workbench) need a URL for the bytes of a hash. The milestone #894 settles the contract: a remote port gives `bytesUrl(hash)`, the byte index holds no address, and a reader can cache a response with no limit.

## What Changes

- **Bytes over HTTP.** Each construct that serves a link also answers `GET` and `HEAD` for `/bytes/<hash>` on the same port. The response has the media type of the byte index and a header that permits a cache with no limit. A hash that the byte index does not have gets status 404.
- **`bytesUrl` in TypeScript.** Each remote port of `connectLink` gets `bytesUrl(hash)`. The URL comes from the address of the link, so it works for the reader that opened the link.
- **`bytes_url` in GDScript.** Each remote port of the Godot link client gets `bytes_url(hash)` with the same result.
- **The bytes of a product construct.** A product construct process asks its parent for the bytes through the IPC channel. The permission model of the process does not change.
- **The workbench.** The workbench process serves the bytes of the workbench at `/bytes/<hash>` and the bytes of a running product construct at `/constructs/<id>/bytes/<hash>` on the address of the page.
- **The page servers.** The page servers of the PixiJS page and of the React page pass `/bytes/` to the construct. The sample construct serves the bytes of its model folder.
- **The product build.** The construct process of a product build serves the bytes of the build. The build holds the bytes of each hash of the model, also of a hash that no asset file has.
- **Limits of the result.** After a restart of a construct, a hash that the model does not hold gets status 404. A `hub/rewind` of the workbench can remove an entry that `play` holds: then only the addresses of `play` give the bytes.
- **Not in this change.** No renderer draws an image (#898, #899). No page shows the assets (#900). No UI changes.

## Capabilities

### New Capabilities

- `wishem/host-nodejs/bytes-server`: the request handler for `/bytes/<hash>`, its responses and headers, its `Origin` check, and the bytes that a construct serves.

### Modified Capabilities

- `wishem/hub/link`: `bytesUrl(hash)` of a remote port, and the path of the bytes in the document of the protocol.
- `wishem/renderer-godot/remote-port`: `bytes_url(hash)`.
- `wishem/workbench/construct-manager`: a product construct serves the bytes of the product, and the launcher gives the bytes over IPC.
- `wishem/workbench/start`: the address of the page also passes `/bytes/` to the server of the construct.
- `wishem/workbench/stage`: the workbench process serves the bytes of the workbench and of a running product construct.
- `wishem/renderer-html/react-page`: the page server passes `/bytes/`.
- `wishem/renderers/sample-construct`: the sample construct has the part `bytes`, and serves the bytes of its model folder.
- `wishem/renderer-pixi/page`: the page server passes `/bytes/`.
- `wishem/distribution/product-process`: the construct process serves the bytes of the build.
- `wishem/distribution/product-build`: the build holds the bytes of each hash of the model.
- `wishem/architecture/diagrams`: the container diagram and the component diagrams show the bytes over HTTP and over IPC.

## Impact

- Packages: `hub`, `host-nodejs`, `renderer-godot`, `construct-manager`, `command`, `workbench-app`, `browser-server`, `three-renderers`, and `product-build`. All are private. `pixi-page` gets the new proxy through `browser-server`.
- No new dependency, no new process, no new port, no new container, and no change of a persisted schema. The product build gets one optional folder, `bytes/`.
- The link protocol does not change. Its version stays 1.
- Documents: `LINK.md`, the READMEs of the packages, the architecture document and its diagrams, `docs/concepts.md`, and `docs/glossary.md`.
