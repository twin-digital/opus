# Design

## Context

- `ProductTool` (`workbench-app/src/tools/`) reads the parts `product` and `store`, and sends `<store>/<operation>` through the input port of the page. `<store>` is `product` with the model `Product` and `store` with the model `Workbench`. `ProductPanel` makes each payload. Today the operations are `set-field`, `clear-field`, `add-reference`, `remove-reference`, `set-entity-enabled`, and `set-component-enabled`.
- The store of `core` has `add-entity` (`AddEntityPayload`), `add-component` (`AddComponentPayload`), `remove-entity` (`RemoveEntityPayload`), and `remove-component` (`RemoveComponentPayload`). Each input checks the next model with `validateModel` and refuses it on an error.
  - An entity with no component is valid. A component with no field value is valid.
  - A `reference` value or a `reference-list` item that names an entity that does not exist is an **error**. So the store refuses `remove-entity` while a different owner names the entity.
  - A `component` value that names a component that does not exist is a **warning**. So `remove-component` and `remove-entity` succeed, and the field row shows the reference as not valid (requirement "A reference that is not valid shows in an error state").
- An ID is `<prefix>_<UUID>` with a lowercase UUID: `e_` for an entity, `c_` for a component. `use-import.ts` already makes IDs with `crypto.randomUUID()`.
- The storage subsystem writes `state.json` after each change of the part `product`. The construct manager sends each change of the part to a running product construct (`productChanges`). So a control of the panel changes a running product with no new code.
- `ProductTool` clears the selection when the model does not hold the selected entity. After the removal of the selected entity while the focus is in the inspector, it moves the focus to the list (`nav`).
- `RemoveSecretCheck` and `RemovePackageCheck` are the pattern of a question before a removal: a warning callout with `Cancel` and the danger button `Remove`, and Escape cancels.

## Goals / Non-Goals

**Goals:**

- A person makes and removes an entity and a component in the page, with no file and no ID.
- A removal that drops values or breaks a reference shows a check first. A removal that the store would refuse tells the person why before the press.
- Each control works with the keyboard, with both models, and while the product runs.

**Non-Goals:**

