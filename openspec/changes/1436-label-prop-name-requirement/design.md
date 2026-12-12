# Design

## Context

See proposal.md "Why". The facts of the code on `main`:

- `meetsRequirement(definition, requires)` in `core/src/references.ts` maps each item to the first field with `candidate.label === item.name`. Each check of a requirement goes through it: `checkComponentReference` and `componentTargets` (same file), the warnings of `validateModel` (`core/src/validate-model.ts`), `createRef` and `throughWrites` (`update/src/through.ts`), the warnings of the `query` tool (`agent/src/tools/query.ts`), and `componentFieldView` (`workbench-app/src/components/component-field.ts`).
- `validateModel` refuses an item whose `name` is not a prop name (`isPropName`, `^[A-Za-z][A-Za-z0-9]*$`). This rule stays.
- `fieldName(label)` in `core/src/prop-names.ts` gives the prop name of a label: it splits at each character that is not a letter or a digit, and joins the words in camel case (`Tile size` gives `tileSize`, `Image` gives `image`, `tile-size` gives `tileSize`). A new sidecar uses it for its prop map.
- `ref` and `through` use only the requirement of the field. They do not read the prop map or the sidecar of the target. A target needs no script.

## Goals / Non-Goals

**Goals:**

- A requirement can name each field whose label gives a prop name, with the same name that a sidecar gives.
- Each existing match stays a match (an equal label comes first).

**Non-Goals:**

- No change to the form of `requires`, or to the rule that a `name` is a prop name.
- No new UI. The workbench has no editor of `requires`. The picker of a `component` field changes only through core.
- No change to the generated `Refs` type of `script-types`: it uses the `name` of each item already.

## Decisions

### D1: Match the label first, then the prop name of the label

`meetsRequirement` finds the matching field of an item in two passes:

1. the first field with `label === item.name`;
2. if no field has that label, the first field with `fieldName(label) === item.name`.

Then `meetsItem` checks the type and `accept` of that one field, as on `main`. The map of the result holds `item.name` mapped to the ID of the matching field. Import `fieldName` from `./prop-names.js` (no import cycle: `prop-names.ts` imports only types of `model.ts`).

