# Design

## Context

See proposal.md "Why". The current state on `main` (3f55d84dc):

- `workbench-app/src/components/EntityList.tsx` draws one `<button>` for each entity in a `<nav aria-label='Entities'>`. It has no key handler and no menu. The button `Create entity` sends `add-entity` through `onCreate`.
- `ProductPanel.tsx` holds the remove flow of #713: `press(target)` sends the removal at once or opens `RemoveCheck` in the inspector. `RemoveCheck` puts the focus on `Cancel`, and `close(target)` returns the focus to the remove button (`buttonOf`).
- `ProductTool.tsx` holds the selection. After `onCreated(id)`, it selects the new entity when the model holds it (either order), and moves the focus to the select `Component type`.
- `ui/src/components/Menu.tsx` is the menu of the catalog. The caller spreads `MenuTarget` (`ref`, `onContextMenu`, `onKeyDown`) on its own element. A right click, Shift+F10, and the menu key open it. Escape and a choice return the focus to the target before `onSelect`. A key in the open menu does not reach the ancestors. No product code uses it yet.
- The agent has `addEntity` (`agent/src/tools/entities.ts`). It makes new component IDs, so the agent cannot copy an entity whose `component` field names a component of the same entity with one call.
- A `component` field value is the ID of one component (`core/src/model.ts`). No other field type holds a component ID.

## Goals / Non-Goals

**Goals:**

- One copy rule in `core`, used by the page and by the agent.
- A wish and a hand edit give the same copy: one `add-entity` input, directly after the original.
- The menu and the keys of the entity list reuse the remove flow and the check of #713.

**Non-Goals:**

