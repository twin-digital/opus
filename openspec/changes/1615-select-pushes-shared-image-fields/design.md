# Design

## Context

See proposal.md, "Why". This change edits the work of #974 (branch `974-generator-batch-and-list`), which edits the work of #1258 (branch `1258-guide-generators`): the topic `agent/guide/generators.md`, its tests in `agent`, and `workbench-app/src/start.generators.guide.test.ts`. The apply starts after #974 is merged, from a `main` that has them. A name "D<n> of #974" or "step <n> of #974" names a section or a step of `design.md` of #974: `openspec/changes/974-generator-batch-and-list/design.md`, or `openspec/changes/archive/*-974-generator-batch-and-list/design.md` after its archive.

On `main`: `createLookups(model, propMapOf, byteIndex?)` of `scripts/src/lookups.ts` reads only `model.entities`. `assetComponent(model, asset, componentType)` of `core/src/enabled.ts` gives the first enabled component of a type in an enabled asset; the view tool `wishem.assetComponent` uses it. A requirement item of a `component` field matches the first field of the target whose label is its `name` (`FieldRequirement` of `core`). A write `through` holds only names of the requirement. `runTask` of `update/src/run-task.ts` calls `createLookups` with the model of the store that owns the component of the task.

## Goals / Non-Goals

**Goals:** the lookup `assetComponent`, the push of each shared field by the select step `Latest`, the prompt of the image in the example, and its checks.

