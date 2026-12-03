# Design

## Context

See `proposal.md` for the reason. The brief #894 gives the decisions of the owner (**Agreed**). `design-record.md` gives the rejected alternatives.

- The store has the inputs `add-asset`, `remove-asset`, `set-asset-enabled`, and `add-component` with `asset` (#895, #906). `remove-component`, `set-field`, `clear-field`, and `set-component-enabled` find a component of an asset. The tools `removeComponent`, `setField`, `clearField`, and `setEnabled` (with `c_`) thus work on an asset now.
- A store with a byte index refuses a hash with no entry. `StoredBytes.put(data, { mediaType, name })` of `host-nodejs` writes the hidden store and sends `bytes/add` through the port of the storage subsystem (`model-folder-storage.ts`). `startConstruct` gives `Construct.bytes.store` and `Construct.bytes.product`. The tool server gets only `hub`, `stores`, and `folders` (`workbench-app/scripts/start.ts`).
- The byte index part of `store` is `bytes`, of `product` is `product-bytes`.
- `describeBytes` finds an SVG only when the whole `<svg …>` start tag ends in the first 1000 bytes; else it gives `application/octet-stream`. PixiJS draws no SVG (`SvgImageError`). React draws SVG with `<img>`. The Godot renderer (#899) is planned for PNG.
- `agent` depends on `core`, `hub`, `renderer-react`, `scripts`, and not on `host-nodejs`.

## Goals / Non-Goals

**Goals:** the requirements of the delta specs; the test guide below.

**Non-Goals:** an image service (#492); a tool that writes a script or a view (#1015); a change of the store, the byte storage, or a renderer.

## Decisions

### D1. Question 3: both forms, and `pixels` is the form of a sprite

`putImage` takes exactly one of `pixels` and `svg`. `pixels` gives a PNG, which React, PixiJS, and Godot draw. `svg` gives an SVG, which only React draws. The topic `assets` tells the agent to use `pixels` for a sprite, and `svg` only for an image that only a React view draws. SVG gives smooth shapes to a React view.

### D2. `putImage` is a separate tool and sends no input of the wish

`putImage` calls `put` of the byte storage of the target and gives the hash. The agent then sends the hash with `addAsset` or `setField`. `put` sends `bytes/add` through the port of the storage subsystem, as an import does. The change of the model is one input of the wish, so one undo removes it. A rewind keeps the byte index entry (spec "A rewind keeps the store and its byte index together"). Unused bytes stay in the hidden store until #902. `putImage` checks `isOpen()`, the target, and the image before `put`, so a refused image puts no bytes. `TOOLS` gets `putImage`, `addAsset`, and `removeAsset` after `setEnabled` (the read tools keep indexes 0 to 5). `putImage` is not read-only, not destructive, and idempotent (equal bytes give one hash). `addAsset` is not read-only, not destructive, and not idempotent. `removeAsset` is destructive.

### D3. The byte storage is an option of the tool server

`ToolServerOptions.bytes` maps a target to a `ByteWriter`, a structural type in `agent` that `StoredBytes` of `host-nodejs` meets. `agent` gets no new dependency. `ToolServerOptions.byteIndexes` (default `{ workbench: 'bytes', product: 'product-bytes' }`) names the part that `query` reads. `start.ts` passes `construct.bytes.store` and `construct.bytes.product` when each exists.

### D4. The PNG encoder is in `agent`

`src/tools/png.ts` writes a PNG with no library: the signature, `IHDR` (8-bit, color type 6, no interlace), one `IDAT` with `deflateSync` of `node:zlib` (filter 0 on each row), and `IEND`. The CRC is `crc32` of `node:zlib`. The output is deterministic, so equal grids give one hash.

### D5. The limits of putImage

- `palette`: 1 to 64 keys. Each key is one code point that is not white space.
- A color: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` (any case), or `transparent`.
- `rows`: 1 to 128 rows, each 1 to 128 code points, all of one length.
- `scale`: an integer from 1 to 16, default 1; each side of the PNG is at most 1024.
- `svg`: 1 to 262144 bytes of UTF-8. White space, an optional `<?xml …?>`, then `<svg`. The whole start tag ends in the first 1000 bytes. It has `xmlns="http://www.w3.org/2000/svg"` and `viewBox` or `width` and `height`. Only the allow list below is allowed.
- `name`: 1 to 64 code points, no control character.

`checkSvg` parses the text with a namespace-aware rule and refuses text that is not well formed. It checks each element by its resolved namespace and local name: the namespace is the SVG namespace, and the local name is in the list (so `x:script` fails). It decodes each character reference in an attribute value before it checks the value.

- Elements: `svg`, `g`, `defs`, `title`, `desc`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `linearGradient`, `radialGradient`, `stop`, `clipPath`, `mask`, `pattern`, `use`, `symbol`, `text`, `tspan`. Not allowed: `script`, `style`, `foreignObject`, `image`, `a`, and each animation element.
- Attributes: `id`, `x`, `y`, `width`, `height`, `viewBox`, `preserveAspectRatio`, `d`, `cx`, `cy`, `r`, `rx`, `ry`, `x1`, `y1`, `x2`, `y2`, `points`, `transform`, `offset`, `opacity`, `fill`, `fill-opacity`, `fill-rule`, `clip-rule`, `clip-path`, `mask`, `stroke`, `stroke-width`, `stroke-opacity`, `stroke-linecap`, `stroke-linejoin`, `stroke-dasharray`, `stroke-dashoffset`, `stop-color`, `stop-opacity`, `gradientUnits`, `gradientTransform`, `patternUnits`, `font-family`, `font-size`, `font-weight`, `text-anchor`, `dx`, `dy`, `version`, `xmlns`, `xmlns:xlink`, `href`, `xlink:href`. An event attribute, `style`, and each other name are refused.
- `href` and `xlink:href` hold only `#<id>`. A `url(` in a value holds only `url(#<id>)`. `@import` is refused.
- Refused constructs: a DOCTYPE, an entity declaration, a CDATA section, a processing instruction other than the XML declaration at the start, and a named reference other than `amp`, `lt`, `gt`, `quot`, `apos`.
- Each refusal names `svg` and the item.

Reason: a person can open the asset file in a web browser, where each refused item can run a script or load an outside resource. `putImage` checks the image before `put`. When `put` still gives a media type other than `image/svg+xml` for `svg`, the result is an error: `The bytes are not an SVG image that the byte index knows.`

### D6. The asset tools

`addAsset` (`target`, `components`, optional `enabled` and `index`) sends one `add-asset`, in the form of `addEntity`. `removeAsset` (`target`, `asset`) sends `remove-asset`, and is destructive. `addComponent` takes exactly one of `entity` and `asset`. `setEnabled` sends `set-asset-enabled` for an `a_` ID. `newId` takes the prefix `a`. The descriptions of `removeComponent`, `setField`, `clearField`, and `setEnabled` say "of an entity or of an asset".

### D7. `query` gives the assets

`assets` has the form of `entities`, plus `uses`. The filter `componentType` applies to both lists. `components` of a component type counts both lists. Each value of a `bytes` field has `bytes` (the entry, or `null`). `uses` counts each `asset` value of the entities and of the other assets that names the asset.

### D8. The guide topic `assets`

`guide/assets.md`: the collection, the two field types, the three layers (the table of #894), `putImage` with D5, the rule of D1, and a `json` block with the calls `putImage`, `addAsset`, `addEntity` (call references are not JSON values of the tools, so the block uses placeholder strings such as `"<hash of call 1>"`). `model-contract.md` drops "The tool `addComponent` adds a component only to an entity". `prompt/system.md` names the three tools and gets the rule "Read the topic `assets` before you make an asset." `README.md` of `agent` gets the row of the topic.

## Interfaces

```ts
// agent: src/tools/types.ts
export interface PutBytesOptions {
  mediaType?: string
  name?: string
}
export type PutBytesResult =
  { ok: true; hash: string; entry: ByteEntry } | { ok: false; reason: string; problems: readonly InputProblem[] }
/** host-nodejs StoredBytes meets this type. */
export interface ByteWriter {
  put(data: Uint8Array, options?: PutBytesOptions): Promise<PutBytesResult>
}
export interface ToolContext {
  /* existing keys */ readonly bytes: Readonly<Partial<Record<Target, ByteWriter>>>
  readonly byteIndexes: Readonly<Record<Target, string>>
}

// agent: src/tool-server.ts
export interface ToolServerOptions {
  /* existing keys */ bytes?: Readonly<Partial<Record<Target, ByteWriter>>>
  byteIndexes?: Readonly<Record<Target, string>>
}

// agent: src/tools/png.ts (internal)
export const encodePng: (width: number, height: number, rgba: Uint8Array) => Uint8Array

// agent: src/tools/image.ts (internal)
export interface PixelsArgs {
  palette: Record<string, string>
  rows: string[]
  scale?: number
}
export type ImageBytes =
  { ok: true; data: Uint8Array; mediaType: 'image/png' | 'image/svg+xml' } | { ok: false; text: string }
export const pixelsToPng: (pixels: PixelsArgs) => ImageBytes
export const checkSvg: (svg: string) => ImageBytes
```

Tool arguments (Zod in `schemas.ts`): `putImage { target, name?, pixels?, svg? }`; `addAsset { target, components?, enabled?, index? }`; `removeAsset { target, asset }`; `addComponent { target, entity?, asset?, type, fields?, enabled?, index? }`.

## Data Model

No persisted schema changes. New and changed types: `ByteWriter` (new), `ToolContext` and `ToolServerOptions` (changed), the result of `query` (changed).

```mermaid
classDiagram
  ToolServerOptions --> ByteWriter : bytes per target
  ToolContext --> ByteWriter
  QueryResult *-- QueryOwner : entities, assets
  QueryOwner *-- QueryComponent
  QueryComponent *-- QueryField
  class QueryOwner { id; enabled; components; uses (asset only) }
  class QueryField { id; label; value; bytes (bytes field only) }
```

### The result of query

```json
{
  "target": "product",
  "componentTypes": [
    {
      "id": "ct_2835dcbe-…",
      "label": "Image",
      "fields": [{ "id": "fld_88820135-…", "label": "bytes", "type": "bytes", "accept": ["image/*"] }],
      "scripts": [],
      "views": [],
      "components": 1
    }
  ],
  "entities": [],
  "assets": [
    {
      "id": "a_7c1d…",
      "enabled": true,
      "uses": 1,
      "components": [
        {
          "id": "c_51e0…",
          "type": "ct_2835dcbe-…",
          "typeLabel": "Image",
          "enabled": true,
          "fields": [
            {
              "id": "fld_88820135-…",
              "label": "bytes",
              "value": "sha256-…",
              "bytes": { "mediaType": "image/png", "size": 302, "width": 64, "height": 64 }
            }
          ]
        }
      ]
    }
  ],
  "warnings": []
}
```

## The path of a tool call

```mermaid
sequenceDiagram
  participant A as Agent (MCP client)
  participant T as Tool server
  participant S as Storage subsystem (product)
  participant H as Hub
  A->>T: putImage { target: product, pixels, name }
  T->>T: pixelsToPng (error result on a bad grid, no put)
  T->>S: put(png, { mediaType, name })
  S->>H: bytes/add (source: storage port)
  S-->>T: { ok, hash, entry }
  T-->>A: { ok, hash, mediaType, size, width, height }
  A->>T: addAsset { components: [Image { bytes: hash }] }
  T->>H: product/add-asset (source: wish ID)
  H-->>T: { ok, seq } or invalid
  T-->>A: { ok, seq, asset, components } or error result
```

## Failure Modes

| Failure                                              | Behavior                                                            | Recovery                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `putImage` ok, then `addAsset` refused or never sent | Store and index keep the hash; no asset                             | The agent corrects the call (`put` is idempotent). #902 removes unused bytes. |
| `put` refused by the hub (`not-running`)             | Error result with the reason                                        | Retry after the workbench runs                                                |
| `put` throws (disk full, no byte index)              | Error result `The byte storage could not keep the image: <message>` | None needed; no input was sent                                                |
| Session closed before `put`                          | `The wish session is closed.`; no `put`                             | None                                                                          |
| Two calls with equal bytes at one time               | `put` runs in order (its queue); one `add`                          | Idempotent                                                                    |
| SVG that `describeBytes` does not find               | Error result; index keeps an `octet-stream` entry                   | The agent corrects the SVG                                                    |

## Examples

Success (`tools/call`, result `structuredContent`):

```json
{ "name": "putImage", "arguments": { "target": "product", "name": "iron-ring", "pixels": { "palette": { ".": "transparent", "a": "#5b6068", "b": "#9aa0a8" }, "rows": ["..aa..", ".abba.", "ab..ba", "ab..ba", ".abba.", "..aa.."], "scale": 8 } } }
{ "ok": true, "hash": "sha256-<64 hex>", "mediaType": "image/png", "size": 143, "width": 48, "height": 48 }
```

Error (`isError: true`, text): `The argument "pixels.rows" is not correct: row 3, column 5 holds "b", which the palette does not have.`

## Package Impact

| Package                                | Published | Bump  | Why                                                                                   |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`             | private   | minor | New tools, `query` with assets, `ToolServerOptions.bytes`, guide topic, system prompt |
| `@thrashplay/wishem-workbench-app`     | private   | patch | `start.ts` passes the byte storage; new tests and fixture                             |
| `@thrashplay/wishem-workbench-archive` | private   | patch | It bundles `agent` and `workbench-app`; the workbench gets the tools                  |

No breaking change to a published package. The architecture document (`docs/architecture/README.md`, `render.mjs`, the SVG files of the component diagram of the workbench process) gets the relationship "Keeps the bytes of an image" from the tool server to the storage subsystems. No container and no package dependency changes, so the container diagram and the package view stay.

## Open work and issues of the same files

- #1013 (draft PR #1059): changes `host-nodejs/src/start-construct.ts` and `nodejs/wishem/CLAUDE.md`, and nothing in `agent` or `workbench-app/scripts/start.ts`. This change reads `Construct.bytes` and changes the `agent` line of `CLAUDE.md`; the change that merges second merges `main` and keeps both texts.

## The test guide

Each expected result is the result after the change, because the tools do not exist on `main`. Setup:

```bash
export PATH=/home/sean/.nvm/versions/node/v26.13.1/bin:$PATH
G=$(mktemp -d); W=nodejs/wishem
pnpm build --filter "@thrashplay/wishem-*"
cp -r $W/sample-product/model "$G/product"
cp -r $W/workbench/model "$G/model"
REWIND=$W/docs/milestones/a2-time/rewind-client.mjs
```

1. `cd $W/workbench-app && node scripts/call-tools.ts --model "$G/model" --product "$G/product" --product-views ../sample-product/views/react --product-scripts ../sample-product/scripts --calls tests/fixtures/asset-calls.json`. The calls: (1) `guide` `assets`; (2) `putImage` with the ring grid of 16 by 16 of the fixture, `scale: 4`, `name: "iron-ring"`; (3) `addAsset` with `Image` and `bytes` `"$2.hash"`; (4) `addEntity` with `Sprite` and `image` `"$3.asset"`; (5) `query` with `componentType` `Image`; (6) `putImage` with a grid whose row 3 holds `z`; (7) `putImage` with SVG that holds `<script>`; (8) `removeAsset` `"$3.asset"`; (9) `putImage` with the SVG ring of the spec, (10) `setField` of `"$3.components.0"` `bytes` with `"$9.hash"`. Expected: calls 1–5, 9, 10 are `ok`; call 2 gives `"width":64,"height":64,"mediaType":"image/png"`; call 5 gives the asset with `"uses":1` and the entry of the hash; calls 6 and 7 are errors that name row 3, column 1 and the script; call 8 is `error: The store refused the change.` with the problem that names the entity. Note the `seq` of call 4 (`S4`) and of call 10 (`S10`), and the line `wishem: link at <url>`.
2. `ls "$G/product/assets"` prints `iron-ring.svg` (the new version keeps the name of the file and gets the media type of the SVG, so no `iron-ring.png` exists), and the file holds the SVG text. `state.json` holds one asset with the SVG hash.
3. Open the page, press Run, then Pause. The stage draws the SVG ring (call 10).
4. `node $REWIND --url <url> --seq <S10-1>`. Expected: `"ok":true`. The status of the stage is "Not running", because the rewind also removes Run and Pause of step 3. Press Run, then Pause. The stage draws the PNG ring. `assets/iron-ring.png` holds the PNG again, `iron-ring.svg` does not exist, and `state.json` holds the hash of call 2. The restored value (PNG hash) differs from the current one (SVG hash).
5. `node $REWIND --url <url> --seq <S4-1>`. Expected: `"ok":true`, and the status is "Not running". Press Run, then Pause. The stage draws no ring, the entity of the sprite is gone, and the asset stays.
6. Stop with Ctrl+C. Expected: exit code 0.

The step with a real model is in the test guide of #877.

Automated tests (Task 6), with Node.js 26 like each test of real processes:

- `workbench-app/src/start.asset-tools.guide.test.ts`: steps 1, 2, 4, 5, and 6 at the tool server level, with `startWorkbench` (ports 0, a `mkdtemp` copy), an MCP `Client` of a wish session, the real hub, and the real byte storage; it starts `call-tools.ts` as a child process for the exit check of step 6 (SIGINT, limit 10 seconds, `afterEach` kills the process group). It also checks that each change input has the wish ID as its source and that `putImage` sends none. The expected time of each step is below 1 second; each wait has a limit of 5 seconds; the start has 15 seconds and the close 10 seconds; the test timeout is 150 seconds, above the sum (about 105 seconds). The rewinds restore values that differ from the current ones (step 4: PNG hash after SVG hash; step 5: no entity after one entity). `afterEach` closes the workbench and removes the folder on a pass and on a failure.
- `workbench-app/tests/agent-ring.guide.spec.ts` (Playwright): step 3 and 4 on the stage. The server `scripts/e2e-server.ts --agent-ring` (port 4196, folders `.e2e-agent-ring-*`) runs `tests/fixtures/asset-calls.json` with `callThroughClient` in its own process after the start, and writes the `seq` values to the route `/__agent-ring-seqs`. The test reads them and sends the rewinds through the link. It uses the helpers of `tests/bytes-support.ts` and its limits (`WAIT_MS` 10 seconds for each wait, test limit above the sum).

## Risks / Trade-offs

- [The agent writes SVG for a sprite in a PixiJS product] → the topic `assets` and the description of `putImage` give the rule of D1.
- [A grid of 128 by 128 is a large argument] → the limit keeps a call below about 17 KB of rows.
- [The allow list of SVG is a narrow filter, not a sanitizer] → the bytes server sends `Content-Security-Policy: sandbox`, and `<img>` runs no script; the list protects a person who opens the file and a product that ships it.

## Migration Plan

No data migration. The tool server without `bytes` keeps its behavior; `putImage` then gives an error result.

## Blueprint changes

- `docs/concepts.md` "Assets": the agent makes an image with `putImage`, from a grid of pixels (PNG) or SVG; question 3 of #894 is decided by the lead agent (D1). The text has the label **Proposed** until the owner agrees.
- `docs/glossary.md`: no new term.
- The finisher adds a comment to #894 with the answer to question 3.
