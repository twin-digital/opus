# Design

## Context

See proposal.md, "Why". The current state:

- `@thrashplay/wishem-core` exports `storeInputs(id).removeAsset(asset: Id, options?: RemoveAssetOptions)`, with `RemoveAssetOptions = { clear?: boolean }`. When `options?.clear` is `undefined`, the payload is `{ asset }`. Otherwise the payload is `{ asset, clear }`.
- The store applies `remove-asset` with `clear: true` as one input: it clears each `asset` value, each `asset-list` item, and each `candidate` of an `image-list` item that names the asset, and removes the asset (spec `wishem/core/store`). `clear: false` is the same as no `clear`: the store refuses a used asset.
- In `@thrashplay/wishem-agent`, `removeAssetSchema` (`src/tools/schemas.ts`) is `{ target, asset }`. The tool `removeAsset` (`src/tools/assets.ts`) calls `inputs.removeAsset(args.asset)` through `submit`. The MCP server (`src/mcp.ts`) checks the arguments with the schema and gives an error result that names a refused argument.

## Goals / Non-Goals

**Goals:**

- The tool sends `clear` to the store when the agent gives it.
- The input with no `clear` stays byte-for-byte the same.

**Non-Goals:**

- No new result value. The result of `removeAsset` with `clear: true` does not list the cleared uses. The agent can call `query` after the removal.
- No change in `@thrashplay/wishem-core` or in the workbench UI.

## Decisions

### D1: Pass clear through as given

The schema adds `clear: z.boolean().optional()`, with a describe text such as `true: clear each use of the asset, then remove it. Default: false.` The tool passes `{ clear: args.clear }` only when `args.clear` is not `undefined`, in the same form as `enabled` in `addAsset`:

```ts
inputs.removeAsset(args.asset, args.clear === undefined ? undefined : { clear: args.clear })
```

So no `clear` gives `{ asset }`, `clear: true` gives `{ asset, clear: true }`, and `clear: false` gives `{ asset, clear: false }`, which the store treats as no `clear`. Alternative: drop `clear: false` from the payload. Rejected: the tool then changes the input of the agent, and the store already accepts `false`.

### D2: The description names clear

The description of `removeAsset` in `src/mcp.ts` keeps its current text (the store refuses it while a field of an entity, an item of a list, or the candidate of an item of an image-list field names it; the test of the tool server matches `item of a list` and `candidate of an item`) and adds one sentence: `With clear: true, it clears each use of the asset, then removes the asset, in one change.` The README row of `removeAsset` gives `asset`, `clear?`.

### D3: The guide text

The topic `assets` (`guide/assets.md`) gets a section `## Remove an asset`, after `## Make an image and use it` and its example. Text, in STE:

- `removeAsset` refuses an asset while a use names it. A use is an `asset` value, an `asset-list` item, or the `candidate` of an `image-list` item, in an entity or in a different asset.
- With `clear: true`, `removeAsset` clears each use and removes the asset in one change. An `image-list` item keeps its image and its notes. It loses only its `candidate`.
- Use `clear: true` only when the wish removes the asset and each use. Otherwise, change or remove each use first.

The sentence of `guide/model-contract.md` in the section `The image-list field` ends with: ``the store refuses `removeAsset` while an item names it, unless the call has `clear: true`.`` This keeps the text that `src/guide-image-list.test.ts` pins.

The line of `removeAsset` in `prompt/system.md` becomes: `` `removeAsset`: removes an asset. With `clear: true`, it first clears each use of the asset. ``

## Interfaces

Owner: `@thrashplay/wishem-agent` (`src/tools/schemas.ts`).

```ts
export const removeAssetSchema = z.object({
  target: targetSchema,
  asset: idSchema('the asset'),
  clear: z.boolean().optional().describe('…'),
})
export type RemoveAssetArgs = z.infer<typeof removeAssetSchema>
// { target: 'product' | 'workbench'; asset: string; clear?: boolean | undefined }
```

MCP call example (success):