**Non-Goals:** a change of a list item (it keeps `{ image, candidate?, notes }`); a lookup of an asset of a different model; a field type; the push of a list (it writes only the items); `eachImage` and the topic `image-filters` (#975).

## Decisions

### D1. The lookup assetComponent

`Lookups` (package `scripts`) gets `assetComponent(asset, componentType)`. It gives the first enabled component of the type in the enabled asset with the ID, from `model.assets` of the model of the lookups. The rules of the view tool apply: no value when the asset does not exist, is disabled, or has no enabled component of the type. The result is frozen: `{ id, asset, componentType, fields }`. `fields` holds each field of the definition of the type that has a value in the component, by its label; with two fields of one label, the first gives the value. A list value is frozen as in `freezeValue`.

- Labels, not field IDs: a requirement of a `component` field matches a field by its label, and the select step pushes by the names of its requirement. Thus one name gives the read and the write.
- No `enabled` key: a disabled component gives no value.
- No new argument of `createLookups`: the model holds `assets` and `definitions`. A model with no `assets` key (an old test fixture) gives no value.
- Rejected: the field types in the result. The agent compares the types of the two image types when it writes the requirement of `target` (D3), and the workbench refuses a write of a wrong type.
- Rejected: the field values in a list item. An item has a fixed form (#973), and a hand edit of a list would have to keep them.
- Rejected: the byte index (`bytes(hash)`): a task has no such lookup, and it gives only the picture size, not each shared field.

### D2. The prompt in the types of the example

In D5 of #974, call 1 (product `Image`) and call 2 (workbench `Image`) each get the field `prompt` (`string`) after `bytes`. Call 4 (`Latest`) gives `target` the requirement `[{ name: 'bytes', type: 'bytes', accept: 'image/*' }, { name: 'prompt', type: 'string' }]`. The skip rule of #1258 for call 1 and call 2 changes: skip a call only when the existing image type also has `prompt` of the type `string`. Else add the type of the call.

The generator (D2 of #974, step 2) writes its `prompt` prop into the `Image` component of each candidate, with the field ID of call 2 and its ID comment. Reason: the prompt is true for each use of the image, and the bytes cannot give it.

### D3. The select step Latest

D3 of #974 changes. `Refs` is `{ target: { bytes: string | undefined; prompt: string | undefined } }`. After step 2 (the item):

- `image = item.candidate === undefined ? undefined : assetComponent(item.candidate, IMAGE)` (`IMAGE`: the workbench `Image`, call 2).
- `push = { bytes: item.image }`. `image` is used only when `image?.fields.bytes === item.image`: then, for each name of `PUSHED = ['prompt'] as const` (the names of the requirement other than `bytes`), `push[name] = image.fields[name]` when it is a string, else no key. Else push only `bytes`.
- Steps 3 and 4 return `through: { target: push }`.

`bytes` always comes from the item, not from the candidate. Reason: the item is the selection; a hand edit of the list can set an image with no candidate, or with a candidate that has other bytes. The fields of such a candidate do not belong to the pushed bytes. A task cannot clear a field (update/README.md, `runTask`), so the target keeps the earlier value of a field with no pushed value. #1633 adds the clear.

### D4. The topic

- `## The pattern`: the sentence "An item of a list holds only the hash, so the push of a list and the push of a select step write only `bytes`." becomes "An item of a list holds only the hash, so the push of a list writes only the items. A select step reads the image component of the candidate of its item, and pushes the other fields."
- `## The types`: the field `prompt` of both image types, the requirement of `target` of `Latest`, and the new skip rule (D2).
- `## The select step`: the rule "The requirement of `target` names `bytes` and each other field that the image type of the candidate and the image type of the product both have, with the same name and type. `PUSHED` holds the same names. Read the image of the candidate with `assetComponent`, and use it only when `image?.fields.bytes === item.image`. An item with no candidate, or a candidate with no enabled image component or with other bytes, pushes only `bytes`. The target keeps its other fields, because a task cannot clear a field.", and the `ts` block of D3.
- The wish of `Latest` (D4 of #974) becomes "The select step keeps the latest image of its list and pushes it, with its prompt, into the image of the product."
- `script-api.md`: the lookup `assetComponent` beside `bytes(hash)`, with the rules of D1 and a short `ts` example. It says that `fields` holds the values by label, and that an asset of a different model gives no value.

### D5. The checks in agent

- `guide-check.test.ts`: the fixtures of `Latest` and `Generator` get the fields of D2. One copy of the select block that pushes `prompt: 1` expects a problem.
- `guide-generators.test.ts`: the scenarios of the delta of `wishem/agent/guide` that a reader of the text checks: the new words of the pattern and of the select step, the fields of calls 1, 2, and 4, and the wish of `Latest`.
- A new test `guide-asset-lookup.test.ts`: the scenario "The words of the lookup" of `script-api.md`.

## Interfaces

Package `@thrashplay/wishem-scripts`, `src/types.ts`:

```ts
export interface AssetComponentInfo {
  readonly id: Id
  readonly asset: Id
  readonly componentType: Id
  /**
   * The value of each field by its label. A field with no value has no key.
   */
  readonly fields: Readonly<Record<string, PropValue>>
}

export interface Lookups {
  // the members on main, and:
  assetComponent(asset: Id, componentType: Id): AssetComponentInfo | undefined
}
```

The root entry exports the type `AssetComponentInfo`. `createLookups` keeps its signature.

## Sequence

```mermaid
sequenceDiagram
  participant W as Workbench hub
  participant T as Task process
  W->>T: mark changed of Latest (images changed)
  T->>T: item = last item with no note dropped
  T->>T: assetComponent(item.candidate, Image)
  T-->>W: through target: bytes, prompt
  W->>W: product image = bytes and prompt of the candidate
  Note over T: no candidate, no image, or other bytes: only bytes (the target keeps prompt)
```

## Examples

The terminal of the workbench after the first `Generate` of "The test guide" (step 5):

```text
wishem: the task changed of c_7d1… started
wishem: the script Latest added the asset a_51e… in the product (input 41, task/result)
wishem: the script Latest set bytes of c_93a… in the product (input 41, task/result)
wishem: the script Latest set prompt of c_93a… in the product (input 41, task/result)
wishem: the task changed of c_7d1… ended
```

After the item with no candidate (step 7): one line, `... set bytes of c_93a… in the product`. Until #1588 is fixed, a line names the field ID in place of the label.

## Failure Modes

| Failure                                            | Behavior                                                                   | Recovery                                             |
| -------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| The candidate of the item was removed or disabled  | `bytes` is pushed; `prompt` is not written; the target keeps its value     | None needed                                          |
| The product image type has no `prompt`             | The reference is not valid; the task of `Latest` fails and nothing changes | The agent writes the requirement from the types (D4) |
| A candidate field has a value that is not a string | The field is not written; the target keeps its value                       | None needed                                          |
| The candidate of the item has other bytes          | `bytes` is pushed; `prompt` is not written; the target keeps its value     | None needed                                          |
| A rewind or a replay                               | The record gives each result; no lookup runs again                         | Not needed                                           |

The task `changed` of `Latest` is idempotent for one list: it writes the same values each time.

## Package Impact

| Package                                | Private | Bump  | Why                                                |
| -------------------------------------- | ------- | ----- | -------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | yes     | minor | the lookup `assetComponent` and the type           |
| `@thrashplay/wishem-agent`             | yes     | minor | the topics `generators` and `script-api`           |
| `@thrashplay/wishem-workbench-app`     | yes     | patch | the test with real processes; README               |
| `@thrashplay/wishem-update`            | yes     | minor | the lookup in the task context; README             |
| `@thrashplay/wishem-command`           | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-construct-manager` | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-product-build`     | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-sample-product`    | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-workbench`         | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-renderer-react`    | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-renderer-godot`    | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-pixi-page`         | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-bench`             | yes     | patch | depends on `scripts`                               |
| `@thrashplay/wishem-three-renderers`   | yes     | patch | depends on `scripts` and `workbench-app`           |
| `@thrashplay/wishem-docs-check`        | yes     | patch | depends on `scripts`, `agent`, and `workbench-app` |
| `@thrashplay/wishem`                   | yes     | patch | depends on `scripts`, `agent`, and `workbench-app` |

Changesets: `1615-01` the lookup (`scripts` and `wishem-update` minor; each other package of this table patch, `agent` and `wishem-command` included), `1615-02` the topics (`agent` minor; `wishem-three-renderers`, `wishem-workbench-app`, `wishem-docs-check`, and `wishem` patch), `1615-03` the test (`workbench-app` patch; `wishem-three-renderers`, `wishem-docs-check`, and `wishem` patch). Before Task 1 adds `1615-01`, check the list with `pnpm -r --filter ...@thrashplay/wishem-scripts exec node -p 'require("./package.json").name'`. The architecture document does not change: no package, process, or import is new.

## The test guide

The results are the results after the change. Use Node.js 26 and the root of the repository. `<G>`, `<L>`, `<I>`, `<P>`, and PNG `n` have the meanings of "The test guide" of #974. `<PI>` is the `Image` component of `<P>`.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Exit code 0.
2. Do steps 2 to 4 of "The test guide" of #974. The results are the same.
3. In a third terminal at the root of the repository, set `HAND`: the script `DROP` of step 8 of #974, with two more modes. `which` `plain` keeps each item and adds `{ image: items[0].image, notes: {} }` at the end. `which` `other` keeps each item and adds `{ image: items[1].image, candidate: items[4].candidate, notes: {} }` at the end: the hash of PNG 2 with the candidate of the item of PNG 5. Set `SHOW`:

   ```bash
   SHOW='
   import { openLink, webSocketChannel } from "@thrashplay/wishem-hub"
   const [component] = process.argv.slice(1)
   const id = `show-${process.pid}`
   const link = await openLink(await webSocketChannel(new WebSocket("ws://127.0.0.1:5382/link")), [{ id, kind: "input" }])
   const product = link.ports[id].read().product
   const found = product.assets.flatMap((asset) => asset.components).find((item) => item.id === component)
   const labels = product.definitions.find((type) => type.id === found.type).fields
   console.log(JSON.stringify(Object.fromEntries(labels.map((field) => [field.label, found.fields[field.id] ?? null]))))
   link.close()
   process.exit(0)
   '
   ```

4. Open the page at port 5381. `prompt` of the generator stays "a small red fox". Click `Generate`. The results of step 5 of #974, and the terminal shows `the script Latest set` for `bytes` and `prompt` of `<PI>`. `pnpm --filter @thrashplay/wishem-workbench-app exec node --input-type=module -e "$SHOW" <PI>` prints `{"bytes":"<hash of PNG 4>","prompt":"a small red fox"}`.
5. Set `batch` to `1` and `prompt` to "a small blue fox". The status shows `Out of date`. Click `Generate`. The results of step 7 of #974. `SHOW` prints `{"bytes":"<hash of PNG 5>","prompt":"a small blue fox"}`.
6. Run `HAND` with `<L> <I> last`. It prints `true`. `<P>` shows PNG 4. `SHOW` prints `{"bytes":"<hash of PNG 4>","prompt":"a small red fox"}`.
7. Run `HAND` with `<L> <I> plain`. It prints `true`. The terminal shows `the task changed of <L> started`, one line `set` for `<PI>`, and `ended`. `<P>` shows PNG 1. `SHOW` prints `{"bytes":"<hash of PNG 1>","prompt":"a small red fox"}`: the target keeps the `prompt` of step 6.
8. Run `HAND` with `<L> <I> other`. It prints `true`. The terminal shows one line `set` for `<PI>`. `SHOW` prints `{"bytes":"<hash of PNG 2>","prompt":"a small red fox"}`: the candidate has other bytes, so its prompt `a small blue fox` is not pushed.
9. Run `HAND` with `<L> <I> each`. It prints `true`. The terminal shows `the task changed of <L> failed: No image to select: the list has no image that is not dropped.` `SHOW` prints the line of step 8.
10. Click `Generate`. The generator shows `6 candidates`. `images` of `Latest` shows 6 images with no notes. `SHOW` prints `{"bytes":"<hash of PNG 6>","prompt":"a small blue fox"}`. `$W/service.log` has 6 lines.
11. Set `batch` to `2`, `list` to `this batch`, and `prompt` to "a small green fox". Click `Generate`. The generator shows `8 candidates`, and `images` of `Latest` shows PNG 7 and PNG 8. `SHOW` prints `{"bytes":"<hash of PNG 8>","prompt":"a small green fox"}`.
12. Do step 12 of #974 (the rewind). The results are the same. In the rewound state, the product image holds PNG 6 and "a small blue fox".
13. Do steps 13 to 15 of #974. The results are the same. After the restart of step 14, `SHOW` prints `{"bytes":"<hash of PNG 8>","prompt":"a small green fox"}`.
14. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.generators.guide.test.ts`. It gives `1 passed`. A run on Node.js 24 is `not run: not installed`.

Automated test: `start.generators.guide.test.ts` of #974, changed. It does the steps above with link inputs and checks the scenarios of "The example of the topic generators runs in the workbench" with `FAKE_PNG_HASHES`. After the rewind it reads the product image of the rewound state: PNG 6 and "a small blue fox". These differ from the head (PNG 8, "a small green fox"). Limits: the table of #974, with 3 more field writes (4 s each, expected 1 s: the `prompt` of step 5, the hand edit `plain` of step 7, and the `prompt` of step 11), 1 more tool call for the hand edit `other` of step 8 (4 s, expected under 1 s), and 3 more tasks of `Latest` (8 s each, expected 2 s): the sum is 318 s; the test timeout is 360 s. The test kills each process that it started, on a pass and on a failure. No hold point is needed: it sends no signal and no event during a start.

## Other work and open bugs

- #974 (PR #1611, plan) and #1258 (PR #1601): this change needs both merged. Each MODIFIED requirement copies the text of the delta of #974. Compare them with `main` before the archive.
- #975 (PR #1566): it changes `update/src/run-task.ts`, `scripts/README.md`, and `guide-check.test.ts`. Text and test merges; `eachImage` does not change the lookups.
- #1567 (PR #1581): it changes `agent/guide/script-api.md` and `workbench-app/README.md`. Text merges.
- Bug #1588 (PR #1625): a write into a field of a product asset prints the field ID. The lines `set` of steps 4 and 7 name the field ID until it is merged. This change does not fix it.
- #1633 (a task result can clear a field): until it is done, the target keeps the earlier value of a field with no pushed value.
- Bug #1058 (a list value with `toJSON` or a `Proxy` in a handler result ends the process): `fields` holds frozen plain values. This change does not fix it.

## Risks / Trade-offs

- [The agent writes a requirement of `target` with a field that the product image type does not have] → The reference is not valid, the task fails with the reason, and the topic gives the rule of D4.
- [`PUSHED` and the requirement of `target` can differ after a hand edit of the type] → A name that is in the requirement and not in `PUSHED` is not written; the topic says that both hold the same names.