- Duplicate, the right-click menu, and keys such as Delete (#1654). The order of entities and components (#840). A name or a rename (#1434, #1665). Component types and fields (#1649).
- Add or remove an asset, or a component of an asset (#1666).
- An undo control (#1591, #1655). A rewind of the hub undoes each input.
- A change of `core`, of a store input, of the hub, or of the construct manager.

## Decisions

### D1: The page makes each ID

`src/tools/new-id.ts` exports `newId(prefix)`, which gives `<prefix>_<crypto.randomUUID()>`. #1649 (PR #1675) owns this helper. `ProductPanel` imports `newId` from `../tools/new-id.js` and takes the optional prop `makeId` (default `newId`) so that the style guide and the unit tests get fixed IDs. A collision is not handled: the store refuses a repeated ID, and the refusal shows as for each other refusal (D9).

### D2: `Create entity` makes an empty entity

The maker button `Create entity` is at the end of the header of the list (`ENTITIES`, the count, the button). With no entity, the list shows the zero state `No entities yet.` and the same button below it. A press sends one `<store>/add-entity` input with `{ entity: { id, components: [] } }` and no `index` (the store appends it). The button is outside `ZeroState`, below it, and the box of the zero state has no fixed height `h-32`.

When the outcome is `ok` and the model holds the new entity, the entity is selected and the focus goes to the select `Component type` of the inspector. The outcome and the part change arrive in either order. `ProductTool` keeps the ID of the entity to select until the model holds it, so that the rule "the selection clears when the model does not hold the entity" does not clear it. The selection does not change after a refusal. The name of an entity with no component is `No components` (`entityName`). The reason for an empty entity is in `design-record.md`.

### D3: `Add component` is a select and a button below the last group

The row `Add component` ends the inspector of an entity. The texts, the options, and the states are in the spec requirements "The inspector adds a component" and "The options of the select Component type". The payload is `{ entity, component: { id, type, fields: {} } }` with no `index`. The select keeps its value, so a second press adds a second component of the same type: the model permits it. A type with a label that another type has shows `<label> · <short ID of the type>`, for example `Color · ct_d85ac71`.

### D4: The remove buttons

- `Remove entity`: a quiet button at the end of the heading line of the inspector. Its accessible name is `Remove entity <name> <short ID>`.
- `Remove`: a quiet button at the end of the legend line of each group. Its accessible name is `Remove the component <type label> <short ID>`.

A press computes the impact (D5). With no impact, the page sends the input at once. Else it shows the check (D6) in place of nothing: the check of the entity below the heading, the check of a component below its legend. One check shows at a time. A new press of a different remove button replaces it.

### D5: The impact of a removal

`src/components/removal.ts` is a pure module:

- `values`: the number of field values that the removal drops. A value is one own key of `fields` of a removed component. A list is one value.
- `blocking` (entity only): each `reference` value and each `reference-list` item, in a component of a different owner of the same model, that names the entity. The store refuses the removal while one exists.
- `broken`: each `component` value, in each model of the scope that `ProductTool` gives (the part `product` and the part `store`), that names a removed component, in a component that the removal keeps.

The removal of an entity removes its components, so a value in one of its own components is part of `values` and is never `blocking` or `broken`.

### D6: The check

`RemoveCheck` (a new component of `workbench-app/src/components/`) is a warning callout. Its texts and buttons are in the spec requirements "The check before a removal", "The check lists the fields that a removal breaks", "The check lists the fields that block a removal", and "The focus of the check". `RemoveCheck` gets the impact of D5 and draws it: `values`, then `broken` as lines, then `blocking` as quiet buttons. With `blocking`, it has `Cancel` only. A refusal shows in the check as an alert (D9), and the check stays open. The reason for no `Remove` with `blocking` is in `design-record.md`. A blocking holder in an asset is a line with no button, because `onSelect` selects an entity only.

### D7: The focus after a removal

- After the removal of an entity, the focus goes to the list (`nav`). `ProductTool` already does this.
- After the removal of a component, the focus goes to the remove button of the group that is now at the same place, else of the last group, else to the select `Component type`. `ProductPanel` keeps the index of the removed group, and moves the focus when the outcome is `ok` and the model does not hold the component. The outcome and the part change arrive in either order (the pattern of D2). After a refusal, the focus does not move.
- After a removal from the check, the same rules apply.

### D8: Both models, a running product, and no input port

- With the model `Workbench`, each control sends `store/<operation>`, and the select `Component type` offers the types of the workbench model.
- While the product runs, the controls stay enabled and send the same inputs. The construct manager changes the running construct: a new component gets the events of its script, and the stage draws its view.
- With no input port, `Create entity`, the select `Component type`, `Add component`, and each remove button are disabled.

### D9: The state of a control while its input waits

The states are in the spec requirement "A structure control shows the state of its input". The button uses the `loading` state of `Button`. `<reason>` is `outcomeText(outcome, 'the panel')`.

### D10: The scope of the check

`ProductPanel` gets the new prop `holders: ReferenceScope`: each model that the page reads, with the store of each. `ProductTool` gives `[{ store: 'product', model: product }, { store: 'store', model: workbench }]` with the model `Product`, and the same two in the other order with `Workbench`. `holders` holds only the parts that the page reads: when `workbench` is `undefined`, it has no entry for the store `store`.

### D11: The style guide group `structure`

A new group `structure` (`StructureSpecimens.tsx`) has the specimens of the spec requirement "The style guide shows the structure controls". The group `product` keeps its specimens, and its screenshots change because the list and the inspector get the buttons.

### D12: The test of the test guide

A new Playwright file `tests/structure.guide.spec.ts` runs steps 1 to 8 of "The test guide" on the server `run` (sample product, scripts, and views), in a new project `structure`. Each step reads the page and `.e2e-run-product/state.json`. The test reads the sequence number of the hub with a link client before step 1. In a `finally`, it sends `hub/rewind` to that number, stops `play`, and writes the original `state.json` again, as `order-enabled.guide.spec.ts` does.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private).

```ts
// src/tools/new-id.ts (owned by #1649)
export type IdPrefix = 'ct' | 'fld' | 'e' | 'c'
export const newId: (prefix: IdPrefix) => string

// src/components/removal.ts
export interface RemovalHolder {
  store: string
  ownerKind: 'entity' | 'asset'
  owner: Id
  /** The entity: `<name> · <short ID>`. The asset: `assetText` of `assets.ts`. */
  ownerText: string
  component: Id
  field: Id
  fieldLabel: string
}
export interface RemovalImpact {
  values: number
  blocking: readonly RemovalHolder[]
  broken: readonly RemovalHolder[]
}
export const entityRemoval: (holders: ReferenceScope, store: string, entity: Id) => RemovalImpact
export const componentRemoval: (holders: ReferenceScope, store: string, component: Id) => RemovalImpact
export const hasImpact: (impact: RemovalImpact) => boolean

// src/components/RemoveCheck.tsx
export interface RemoveCheckProps {
  kind: 'entity' | 'component'
  /** The name or the type label. */
  name: string
  shortId: string
  impact: RemovalImpact
  /** The store of the panel; a holder of a different store gets the model name. */
  store: string
  removing?: boolean
  error?: string
  onCancel: () => void
  onRemove: () => void
  onSelectHolder: (holder: RemovalHolder) => void
}

// src/components/ProductPanel.tsx (additions)
export type ProductChange =
  | /* the six operations of today */
  | { operation: 'add-entity'; payload: AddEntityPayload }
  | { operation: 'add-component'; payload: AddComponentPayload }
  | { operation: 'remove-entity'; payload: RemoveEntityPayload }
  | { operation: 'remove-component'; payload: RemoveComponentPayload }
export interface ProductPanelProps {
  // ...today's props
  holders?: ReferenceScope // default: `scope`
  makeId?: (prefix: IdPrefix) => string // default: `newId`
  /** Called after the outcome `ok` of `add-entity`, with the new ID. */
  onCreated?: (entity: Id) => void
}
```

`EntityList` gets `onCreate?: () => Promise<ChangeOutcome>`. With no value, `Create entity` is disabled. `EntityInspector` gets `types: readonly { id: Id; label: string }[]`, `onAddComponent?: (type: Id) => Promise<ChangeOutcome>`, `onRemoveEntity?: () => void`, `onRemoveComponent?: (component: Id) => void`, `removing?: 'entity' | Id` (the remove button whose input waits), `removeError?: { target: 'entity' | Id; text: string }` (the alert below that button), and the slots for the check (`entityCheck?: ReactNode`, `componentCheck?: { component: Id; node: ReactNode }`). `ProductPanel` holds the state of the check, `removing`, and `removeError`.

`ProductTool` maps a `ProductChange` to `<store>/<operation>` as today. The subject of `outcomeText` for the four new operations is `the panel`.

## UI

The option: the buttons in the places that an editor user looks first (the list header, the inspector heading, each group), and a check only when a removal loses something. The controls reuse `Button`, `Select`, `Field`, `Callout`, and `ZeroState`.

```text
┌ Model [Product ▾] ───────────┐┌───────────────────────────────────────────────┐
│ ENTITIES  2  [Create entity] ││ Counter, Color               [Remove entity]  │
│ ▌Counter, Color              ││ E_99969ED3-F499-4DBB-BF6D-958DB4542884         │
│  E_99969ED3                  ││ [x] Enabled                                   │
│  No components               ││ Counter C_3B9F1D2E                   [Remove] │
│  E_1A2B3C4D                  ││   [x] Enabled                                 │
│ ASSETS ...                   ││   count NUMBER [0        ] [Clear]            │
└──────────────────────────────┘│ Color C_8E2A5C71                     [Remove] │
                                │   ...                                         │
                                │ Component type [Select a type ▾] [Add component]│
                                └───────────────────────────────────────────────┘
```

The check of a component, below its legend:

```text
│ Counter C_3B9F1D2E                                     [Remove] │
│ ┌ ⚠ Remove the component Counter · C_3B9F1D2E?                ┐ │
│ │ It loses 1 value.                                           │ │
│ │ These fields name a component that the removal removes.     │ │
│ │ They show as not valid after it:                            │ │
│ │ target of Generator · E_0F1E2D3C (Workbench)                │ │
│ │                                         [Cancel] [Remove]   │ │
│ └─────────────────────────────────────────────────────────────┘ │
```

- Variants: `Create entity` is `maker`. `Add component` is `neutral`. `Remove entity` and `Remove` are `quiet`. `Remove` of the check is `danger`.
- States: the spec requirements "A structure control shows the state of its input" and "The structure controls with no input port". Light and dark use the roles of the catalog only.
- Narrow: the spec requirement "The structure controls in a narrow viewport".
- Keyboard: Tab reaches `Create entity` after the select `Model` and before the first item, `Remove entity` after the heading, each `Remove` after its legend button, and the row `Add component` after the last group. Enter and Space press each button. The check takes the focus on `Cancel`, and Escape closes it (D6). The focus rules are D2, D3, and D7.

## Package Impact

| Package                                    | Published | Bump  | Why                                                                     |
| ------------------------------------------ | --------- | ----- | ----------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`         | private   | minor | The controls, the check, the style guide group, and the Playwright test |
| `@thrashplay/wishem` (`workbench-archive`) | private   | patch | Depends on `workbench-app`                                              |
| `@thrashplay/wishem-docs-check`            | private   | patch | Depends on `workbench-app`                                              |
| `@thrashplay/wishem-three-renderers`       | private   | patch | Depends on `workbench-app`                                              |
| `@thrashplay/wishem-ui`                    | private   | patch | The dark `danger-text` is `#f47377`                                     |
| `@thrashplay/wishem-agent`                 | private   | patch | Depends on `wishem-ui`                                                  |

The gate runner checks the dependents of `workbench-app` again before it writes the changesets, and adds each one that this table does not have. No published package changes. No breaking change.

## Tests and fixtures

- Unit tests (Vitest, `@testing-library/react`): `removal.test.ts` (values; a `reference` and a `reference-list` item of a different entity block; a value of the removed entity itself does not block; a `component` value in the other model is `broken`; a `component` value in the removed entity is not `broken`; an asset as a holder), `RemoveCheck.test.tsx` (each text, `Cancel` and Escape, no `Remove` with `blocking`, the holder button, the loading state, the alert), `new-id.test.ts`, and new cases in `EntityList.test.tsx`, `EntityInspector.test.tsx`, `ProductPanel.test.tsx`, and `ProductTool.test.tsx` (each input type and payload, the store with each model, the selection after the outcome and the part change in each order, each focus rule, each disabled state).
- The margin rule: each wait of the Playwright test has its own limit of at least 3 times the expected time, and the sum of the limits is less than the test timeout. The test leaves no process: the server of Playwright stops the workbench, and the link client closes in a `finally`.
- The restored values: the rewind of the last step goes back to a model with one entity, two components, and the count `0`. Each step before it holds a different model, so a rewind that does not apply fails the test.
- No test sends an event during a start, so no hold point is necessary.
- Five runs: the implementer of Task 4 runs the project `structure` 3 times plain and 2 times with `under-load.mjs`, and reports each result line.
- A test of real processes that is written after its code: the implementer breaks the code on purpose (for example, `Create entity` sends no input), shows the failing run, and restores the code.

## The test guide

The results are the results after the change: on `main`, the page has none of these controls (the usability review #1613, `shots/01-first-start.png`). Automated: steps 1 to 8 are `tests/structure.guide.spec.ts`. Run from `nodejs/wishem/workbench-app`: `node ../docs/flow-scripts/heavy.mjs pnpm run test:ui --project=structure` (it starts the server `run`).

A person does the same steps by hand: `node scripts/e2e-server.ts --run --port <free port>`, then open the page of that port. Read the file `.e2e-run-product/state.json` after each step.

1. Open the page. The model is `Product`. The list shows one item, `Counter, Color`. Press Tab from the select `Model`. Result: the focus is on `Create entity`. Press Enter. Result: the list shows two items, and the second is `No components`, selected. The inspector heading is `No components`, and the focus is on the select `Component type`. `state.json` has two entities. The second has an ID that matches `^e_[0-9a-f-]{36}$` and `"components": []`.
2. Open the select `Component type` with the keyboard, select `Counter`, press Tab, and press Enter on `Add component`. Result: the inspector shows the group `Counter` with the field `count` and `no value`. The heading is `Counter`. The focus is on `Add component`. In `state.json`, the second entity has one component with an ID that matches `^c_[0-9a-f-]{36}$`, the type `ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d`, and `"fields": {}`.
3. Press `Run`. Type `5` in `count` of the new component, and press Enter. Result: the stage shows two lines `Count <n>`. The second starts at `5` or more and grows by at least 3. `state.json` has the value `5`.
4. While the product runs, press `Remove` of the group `Counter` (accessible name `Remove the component Counter <short ID>`). Result: the check shows `Remove the component Counter · <short ID>?` and `It loses 1 value.`, and the focus is on `Cancel`. Press Escape. Result: the check closes, the focus is on the same `Remove`, and `state.json` does not change.
5. Press `Remove` again, then `Remove` in the check. Result: the group goes, the heading is `No components`, the focus is on the select `Component type`, and the stage shows one line `Count <n>`. In `state.json`, the second entity has `"components": []`.
6. With a link client, send `product/add-component-type` with a type `Link` that has one `reference` field `to`, then select the second entity in the list, add a `Link` component, and select `Counter, Color` in `to`. Select `Counter, Color` in the list, and press `Remove entity`. Result: the check shows `It loses 2 values.`, `These fields name the entity. Clear each one first:`, the button `to of Link · <short ID>`, and `Cancel` only. Press the button `to of Link · <short ID>`. Result: the check closes and `Link` is selected. Press `Clear to`.
7. Select `Counter, Color`, press `Remove entity`, then `Remove` in the check. Result: the list shows one item, `Link`. The focus is on the list. The stage shows no line `Count`. Select `Link`, and press `Remove entity` (one component with no value: no check). Result: the list shows `No entities yet.` and the button `Create entity`. `state.json` has `"entities": []`.
8. Press `Stop`. Send `hub/rewind` to the sequence number before step 1. Result: the list shows `Counter, Color` only, with `count` `0` and the colour of the sample. `state.json` holds the two components of the sample entity and no `Link` component type file stays in `.e2e-run-product/definitions/`.

The style guide steps (screenshots and axe of the groups `structure` and `product`, light and dark, and the narrow specimens at 390 pixels) run in `tests/style-guide.spec.ts`.

## Open work in the same files

- PR #1564 (#1434, the names): it changes `ProductPanel.tsx`, `ProductTool.tsx`, `entity-name.ts`, `ProductPanelSpecimens.tsx`, and the screenshots `components-product-{light,dark}.png`. The change that merges second merges `main`, uses the name function of `main` for each name of D4 and D6, and takes the `components-product` baselines again. The new entity of D2 then shows the name rule of #1434 for an entity with no component.
- PR #1644 (#1636, the problems panel): it changes the bottom dock, not the product panel. No shared file is expected.
- PR #1675 (#1649, the component types): it changes `ProductPanel.tsx`, `ProductTool.tsx`, `ProductPanelSpecimens.tsx`, `components-product-{light,dark}.png`, `product-{light,dark}.png`, and the spec `wishem/workbench/product-panel`, and it owns `src/tools/new-id.ts`. In the left column of `ProductPanel.tsx`, this change owns the button `Create entity` of the list header and of the zero state, and #1649 owns the section `Component types` between the entity list and `Assets`. In `ProductTool.tsx`, this change owns `holders`, `makeId`, `onCreated`, the pending selection, and the four structure operations, and #1649 owns `add-component-type` and `onOpenType`. The change that merges second merges `main`, keeps the code of both, and takes the shared baselines again. When #1649 merged first, Task 1 imports its `newId` and does not write `new-id.ts` and `new-id.test.ts`. When this change merged first, #1649 uses this `newId`. The spec requirements of the two changes have different names. The select `Component type` reads `model.definitions`, so it shows each type that #1649 adds.
- #1654 (duplicate, menu, keys) and #840 (order) are blocked by this issue. They reuse the buttons and `RemoveCheck`.
- Open `Bug` issues on the same behavior: #1591 (no undo control). This change does not fix it.

## Risks / Trade-offs

- A blocked removal needs one clear for each field. A large game with many references to one entity needs many steps. #1654 or a later change can add `Clear all and remove` when a store input makes it atomic.
- The check reads the models of the page. A different client can add a reference between the check and the press. Then the store refuses the input, and the alert shows its reason.
- A change of a running product applies to the running construct and to the saved model together, as each other control of the panel does today (F9, #1657).