Reasons: the prop name is the name that the agent and a person already see in the generated `Props` of a sidecar, so one field has one name in a script. The first pass keeps each target that matches on `main`. A match on the prop name only (no first pass) would change the match of a type with the labels `tileSize` and `Tile size`. Alternatives: let `name` hold any label (rejected: `ref('target')['Tile size']` is not a prop name, the generated `Refs` type would need quotes, and the issue of #1382 is the name, not the label); a guide text only, with the advice to rename the label (rejected: the issue asks to permit the read when that is possible, and a rename breaks the prop map of each sidecar of the target).

Edit the doc comments of `meetsRequirement` and of `FieldRequirement.name` (`core/src/model.ts`) so that they give the two passes.

### D2: The case of the letters

With D1, the name `image` matches the label `Image`. The main spec has the scenario "A label in a different case" with the result "does not meet". The delta spec changes that scenario, and adds "A name that is not the prop name of the label" (`Image` does not match the label `image`). The test `does not meet a label in a different case` of `core/src/references.test.ts` changes the same way.

### D3: The text of the blueprint and of the documents

`nodejs/wishem/docs/concepts.md` holds the rule of D1 with the label (**Agreed**). This change changes that Agreed text, as `docs/autonomous-flow.md` permits for the lead agent ("Record each such change in the OpenSpec change that makes it"). This section is the record. In `concepts.md`, section "Component references":

- Old: "A component meets the requirement when, for each item, its component type has a field whose label is the `name` exactly and whose type is the `type`. (**Agreed**)"
- New: "A component meets the requirement when, for each item, its component type has a field whose label is the `name`, or else whose prop name is the `name`, and whose type is the `type`. The prop name of a label is the name that a sidecar gets for it: `Tile size` gives `tileSize`. (**Agreed**)"
- Old: "A label in a different case does not meet the name."
- New: "The name `Image` does not meet the label `image`, because the prop name of `image` is `image`."
- Old: "An item matches the first field whose label is the name exactly." (the `meetsRequirement` line of the same section)
- New: "An item matches the first field whose label is the name, and else the first field whose prop name is the name."

Two other documents state the old rule. Task 1 changes them:

- `nodejs/wishem/core/README.md` (line 85): "An item matches the first field whose label is the name exactly." becomes "An item matches the first field whose label is the name, and else the first field whose prop name is the name."
- `nodejs/wishem/docs/glossary.md` (line 133, entry "Requirement"): "A field of the target matches an item when its label is the name exactly and its type is the type." becomes "A field of the target matches an item when its label is the name, or its prop name is the name, and its type is the type."

### D4: The text of the guide and of the tools

- `agent/guide/model-contract.md`, the paragraph that starts "A component meets the requirement when": replace the sentences of the exact match with: "The matching field is the first field of the component type whose label is equal to the `name`. When no label is equal to the `name`, it is the first field whose prop name is equal to the `name`. The prop name of a label is the name that a sidecar gets for it (see the topic `sidecars`): the label `Tile size` gives the name `tileSize`, and the label `Image` gives `image`. The component meets the item when the matching field has the `type` of the item."
- `agent/guide/script-api.md`, section "A write through a reference", after the first paragraph: "A name of the requirement is a prop name. For a target field with the label `Tile size`, the requirement item is `{ name: 'tileSize', type: 'number' }`, and the handler reads `ref('room')?.tileSize`. The target of a reference needs no script and no sidecar: `ref` and `through` use only the requirement of the field."
- `agent/src/mcp.ts`: in the descriptions of `addComponentType` and `addField`, after the text about `requires` of a `component` field, add: "A name of requires matches the label of a field, or else the prop name of a label: tileSize matches Tile size."

### D5: The test of the guide

`agent/src/guide-topics.test.ts` gets one test for each topic of D4: `model-contract` contains `Tile size` and `tileSize`; the section "A write through a reference" of `script-api` contains `ref('room')?.tileSize` and `needs no script and no sidecar`. `agent/src/tool-server.test.ts` gets one test: the descriptions of `addField` and `addComponentType` contain `tileSize matches Tile size`.

## Interfaces

The signature in `@thrashplay/wishem-core` does not change. Its behavior changes as D1 says.

```ts
// @thrashplay/wishem-core, src/references.ts
export const meetsRequirement: (
  definition: ComponentTypeDefinition,
  requires: readonly FieldRequirement[],
) => RequirementResult
```

## Package Impact

| Package                                                                                   | Published | Bump  | Why                                                       |
| ----------------------------------------------------------------------------------------- | --------- | ----- | --------------------------------------------------------- |
| `@thrashplay/wishem-core`                                                                 | private   | minor | An item matches the prop name of a label (D1).            |
| `@thrashplay/wishem-agent`                                                                | private   | patch | Guide topics and tool descriptions (D4).                  |
| `@thrashplay/wishem-update`                                                               | private   | patch | `ref` and `through` read a field by the prop name (test). |
| `@thrashplay/wishem-workbench-app`                                                        | private   | patch | The picker accepts such a target (test, guide test).      |
| Each other dependent of core (for example `wishem`, `docs-check`, `three-renderers`, ...) | private   | patch | Dependent of core; `review-gate.mjs` gives the full list. |

No package is published. No change is breaking for a published package.

## Rules of the tests

- Write each test before the code and show its failing run (an exact assertion on `main` fails: `ok: false` or a warning).
- Use the constants and the helpers of the test file (`sprite`, `field`, `scope` of `references.test.ts`). Use real IDs of the form `fld_<uuid>`.
- The guide test of Task 3 follows the margin rule. Measure the time of one `call-tools` run in 3.1 (expected: 2 s for one run, as in `play-test.guide.test.ts`). Each limit is at least 3 times that time: the limit for a run to finish is 18 s and the limit for a run to stop after the end of the input is 8 s, each wait has its own limit, the sum of the limits is below the test timeout (140 s), and no process stays after a pass or a failure (`afterEach` stops each child). It needs no hold point. Run it 5 times: 3 plain, 2 under load.

## The test guide

The expected results are the results after the change, except step 1 (a run on `main`). Each step uses the repository root as the working folder and Node.js 26.

1. Copy the sample product: `F=$(mktemp -d); cp -r nodejs/wishem/sample-product/{model,views,scripts} "$F"/`. Write `$F.calls.json` with five calls (target `product`): `addComponentType` (label `Room`, one field `Tile size` of the type `number`); `addComponentType` (label `Hero`, the field `room` of the type `component` with `requires: [{ "name": "tileSize", "type": "number" }]`, and the field `size` of the type `number`); `addEntity` with a `Room` component whose `Tile size` is `32`; `addEntity` with a `Hero` component whose `room` names the component of the Room entity; `query`. Run `node nodejs/wishem/workbench-app/scripts/call-tools.ts --product "$F/model" --product-views "$F/views/react" --product-scripts "$F/scripts" --port 0 --hub-port 0 --no-view-types --calls "$F.calls.json"` on `main`. The planner could not run this step: the packages of the worktree are not built. The expected text comes from `describeRequirementItem`, and Task 3 runs the step. Result: each call is `ok`, and the `warnings` of `query` have one line that names `"tileSize" of the type "number"`. Press Ctrl+C.
2. Use a new copy of the sample product. Run the command of step 1 on the branch. Result: each call is `ok`, and the `warnings` of `query` have no line about the reference. Press Ctrl+C.
3. Use a new copy of the sample product. Add to the calls of step 2 a `writeScript` for `Hero` (a `time/advance` handler that returns `{ size: ref('room')?.tileSize }`) and a `playTest` with one `advance` step that reads the Hero component. Run the command. Result: `writeScript` is `ok` and writes no script for `Room`, and the result of `playTest` gives `size: 32` for the Hero component. Press Ctrl+C.
4. Work by hand: start the workbench with the copy of step 2 (`node nodejs/wishem/workbench-app/scripts/start.ts` with the same `--product*` options and a free `--port`), open the page, and select the Hero entity in the product. Result: the field `room` shows the Room component, and the field shows no text "The reference is not valid".

Steps 1 to 3 are also the automated test `workbench-app/src/label-prop-name.guide.test.ts` (Task 3), in the form of `play-test.guide.test.ts`. Step 4 is also the unit test of `componentFieldView` in `workbench-app/src/components/component-field.test.ts` (Task 1).

## Risks / Trade-offs

- [A target that did not meet a requirement now meets it, for example the label `Image` for the name `image`] → The warning of such a reference goes away, and `ref` gives a value where it gave `undefined`. That is the purpose of the change. No model on `main` relies on the warning.
- [Two fields of a target have one prop name] → The first field counts, as in the prop map of a sidecar, where the second field is a `same-name` problem.

## Migration Plan

No migration. Models and scripts stay valid. Rollback: revert the commit of Task 1.
