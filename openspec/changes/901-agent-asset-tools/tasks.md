# Tasks

Each command runs from the root of the worktree as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, for the changed packages only. Show a failing run of each new test before its code.

## Task 1: The image forms: a grid of pixels to PNG, and the check of SVG

Read: design.md D1, D4, D5, "Interfaces" (`png.ts`, `image.ts`); spec `wishem/agent/tool-server` "The tool putImage keeps an image from a grid of pixels", "The tool putImage keeps an SVG image", "The tool putImage refuses an image that is not correct".
Files: `nodejs/wishem/agent/src/tools/png.ts`, `png.test.ts`, `image.ts`, `image.test.ts`
Interfaces: produces `encodePng`, `pixelsToPng`, `checkSvg`, `PixelsArgs`, `ImageBytes`

- [ ] 1.1 Write `encodePng` (D4). Verify with tests: the signature and chunk order, the CRC of each chunk against `zlib.crc32`, an inflate of `IDAT` that gives each row with filter 0, the same input gives equal bytes, and `imageSize` of `image-size` (devDependency through the catalog if `agent` lacks it, else decode by hand) gives the width and the height.
- [ ] 1.2 Write `pixelsToPng`: each limit and color form of D5, `transparent` is alpha 0, `#rgb` expands, `scale` repeats each pixel. Verify with tests for each limit at its edge and one past it, a wrong row length, a character that the palette lacks (the text names `pixels.rows`, the row, the column, and the character; rows and columns count from 1), and the pixel values of a scaled 2 by 2 grid.
- [ ] 1.3 Write `checkSvg`: each form rule and each refusal of D5, with the argument `svg` in each text. Verify with tests for an XML declaration, `<svg` at byte 999 and past byte 1000, no namespace, no size, and each refused item in upper and lower case.
- [ ] 1.4 Run `pnpm test --filter @thrashplay/wishem-agent`, `pnpm lint --filter @thrashplay/wishem-agent`, and `pnpm typecheck --filter @thrashplay/wishem-agent`; all pass.

## Task 2: The tool putImage and the byte storage of the tool server

Read: design.md D2, D3, D5, "Interfaces", "The path of a tool call", "Failure Modes", "Examples", "Package Impact" (the architecture paragraph); spec `wishem/agent/tool-server` "putImage writes through the byte storage of the target and sends no input of the wish", "The tool putImage keeps an image from a grid of pixels", "The tool putImage keeps an SVG image", "The tool putImage refuses an image that is not correct".
Files: `nodejs/wishem/agent/src/tools/types.ts`, `src/tools/image-tool.ts` (new), `image-tool.test.ts` (new), `src/tools/schemas.ts`, `src/mcp.ts`, `src/tool-server.ts`, `src/tool-server.test.ts`, `src/index.ts`, `README.md`, `prompt/system.md`, `nodejs/wishem/workbench-app/scripts/start.ts`, `nodejs/wishem/docs/architecture/README.md`, `render.mjs`, `components-workbench-process-light.svg`, `components-workbench-process-dark.svg`
Interfaces: consumes Task 1; produces `ByteWriter`, `ToolServerOptions.bytes`, `ToolServerOptions.byteIndexes`, `ToolContext.bytes`, `ToolContext.byteIndexes`, tool `putImage`

- [ ] 2.1 Add the types and options of D3, and the tool `putImage` with its schema (exactly one of `pixels` and `svg`) and its description (D1 rule). Verify with tests with a fake `ByteWriter`: the arguments of `put`, the result keys, each error text of "Failure Modes", no `put` for a bad image, a closed session, a missing target, and a target with no byte storage.
- [ ] 2.2 In `start.ts`, pass `construct.bytes.store` and `construct.bytes.product` when each exists. Verify with a test of the tool server through an MCP client that `putImage` for `product` gives `ok`, and that the record holds no input with the wish ID.
- [ ] 2.3 Add the relationship "Keeps the bytes of an image" from the tool server to the storage subsystems in `render.mjs` (diagram and its description text) and in the component text of `docs/architecture/README.md`. Run the render script; look at each changed SVG in each theme (the `diagrams` skill); check that no label is crossed that `origin/main` does not cross; `render.mjs --check` passes.
- [ ] 2.4 Add `putImage` to the tool list of `prompt/system.md`, and `putImage` and the option `bytes` to `agent/README.md`. Run test, lint, and typecheck of `agent` and `workbench-app`; all pass.

## Task 3: The asset change tools

Read: design.md D6, "Interfaces" (tool arguments); spec `wishem/agent/tool-server` "The tool server makes the IDs of new things", "The change tools", "addComponent adds a component to an entity or to an asset", "One undo removes each asset change of a wish".
Files: `nodejs/wishem/agent/src/tools/assets.ts` (new), `assets.test.ts` (new), `src/tools/entities.ts`, `entities.test.ts`, `src/tools/new-id.ts`, `src/tools/schemas.ts`, `src/mcp.ts`, `prompt/system.md`, `src/system-prompt.test.ts`
Interfaces: produces the tools `addAsset`, `removeAsset`, and the changed `addComponent` and `setEnabled`

