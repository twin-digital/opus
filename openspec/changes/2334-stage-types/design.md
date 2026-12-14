# Design

## Context

- `2332-image-pipeline-core` defines a stage type: a component type of the workbench with the standard fields, and a script made with `stage()` whose sidecar has the key `stage`. A pipeline is a pipeline component with the ordered list `stages`, and the pipeline component gives the result: the type `Pipeline` is not a stage type. A stage costs money when its script has a secret. The system has no automatic kind and no manual kind. The reconciler and the page read the stage types from the sidecars of the loaded scripts and of the part `code`.
- The agent writes a component type with `addComponentType`, a script with `writeScript` (a checked, live write with a stored wish), and a view with `writeView`. A write is one input of the wish, and the undo of the wish removes it.
- The stage types of Wishem are in `image-pipeline/stages/`. No tool changes them.
- The guide topics `generators` and `image-filters` teach the chain of targets of the milestone `[WSH] Static sprite pipeline`.

## Goals / Non-Goals

**Goals:**

- The wish "a stage that flips the picture left to right" gives a stage type that `Add step` offers, with one tool call for the type and one for the script.
- A derived stage type is a full copy in the project. Wishem can change the original later with no effect on the copy.
- The agent no longer builds a chain of targets for a step of an image asset.

**Non-Goals:**

- Sharing of a stage type between projects, and an update of a derived type.
- The removal of the topics `generators` and `image-filters`. The owner decided on 2026-12-13 that this milestone removes them. `2335-generate-stage` does it (its Task 7), when `Generate` takes the place of the example generator. This change does not change the two topics.
- The mechanical edit tools as stage types (release 2).

## Decisions

### D1. addStageType adds the type with its standard fields

`addStageType` takes `label`, the optional `each` and `cost` (the price of one run in US dollars, for the run button), and `settings` (a list of `{ label, type, accept?, requires? }` in the form of `addComponentType`). It sends one `store/add-component-type` input: the standard fields first, then the settings. It refuses a setting with the label of a standard field, a label that a component type of the workbench has, and the label `Result`.

The result gives the ID of the type, the ID of each field, and `sidecar`: `{ componentType, stage: { each?, cost? } }`. The agent gives this object to `writeScript`.

The tool has no argument that makes a stage type cost money. A stage type costs money when its script has a secret: the agent gives `secrets` in the argument `sidecar` of `writeScript`, as for each script. No argument declares such a stage type free. The money gate of the core design (D15) then lets only an action of a person start its run.

- Alternative: the agent calls `addComponentType` with the eight standard fields. Rejected: one wrong label breaks the stage, and the guide would carry the list.

### D2. writeScript accepts the key stage

The argument `sidecar` of `writeScript` gets the optional key `stage`. A write with no `stage` keeps the key of the sidecar, as it keeps `secrets`. The check before the write (`checkScript`, and `checkScripts` of `2332`) gives these problems:

- `the script of a stage type is made with stage()`
- `the entry "stage.run" is not an entry of "stage"`
- `the component type has no field "<name>" of the type <type>` for a missing standard field

### D3. The generated type Settings

For a sidecar with the key `stage`, the generator writes into `<Name>.script.gen.ts` the type `Settings`: each prop of the prop map that is not a standard field, with its type. A stage script imports it: `stage<Settings>(…)`.

### D4. deriveStageType copies a stage type of Wishem

`deriveStageType` takes `from` (the label of a stage type of Wishem) and `label`. It sends, as inputs of the wish:

1. `store/add-component-type` with the fields of the original and new IDs.
2. The script of the original, with the new name, a sidecar with the new IDs and `stage.from`, and the stored wish `A copy of the stage type <from>.` (`by: "agent"`).
3. The view of the original, when it has one, with the new name and a sidecar with the new IDs.

The script and the view go through the write path of `writeScript` and `writeView`, so the check runs first, and nothing is written with a problem. A helper file of the view folder of the original is copied with the view when the project has no file of that name.

The views and the scripts of Wishem follow the rules of a project file (a test of `2333` and of `2332` checks it), so a copy passes the check.

The type `Pipeline` cannot be derived: it is not a stage type, and each pipeline has the pipeline component of Wishem. A derived type keeps `secrets` of the original, so a copy of a stage type that costs money costs money.

### D5. A stage type shows with no restart

A write of a stage script reloads the scripts, and the part `code` gets the sidecar. The reconciler and the page read the stage types at each use. So `Add step`, `addStage`, and the reconciler have a new type after the write, with no other step.

### D6. A stage type that a pipeline uses is not removed