```json
{
  "name": "removeAsset",
  "arguments": { "target": "product", "asset": "a_dddddddd-1111-4111-8111-dddddddddddd", "clear": true }
}
```

Store input that the hub applies: `{ "type": "product/remove-asset", "payload": { "asset": "a_dddddddd-1111-4111-8111-dddddddddddd", "clear": true } }`. With `"clear": "yes"`, the result has `isError: true`, its text names `clear`, and no input is sent.

## Package Impact

| Package                                  | Published or private | Bump  | Why                                        |
| ---------------------------------------- | -------------------- | ----- | ------------------------------------------ |
| `@thrashplay/wishem-agent`               | private              | minor | D1, D2: `removeAsset` takes `clear`.       |
| `@thrashplay/wishem-agent`               | private              | patch | D3: the guide and the prompt name `clear`. |
| dependents of `@thrashplay/wishem-agent` | private              | patch | the tool `removeAsset` takes `clear`.      |

The dependents are `@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-workbench-app`. No dependent uses a changed export, but the gate of the changesets (`review-gate.mjs`) asks each dependent for a changeset. `RemoveAssetArgs` is not in the barrel of the package.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- A test of the tool uses the fixture of `src/tools/assets.test.ts` (`start`, `wishContext`, `USED`, `HOLDER_ENTITY`). It checks the record (`f.hub.record()`): the type, the payload, and the source of each input.
- A test of a refused argument goes through the MCP server, as in `describe('arguments that the schema refuses')` of `src/tools/change.test.ts`.
- A test of a guide text reads the file, as in `src/guide-topics.test.ts` and `src/system-prompt.test.ts`.

## The test guide

The expected results are the results after the change, except step 1 (a run on `main`). Each step uses the repository root as the working folder and Node.js 26.

1. Copy the sample product: `F=$(mktemp -d); cp -r nodejs/wishem/sample-product/{model,views,scripts} "$F"/`. Write `$F.calls.json` with five calls (target `product`): `addComponentType` (label `Holder`, one field `item` of the type `asset`), `addAsset`, `addEntity` (one component of type `$1.componentType`, with the field `$1.fields.0` set to `$2.asset`), and `removeAsset` of `$2.asset` with no `clear`. Run `node nodejs/wishem/workbench-app/scripts/call-tools.ts --product "$F/model" --product-views "$F/views/react" --product-scripts "$F/scripts" --port 0 --hub-port 0 --no-view-types --calls "$F.calls.json"`. Result: the line of `removeAsset` is `error`, and its text names the entity. The command does not end by itself: press Ctrl+C.
2. Use a new copy of the sample product. Add to the calls a `removeAsset` of `$2.asset` with `"clear": true` and a call `query`. Run the command of step 1. Result: the first `removeAsset` is `error`, the second is `ok`, and the line of `query` has `"assets":[]` and no value in the field `item` of the entity. Press Ctrl+C.
3. Use a new copy of the sample product. Add to the calls of step 2 the input `{"input": {"type": "hub/rewind", "payload": {"seq": 4}}}` (the `seq` is the sequence number before the removal with `clear`; the result of the removal gives its own `seq`, here 5) and a second `query`. Run the command. Result: the second `query` lists the asset (with `"uses":1`) and the field `item` names it again, and the first `query` listed no asset. Press Ctrl+C.
   Steps 1 to 3 are also the automated test `workbench-app/src/remove-asset-clear.guide.test.ts` (Task 3), beside `start.image-list.guide.test.ts`. Its limits follow the margin rule: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and no process stays after a pass or a failure. It needs no hold point: it waits for no signal and no start event.

## Risks / Trade-offs

- [An agent uses `clear: true` and removes uses that the designer wants] → The guide says to use `clear: true` only when the wish removes each use. The change is one input with the wish as source, so the undo of the wish restores each use (scenario "A rewind restores the cleared uses").
- [A later edit drops the conditional spread and sends `clear: undefined`] → The test of the scenario "A removal with no clear" checks that the payload has no key `clear`.

## Migration Plan

No migration. The record format and the payloads stay the same. A record from before the change replays to the same part.
