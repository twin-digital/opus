# Design

## Context

See proposal.md, "Why". This change edits the work of #1258 (branch `1258-guide-generators`): the topic `agent/guide/generators.md`, `workbench-app/scripts/topic-calls.ts`, the fixture `workbench-app/tests/fixtures/generators/`, and `workbench-app/src/start.generators.guide.test.ts`. The apply starts after #1258 is merged, from a `main` that has them. D8 of #1258 names this seam.

On `main`: the fake image service gives the 8 files of `FAKE_PNGS` in order in the mode `sequence` (`FAKE_PNG_HASHES` at the same index); the `image-list` field and its item form `{ image, candidate?, notes }` (#973); a write `through` of a task result sends `changed` to its target, with chains and cycles (#1264); the limit of 8 items of a list in a view of the workbench (#1354, question 3 of #492). The lookups of a script read only the components of entities, so a task cannot read the image of a candidate asset.

#975 (PR #1566) plans the topic `image-filters` and the rule of an empty list for a select step (its D4): a select step looks only at the items with no note `dropped`, and with none it throws `No image to select: the list has no image that is not dropped.`

## Goals / Non-Goals

**Goals:** the batch size, the list setting, the push of a list, the select step `Latest`, the rule of a wish with no selection, the example with a batch, and its checks.

**Non-Goals:** a change of the platform (no field type, tool, or script API); a change of the milestone Image generation; `eachImage` and `image-filters` (#975); a view of a list; question 3 of #492 (decided in #1354).

## Decisions

### D1. The fields of the generator

The type `Generator` of D2 of #1258 gets three fields, and `target` gets a different requirement:

| Field    | Type         | Meaning                                                                       |
| -------- | ------------ | ----------------------------------------------------------------------------- |
| `batch`  | `number`     | The batch size: an integer from 1 to 8. No value is 1.                        |
| `list`   | `string`     | The list setting: `this batch` or `all`. No value is `all`.                   |
| `images` | `image-list` | One item `{ image, candidate, notes: {} }` for each candidate, in order.      |
| `target` | `component`  | Requires `images` of the type `image-list` (in #1258: `bytes` of type bytes). |

- The limit 8 is `LIST_LIMIT` of #1354: one batch shows whole in a view. A larger batch costs much and waits long.
- `list` is a `string`, because the model has no field type of a choice. A value that is not valid fails the task (D2).
- `images` holds the list for `all`. Reason: a task cannot read the image of a candidate asset, and the list of the target can change by hand. The fixture `Source` of #975 keeps its list in the same way.
- `settings` of a Generation does not change: each candidate is one request, and `settings` holds the keys of that request.

### D2. The script of the generator

The steps of D3 of #1258 change:

1. Before any request: `count = batch ?? 1`. When it is not an integer from 1 to 8, throw `The batch size is not an integer from 1 to 8.` `setting = list ?? 'all'`. When it is not `this batch` or `all`, throw `The list setting is not "this batch" or "all".`
2. For `k` from 1 to `count`, one after the other: `progress('Image <k> of <count>')`, one request with `requestImage`, `bytes.put`, and one candidate (an `Image` and a `Generation` component).
3. No product asset. The generator does not read or write the product.
4. `items` is one item for each new candidate. `all` is `[...(images ?? []), ...items]`.
5. Return `newAssets` (the candidates), `outputs` (the old IDs and the new IDs), `picked` (the last new candidate), `images: all`, and, when `target` has a value, `through: { target: { images: setting === 'all' ? all : items } }`. With no `target`, the result has no key `through`.

`timeLimit: 600`. `Refs` is `{ target: { images: readonly Item[] | undefined } }`. `Item` is a local interface, as in the topic `script-api`. One error of a request ends the task with no writes, also for the images that came before it.

### D3. The select step Latest

The type `Latest` (workbench) has `images` (`image-list`) and `target` (`component`, requires `bytes` of the type `bytes` that accepts `image/*`). Its script is one task on `changed`, with the type `Script<Props, never, Refs>`:

1. When `event.props` names neither `images` nor `target`, return no value.
2. `item` is the last item of `images` with no note `dropped`. With no such item (also for `[]` or no value), throw `No image to select: the list has no image that is not dropped.` (D4 of #975).
3. With `target === undefined`: one product asset with `product: true` and one `Image` component with no fields; return `newAssets`, `target` (the new component), and `through: { target: { bytes: item.image } }`.
4. Else return `through: { target: { bytes: item.image } }`.

Reason for a task: only a task result can hold `newAssets`, so the first run can add the product asset, as the generator of #1258 does. A batch of 1, the list setting `all`, and `Latest` then give the result of Image generation: one product asset, made at the first result, that holds the newest image. An item of a list holds only the hash, so the push of a list and the push of a select step write only `bytes`.

### D4. The topic

`generators.md` keeps the sections of D1 of #1258, and gets `## The batch and the list` after `## The pattern`, and `## The select step` after `## The view`.

- `## The pattern`: the paragraph "one result for each generation" of #1258 becomes "each image of a batch is one request and one candidate". The item "with no `target`, the first result adds a product asset" moves to the select step. The generator pushes a list of items into `images` of the next step. The rule of the push of one image is: "The push writes the bytes and each other field of the image component of the result that the target component also has, with the same name and type." An item of a list holds only the hash, so the push of a list and the push of a select step write only `bytes`.
- `## The batch and the list`: D1, D2 steps 1 and 4, and the rule: a list cannot go into the image of a product asset, so a select step is necessary.
- `## The select step`: the rule "when a wish asks for a generator and says nothing about a selection, add a select step `Latest`, and set `target` of the generator to it", D3, its `ts` block, and a link to the topic `image-filters` for the other forms ("Other work and open bugs" gives the condition of the link). The tests do not need `image-filters`.
- `## The wish argument`: each `writeScript` call has `wish`. The wish of `Generator` is "The generator asks the image service for a batch of images of its prompt, keeps each image as a candidate, and pushes the list of its list setting into the next step." The wish of `Latest` is "The select step keeps the latest image of its list and pushes it into the image of the product."

### D5. The calls

1. `addComponentType` product `Image`; 2. `addComponentType` workbench `Image`; 3. `addComponentType` workbench `Generation`; 4. `addComponentType` workbench `Latest`; 5. `addComponentType` workbench `Generator` (D1); 6. `writeScript` `Generator` with `secrets: ["pixellab"]` and `wish`; 7. `writeView` `Generator`; 8. `writeScript` `Latest` with `wish` and no secret; 9. `addEntity` workbench with one `Latest` component and no field value; 10. `addEntity` workbench with one `Generator` component: `prompt` `"a small red fox"`, `service` `http://127.0.0.1:5383/v2/create-image-pixen`, `width` `64`, `height` `64`, `transparent` `true`, `batch` `4`, `list` `"all"`, and `target` `"<components.0 of call 9>"`.

The code placeholders are `"<the ts block of the section: The script>"`, `"<the tsx block of the section: The view>"`, and `"<the ts block of the section: The select step>"`. Each ID comment of a block names its new call number (the type `Generator` is call 5).

### D6. topicCalls

`topicCalls(text, service)` of #1258 keeps its signature. A whole string `<the <ts|tsx> block of the section: <heading>>` gives the first block of that language between `## <heading>` and the next `## ` heading, with the ID replacement of D6 of #1258. A placeholder whose section does not exist, or has no block of that language, throws `TopicCallsError` with `the topic <name> has no <lang> block in the section "<heading>"`. The form `<the ts block of this topic>` of #1258 is not a placeholder after this change.

### D7. The checks in agent

- `guide-check.test.ts`: three entries for `generators.md`: the generator block as the script `Generator` (fixture with D1 and `secrets: ["pixellab"]`), the select block as the script `Latest`, and the `tsx` block as the view. The test with no secret stays. One copy of the generator block that pushes `images: 'x'` expects a problem.
- `guide-generators.test.ts`: the scenarios of the delta (the words, the 10 calls, the placeholders and their sections, the batch of the example, the two `wish` values, the rule of a wish with no selection, the text of an empty list).

## Interfaces

No new interface. `topicCalls(text: string, service: string): ToolCall[]` and `TopicCallsError` keep the signatures of #1258.

## Sequence

```mermaid
sequenceDiagram
  participant D as Designer
  participant W as Workbench hub
  participant T as Task process
  participant S as Fake image service
  D->>W: Generate (generator G)
  W->>T: mark generate of G
  loop k = 1 to batch
    T->>S: POST create-image-pixen
    S-->>T: 200, PNG k
  end
  T-->>W: result: candidates, outputs, images, through target (list)
  W->>T: changed of Latest (path G, L)
  T-->>W: result: newAssets product asset (first run), through target (bytes)
  W->>W: product image = last item
  Note over T,S: an error of one request: the task fails, no writes
```

## Examples

```text
$ node nodejs/wishem/workbench-app/scripts/call-tools.ts --topic generators --service http://127.0.0.1:5383/v2/create-image-pixen ...
wishem: call 1 addComponentType: ok {"componentType":"ct_…","fields":["fld_…"]}
...
wishem: call 10 addEntity: ok {"entity":"e_…","components":["c_…"]}
wishem: the calls are done
wishem: the task generate of c_… failed: The batch size is not an integer from 1 to 8.
```

## Failure Modes

| Failure                                   | Behavior                                                        | Recovery            |
| ----------------------------------------- | --------------------------------------------------------------- | ------------------- |
| One request of a batch fails (401, 5xx)   | The task fails with `The service answered <status>.`, no writes | Correct; `Generate` |
| `batch` or `list` not valid               | The task fails before a request                                 | Correct the field   |
| The generator has no `target`             | The candidates and `images` are written; nothing is pushed      | Set `target`        |
| `Latest` has no image that is not dropped | Its task fails (D3); the product keeps its image                | A new `Generate`    |
| A rewind or a replay                      | The record gives each result; no request                        | Not needed          |
| A placeholder names no block              | `TopicCallsError`; exit code 1; no workbench                    | Correct the topic   |

The task `generate` is not idempotent: each run adds `batch` candidates and pays for each request, also for the requests before a failed one. One task runs for each component at a time.

## Package Impact

| Package                              | Private | Bump  | Why                                            |
| ------------------------------------ | ------- | ----- | ---------------------------------------------- |
| `@thrashplay/wishem-agent`           | yes     | minor | the topic `generators` gets the batch and more |
| `@thrashplay/wishem-workbench-app`   | yes     | patch | placeholders of a section; test; README        |
| `@thrashplay/wishem`                 | yes     | patch | depends on `agent`                             |
| `@thrashplay/wishem-docs-check`      | yes     | patch | depends on `agent`                             |
| `@thrashplay/wishem-three-renderers` | yes     | patch | depends on `workbench-app`                     |

Changesets: `974-01` topic (agent minor), `974-02` placeholders (workbench-app patch), `974-03` dependents (patch: `wishem`, `wishem-docs-check`, `wishem-three-renderers`). The architecture document does not change. The README of `workbench-app` and `docs/glossary.md` change.

## The test guide

The results are the results after the change. Use Node.js 26 and the root of the repository. `<G>` is the component of the `Generator` entity, `<L>` the component of the `Latest` entity (`components.0` of call 9), and `<I>` the ID of the field `images` of `Latest` (`fields.0` of call 4). PNG `n` is `FAKE_PNGS[n-1]`.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Exit code 0.
2. Run `W=$(mktemp -d)`, `cp -r nodejs/wishem/workbench-app/tests/fixtures/generators/. "$W"`, `mkdir "$W/wbs" "$W/wbv"`, and `printf '%s' '{"version":1,"secrets":{"pixellab":"fake-key-5f2c"}}' > "$W/secrets.json" && chmod 600 "$W/secrets.json"`.
3. In a second terminal, with the same `W`, run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --port 5383 --log "$W/service.log" --sequence`. The terminal shows `fake-image-service: listening at http://127.0.0.1:5383`.
4. Run `WISHEM_SECRETS_FILE="$W/secrets.json" node nodejs/wishem/workbench-app/scripts/call-tools.ts --topic generators --service http://127.0.0.1:5383/v2/create-image-pixen --model "$W/wb" --scripts "$W/wbs" --views "$W/wbv" --product "$W/product" --port 5381 --hub-port 5382`. The terminal shows 10 lines with `: ok `, `wishem: the calls are done`, and lines `the scripts are loaded again` that together name `Generator` and `Latest`.
5. Open the page at port 5381. Click `Generate`. The generator shows `4 candidates`. The terminal shows `the task generate of <G> started`, 4 lines `added the asset` with no `in the product`, then `ended`, then `the task changed of <L> started`, `added the asset <P> in the product`, a line `the script Latest set ... of <component of P> in the product`, and `ended`. `$W/service.log` has 4 lines with 200. The product panel shows 4 images in `images` of `Latest`, and the thumbnail of `<P>` shows PNG 4.
6. Set `batch` of the generator to `1` in its panel. The status shows `Out of date`. `$W/service.log` has 4 lines.
7. Click `Generate`. The generator shows `5 candidates`. No new line `added the asset ... in the product`. `$W/service.log` has 5 lines. `images` of `Latest` shows 5 images, and `<P>` shows PNG 5.
8. The panel cannot change an item of a list, so a command sets the list through the link. In a third terminal at the root of the repository, set the variable `DROP`:

   ```bash
   DROP='
   import { storeInputs } from "@thrashplay/wishem-core"
   import { openLink, webSocketChannel } from "@thrashplay/wishem-hub"
   const [component, field, which] = process.argv.slice(1)
   const id = `hand-${process.pid}`
   const channel = await webSocketChannel(new WebSocket("ws://127.0.0.1:5382/link"))
   const link = await openLink(channel, [{ id, kind: "input" }])
   const port = link.ports[id]
   const found = port.read().store.entities.flatMap((entity) => entity.components).find((item) => item.id === component)
   const items = found.fields[field]
   const value = items.map((item, index) =>
     which === "each" || index === items.length - 1 ? { ...item, notes: { dropped: "by hand" } } : item,
   )
   console.log((await port.submit(storeInputs().setField({ component, field, value }))).ok)
   link.close()
   process.exit(0)
   '
   ```

   Run `pnpm --filter @thrashplay/wishem-workbench-app exec node --input-type=module -e "$DROP" <L> <I> last`. It prints `true`. The terminal of the workbench shows `the task changed of <L> started`, a line `the script Latest set ... of <component of P> in the product`, and `ended`. `images` of `Latest` shows the note `dropped` on the fifth item, and `<P>` shows PNG 4.

9. Run the command of step 8 with `each` in place of `last`. It prints `true`. The terminal shows `the task changed of <L> failed: No image to select: the list has no image that is not dropped.` `<P>` shows PNG 4.
10. Click `Generate` (`batch` is `1`, `list` is `all`). The generator shows `6 candidates`. `images` of `Latest` shows 6 images with no notes, and `<P>` shows PNG 6. `$W/service.log` has 6 lines.
11. Set `batch` to `2` and `list` to `this batch`. Click `Generate`. The generator shows `8 candidates`. `images` of `Latest` shows 2 images (PNG 7 and PNG 8), and `<P>` shows PNG 8. `$W/service.log` has 8 lines.
12. Run `node nodejs/wishem/workbench-app/scripts/link-rewind.ts --component <G> --url ws://127.0.0.1:5382/link`. In the first `fields:` line, `outputs` holds 6 IDs, and `picked` is the sixth. In the second, `outputs` holds 8 IDs. `$W/service.log` has 8 lines, and the terminal shows no new `started` line.
13. Set `batch` to `9`, and click `Generate`. The status shows `Failed` with `The batch size is not an integer from 1 to 8.` `$W/service.log` has 8 lines.
14. Stop the workbench with Ctrl+C, and keep the fake image service. Run `WISHEM_SECRETS_FILE="$W/secrets.json" node nodejs/wishem/workbench-app/scripts/start.ts --model "$W/wb" --scripts "$W/wbs" --views "$W/wbv" --product "$W/product" --port 5381 --hub-port 5382`, and load the page again. The terminal shows no `started` line. The generator shows `8 candidates`, `images` of `Latest` shows 2 images (PNG 7 and PNG 8), and `<P>` shows PNG 8. Run `H=$(pnpm --filter @thrashplay/wishem-workbench-app exec node --input-type=module -e 'import { FAKE_PNG_HASHES } from "@thrashplay/wishem-fake-image-service"; console.log(FAKE_PNG_HASHES[7])')` and `grep -c "$H" "$W/product/state.json"`. The result is `1`.
15. Stop both with Ctrl+C. `grep -rc fake-key-5f2c "$W/wb" "$W/wbs" "$W/wbv" "$W/product"` gives 0 for each file.
16. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.generators.guide.test.ts` on Node.js 26, then on Node.js 24. Each run gives `1 passed`. With no Node.js 24 on the machine, record `not run: not installed`.

Automated test: `start.generators.guide.test.ts` of #1258, changed. It keeps the start, the refused `writeScript` with no `wish`, the MCP client, the `vi.mock` of `@thrashplay/wishem-host-nodejs`, and the replay of `src/test/replay-record.ts`. It does steps 5 to 15 with link inputs, and checks the scenarios of "The example of the topic generators runs in the workbench" with `FAKE_PNG_HASHES`. It checks the lines `added the asset` and `the script Latest set` only by prefix. It does the replay before the stop of step 14, and starts the workbench again with the same folders.

Limits (expected time):

| Wait                    | Count | Limit each (expected) | Total |
| ----------------------- | ----- | --------------------- | ----- |
| The start               | 1     | 24 s (8 s)            | 24 s  |
| A tool call             | 11    | 4 s (under 1 s)       | 44 s  |
| The reload              | 1     | 6 s (2 s)             | 6 s   |
| A field write           | 6     | 4 s (1 s)             | 24 s  |
| A `generate` that ends  | 4     | 8 s (2 s)             | 32 s  |
| A task of `Latest`      | 6     | 8 s (2 s)             | 48 s  |
| The failed `generate`   | 2     | 8 s (2 s)             | 16 s  |
| Out of date             | 1     | 4 s (1 s)             | 4 s   |
| A rewind step           | 2     | 4 s (1 s)             | 8 s   |
| The replay              | 1     | 12 s (3 s)            | 12 s  |
| The stop before restart | 1     | 15 s (3 s)            | 15 s  |
| The restart             | 1     | 24 s (8 s)            | 24 s  |
| The product state file  | 1     | 4 s (1 s)             | 4 s   |
| The last stop           | 1     | 15 s (3 s)            | 15 s  |
| The check of no process | 1     | 10 s (1 s)            | 10 s  |

The sum is 286 s; the test timeout is 360 s. The rewind goes to the input before the mark of the generate with the batch size 2, so `outputs`, `images` of `Latest`, and the product hash differ from the current values. The test kills each process that it started, on a pass and on a failure. No hold point is needed: it sends no signal and no event during a start.

## Other work and open bugs

- #1258 (PR #1601, plan): this change needs it merged. Each MODIFIED requirement copies its text; compare them with `main` before the archive.
- #975 (PR #1566, plan): the topic `image-filters` and D4 (the empty list). They meet at the topic lists of the tests, at `guide-check.test.ts`, and at `## The select step`, which links to `image-filters`. Add the link to the topic `image-filters` only when `agent/guide/image-filters.md` exists after the merge of `main`. If it does not exist, the change that merges second adds the link. `Latest` uses the text of D4 of #975 in each case.
- #975 uses `bytes` for the image of the product (comment on PR #1566).
- A select step does not copy the other fields of the image component of a candidate (#954 Push). Follow-up: #1615.
- #1567 (PR #1581): it changes `docs/glossary.md` and `workbench-app/README.md`. Text merges.
- Bug #1058 (a list value with `toJSON` or a `Proxy` in a handler result ends the process): the push writes a list. The example builds plain arrays. This change does not fix it.
- Bug #1588 (a write into a field of a product asset prints the field ID): the push of `Latest` prints such a line. Each expected result names that line with no label text. This change does not fix it.

## Risks / Trade-offs

- [`images` of the generator can differ from `outputs` after a hand edit] → The topic says that `all` pushes `images`, and that the generator writes it.
- [A batch pays for each request, also when a later request fails] → The limit of 8 and the progress message `Image <k> of <n>`.
