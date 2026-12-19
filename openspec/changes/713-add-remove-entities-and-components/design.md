# Design

## Context

See proposal.md, "Why". The facts of the code on `main` (62955896e):

- The store of `core` has `add-entity`, `remove-entity`, `add-component`, and `remove-component` (`core/src/store.ts`). `remove-entity` refuses when a `reference` or `reference-list` value names the entity (`validateModel` gives an error). A `component` value that names a removed component gives only a warning, and keeps its value (spec "A removal does not depend on a component reference").
- `ProductTool` sends `<store>/<operation>` for six operations (`ProductChange` of `ProductPanel.tsx`). `<store>` is `product` for `Game` and `store` for `Workbench (tools)`.
- `use-import.ts` makes new IDs with `crypto.randomUUID()`.
- `construct-manager/src/product-changes.ts` turns each change of the product model into inputs of a running product construct. It maps added and removed entities and components, and clears blocking values first. So a running product follows the new inputs with no new code.
- `EntityList` shows `ZeroState` with no action. `ZeroState` of `ui` has only `label` and `message`.
- `ProductTool` moves the focus to the list (`nav`) when the selected entity goes while the focus is in the inspector.

## Goals / Non-Goals

**Goals:** the controls of the issue comment of 2026-12-08: `Create entity` (also in a new project), `Add component` with a select of the types, `Remove` with a check, IDs made by the page, keyboard use, use while the product runs.

**Non-Goals:** see proposal.md, "Out of scope". No change to `product-changes.ts`.

## One change, not two

The outline had two parts that can each merge alone: creation (Tasks 2, 4, 5 add) and removal (Tasks 1, 3, 5 remove, 6). The lead agent kept one change (rule 3 of "The size of a plan"). Reason: the plan has 7 tasks; the two halves share `ProductPanel`, `ProductTool`, the inspector, and one test guide; a split repeats one final review, one pull request, one archive, and one CI run.

## Decisions

### D1. The page makes each ID

`newEntityId()` gives `e_${crypto.randomUUID()}` and `newComponentId()` gives `c_${crypto.randomUUID()}` (`workbench-app/src/components/new-ids.ts`). `use-import.ts` uses them too. The store refuses a used ID, so a collision is a refusal, not a corrupt model. Rejected: an ID from the store or the hub (a new input type and a round trip for a value that the page can make).

### D2. One input for each action

| Action           | Input                      | Payload                                                       |
| ---------------- | -------------------------- | ------------------------------------------------------------- |
| Create entity    | `<store>/add-entity`       | `{ entity: { id, components: [] } }` (no `index`: at the end) |
| Add component    | `<store>/add-component`    | `{ entity, component: { id, type, fields: {} } }`             |
| Remove component | `<store>/remove-component` | `{ component }`                                               |
| Remove entity    | `<store>/remove-entity`    | `{ entity, clearReferences: true }`                           |

