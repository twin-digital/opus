# Design

## Context

See proposal.md, "Why". These facts are on `main` (commit `7cabdaff9`):

- `core/src/names.ts` holds the name rule of #1434: `isNameField`, `nameFields`, `nameFieldOf`, `nameOf`. The name is the trimmed value of the first `string` field with the label `Name` (case and end spaces ignored) that is not empty.
- `core/src/store.ts` has the handler `setAssetName` (#1904). It writes the name field of the asset, or adds the type `Name` (when no type has the label `Name`) and a `Name` component at the end of the asset. The caller gives the new IDs in `ids`. An empty name clears each `Name` value.
- `workbench-app/src/components/entity-name.ts` has `typeLabels`, `entityName` (`nameOf`, else `typeLabels`, else `No components`), `fileStem`, and `shortId`. `ProductPanel.tsx`, `component-field.ts`, and `removal.ts` call `entityName` for each entity alone. So two entities with the same types show the same text.
- `EntityList.tsx` draws each entity as one `<button>`. It has no key handler and no double-click handler.
- `core/src/problem-thing.ts` reads raw model data and labels the owner of a problem `Entity <short ID>`.
- The tool `query` of `agent` gives `name` only for an asset. The agent has no tool that names an entity.
- `AppBar.tsx` (#1664) has a rename text box with the phases `read`, `edit`, `saving`, `not-saved`. Enter commits, Escape closes, and a blur in `edit` commits.

## Goals / Non-Goals

**Goals:**

- One input names an entity, also an entity with no `Name` field. The page (F2, double click) and the agent (`setEntityName`) send it.
- Two entities with the same types and no name show different texts.
- One rule for the text of an entity, in `core`, for the page and the problems panel.

**Non-Goals:**

- The name of an asset in the page (#1666), and a search by name (#1668).
- A `Rename` item in the right-click menu of #1654.
- An agent tool for `set-asset-name`.
- A stored default name: the store keeps only the names that a person or the agent gives.

## Decisions

### D1: The name is a `Name` component

The entity uses the same `Name` field as an asset. The store does not get `Entity.name`. Reasons:

- #1904 rejected `Asset.name` for rule R6 (each kind of thing is declared). `Entity` and `Asset` are the same form `ComponentOwner`.
- The name rule of `core` and the logic of `set-asset-name` already exist.
- An older model loads with no migration (acceptance criterion 6).
- The inspector shows the `Name` component as a normal component, so a person can also change the name there.

### D2: The input `set-entity-name`

The payload is `{ entity, name, ids? }`, with `ids` `{ componentType?, field?, component? }`. The handler `setAssetName` becomes the common function `setOwnerName(list: 'entities' | 'assets', key: 'entity' | 'asset')`. `set-asset-name` and `set-entity-name` both call it. The steps of `set-asset-name` stay the same. The only differences are the list, the payload key, and the message `No entity has the ID "<ID>"` at the path `payload`, `entity`. Each rule of `set-asset-name` applies the same: the trim, the same name keeps the part, the new type and the new component at the end, the refusal when the type `Name` has no `Name` field, the refusal of an ID that exists, the clear of each `Name` value.

`OPERATIONS`, `handlers`, `StoreInputs.setEntityName`, and `storeInputs(id).setEntityName` get the input. The README table of the inputs gets the row `store/set-entity-name`. The test `update/src/update.test.ts` lists the store inputs, so it gets `product/set-entity-name`.

A running product: `productChanges` of `construct-manager` sends a new `Name` component as `add-component` and a new type as `replace-definitions`. Both keep the live values of the other components. No change of `construct-manager`.

### D3: The default names of the entities

`entityNames(model)` in `core/src/names.ts` gives a `Map<Id, string>` with one text for each entity, in model order:

1. An entity with a name (`nameOf`) gets the name. It gets no number.
2. Each other entity gets its base text: `typeLabels` (the labels of the types of its components, joined with `, `), else `No components`.
3. Among the entities of step 2 with the same base text, in model order, the first gets the base text, and the n-th (n ≥ 2) gets `<base> <n>`.

A name that is the same as a default name is permitted. Names are not unique. The ID stays the identity. A new entity (#713) has no component, so it shows as `No components`, `No components 2`, and so on. A duplicate (#1654) copies each component, so it copies the `Name` component when the entity has one. An unnamed copy gets the next number. `typeLabels` moves from `workbench-app` to `core`. `entity-name.ts` re-exports it, so each importer stays the same.

### D4: The label of a named entity in a problem

`problem-thing.ts` gets `rawName(data, owner)`. It applies the rule of `nameOf` to raw data, with a type check of each read: the `definitions` list, the `components` list, each `type`, `fields`, `label`, and value. Any value of the wrong type gives no name. For an entity with a name, the owner label is `<name> (<short ID>)`. Else it stays `Entity <short ID>`. The label of an asset does not change. The limit `PROBLEM_LIMITS.label` and `cut` still apply. The default name with a number is not used: a problem shows the short ID, so two entities are already different.

### D5: The agent

- `query`: each entity gets `name` when `nameOf` gives a name, in the same place as for an asset: after `id`. An entity with no name has no key `name`.
- The tool `setEntityName` with `{ target, entity, name }`. It sends `setEntityName({ entity, name, ids })` with `ids` from `newId('ct')`, `newId('fld')`, and `newId('c')`. The store uses only the IDs that it needs. The result is `{ ok: true, seq }`. A refusal gives the error result of the store, as the other change tools do.
- The guide: `guide/model-contract.md` says that the name of an entity or an asset is its `Name` field, and that `setEntityName` gives a name in one call. `guide/script-api.md` lists `setEntityName` in the list of the change tools and their events: it causes the events of `setField`, or of `addComponent` when it adds the `Name` component.

### D6: The rename state of a row (the look and feel)

Recorded decision (no brainstorm with the owner): the row changes in place to a text box, on the model of the title of `AppBar`. Reasons: a dialog hides the list, and a text box in place is the habit of a file tree in an editor.

- F2 on a focused row, or a double click on a row, opens the text box. The first click of a double click also selects the entity.
- The text box holds the stored name (`nameOf`), or is empty when the entity has no name. Its placeholder is the default name. All text is selected. The accessible name is `Name of <text of the entity>`.
- Enter, or a blur in the phase `edit`, commits. The commit sends one `set-entity-name`. When the trimmed text is equal to the stored name, or the text is empty and the entity has no name, the box closes with no input.
- Escape closes the box with no input. The focus goes back to the row.
- While the input waits, the box is read-only with `aria-busy` and the mono label `Saving`. A refusal keeps the box open with the alert `The name is not saved. <reason>` in `danger-text` below the row.
- A key in the text box stops at the box. It does not reach a key handler of the list (the keys of #1654: arrows, Delete, Ctrl+D).
- Tokens: the text box uses `surface`, `fg`, `control-border`, a focus ring in `accent`, and a caret in `maker`, as the field row does. No new token and no new component of `ui`.

### D7: The places that show the text of an entity

`ProductPanel.tsx` calls `entityNames(model)` one time for each render. The entity list, the inspector heading, the options of a `reference` field, the items and options of a `reference-list` field, and the owner of a `component` option use the map. `component-field.ts` makes the map from the model of the group of the option. `removal.ts` makes it from the model. `entityName` of `entity-name.ts` is removed, so no caller can use the old rule.

## Interfaces

`core` (`src/names.ts`, exported from `src/index.ts`):

```ts
export const typeLabels: (owner: ComponentOwner, definitions: readonly ComponentTypeDefinition[]) => string | undefined
export const entityNames: (model: Pick<Model, 'definitions' | 'entities'>) => Map<Id, string>
```

`core` (`src/store.ts`):

```ts
export interface SetEntityNamePayload {
  entity: Id
  name: string
  ids?: { componentType?: Id; field?: Id; component?: Id }
}
// StoreInputs
setEntityName(payload: SetEntityNamePayload): Input // type `${id}/set-entity-name`
```

`agent` (`src/tools/schemas.ts`, `src/tools/entities.ts`):

```ts
export const setEntityNameSchema: z.ZodObject<{ target: typeof targetSchema; entity: ZodString; name: ZodString }>
export type SetEntityNameArgs = z.infer<typeof setEntityNameSchema>
export const setEntityName: Tool<SetEntityNameArgs>
```

`workbench-app` (`src/components/EntityList.tsx`):

```ts
export interface EntityListItem {
  // ...the present keys
  /** The stored name, or `undefined`. The text box starts with it. */
  storedName?: string
}
export interface EntityListProps {
  // ...the present props
  /** Sends the name. With no value, F2 and a double click do nothing. */
  onRename?: (id: Id, name: string) => Promise<ChangeOutcome>
  /** The first rename state, for the style guide. */
  initialRename?: { entity: Id; state: 'edit' | 'saving' | 'not-saved'; draft: string; reason?: string }
}
```

## Data model

No new entity of a store. The diagram shows the neighbours that the change uses.

```mermaid
classDiagram
  class Entity { id; enabled; components }
  class Component { id; type; enabled; fields }
  class ComponentTypeDefinition { id; label = "Name"; fields }
  class FieldDefinition { id; label = "Name"; type = string }
  Entity "1" *-- "0..*" Component
  Component --> ComponentTypeDefinition : type
  ComponentTypeDefinition "1" *-- "1..*" FieldDefinition
```

The rename row has this state:

```mermaid
stateDiagram-v2
  [*] --> read
  read --> edit: F2 / double click
  edit --> read: Escape / same text
  edit --> saving: Enter / blur
  saving --> read: saved
  saving --> notSaved: refused
  notSaved --> saving: Enter
  notSaved --> read: Escape
```

## Failure modes

| Failure                                                                               | Result                                                                       | Recovery                                                          |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| The store refuses `set-entity-name` (for example the type `Name` has no `Name` field) | The page keeps the box open with the alert. The agent gets the error result. | The person or the agent corrects the type `Name` and sends again. |
| No input port (a reader link)                                                         | `onRename` has no value. F2 and a double click do nothing.                   | None needed.                                                      |
| The entity is removed while the box is open                                           | The store refuses with `No entity has the ID`. The alert shows it.           | Escape.                                                           |
| A second commit while one waits                                                       | The box is read-only in `saving`. No second input.                           | None needed.                                                      |

`set-entity-name` is idempotent: the same name gives the same part.

## Examples

Agent tool call and result:

```json
{ "tool": "setEntityName", "args": { "target": "product", "entity": "e_1b2c3d4e-5f6a-4b7c-9d8e-9f0a1b2c3d4e", "name": "Gold coin" } }
{ "ok": true, "seq": 42 }
```

A refusal:

```json
{ "ok": false, "text": "The hub refused the input: No entity has the ID \"e_0000\" (payload.entity)" }
```

## UI

Text wireframe of the entity list with the second row in the rename state:

```
ENTITIES  3                       [Create entity]
| Gold coin                                     |
| E_1B2C3D4E                                    |
|[Coin 2______________________________] SAVING  |
| E_5F6A7B8C                                    |
| The name is not saved. <reason>               |   (only after a refusal)
| No components                                 |
| E_9F0A1B2C                                    |
```

States of the row for the style guide: read, edit (empty, with placeholder), edit (with a name), saving, not saved. Each in the light theme and the dark theme. Narrow viewport (390 pixels): the text box fills the row, and the alert wraps. Keyboard: Tab reaches the row; F2 opens the box; Enter, Escape, and Tab (blur) close it; the focus goes back to the row after Enter and Escape.

## Package Impact

| Package                                                                                  | Published | Bump  | Why                                                     |
| ---------------------------------------------------------------------------------------- | --------- | ----- | ------------------------------------------------------- |
| `@thrashplay/wishem-core`                                                                | private   | minor | `entityNames` and `typeLabels` (changeset 01)           |
| `@thrashplay/wishem-core`                                                                | private   | minor | the label of a named entity in a problem (changeset 02) |
| `@thrashplay/wishem-core`                                                                | private   | minor | the input `set-entity-name` (changeset 04)              |
| `@thrashplay/wishem-agent`                                                               | private   | minor | `name` of each entity in `query` (changeset 05)         |
| `@thrashplay/wishem-agent`                                                               | private   | minor | the tool `setEntityName` (changeset 06)                 |
| `@thrashplay/wishem-command`                                                             | private   | none  | a guide test only (empty changeset 07)                  |
| `@thrashplay/wishem-workbench-app`                                                       | private   | minor | the text of each entity in the page (changeset 08)      |
| `@thrashplay/wishem-workbench-app`                                                       | private   | minor | the rename of a row (changeset 09)                      |
| `@thrashplay/wishem-workbench-app`                                                       | private   | patch | the style guide specimens (changeset 10)                |
| each dependent of `core` (`agent`, `command`, `update`, `workbench-app`, and the others) | private   | patch | a dependency changed (changeset 03)                     |

No breaking change. The gate runner checks the list against `check-change.mjs`.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- A store test uses fixed IDs and checks the part, the same object where the spec says so, and the message and the path of each refusal.
- A hub test checks the replay and the rewind of `set-entity-name` that adds the type and the component.
- A guide test that starts processes ends each process on a pass and on a failure. Each time limit is at least 3 times the expected time, and each wait has its own limit below the test timeout.
- A hub test rewinds a rename: the history `Gold coin`, then `Silver coin`, then a rewind to the seq of `Gold coin` gives `Gold coin`.
- A UI test (`structure.guide.spec.ts`, `style-guide.spec.ts`) runs only in a task whose brief gives a UI test run.

## The test guide

Task 4 adds the section "Give an entity a name" to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` with steps 1, 2, 7, and 8. Task 6 adds steps 3 to 6. The automated tests are `command/src/cli.entity-name.guide.test.ts` (steps 1 and 2), `workbench-app/tests/structure.guide.spec.ts` (steps 3, 4, and 6), `workbench-app/src/components/ProductPanel.test.tsx` (step 5), and `agent/src/tools/query.test.ts` (step 8). The step for the owner is by hand. The results of steps 1 to 6 are the results after the change.

<!-- prettier-ignore -->
1. Copy the sample product and add two entities with one `Counter` component each (the command of the section "Make and change a component type", step 5, with `label==='Counter'` and `label==='count'` in place of `Player` and `x`, and the values 1 and 2). Start the workbench. Result: the entity list shows `Counter, Color`, `Counter`, and `Counter 2` (after the change).
2. Stop the workbench. Result: `state.json` has no `Name` component. The older model loaded with no problem.
3. Start the workbench again. Select `Counter`, press F2, type `Gold coin`, and press Enter. Result: the list shows `Gold coin`, and the other added entity now shows `Counter` (it is the first entity with no name and the text `Counter`). `state.json` holds a `Name` component with `Gold coin` in the entity. `definitions/` holds a type with the label `Name`.
4. Double-click `Counter`, type `Silver coin`, and press Escape. Result: the list still shows `Counter`. `state.json` did not change.
5. Select the entity of `Color` (`Counter, Color`). Add a `reference` field to a type, and open its select. Result: the options show `Counter, Color · <short ID>`, `Gold coin · <short ID>`, and `Counter · <short ID>`.
6. Press F2 on `Gold coin`, clear the text, and press Enter. Result: the list shows `Counter, Name` for it (the `Name` component stays, with no value, and keeps its type label), and the other unnamed entity shows `Counter`.
8. The agent tool `query` gives `name: "Bronze coin"` for an entity with the name `Bronze coin` (the test `agent/src/tools/query.test.ts`).

For the owner (no agent runs this step; it needs the real model): with the folders of step 3, wish `Give the second Counter the name Bronze coin`. Result: the list shows `Bronze coin`, and `query` gives `name: "Bronze coin"` for that entity.

## Risks / Trade-offs

- A name in the inspector and in the list: a person can also change the `Name` field in the inspector. Both paths write the same field. This is intended.
- The numbers change when an entity before them gets a name. `Counter 2` can become `Counter`. The short ID stays the same, so the person can still tell the entities apart.
- The Bug #2174 (the spec `structure.guide.spec.ts` fails on a focus race in CI) is open and this change does not fix it. Each new focus check in Task 6.3 uses its own `expect(...).toBeFocused({ timeout })`, not a Tab after a state that is not awaited.
- Tasks 5 to 7 wait for #1654 and #2001. A long wait can make the plan of `EntityList.tsx` out of date. The implementer of Task 6 reads `EntityList.tsx` on `main` first, and reports a difference from this design before code.

## Migration Plan

None. The model format does not change.
