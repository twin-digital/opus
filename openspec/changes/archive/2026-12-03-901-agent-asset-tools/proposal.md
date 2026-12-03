---
issue: https://github.com/twin-digital/opus/issues/901
milestone: https://github.com/twin-digital/opus/milestone/26
---

## Why

The model, the store, and the byte storage have assets (#895, #896, #906), but the agent cannot make one. The agent has no shell, so it cannot write a PNG file. Step 5 of the milestone `[WSH] Assets` (#894) needs this: the designer types "make me an iron ring sprite", and the ring appears in the product.

## What Changes

- A new tool `putImage` keeps an image in the byte storage of the target, and gives its hash and its byte index entry. The image comes from a form that the agent writes as text: a grid of pixels (the tool writes a PNG) or SVG text. This decides question 3 of #894: both forms. A grid of pixels is the form for a sprite, because each renderer draws a PNG.
- New tools `addAsset` and `removeAsset`. `addComponent` takes an asset in place of an entity. `setEnabled` takes an asset ID. Each call sends one input with the wish ID as its source, so one undo removes it.
- `query` gives the assets, the number of uses of each asset, and the byte index entry of each `bytes` field value. The number of components of a component type also counts the components of the assets.
- The tool server takes the byte storage of each target as an option. The `start` script of the workbench gives it.
- A new guide topic `assets`: the collection, the field types `bytes` and `asset`, the three layers (bytes, asset, use), the two image forms, and an example. The topic `model-contract`, the system prompt, and the README name the new tools.
- The test guide makes an iron ring sprite with the tool calls of the agent, and shows the ring on the stage. The step with a real model is in the test guide of #877.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/tool-server`: the tools `putImage`, `addAsset`, and `removeAsset`; `addComponent` and `setEnabled` for an asset; `query` with the assets and the byte index entries.
- `wishem/agent/guide`: the topic `assets`, and the list of topics.

## Impact

- `nodejs/wishem/agent`: `src/mcp.ts`, `src/tool-server.ts`, `src/tools/` (new `image.ts`, `png.ts`, `assets.ts`; changes in `entities.ts`, `query.ts`, `schemas.ts`, `types.ts`, `new-id.ts`), `guide/assets.md`, `guide/model-contract.md`, `prompt/system.md`, `README.md`.
- `nodejs/wishem/workbench-app`: `scripts/start.ts` gives the byte storage to the tool server; new real-process tests and a calls fixture.
- `nodejs/wishem/docs/architecture/`: the component diagram of the workbench process gets the relationship from the tool server to the storage subsystems.
- No new package and no new dependency between packages. No published package changes.