One input is one step in the record, so one rewind (and the undo of #1591) undoes one action. `ProductChange` gets the four operations. `toChange` of `ProductTool` gets the subject of each alert (D8).

### D3. `remove-entity` with `clearReferences`

With `clearReferences: true`, the store function of `remove-entity` removes, in the entities and the assets of the part, each `reference` value that names the entity (the key goes from `fields`) and each item of a `reference-list` value that is the entity (the other items keep their order). Then it removes the entity and checks the model as now. Each owner with no such value stays the same object. A `component` value keeps its value (the existing rule). With no key or `false`, the function is the same as now. A value that is not a boolean is refused at the path `payload`, `clearReferences`. `storeInputs().removeEntity(entity, options?)` adds the key only when `options.clearReferences` is `true`.

Rejected: (a) block the removal while a reference exists: the person must find and clear each reference by hand. (b) one input for each reference and then the removal: many steps for one undo, and a partial state when a later input is refused. (c) clear by default: it changes the contract of `remove-entity` for each existing caller, also `product-changes.ts` and the agent.

### D4. The effects of a removal

`removalEffects(model, target)` (`workbench-app/src/components/removal-effects.ts`) is pure. `target` is `{ kind: 'entity', id }` or `{ kind: 'component', id }`. It gives:

- `values`: one item `<type label> · <field label>` for each field with a value in the removed components (all components of an entity), in the order of the components and the fields.
- `cleared`: for an entity, one item `<owner name> · <short ID> · <field label>` for each `reference` value and each `reference-list` value of a different owner (entity or asset) that names it. The owner name of an entity is `entityName`, and of an asset the label of `assetLabel` (`assets.ts`).
- `invalid`: the same form, for each `component` value of a component that stays and that names a removed component.

A self-reference (a value of the removed entity that names itself) is not an item. The check is needed when any list has an item. `ProductPanel` computes the effects from the model of each render, so the check follows each change (spec "The check names what a removal loses").

The model of the panel is the only model that `removalEffects` reads. A `component` value of `Workbench (tools)` that names a component of `Game` is not in the check (the panel reads `store` only for that model, spec "The parts that the product panel reads"). After the removal, such a row shows `(not valid)` (existing rule).

### D5. The look and feel

The lead agent and the planner decided it alone (`docs/autonomous-flow.md`, "How a change is made"). The options were three: (A, selected) a button next to the thing that it acts on; (B) a right-click menu, which #1654 adds on top of A; (C) one toolbar above the panel. A keeps each control in the order of the Tab key next to its thing, needs only catalog components (`Button`, `Select`, `Callout`, `Field`), and adds no row on a narrow page. C is far from the thing and adds a row. B alone has no control that a person sees.

### D6. Where the check shows

The check of the entity shows below the heading and the ID of the inspector, in place of the `Remove` of the heading. The check of a component shows at the top of its group, below the legend. One check is open at a time: a press of a different `Remove` closes the open check. A change of the selection, or the end of the target, closes it. `RemoveCheck` is a new component of `workbench-app` (`src/components/RemoveCheck.tsx`), next to `RemovePackageCheck` and `UndoCheck`, with `Callout`, `Button`, and lists like `UndoCheck`.

### D7. Selection and focus

- `Create entity`: after the accepted input, `ProductTool` selects the new ID. The inspector of the new entity moves the focus to the select `Component type` (a prop `focusAdd` of `EntityInspector`, true once for an entity that the panel just made). With no component type, the focus goes to the `Remove` of the new entity.
- `Add`: the focus stays on `Add`.
- Remove of a component: after the accepted input, the focus goes to the `Remove` of the component that is now at the same index, else the previous one, else the select `Component type`.
- Remove of the selected entity: the selection clears and the focus goes to the list (`nav`), with the existing effect of `ProductTool`. The tracking of the focus counts a focus in the check as a focus in the inspector.
- The check: at its open, the focus goes to `Cancel`. Escape in the check, or `Cancel`, closes it and moves the focus to the `Remove` that opened it. After a refusal, the focus stays on `Remove` of the check.

### D8. Busy, disabled, and refused states

- With no input port (`input` is `undefined`), each new button and the select are disabled with `focusableWhenDisabled`.
- While an input waits, its button shows the loading state of `Button`; a second press sends nothing.
- A refusal shows an alert (`role='alert'`) with the subject text and `outcomeText` of `src/outcome-text.ts`: `The entity is not created. <reason>` below `Create entity` (header or zero state), `The component is not added. <reason>` below the row `Add component`, `The component is not removed. <reason>` or `The entity is not removed. <reason>` in the check, or below the `Remove` when the removal had no check. The next press of the same control removes the alert.

## Interfaces

`@thrashplay/wishem-core` (`src/store.ts`):

```ts
export interface RemoveEntityPayload {
  /**
   * The ID of the entity.
   */
  entity: Id
  /**
   * With `true`, the input also clears each `reference` value and each `reference-list` item that names the entity.
   */
  clearReferences?: boolean
}

export interface StoreInputs {
  removeEntity(entity: Id, options?: { clearReferences?: boolean }): Input
  // the other members do not change
}
```

`@thrashplay/wishem-ui` (`src/components/ZeroState.tsx`):

```ts
export interface ZeroStateProps {
  label: string
  message: string
  /**
   * A control below the message, for example a button.
   */
  action?: ReactNode
}
```

`@thrashplay/wishem-workbench-app` (private):

```ts
// src/components/new-ids.ts
export const newEntityId: () => Id
export const newComponentId: () => Id

// src/components/removal-effects.ts
export type RemovalTarget = { kind: 'entity'; id: Id } | { kind: 'component'; id: Id }
export interface RemovalEffects {
  values: string[]
  cleared: string[]
  invalid: string[]
}
export const removalEffects: (model: Model, target: RemovalTarget, files?: AssetFiles) => RemovalEffects
export const needsCheck: (effects: RemovalEffects) => boolean

// src/components/RemoveCheck.tsx
export interface RemoveCheckProps {
  name: string
  effects: RemovalEffects
  busy?: boolean
  alert?: string
  onCancel: () => void
  onRemove: () => void
}

// src/components/ProductPanel.tsx
export type ProductChange =
  | { operation: 'set-field'; payload: SetFieldPayload }
  | { operation: 'add-reference' | 'remove-reference'; payload: ReferencePayload }
  | { operation: 'set-entity-enabled'; payload: SetEntityEnabledPayload }
  | { operation: 'set-component-enabled'; payload: SetComponentEnabledPayload }
  | { operation: 'add-entity'; payload: AddEntityPayload }
  | { operation: 'add-component'; payload: AddComponentPayload }
  | { operation: 'remove-component'; payload: RemoveComponentPayload }
  | { operation: 'remove-entity'; payload: RemoveEntityPayload }

// src/components/EntityList.tsx: EntityListProps gets
//   action?: ReactNode   (shown in the header and in the zero state)
// src/components/EntityInspector.tsx: EntityInspectorProps gets
//   types?: readonly { id: Id; label: string }[]
//   onAddComponent?: (type: Id) => Promise<ChangeOutcome>
//   onRemoveEntity?: () => Promise<ChangeOutcome>
//   onRemoveComponent?: (component: Id) => Promise<ChangeOutcome>
//   effectsOf?: (target: RemovalTarget) => RemovalEffects
//   focusAdd?: boolean
```

`ProductTool` makes the ID of a new entity, sends the input, and selects the ID after an accepted outcome.

## Sequence

```mermaid
sequenceDiagram
  actor P as Person
  participant Page as ProductTool (page)
  participant Hub as workbench hub (store product)
  participant CM as construct-manager
  participant Run as product construct
  P->>Page: Remove (entity Room)
  Page->>Page: removalEffects: values or references
  Page-->>P: check Remove Room?
  P->>Page: Remove in the check
  Page->>Hub: product/remove-entity {entity, clearReferences: true}
  alt accepted
    Hub-->>Page: ok, part product without Room
    Page-->>P: list without Room, focus on the list
    Hub->>CM: part product changed
    CM->>Run: clear-field / remove-reference ..., remove-entity
  else refused
    Hub-->>Page: refused, problems
    Page-->>P: alert "The entity is not removed. <reason>" in the check
  end
```

## Examples

The input of `Remove` in the check of `Room` (`e_1a2b3c4d-…`) while the field `target` of `Pointer` names it:

```json
{
  "type": "product/remove-entity",
  "payload": { "entity": "e_1a2b3c4d-0000-4000-8000-000000000001", "clearReferences": true }
}
```

The check:

```text
Remove Room?
  Values that go
    Room · name
  References that are cleared
    Pointer · e_77aa01b2 · target
                                   [Cancel] [Remove]
```

A refused `clearReferences`:

```json
{ "type": "product/remove-entity", "payload": { "entity": "e_…", "clearReferences": "yes" } }
```

The outcome is refused with the problem at the path `payload`, `clearReferences`, and the alert in the page is `The entity is not removed. <text of outcomeText>`.

## Failure Modes

| Failure                                                | Result                                                                    | Recovery                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------- | ---------------------------------- |
| The link closes while an input waits                   | `sendInput` gives a not-ok outcome; the alert of D8 shows                 | Press again after the link is back |
| A hand edit removes the target while the check is open | The check closes; the selection clears for an entity                      | None needed                        |
| A hand edit adds a reference while the check is open   | The check shows the new item; `clearReferences` clears it too             | None needed                        |
| A collision of a new ID                                | The store refuses; the alert shows                                        | Press again (a new ID)             |
| A second press while an input waits                    | The button is busy and sends nothing                                      | None needed                        |
| A refusal by the running product construct             | The workbench store keeps the change; `product-changes.ts` reports as now | Existing behavior                  |

Each action is one input and is not idempotent: a second `add-entity` makes a second entity. The busy state of D8 prevents a double press.

## UI

Option A of D5. Wide (768 pixels or more), entity selected:

```text
+-------------------------------+------------------------------------------------+
| Model [Game v]                | Counter, Color                       [Remove]  |
|-------------------------------| E_99969ED3-F499-...                            |
| ENTITIES   1   [Create entity]| [x] Enabled                                    |
| > Counter, Color              | Counter C_3B9F1D2E                   [Remove]  |
|   E_99969ED3                  |   [x] Enabled                                  |
|-------------------------------|   count [ 0      ] [Clear]                     |
| ASSETS ...                    | Color C_8E2A5C71                     [Remove]  |
|                               |   [x] Enabled                                  |
|                               |   color [#1d4ed8 ] [Clear]                     |
|                               | Component type [Image v]  [Add]                |
+-------------------------------+------------------------------------------------+
```

No entity:

```text
| ENTITIES                      |                                                |
|      No entities yet.         |        Select an entity to change it.          |
|      [Create entity]          |                                                |
```

- Components: `Button` (variant `quiet` for `Create entity`, `Remove`, and `Add`; variant `danger` for `Remove` in the check), `Select` and `Field` for `Component type`, `Callout` (variant `warning`) for the check, the alert line of `FieldRow` for a refusal. No new token.
- New or changed components in the style guide: `ZeroState` with an action (section `AppBarAndZeroState`); `EntityList` with the action, with and without items; `EntityInspector` with the remove buttons and the row `Add component`, with types, with no type, busy, refused, and disabled (no input port); `RemoveCheck` with each list alone, all three lists, busy, refused, and a long list that scrolls (section `ProductPanelSpecimens`). Each in light and dark, with the screenshot tests and the axe tests of `style-guide.spec.ts`.
- Narrow (below 768 pixels): the list is above the inspector as now. The header of the list and the legend rows wrap; `Remove` stays at the end of its row. The row `Add component` puts `Add` below the select when the width is short.
- Keyboard: each control is a button or a select in the order of the Tab key: `Create entity` after the count, before the items; `Remove` of the entity after the heading; `Remove` of a component after the legend label; the row `Add component` last. Focus moves of D7.

## Package Impact

| Package                            | Published | Bump  | Why                                                              |
| ---------------------------------- | --------- | ----- | ---------------------------------------------------------------- |
| `@thrashplay/wishem-core`          | yes       | minor | `remove-entity` gets `clearReferences`                           |
| `@thrashplay/wishem-ui`            | yes       | minor | `ZeroState` gets `action`                                        |
| `@thrashplay/wishem-workbench-app` | private   | minor | the controls, the check, the style guide, the Playwright project |

No breaking change. One changeset for each distinct change: `713-01` (core minor, `clearReferences`), `713-02` (workbench-app patch, the IDs and the effects), `713-03` (ui minor, `ZeroState.action`), `713-04` (workbench-app patch, `RemoveCheck`), `713-05` (workbench-app minor, `Create entity`), `713-06` (workbench-app minor, add and remove a component), `713-07` (workbench-app minor, remove an entity), and `713-08` (a patch for each dependent of `core` and `ui` that `pnpm exec changeset status` names, for example `@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, and `@thrashplay/wishem-three-renderers`).

## The test guide

The results are the results after the change. Use a free port in place of 4797.

1. Make copies of the sample product and of the workbench model:

   ```bash
   D=$(mktemp -d)
   S=nodejs/wishem/sample-product
   cp -r "$S/model" "$D/model"; cp -r "$S/scripts" "$D/scripts"; mkdir "$D/views"
   cp "$S"/views/react/{ClearColor,Count,Sprite}.view.json "$S"/views/react/{ClearColor,Count,Sprite}.tsx "$D/views/"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"; cp -r nodejs/wishem/workbench/scripts "$D/wb-scripts"
   ```

2. Start the workbench:

   ```bash
   node nodejs/wishem/workbench-app/scripts/start.ts --model "$D/wb-model" --scripts "$D/wb-scripts" \
     --product "$D/model" --product-scripts "$D/scripts" --product-views "$D/views" \
     --no-view-types --port 4797 --hub-port 0
   ```

   Result: a line is `wishem: workbench at http://127.0.0.1:4797/`.

3. Open the address. Press **Run**. Result: the stage shows `Count` and the color of the sample entity.
4. With the keyboard only, Tab to `Create entity` and press Enter. Result: the list shows a second item `No components` that is selected, and the focus is on the select `Component type`. `node -e 'console.log(require(process.argv[1]).entities.length)' "$D/model/state.json"` prints `2`.
5. Select `Counter` with the arrow keys, Tab to `Add`, and press Enter. Result: the group `Counter` shows with `no value`; the list name is `Counter`. Type `5` in `count` and press Enter. Result: the stage shows a second line that starts with `Count`, and the run did not restart (the first count did not go back to `0`).
6. Press `Remove Counter · <short ID>` of the new group. Result: the check `Remove Counter?` shows `Counter · count`, and the focus is on `Cancel`. Press Escape. Result: the check closes, and the focus is on that `Remove`.
7. Press that `Remove` again, and `Remove` in the check. Result: the group goes, the focus is on the select `Component type`, and the stage shows one `Count` line.
8. Press `Remove No components · <short ID>` in the heading. Result: no check shows, the list has one item, and `state.json` has one entity.
9. Stop the run. Add a component type `Pointer` with a `reference` field `target`, and an entity `Pointer` whose `target` names the sample entity:

   ```bash
   F=nodejs/wishem/workbench-app/tests/fixtures/structure
   cp "$F"/definitions/*.json "$D/model/definitions/"
   cp "$F/state.json" "$D/model/state.json"
   ```

   Result: the list shows the sample entity and `Pointer`, with no reload.

10. Select the sample entity, press `Remove`, and read the check. Result: `Values that go` has `Counter · count` and `Color · color`; `References that are cleared` has `Pointer · <short ID> · target`. Press `Remove`. Result: the list shows only `Pointer`, and `state.json` has no value of `target`.
11. Only a program does this step: a link client sends `hub/rewind` with the sequence number before that input. The page has no control for the rewind of a change of the panel (#1591, #1655). Result: the sample entity is back at the first position, and `target` names it again.
12. Select `Workbench (tools)` in the select `Model` and press `Create entity`. Result: the list shows a new item, `$D/wb-model/state.json` has it, and `$D/model/state.json` does not change.

Stop the workbench with Ctrl+C.

The same steps as a program: `pnpm --dir nodejs/wishem/workbench-app run test:ui --project=structure` runs `tests/structure.guide.spec.ts` with steps 3 to 12 (step 11 through a link client, as `order-enabled.guide.spec.ts` does). Result: each test passes.

## Other work and open bugs

- #1738 (a check box and a select of a field lose the focus after a change) and #1731 (a check box and a select keep a refused choice) are in `FieldRow`. The select `Component type` is not a `FieldRow`, and it changes no value, so the change does not touch them.
- #1434 (two entities and nine assets show with the same name): the check shows the short ID with each owner name for this reason. The change does not fix #1434.
- #1591 (no undo control for a change that no wish made) and #1655 (undo and redo, Ctrl+Z): each add and removal of the panel is one input of the record, so the control of #1591 can undo it with one rewind. This change adds no control and does not fix #1591. Step 11 of the test guide uses a link client for this reason.
- #1654 (duplicate, menu, keys) and #840 (order) build on this change. #1649 adds component types; until then, `Add component` lists the types of the definition files.

## Risks / Trade-offs

- [A person removes much with one press of `Remove` in the check] → The check names each loss before the press. The page has no undo control (#1591); a link client can restore all of it with one rewind.
- [`clearReferences` hides a reference that the person did not see] → The check lists each cleared reference before the press.
- [A reference from the other model breaks with no warning] → The row shows `(not valid)` (existing rule); recorded in "Out of scope" of the proposal.
- [The Playwright project changes files of the shared server `run`] → The test restores, also on a failure, `.e2e-run-product/state.json` (from `sample-product/model/state.json`), removes the copied Pointer definition from `.e2e-run-product/definitions/`, and restores `.e2e-run-model/state.json` (from `workbench/model/state.json`). It then verifies that the select `Component type` lists only `Image`, `Counter`, `Sprite`, and `Color`.