`removeComponentType` refuses a stage type that a stage of a pipeline has, with `The stage type <label> is used by the pipelines of: <files of the assets>. Remove these stages first.` The argument that clears the uses does not apply to a stage type.

### D7. The guide

- New topic `stage-types`: when a wish needs a stage type; the two tool calls; `stage()` with the request and the context; the standard fields and the reserved notes; when a stage runs (the source hash, and no automatic and no manual kind); a stage that costs money (a script with a secret, the money gate, and the price `cost`); a stage that works on each picture alone (`each`), and a filter that gives the reason of a dropped picture in the note `dropped` of a picture that it keeps out of its output; the outcome key `failed`, next to `dropped`, for the input pictures that the run did not handle; a view of a stage type; a derived stage type; and the complete example `Flip`.
- The system prompt: a wish for a step, a filter, or a stage of an image makes a stage type of the topic `stage-types`, and the agent does not use the topics `generators` and `image-filters` for an image asset.

## Interfaces

`@thrashplay/wishem-agent` (`src/tools/schemas.ts`, `src/tools/stage-types.ts`):

```ts
export const addStageTypeSchema = z.object({
  label: z.string().min(1).max(64),
  /** The price of one run in US dollars, for the run button. */
  cost: z.number().min(0).optional(),
  /** The stage works on each picture alone (a repair or a filter). */
  each: z.boolean().optional(),
  settings: z.array(fieldSchema).max(32).default([]),
})

export interface AddStageTypeResult {
  componentType: Id
  /** The field IDs by label: the standard fields and the settings. */
  fields: Readonly<Record<string, Id>>
  /** The sidecar argument of writeScript. */
  sidecar: { componentType: Id; stage: StageSidecar }
}

export const deriveStageTypeSchema = z.object({
  from: z.string().describe('The label of a stage type that comes with Wishem.'),
  label: z.string().min(1).max(64),
})

export interface DeriveStageTypeResult {
  componentType: Id
  script: string
  view?: string
}
```

`@thrashplay/wishem-image-pipeline` (`src/node.ts`):

```ts
/** The code and the sidecars of a stage type of Wishem, for a copy. */
export const readBuiltInStage: (label: string) => Promise<
  | {
      definition: ComponentTypeDefinition
      script: { code: string; sidecar: ScriptSidecar }
      view?: { code: string; sidecar: unknown; helpers: Readonly<Record<string, string>> }
    }
  | undefined
>
```

`@thrashplay/wishem-scripts`: the generated file of a stage script exports `Settings`.

## Main flow

```mermaid
sequenceDiagram
  participant Designer
  participant Agent
  participant Tools as Tool server
  participant Hub
  participant Page

  Designer->>Agent: "Make a stage that flips the picture left to right"
  Agent->>Tools: guide stage-types
  Agent->>Tools: addStageType { label: Flip, each: true }
  Tools->>Hub: store/add-component-type (wish)
  Tools-->>Agent: componentType, fields, sidecar
  Agent->>Tools: writeScript { name: Flip, code, sidecar, wish }
  Tools->>Tools: check (stage rules)
  alt the check finds a problem
    Tools-->>Agent: error result with the problems, nothing written
  else
    Tools->>Hub: code write (wish)
    Hub-->>Page: the part code with the sidecar
    Page-->>Designer: Add step lists Flip
  end
  Agent->>Tools: reply
```

## Failure Modes

| Failure                                                 | Behavior                                                                                  | Recovery                                                                                |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `addStageType` succeeds and `writeScript` fails         | The type exists with no script. It is not a stage type, and `Add step` does not offer it. | The agent corrects the code and writes again, or the undo of the wish removes the type. |
| A write of `deriveStageType` fails after the type input | The result is the error of the write, and it names the applied inputs.                    | The undo of the wish, or the agent removes the type.                                    |
| The label of a derived type exists                      | Refused before the first input.                                                           | A different label.                                                                      |
| A person removes a standard field of a stage type       | `readPipeline` gives the problem (`2332`).                                                | A wish or a person adds the field.                                                      |
| The original changes in a later version of Wishem       | The derived type keeps its copy.                                                          | None. This is the rule.                                                                 |

`addStageType` and `deriveStageType` are not idempotent: a second call with the same label is refused.

## Examples