- [ ] 3.1 Add `addAsset` and `removeAsset` (D6) and register them. Verify with tests on a real hub with the store of `core`: one `add-asset` input with the IDs of the result, the asset at `index`, a refusal of `removeAsset` for a used asset with no new input, and the source of each input is the wish ID.
- [ ] 3.2 Change `addComponent` (exactly one of `entity` and `asset`) and `setEnabled` (`a_` gives `set-asset-enabled`; `ct_` and `fld_` give the error that names `id`). Update the descriptions of D6. Verify with tests for each scenario of the spec, also `removeComponent`, `setField`, and `clearField` on a component of an asset.
- [ ] 3.3 Verify the undo with a test: a rewind to the sequence number before `setField` of an asset restores the earlier hash, which differs from the current one, and keeps the asset.
- [ ] 3.4 Add `addAsset` and `removeAsset` to the tool list of `prompt/system.md`. Run test, lint, and typecheck of `agent`; all pass, also the test that compares the tool names.

## Task 4: query with the assets and the byte index entries

Read: design.md D3 (`byteIndexes`), D7, "The result of query"; spec `wishem/agent/tool-server` "The tool query gives the model of the target", "The tool query gives the keys of each field", "The tool query gives the uses of each asset", "The tool query gives the byte index entry of each bytes value".
Files: `nodejs/wishem/agent/src/tools/query.ts`, `query.test.ts`, `src/mcp.ts` (description of `query`)
Interfaces: consumes `ToolContext.byteIndexes` (Task 2)

- [ ] 4.1 Add `assets` with `uses`, the filter on both lists, the count of both lists, and `bytes` on each `bytes` value (`null` with no entry). Verify with tests for each scenario of the four requirements, also a `bytes` field on an entity and an asset that names a different asset.
- [ ] 4.2 Update the description of `query` in `mcp.ts`. Run test, lint, and typecheck of `agent`; all pass.

## Task 5: The guide topic assets and the texts of the agent

Read: design.md D1, D5, D8, "Blueprint changes", "Open work and issues of the same files" (#1013 and `CLAUDE.md`); spec `wishem/agent/guide` (all requirements of the delta).
Files: `nodejs/wishem/agent/guide/assets.md` (new), `guide/model-contract.md`, `prompt/system.md`, `README.md`, `src/guide-topics.test.ts`, `src/guide.test.ts`, `src/guide-examples.test.ts` (if a new check is needed), `nodejs/wishem/CLAUDE.md` (the `agent` line), `nodejs/wishem/docs/concepts.md`
Interfaces: consumes the tool names and schemas of Tasks 2 to 4

- [ ] 5.1 Write `guide/assets.md` (D8), in ASD-STE100. Verify with a test that its `json` block is valid JSON, names `putImage`, `addAsset`, and `addEntity` in that order, and that each call passes the Zod schema of its tool when the placeholder strings are replaced by fitting values.
- [ ] 5.2 Update `model-contract.md`, the rule in `prompt/system.md`, the topic row in `README.md`, the topic lists of the tests and of the error text, the `agent` line of `CLAUDE.md`, and "Assets" in `docs/concepts.md`. Verify with the tests of the guide spec scenarios.
- [ ] 5.3 Run test, lint, and typecheck of `agent`; all pass.

## Task 6: The automated test guide

Read: design.md "The test guide" (all), D1, D2; spec `wishem/agent/tool-server` "One undo removes each asset change of a wish", "putImage writes through the byte storage of the target and sends no input of the wish".
Files: `nodejs/wishem/workbench-app/tests/fixtures/asset-calls.json` (new), `src/start.asset-tools.guide.test.ts` (new), `tests/agent-ring.guide.spec.ts` (new)
Interfaces: consumes all tools; `scripts/call-tools.ts`, `scripts/start.ts`, `tests/bytes-support.ts`

- [ ] 6.1 Write the calls fixture of step 1, with the ring grid of 16 by 16 and the literal IDs of `Image`, `Sprite`, and their fields from `sample-product/model/definitions`. Run step 1 by hand with `call-tools.ts` and record the real lines in the report.
- [ ] 6.2 Write `start.asset-tools.guide.test.ts` for steps 1, 2, 4, 5, and 6, with the margins, the restored values, and the cleanup of "The test guide". Break the code on purpose (for example, `putImage` sends no `name`), show the failing run, and restore the code.
- [ ] 6.3 Write `agent-ring.guide.spec.ts` for steps 3 and 4 on the stage. Run `pnpm test:ui` of `workbench-app` for this file; it passes.
- [ ] 6.4 Run test, lint, and typecheck of `workbench-app`; all pass. Do steps 1 to 6 of the test guide by hand and report each real result.

## Workflow follow-up

- Break-test `agent` (the `break-test` skill), because other packages depend on it.
- Add the changeset of "Package Impact" (`agent` minor, `workbench-app` patch, `workbench-archive` patch).
- The finisher comments on #894 with the answer to question 3, and on #877 that step 7 of the test guide needs the wish box.
