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
- A PNG library (`pngjs`, `fast-png`). Rejected: an encoder of RGBA with `node:zlib` is about 40 lines, and the catalog gets no new item.

## What the test guide cannot do on main

The wish box (#877) and the agent subsystem (#876) are open. So the step with a real model cannot run on `main` at the time of the plan. A script that prints the token of a wish session for an outside MCP client would break the requirement "The workbench SHALL NOT print or log a token". #960 (a command line interface to the tools) is the place for such a client.