```json
{ "tool": "addStageType", "arguments": { "label": "Flip", "each": true, "settings": [] } }
→ { "componentType": "ct_5b0e…", "fields": { "name": "fld_01…", "input": "fld_02…", "output": "fld_03…", "runs": "fld_04…",
    "run": "fld_05…", "made": "fld_06…", "taken": "fld_07…", "problem": "fld_08…", "spent": "fld_09…" },
    "sidecar": { "componentType": "ct_5b0e…", "stage": { "each": true } } }

{ "tool": "addStageType", "arguments": { "label": "Flip", "settings": [{ "label": "input", "type": "string" }] } }
→ error: "settings.0.label: \"input\" is a standard field of a stage."

{ "tool": "deriveStageType", "arguments": { "from": "Pipeline", "label": "My result" } }
→ error: "from: Pipeline is not a stage type that comes with Wishem."
```

The script of the wish:

```ts
import { stage } from '@thrashplay/wishem-scripts'
import type { Settings } from './Flip.script.gen.js'

export default stage<Settings>(async ({ input }, { bytes, png }) => {
  const pictures = []
  for (const picture of input) {
    const data = await bytes.get(picture.image)
    if (data === undefined) {
      throw new Error(`The bytes of the picture ${picture.label ?? picture.image} are not in the store.`)
    }
    const image = png.decode(data)
    const flipped = new Uint8Array(image.data.length)
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const from = (y * image.width + x) * 4
        const to = (y * image.width + (image.width - 1 - x)) * 4
        flipped.set(image.data.subarray(from, from + 4), to)
      }
    }
    pictures.push({ image: png.encode({ ...image, data: flipped }) })
  }
  return { pictures }
})
```

## Package Impact

| Package                             | Published or private | Bump  | Why                                                                      |
| ----------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------ |
| `@thrashplay/wishem-agent`          | private              | minor | The two tools, the sidecar argument, the refusal, the guide, the prompt. |
| `@thrashplay/wishem-scripts`        | private              | minor | The generated type `Settings`.                                           |
| `@thrashplay/wishem-image-pipeline` | private              | minor | `readBuiltInStage`.                                                      |
| `@thrashplay/wishem-workbench-app`  | private              | patch | It runs the tool server. A new test and a fixture.                       |
| `@thrashplay/wishem`                | private              | patch | The archive holds changed packages.                                      |

No published package changes. No package and no dependency is new (`agent` depends on `image-pipeline` from `2332`).

## Risks / Trade-offs

- A stage type of the project does not get a later improvement of Wishem. The owner accepted this risk in #2330.
- Until `2335` removes the two old topics, the guide holds them next to the topic `stage-types`. The system prompt tells the agent which one to use.
- A wish that makes a stage type and uses it in one turn needs the reload of the scripts before `addStage`. `addStage` reads the stage types at the call, after the write.

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- A test of a tool uses the fixture of `agent/src/tools/assets.test.ts` and checks the record: the type, the payload, and the source of each input.
- Each code example of the topic `stage-types` passes the type check of the guide tests.
- Each time limit of a test with real processes or a browser is at least 3 times the expected time. Each wait has its own limit below the limit of the test. No process stays after a pass or a failure.
- The test with the scripted adapter uses real processes, in the form of `workbench-app/src/start.*.test.ts`. Each limit is at least 3 times the expected time. No process stays after a pass or a failure. Run it five times in a row, each in a slot: three plain runs, and two under load.

## The test guide

Each result is the result after this change. Each step uses the root of the worktree and Node.js 26. Run each lint, test, and build command in a slot.

1. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/stage-types.test.ts src/guide-topics.test.ts src/system-prompt.test.ts`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.stage-type.test.ts`. Result: the test passes. It checks in its temporary folder, which it removes, that `workbench/scripts/Flip.ts` and `Flip.script.json` exist, that the sidecar has `"stage": { "each": true }`, and that the picture of the asset `arrow` is the mirror of `tests/fixtures/stage-type/arrow.png`.
3. Run the same test with `-t "derived"`. Result: the project holds `MyFile.ts`, its sidecar has `"from": "File"`, and `git status` of `nodejs/wishem/image-pipeline/stages` shows no change.
4. Run `pnpm --filter @thrashplay/wishem-image-pipeline exec vitest run src/stage-types.test.ts`. Result: each test passes. The tests check that a script whose sidecar has the key `stage` is a stage type that `Add step` offers, and that a script with no key `stage` is not offered.
5. Run `pnpm --filter @thrashplay/wishem-image-pipeline exec vitest run src/read.test.ts -t "no script"`. Result: the three tests pass ("skips a component whose type has no script", "gives the problem of each stage of a type with no script, by its name", and "gives one problem for an item with a missing field and no script"). They check the problem `The stage Flip has no stage type. Its script is gone.` for a stage whose script is removed.

The wish with the real agent, and the walk of `Add step` and `Undo last wish` in a browser, are steps of the test guide of the milestone. They are not steps of this change.
