# Design

## Context

See proposal.md, "Why". On `main`, the topic `tasks` has two examples: a task that calls PixelLab and writes `image`, and a task that adds a candidate and a product asset (#1557). The fixture `workbench-app/tests/fixtures/task-assets/` has a generator, but no topic gives the full pattern, and no test builds a generator with the tool calls that the agent makes. `workbench-app/src/start.task-wish.guide.test.ts` runs tool calls with `$n.path` references through the tool server (`src/test/call-references.ts`).

## Goals / Non-Goals

**Goals:** the topic `generators`, its example in the form that the agent writes it, the checks of the example, a test with real processes that runs the calls of the topic, and a way for a person to build the example in a running workbench.

**Non-Goals:** a generator that Wishem ships; a new tool; a change of a platform behavior; #974; question 3 of #954 (#957).

## Decisions

### D1. The topic file and its sections

`nodejs/wishem/agent/guide/generators.md`, title `# Generators`, then a summary paragraph. Sections in order: `## The pattern`, `## The types`, `## The calls`, `## The script`, `## The view`, `## The wish argument`, `## A change of a generator`. The topic refers to `pixellab` for the API and to `tasks` for `newAssets`, `through`, and out of date. It does not copy them. Reason: one place for each fact.

`## The pattern` gives each **Agreed** item of #954 in "When an image is made", "Push", "History", and "One result for each generation": the service is called only by the task `generate`; a rewind and a replay never call it; a change of the prompt or of a setting makes the generator out of date (`outOfDate` of the task), and the product shows nothing; a seed is stored when the service gives one; the bytes have no provenance: the write of the hash into the image component of a candidate, next to its Generation component, is the provenance; the push writes the bytes, and each other field of the image component that the target also has with the same name and type; with no `target`, the first result adds a product asset with `product: true` and sets `target`; the product does not refer to the generator; each candidate is kept; one generation gives one result.

### D2. The types of the example

| Type         | Model     | Fields                                                                                                                                                                                                                                            |
| ------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Image`      | product   | `bytes` (`bytes`, accepts `image/*`)                                                                                                                                                                                                              |
| `Image`      | workbench | `bytes` (`bytes`, accepts `image/png`)                                                                                                                                                                                                            |
| `Generation` | workbench | `prompt`, `settings`, `service`, `time` (`string`); `seed` (`number`)                                                                                                                                                                             |
| `Generator`  | workbench | `prompt`, `service` (`string`); `width`, `height` (`number`); `transparent` (`boolean`); `target` (`component`, requires `bytes` of the type `bytes` that accepts `image/*`); `outputs` (`asset-list`, requires `Generation`); `picked` (`asset`) |

- `settings` is the JSON text of the request keys other than `description`, for example `{"image_size":{"width":64,"height":64},"no_background":true}`. Reason: it holds exactly what the service got, and a new setting needs no new field.
- `time` is `new Date().toISOString()`. A task can read the clock, because the record holds its result.
- The requirement of `target` names `bytes`, the field of the image type. The Agreed item of #954 says `image`, but the image types of the sample product, of the topic `assets`, and of #1557 call it `bytes`. The name follows the type.
- Defaults from the topic `pixellab`: 64 by 64, `transparent` `true`.

### D3. The script

The `ts` block is one module, `export default { generate: task(...) } satisfies Script<Props, 'generate', Refs, 'pixellab'>`, `timeLimit: 300`. `Refs` is `{ target: { bytes: string | undefined } }`. The order in the handler:

1. `progress`, then one request through `requestImage(fetch, service, key, body)`, a function of the module. Send `no_background: true` only when `transparent` is not `false`. `settings` holds only the keys that the request sends. A status that is not 200 throws `The service answered <status>.`
2. Decode the PNG with `atob`, `bytes.put(data, 'image/png')`.
3. One candidate: `newId('asset')`, an `Image` component with the hash, and a `Generation` component with `prompt`, `settings`, `service`, `time`, and `seed` only when the response has a number `seed`.
4. With `target === undefined`: one product asset with one `Image` component with no fields, and `target` is that component.
5. Return `newAssets`, `outputs: [...(outputs ?? []), candidate.id]`, `picked`, `target` (first result only), and `through: { target: { bytes: hash } }`.

The ID constants come first, one on each line, each with a comment that names its source: `const GENERATION = 'ct_00000000-0000-4000-8000-000000000003' // componentType of call 3`. Reason: the agent sees where each ID comes from, and `topicCalls` (D6) can replace each one.

### D4. The view

The `tsx` block imports `useCallback` of `react`, and `Button`, `TaskStatus`, `TextInput`, and `Thumbnail` of `@thrashplay/wishem-ui`. It shows a `TextInput` of `prompt` that calls `wishem.setField('prompt', value)` at `blur`, a `Button` `Generate` that calls `wishem.send('generate')`, `<TaskStatus task={wishem.task} onStop={wishem.stopTask} />` (it shows `Working`, `Failed`, and `Out of date`), the `Thumbnail` of the image of `picked` (`wishem.assetComponent` and `wishem.bytesUrl`; give `Thumbnail` a stable `bytesUrl`: `useCallback((value: string) => wishem.bytesUrl(value) ?? '', [wishem.bytesUrl])`. An inline function makes `Thumbnail` mount a new image at each redraw.), and the text `<n> candidates`. It shows no list, so the limit of 8 items of `view-api` does not apply. The ID constants have the comments of D3.

### D5. The calls

`## The calls` holds one `json` block, a list of `{ tool, arguments }`:

1. `addComponentType` product `Image`; 2. `addComponentType` workbench `Image`; 3. `addComponentType` workbench `Generation`; 4. `addComponentType` workbench `Generator` (`target` with `"requires": [{ "name": "bytes", "type": "bytes", "accept": "image/*" }]`, and `outputs` with `"requires": "<componentType of call 3>"`); 5. `writeScript` workbench `Generator`, `"code": "<the ts block of this topic>"`, `sidecar` `{ "componentType": "<componentType of call 4>", "secrets": ["pixellab"] }`, `wish`; 6. `writeView` workbench `Generator`, `"code": "<the tsx block of this topic>"`, `sidecar.componentType`; 7. `addEntity` workbench with one `Generator` component, `fields` keyed `"<fields.0 of call 4>"` …, with the values `prompt` `"a small red fox"`, `service` `http://127.0.0.1:5383/v2/create-image-pixen`, `width` `64`, `height` `64`, and `transparent` `true`, and no value for `target`, `outputs`, and `picked`.

The text says: call `query` first; skip call 1 only when the product has an image type with a field `bytes` of the type `bytes` that accepts `image/*`; skip call 2 only when the workbench has an image type with a field `bytes` of the type `bytes` that accepts `image/png`; use the IDs of that type and of its field `bytes` in each place that names the skipped call; the address is the fake image service of the test guide, and the address of PixelLab is in the topic `pixellab`; `<path of call n>` is a value of the result of call `n`, as in the topic `assets`.

### D6. The calls of a topic in `call-tools.ts`

- `src/test/call-references.ts`: a part `{{$n.path}}` inside a longer string gives the value as text (a string as it is, other values as JSON). A whole string `$n.path` keeps its form. `$$` keeps its meaning.
- New `scripts/topic-calls.ts`: `topicCalls(text, service)` takes the first `json` block after `## The calls`, turns each whole string `<path of call n>` (also a key) into `$n.path`, replaces the address `http://127.0.0.1:5383/v2/create-image-pixen` with `service`, and puts the `ts` and `tsx` block in place of their placeholders, with each quoted `ct_`/`fld_` value of a line with the comment `// <path> of call <n>` replaced by `{{$n.path}}`.
- `TopicCallsError` for: no section `## The calls`, no `json` block, a placeholder of a block that the topic does not have, and a `ct_`/`fld_` value with no comment.
- `call-tools.ts`: `--topic <name>` reads the topic with `readGuideTopic`, needs `--service`, and refuses `--calls` together with it. Reason: a person can build the example in a running workbench, and the automated test and the person send the same calls.

### D7. The rule of `wish`

The `writeScript` call has `wish`: "The generator asks the image service for an image of its prompt, keeps each image as a candidate, and pushes the last image into the image of the product." `## The wish argument` gives the rule of `workbench-and-product` for a generator: a wish from the wish box gives `wish` only when the script of the type `Generator` has no stored wish of the designer; a wish from the panel of the type `Generator` gives none.

### D8. The seam of #974

#974 adds a batch size and a list setting. It adds fields to `Generator`, keys to `settings`, a loop around `requestImage`, and a select step. No text of this change names a batch. The pattern text keeps "one result for each generation" in one place, so that #974 changes one paragraph.

### D9. The checks in `agent`

- `guide-check.test.ts`: two entries for `generators.md`: `ts` as the script `Generator` with a fixture of the type `Generator` and `secrets: ["pixellab"]`, and `tsx` as a view with the toolkit. One test with no secret in the sidecar expects a problem that names `pixellab`.
- New `src/guide-generators.test.ts`: the scenarios of the topic requirements (the words of the pattern, the order of the calls, the placeholders, `wish`, the panel rule).
- `guide-topics.test.ts`, `guide-pixellab.test.ts`, the README table (the count of topics on `main` plus one), and `prompt/system.md` with its test.

## Interfaces

```ts
// nodejs/wishem/workbench-app/scripts/topic-calls.ts
export class TopicCallsError extends Error {}
export const topicCalls: (text: string, service: string) => ToolCall[]
```

`resolveArguments(args, current, results)` keeps its signature.

## Examples

```text
$ node nodejs/wishem/workbench-app/scripts/call-tools.ts --topic generators --service http://127.0.0.1:5383/v2/create-image-pixen --model "$W/wb" ...
wishem: call 1 addComponentType: ok {"componentType":"ct_…","fields":["fld_…"]}
...
wishem: call 7 addEntity: ok {"entity":"e_…","components":["c_…"]}
wishem: the calls are done
$ node nodejs/wishem/workbench-app/scripts/call-tools.ts --topic assets --service http://127.0.0.1:5383
wishem: the topic assets has no section "The calls"
```

## Failure Modes

| Failure                                      | Behavior                                               | Recovery            |
| -------------------------------------------- | ------------------------------------------------------ | ------------------- |
| The service answers 401, 422, or 5xx         | The task fails with `The service answered <status>.`   | Correct; `Generate` |
| No key in the store                          | The task fails before the handler (topic `tasks`)      | Add the key         |
| `target` names a component that is not valid | The `through` write fails, no candidate (#957 decides) | Clear `target`      |
| A rewind or a replay                         | The record gives the result; no request                | Not needed          |
| `topicCalls` cannot read the topic           | `TopicCallsError`; exit code 1; no workbench           | Correct the topic   |

The task is not idempotent: each run adds one candidate. One task runs for each component at a time.

## Package Impact

| Package                              | Private | Bump  | Why                                                    |
| ------------------------------------ | ------- | ----- | ------------------------------------------------------ |
| `@thrashplay/wishem-agent`           | yes     | minor | the topic `generators`; the system prompt line (patch) |
| `@thrashplay/wishem-workbench-app`   | yes     | patch | `--topic`; `{{$n.path}}`; tests; README                |
| `@thrashplay/wishem`                 | yes     | patch | depends on `agent`                                     |
| `@thrashplay/wishem-docs-check`      | yes     | patch | depends on `agent`                                     |
| `@thrashplay/wishem-three-renderers` | yes     | patch | depends on `workbench-app`                             |

Changesets: `1258-01` topic (agent minor), `1258-02` prompt (agent patch), `1258-03` `--topic` (workbench-app patch), `1258-04` references (workbench-app patch), `1258-05` dependents (patch: `wishem`, `wishem-docs-check`, `wishem-three-renderers`). The architecture document does not change. The READMEs of `agent` and `workbench-app` and `docs/glossary.md` change.

## The test guide

The results are the results after the change. Use Node.js 26 and the root of the repository. `<G>` is the ID of the `Generator` component.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. Exit code 0.
2. Run `W=$(mktemp -d)`, `cp -r nodejs/wishem/workbench-app/tests/fixtures/generators/. "$W"`, `mkdir "$W/wbs" "$W/wbv"`, and `printf '%s' '{"version":1,"secrets":{"pixellab":"fake-key-5f2c"}}' > "$W/secrets.json" && chmod 600 "$W/secrets.json"`.
3. In a second terminal, with the same `W`, run `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c pnpm --filter @thrashplay/wishem-workbench-app exec wishem-fake-image-service --port 5383 --log "$W/service.log" --sequence`. The terminal shows `fake-image-service: listening at http://127.0.0.1:5383`.
4. Run `WISHEM_SECRETS_FILE="$W/secrets.json" node nodejs/wishem/workbench-app/scripts/call-tools.ts --topic generators --service http://127.0.0.1:5383/v2/create-image-pixen --model "$W/wb" --scripts "$W/wbs" --views "$W/wbv" --product "$W/product" --port 5381 --hub-port 5382`. The terminal shows 7 lines with `: ok `, `wishem: the calls are done`, and a line `the scripts are loaded again` that names `Generator`.
5. Open the page at port 5381. The generator shows `a small red fox`, `Generate`, `Idle`, and `0 candidates`. Click `Generate`. The status shows `Working`, then `Idle`, the image, and `1 candidates`. The terminal shows `started`, `added the asset <A1>`, `added the asset <P> in the product`, `the script Generator set ... of <component of P> in the product` (this guide gives no label text, #1588), and `ended`. `$W/service.log` has 1 line with 200.
6. Change the prompt to `a small blue fox`, and press Tab. The status shows `Out of date`. `$W/service.log` has 1 line. In the product panel with `Model` `Product`, the thumbnail of `<P>` shows the first PNG.
7. Click `Generate`. The status shows `Idle` and no `Out of date`, and `2 candidates`. The terminal shows `added the asset <A2>` and no new line `added the asset ... in the product`. `$W/service.log` has 2 lines. The thumbnail of `<P>` shows the second PNG (`#ef4444`).
8. Run `node nodejs/wishem/workbench-app/scripts/link-rewind.ts --component <G> --url ws://127.0.0.1:5382/link`. The script prints the fields by field ID. In the first `fields:` line, the value of the field `outputs` (`<fields.N of call 4>`) is `[<A1>]`. In the second line, it holds `<A1>` and `<A2>`. `$W/service.log` has 2 lines, and the terminal shows no new `started` line.
9. Stop both with Ctrl+C. `grep -rc fake-key-5f2c "$W/wb" "$W/wbs" "$W/wbv" "$W/product"` gives 0 for each file.
10. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.generators.guide.test.ts` on Node.js 26, then on Node.js 24. Each run gives `1 passed`. With no Node.js 24 on the machine, record `not run: not installed`.

Automated test: `workbench-app/src/start.generators.guide.test.ts` with `startGuide` (`src/test/code-guide.ts`), the fixture `tests/fixtures/generators/` (`wb`: a workbench model with no entity; `product`: a model with no type, no entity, and no asset), the in-process fake image service (port 0, `images: 'sequence'`), and `WISHEM_SECRETS_FILE` with the key before the start. It makes the `GuideFolders` from `tests/fixtures/generators`. It sends the calls of `topicCalls` through an MCP client of the tool server. It first sends call 5 with no `wish` and expects the refusal. It does steps 5 to 9 with link inputs, and the replay of `src/test/replay-record.ts` with the record of the workbench hub. It gets that hub with the `vi.mock` of `@thrashplay/wishem-host-nodejs`, as `start.task-assets.guide.test.ts` does. It does not depend on the Node.js major. It checks the terminal lines `in the product` only by prefix.

Limits (expected time): the start 24 s (8 s), each of 8 calls 4 s (under 1 s), the reload 6 s (2 s), each of 2 task waits 8 s (2 s), out of date 4 s (1 s), each of 2 rewinds 4 s (1 s), the replay 12 s (3 s), the stop 15 s (3 s), no process 10 s (1 s). The sum is 127 s; the test timeout is 150 s. The rewind goes to the input before the mark of the second `generate`, so `outputs`, `picked`, and the product hash differ from the current values. The test kills each process that it started, on a pass and on a failure, and checks that no process of its folder stays. No hold point is needed: it sends no signal and no event during a start.

## Other work and open bugs

- PR #1566 (#975) plans a new guide topic. It can add a link to the topic `image-filters`. Meeting points: the MODIFIED error text, the list scenario of the requirement "guide with no argument gives the list of topics", `agent/src/guide-topics.test.ts`, `agent/src/guide-pixellab.test.ts`, `agent/src/guide-check.test.ts`, `workbench-app/src/call-tools.guide.test.ts`, `prompt/system.md`, and the table and the count of topics in the README. The change that merges second merges `main` and adds the other name in each place.
- #974 depends on this change (D8). #957 decides a failed push and writes the test guide of the milestone.
- Open bugs: #1588 (a write into a field of a product asset prints the field ID) changes the text of a line of the push, whose label no expected result of this change names; #1587 (the script check does not read each file that Node.js loads) does not touch a one-file script. This change fixes neither.

## Risks / Trade-offs

- [The calls hold IDs only through placeholders, so the agent must copy each ID] → Each ID constant names its call.
- [`settings` is text, so a view cannot edit it] → The view edits only `prompt`; the panel edits the settings fields of `Generator`.
