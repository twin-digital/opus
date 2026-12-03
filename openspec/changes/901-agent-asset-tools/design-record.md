# Design record

Text that no implementer needs: the alternatives that were rejected, and the reasons.

## Question 3 of #894: the form of an image

- Only SVG. Rejected: PixiJS draws no SVG (`SvgImageError` of #898), and the Godot renderer (#899) is planned for PNG. A sprite of the agent would appear only on a React stage.
- Only a grid of pixels. Rejected: a React view gets no smooth shape, and SVG costs only a check and a `put`.
- SVG with a rasterizer to PNG (for example `resvg`, `sharp`). Rejected: a native or WebAssembly dependency in the workbench archive for one tool, and a renderer of SVG in the workbench process.
- Both (selected): D1.

## The tool shape

- One tool `setImage` that keeps the bytes and sends `set-field`. Rejected: it hides the layer of the bytes, and an asset with a new image component needs `addAsset` anyway. Two calls keep the three layers apart, as in the brief.
- `putImage` with the source of the wish on `bytes/add`. Rejected: `put` sends through the port of the storage subsystem (#896), and a change of `host-nodejs` is not necessary. The byte index entry is not a change of the model.
- A grid as a list of lists of colors. Rejected: about 10 times more text than one string for each row.

## Dependencies

- `agent` depends on `host-nodejs` for `StoredBytes`. Rejected: a new dependency between packages for one type; a structural type in `agent` is enough, and `start.ts` joins them.
- A PNG library (`pngjs`, `fast-png`). Rejected for the runtime: an encoder of RGBA with `node:zlib` is about 40 lines, and the workbench archive gets no new runtime dependency. The tests decode the PNG with `pngjs` (in the catalog, as a devDependency).

## What the test guide cannot do on main

The wish box (#877) and the agent subsystem (#876) are open. So the step with a real model cannot run on `main` at the time of the plan. It is in the test guide of #877. A script that prints the token of a wish session for an outside MCP client would break the requirement "The workbench SHALL NOT print or log a token". #960 (a command line interface to the tools) is the place for such a client.

## Other open work near the files of the change

- #1065 (blocked by #1013): `model-folder-storage.ts`. This change does not touch it.
- Bugs: #1183 (a test of the asset watch of `host-nodejs` fails at times): the tests of this change wait for the asset file with their own limit and do not use `writeAfter`. #1062 (PR #1182, a PNG with a wrong first byte): the encoder writes the correct signature; after #1182 merges, the PNG of `putImage` still gets `image/png`. #1007 (a component field in the UI) and #1137 (the code check and a slash) touch other files. This change fixes none of them.