- A copy between projects, a copy of more than one entity, and F2 (#1665).
- A menu on an asset row, or on a component group of the inspector.
- A change of the `Menu` component of `ui`.

## Decisions

### D1: The copy rule is a pure function of core

`duplicateEntity(entity, definitions, makeId)` in `core/src/duplicate.ts`, exported from `core/src/index.ts`. It first maps each component ID of the original to `makeId('c')`. Then it copies each component in order with the same `type`, `enabled`, and `fields`. For each field whose definition has the type `component` and whose value is a key of the map, it puts the mapped ID. Each other value is the same value (the arrays are immutable values of the model, so a shallow copy of `fields` is enough). A component whose type the definitions do not hold keeps its values. The entity gets `makeId('e')` and the flag `enabled` of the original.

Alternative: map each string value that equals a component ID of the entity, with no definitions. Rejected: a `string` field can hold the same text, and the rule must follow the field type.

Alternative: a new store input `duplicate-entity`. Rejected: `add-entity` already holds a full entity with an index, and one input of a known operation keeps the undo, the record, and the product changes the same.

### D2: The agent tool duplicateEntity

`agent/src/tools/entities.ts` gets `duplicateEntity`. It resolves the target with `resolveTarget`, finds the entity in `model.entities`, and refuses with `The <target> has no entity <ID>.` when it does not find it (no input). It calls `duplicateEntity(entity, model.definitions, newId)` and submits `inputs.addEntity(copy, index + 1)` through `submit(context, 'duplicateEntity', ...)`, with the extra result `{ entity, components }` (the new IDs in their order). The schema `duplicateEntitySchema` is `{ target, entity: idSchema('the entity') }`. `mcp.ts` registers it directly after `removeEntity`, with the description `Adds a copy of an entity directly after it, with new IDs. A component field that names a component of the same entity names the copy. Gives the ID of the copy and the ID of each new component.` It is not destructive. The undo of a wish already removes each input of the wish (spec `wishem/agent/agent-subsystem`), so the tool needs no undo code.

`prompt/system.md` gets the line `- \`duplicateEntity\`: adds a copy of an entity directly after it, with new IDs; a component field that names a component of the same entity names the copy.`after the line of`removeEntity`, and one rule in the part about changes: `To copy an entity, call duplicateEntity. Do not call addEntity with the values of the original.` `README.md` of the agent gets the row of the tool in the table of the change tools.

### D3: Duplicate in the product panel

`ProductPanel` gets `duplicate(entityId)`. It reads the entity from `model`, calls `duplicateEntity(entity, model.definitions, makeId)`, and sends `onChange({ operation: 'add-entity', payload: { entity: copy, index: index + 1 } })`. On `saved`, it calls the new prop `onDuplicated(copy.id)`. On a refusal, `EntityList` shows the alert `The entity is not duplicated. <reason>` in the place of the alert of `Create entity` (one alert at a time; the next action clears it). A second `Duplicate` while one waits sends nothing (the `busy` ref of the panel).

`ProductTool` replaces the state `created` with `{ id, focus: 'type' | 'row' }`. `onCreated(id)` sets `focus: 'type'` (the current behavior). `onDuplicated(id)` sets `focus: 'row'`. When the model holds the ID, it selects the entity and moves the focus to the select `Component type` or to the row `[data-entity-row="<id>"]`. The outcome and the change of the part can arrive in either order, as for `Create entity`.

### D4: The menu of a row

`EntityList` wraps each row button in `<Menu label={`Actions of ${name} ${shortId}`} items={...} onSelect={...} disabled={!actions}>`. The items are `{ id: 'duplicate', label: 'Duplicate', shortcut: 'Ctrl+D' }`, `{ id: 'remove', label: 'Remove', shortcut: 'Delete' }`, and `{ id: 'add-component', label: 'Add component' }`. The row spreads `ref` and gets `data-entity-row={id}`. Its `onContextMenu` first calls `onSelect(id)`, then `target.onContextMenu(event)`. Its `onKeyDown` first calls `target.onKeyDown(event)`; when the event is then `defaultPrevented` (the menu opened), it also calls `onSelect(id)` and stops.

`EntityList` gets one new prop `actions?: { duplicate(id); remove(id); addComponent(id) }`. With no value (no input port), the menu is `disabled` and the keys Delete and Ctrl+D do nothing. `ProductPanel` gives `actions` only when it has `onChange`. `remove(id)` is `press('entity')` for the entity `id` with the origin `list` (D6). `addComponent(id)` selects the entity, then moves the focus to `[data-add-component] [role="combobox"]` after the inspector shows it (a layout effect in `ProductPanel`, as the refocus of #713).

### D5: The keys of the list

The handler is on each row button, so a key acts only when the focus is on a row. The list of rows is `items` as `EntityList` draws them (after the filter of #1917, when it is merged). ArrowDown and ArrowUp go to the next and the previous row, with no wrap. Home and End go to the first and the last row. Each calls `onSelect(id)`, focuses `[data-entity-row="<id>"]`, and calls `preventDefault`. Delete calls `onSelect(id)` and `actions.remove(id)`. Ctrl+D (`event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'd'`) calls `preventDefault`, `onSelect(id)`, and `actions.duplicate(id)`. Each other key keeps its action (Enter and Space press the button; Tab moves on). Each row stays in the Tab order (no roving tab index): the list of #713 has this order, and the issue asks only for the arrow keys.

### D6: The focus after the check and after a removal from the list

`ProductPanel` keeps the origin of the check: `setCheck({ entity, target, origin: 'list' | 'inspector' })`. `close('entity')` with the origin `list` focuses the row of the entity, and the origin `inspector` keeps `buttonOf`. After a saved removal with the origin `list`, the panel computes the next ID before the send: the entity after the removed one in `items`, else the one before it. It calls `onSelect(next)` and sets `listFocus = next`. A layout effect focuses `[data-entity-row="<next>"]` when the row exists and the removed entity is gone from `model`. With no next entity, it focuses `[data-create-entity]`. The `useLayoutEffect` of `ProductTool` that focuses the `nav` after a removal acts only when the focus was in the inspector, so it does not act here.

### D7: The look and feel

The menu is the existing `Menu` of the catalog, with its tokens, its highlight, and its shortcut text. The lead agent decided this on 2026-12-12, with no brainstorm with the owner, because the change adds no component, no token, and no new look. The row keeps its look of #713. See "UI".

### D8: The style guide

`StructureSpecimens.tsx` gets four specimens: `Entity list, menu open` (three rows, the second selected, its menu held open with the prop `menuOpen` of `EntityList`, a style guide prop that passes `open` to the `Menu` of that row), `Entity list, menu open, narrow` (390 pixels), `Entity list, item highlighted` (the same as the first, used for the hover test below), and `Entity list, no input port` (`actions` undefined: the menu is disabled and the row has no menu). The closed state is the rows of the first specimen that have no open menu. Each specimen with a menu has a height that holds the open menu inside the screenshot element. The prop `open` does not focus an item (`Menu.tsx`), so the highlight is a hover: `tests/style-guide.spec.ts` gets one test, with `structure` in its name, that hovers `Duplicate` in `Entity list, item highlighted`, checks that its background differs from the background of `Remove`, and takes the screenshot of the specimen. The change makes no change to `ui`. `tests/style-guide.spec.ts` covers the section `structure` in light and in dark with its screenshot test and its axe test (the section is already in the list). The screenshot baselines `components-structure-light.png` and `components-structure-dark.png` come from the CI run of the pull request.

## Interfaces

```ts
// @thrashplay/wishem-core (core/src/duplicate.ts, exported from core/src/index.ts)
export type DuplicateIdPrefix = 'e' | 'c'
export const duplicateEntity: (
  entity: Entity,
  definitions: readonly ComponentTypeDefinition[],
  makeId: (prefix: DuplicateIdPrefix) => Id,
) => NewEntity

// @thrashplay/wishem-agent (agent/src/tools/schemas.ts and entities.ts)
export const duplicateEntitySchema: z.ZodObject<{ target: typeof targetSchema; entity: z.ZodString }>
export type DuplicateEntityArgs = z.infer<typeof duplicateEntitySchema>
export const duplicateEntity: Tool<DuplicateEntityArgs>
// result: { ok: true, seq: number, entity: Id, components: Id[] }

// @thrashplay/wishem-workbench-app (components/EntityList.tsx)
export interface EntityListActions {
  duplicate: (id: Id) => void
  remove: (id: Id) => void
  addComponent: (id: Id) => void
}
export interface EntityListProps {
  // existing props, plus:
  actions?: EntityListActions
  /** The text of the alert of a refused duplicate. */
  duplicateError?: string
  /** Holds the menu of this row open, for the style guide. */
  menuOpen?: Id
}

// components/ProductPanel.tsx
export interface ProductPanelProps {
  // existing props, plus:
  /** Called after the outcome `saved` of the add-entity input of Duplicate, with the ID of the copy. */
  onDuplicated?: (entity: Id) => void
}
```

## UI

The option: the `Menu` of the catalog on each row (D7). No new component and no new token.

```
ENTITIES  3                         [Create entity]
| Counter, Color                    <- selected (accent bar)
|   e_99969ed3
  Counter, Color
    e_4a1c...    +---------------------------+
  Hero           | Duplicate          Ctrl+D |
    e_77b2...    | Remove             Delete |
                 | Add component             |
                 +---------------------------+
```

- The menu opens at the pointer for a right click, and below the row for Shift+F10 and the menu key.
- States: closed; open; an item highlighted (pointer or keyboard); no input port (the menu does not open, D4). The menu has no loading state: the alert of D3 and the loading state of the check of #713 show the outcome. Light and dark come from the theme scope.
- The alert of a refused duplicate is the alert line of `Create entity` (`danger-text`, below the header).
- Narrow (390 pixels): the menu is at most `min(320px, 100vw - 16px)` wide (the `Menu` rule), and the list needs no horizontal scroll.
- Keyboard and focus: D4, D5, and D6. Escape in the menu returns the focus to the row (the `Menu` rule).

## Examples

A call of the tool by the agent (MCP `tools/call`):

```json
{ "name": "duplicateEntity", "arguments": { "target": "product", "entity": "e_99969ed3-f499-4dbb-bf6d-958db4542884" } }
```

The result:

```json
{
  "ok": true,
  "seq": 41,
  "entity": "e_5b0f2c9a-1d3e-4f6a-8b7c-9d0e1f2a3b4c",
  "components": ["c_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", "c_1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e"]
}
```

An error result: `The product has no entity a_3c2b1a09-8f7e-4d6c-9b5a-4e3d2c1b0a9f.`

The input that the page or the tool sends:

```json
{
  "type": "product/add-entity",
  "payload": {
    "entity": {
      "id": "e_5b0f…",
      "enabled": true,
      "components": [{ "id": "c_0a1b…", "type": "ct_6af38bd9-…", "enabled": true, "fields": { "fld_…": 3 } }]
    },
    "index": 1
  }
}
```

## Failure Modes

| Failure                                                                          | Result                                                                                        | Recovery                                                                    |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| The store refuses the `add-entity` input (for example a model that is not valid) | The page shows `The entity is not duplicated.` and the reason; the tool gives an error result | The selection does not change; the designer or the agent corrects the cause |
| A second Duplicate or Ctrl+D while one waits                                     | The page sends nothing (the `busy` ref)                                                       | None needed                                                                 |
| The entity changes between the read and the send                                 | The copy has the values of the read; the input is one atomic `add-entity`                     | A second edit of the copy                                                   |
| The outcome arrives before the part, or the part before the outcome              | The selection waits until both are there (D3)                                                 | None needed                                                                 |

The copy is not idempotent: each call makes a new entity with new IDs. One undo of the wish, or one rewind, removes one copy.

## Package Impact

| Package                                                                                            | Published or private | Bump  | Why                                                                    |
| -------------------------------------------------------------------------------------------------- | -------------------- | ----- | ---------------------------------------------------------------------- |
| `@thrashplay/wishem-core`                                                                          | private              | minor | D1: the new function `duplicateEntity`.                                |
| `@thrashplay/wishem-agent`                                                                         | private              | minor | D2: the new tool `duplicateEntity` and the prompt line.                |
| `@thrashplay/wishem-workbench-app`                                                                 | private              | minor | D3 to D8: Duplicate, the menu, the keys, and the style guide.          |
| Each other dependent of `core` (the output of `pnpm turbo ls --filter ...@thrashplay/wishem-core`) | private              | patch | It depends on `core`, which has a new export.                          |
| `@thrashplay/wishem-workbench-archive`, `@thrashplay/wishem-docs-check`                            | private              | patch | They depend on `agent`, so the tool server they ship has the new tool. |

Changesets: `1654-01-core-duplicate.md` (core minor), `1654-02-core-dependents.md` (each other dependent of core, patch), `1654-03-agent-duplicate-tool.md` (agent minor), `1654-04-agent-dependents.md` (workbench-app, workbench-archive, docs-check, patch), `1654-05-duplicate-by-hand.md` (workbench-app minor), `1654-06-entity-list-menu-keys.md` (workbench-app minor).

No package, no dependency between packages, and no persisted format changes, so the architecture document and its diagrams do not change.

## Merge order

PR #2001 (#1917, the filter of the entity list and of the asset list) and #1665 (the name of an entity and F2) change `EntityList.tsx` and `ProductPanel.tsx`.

1. PR #2001 merges first.
2. Then Task 1 and Task 2 of this change (core and agent). They touch no file of #2001. They share agent files with the agent task of #1665 (`src/mcp.ts`, `src/tools/schemas.ts`, `src/tool-server.test.ts`, and `prompt/system.md`): the one that merges second rebases on the other.
3. Then #1665 and Task 3 to Task 5 of this change. The one that merges second rebases on the other. D5 uses the rows that the list draws, so the filter of #2001 needs no other rule. F2 of #1665 is one more key of the row handler of D5: the merge keeps both.

The plan of #1665 (PR #2248) also adds the agent tool `setEntityName`. Both changes then modify the spec requirement "The tool server is an MCP endpoint on the loopback address" and the test of the tool list. The change that archives second keeps both tools in the list. A copy keeps the `Name` component of #1665 with its value, by the rule of D1.

PR 2249 (#1662) changes files that Task 2 and Task 5 also change: `agent/src/tool-server.test.ts`, `agent/README.md`, `workbench-app/tests/e2e-urls.ts`, `workbench-app/playwright.config.ts`, `workbench-app/README.md`, `docs/milestones/manual-game-creation-r1.md`, `docs/flow-scripts/ui-select.mjs`, and `tests/__screenshots__/`. The one that merges second rebases on the other. It keeps both tool-server test changes and both milestone sections. #1640 has no plan yet, so no overlap is known: its overlap is checked when its plan exists.

The apply of this change starts its UI tasks (Task 3 and later) on a `main` that holds PR #2001. When PR #2001 is not merged at that time, the sublead stops and asks the lead agent.

## Rules of the tests

- Write each test first, and show its failing run in the report before the code.
- `core`: `src/duplicate.test.ts` builds its models in the test, with a `Link` type whose field `to` is a `component` field, and a counter `makeId` (`e_1`, `c_1`, ...).
- `agent`: the tests of the tool go in `src/tools/entities.test.ts` with its rig. The test of the tool list is the test that names the tools in `src/tool-server.test.ts`. The prompt test is `src/system-prompt.test.ts`. The undo test goes in `src/runner/undo.test.ts`, with the scripted adapter.
- `workbench-app` component tests use Testing Library and `userEvent` in `EntityList.test.tsx`, `ProductPanel.test.tsx`, and `ProductTool.test.tsx`. A test of a key reads the focus (`document.activeElement`) and the sent inputs, not internal calls.
- The Playwright test is the new file `tests/duplicate.guide.spec.ts`. It copies `tests/structure.guide.spec.ts`: the shared server `--run` (`.e2e-run-product`, the link `e2eLink('run')`, no new link name, no new port), `state.json` read from the disk, a `Link` type made through the hub, and a test timeout above the sum of the waits. It has a new Playwright project `duplicate` in `playwright.config.ts` (`testMatch: 'duplicate.guide.spec.ts'`, `baseURL: e2eUrl('run')`, as `structure`), one entry in `UI_MAP` of `nodejs/wishem/docs/flow-scripts/ui-select.mjs` (the test `ui-select.test.mjs` checks that the map is complete), and one line in the list of the UI tests in `README.md`. For the run, it copies the run steps of `tests/live-values.guide.spec.ts`.
- Each wait has its own limit, at least 3 times its expected time, and under the test timeout. Expected times: a saved `add-entity` or `remove-entity` under 1 second; a focus or a selection after a key under 1 second; the start of a run under 2 seconds. So the limit is 6 seconds for each wait, and 10 seconds for the start of a run.
- Open Bug #2174 ("The structure guide spec fails on a focus race in CI", `toBeFocused` after a Tab) can hit this test. The change does not fix #2174. Each focus check of `duplicate.guide.spec.ts` first waits, with its own limit, for the state that the page shows after the action (the selection with `aria-current`, the count of rows, or the text of the inspector), and then checks `toBeFocused` with its own limit. The spec has no bare `Tab` step.
- In a `finally`, the test rewinds the hub to the number before step 1, stops `play`, and writes the original `state.json` again. The test leaves no process, no run, and no changed product on a pass or on a failure.
- Run each new or changed test with real processes or a browser 5 times: 3 plain runs and 2 runs with `under-load.mjs`.

## The test guide

The expected results are the results after the change. Each step uses the repository root as the working folder and Node.js 26. Run each command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-core exec vitest run src/duplicate.test.ts`. Result: each test passes; the test "a link inside the entity names the copy" is in the list.
2. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/entities.test.ts src/tool-server.test.ts src/system-prompt.test.ts src/runner/undo.test.ts -t "duplicateEntity|names the tools, with their annotations"`. Result: each test passes, and the list of tools has `duplicateEntity` after `removeEntity`.
3. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/EntityList.test.tsx src/components/ProductPanel.test.tsx src/tools/ProductTool.test.tsx`. Result: each test passes.
4. Run `pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/duplicate.guide.spec.ts`. Result: the test "steps 1 to 8: duplicate, the menu, the keys, a run, and a rewind" passes. Its steps are the steps of the section "Duplicate an entity, the menu, and the keys" of `docs/milestones/manual-game-creation-r1.md`:
   1. Open the workbench of the sample product. Right-click the row of the sample entity. Result: the menu shows `Duplicate`, `Remove`, and `Add component`. Press Escape. Result: the menu closes, and the focus is on the row.
   2. Open the menu again and choose `Duplicate`. Result: the list shows a second entity with the same components and values, the copy is selected, and `state.json` holds it with a new entity ID and new component IDs.
   3. Change the field `count` of the copy to 7. Result: `state.json` holds 7 for the copy, and the value of the original for the original.
   4. With a `Link` component whose field `to` names the `Counter` of the same entity, duplicate the entity. Result: the field `to` of the copy names the `Counter` of the copy in `state.json`.
   5. With the focus on a row, press ArrowDown, ArrowUp, End, and Home. Result: the selection and the focus move to the next, the previous, the last, and the first row. Press Ctrl+D. Result: a copy is selected. Press Delete on it. Result: the page opens the check of the removal (the copy has values), and Remove in the check removes it and selects the next row.
   6. Press Delete in a string field of the inspector. Result: the field loses one character, and the list keeps each entity.
   7. Press Run and wait until the run state of `play` is `running` and the stage shows the view of the original. Then duplicate the sample entity. Result: the stage shows the views of the copy, and the run does not stop.
   8. With n entities, change the field `count` of the sample entity to 5 and wait for `state.json`. Duplicate the sample entity, and wait for n+1 entities. Rewind the hub one input. Result: the list shows n entities, `state.json` holds no entity with the ID of the copy, and the original keeps `count` 5. The state after the rewind (no copy, `count` 5) differs from the state before it (a copy) and from the state of a rewind of two inputs (`count` of the first value), so a wrong rewind shows.
5. Run `pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/style-guide.spec.ts --grep structure`. Result: the axe tests of `structure` in light and in dark pass (a local run compares no screenshot).

## Risks / Trade-offs

- [The rows of #2001 or #1665 change in the same lines] → "Merge order" gives the order; the second rebases.
- [Ctrl+D is a bookmark key of the web browser] → The row handler calls `preventDefault`. On macOS, Cmd+D stays the key of the web browser; the menu text `Ctrl+D` is exact.
- [A copy has the same name as the original] → The short ID tells them apart. F2 (#1665) renames it.
- [The agent copies an entity with `addEntity` and loses an internal link] → The prompt rule (D2) names `duplicateEntity`.

## Migration Plan

No migration. No persisted format changes. A rollback is a revert of the merge commit.
