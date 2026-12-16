# Design

## Context

See proposal.md, section Why. These facts of the code shape the design:

- `ProductTool` (`workbench-app/src/tools/ProductTool.tsx`) reads the saved model from the part `product` of the page port. It gets the stage link of `play` as the prop `stage`.
- The part `store` of the stage link is the live model of `play`. The agent tool `readGame` (`agent/src/tools/read-game.ts`) reads the same part. The IDs of its entities and components are the IDs of the saved model.
- `stagePortOf(stage)` (`tools/script-fault.ts`) gives a port also when the link is `down`. After Stop the link is `down` and keeps its last parts. So the port alone does not tell that the product runs.
- `runState` (`tools/run-state.ts`) gives the status `Stopped`, `Starting`, `Running`, `Paused`, or `Failed` from the entry `play` of the part `constructs`.
- `productChanges` (`construct-manager/src/product-changes.ts`) sends `set-field` to the running construct for each changed saved value. So an edit of the saved model during a run already reaches the game.
- Scripts write only `set-field`, `clear-field`, and `add-asset` (`update/src/script-writes.ts`). A script cannot make or remove an entity.
- The open bugs #1738 (a check box and a select of a field lose the focus after a change) and #1731 (a check box and a select keep a refused choice) are on `FieldRow` and `EntityInspector`. This change does not fix them. A keep of a `boolean` row and of a select row follows the current focus behavior. The tests of Task 1.2 and of Task 3 do not depend on the focus of a check box or a select after a change.
- The open bugs #1689 (the closed asset select cuts the short ID) and #1591 (no undo for a change that no wish made, which includes an edit and Keep live value during a run) touch FieldRow and the edit path. This change does not fix them.

## Goals / Non-Goals

**Goals:**

- Show the live values in the inspector during a run, with the saved value where it is different.
- One rule for an edit during a run, stated in the run mark.
- The button `Keep live value`.

**Non-Goals:**

- A mark in the entity list for an entity that a script made or removed. A script cannot do this today (see Context).
- A mark for an asset that a script added during a run. The lead agent opens a follow-up issue for it.
- A live value in the model `Workbench (tools)`. The construct `play` runs the product only.
- A change of a store, an input type, or a part.

## Decisions

### D1: The source of the live values and of the run mode

`ProductTool` reads the run status with `runState({ entry, canSend: false }).status`, where `entry` is `constructs.play` of the part `constructs` of the page port. The run mode is on when the status is `Running` or `Paused`, the select `Model` is `Game`, and `stagePortOf(stage)` gives a port. While the stage link connects, it has no port, so the panel shows no mark and the saved values. In the run mode, `ProductTool` reads the part `store` of `stagePortOf(stage)` with `usePart`. It gives to `ProductPanel` as `live` only the live values of the components of the selected entity, by component ID, with `useMemo` on the part and the selected entity.

The run status, not the stage port, gates the live values, because the port stays after Stop. `Starting` and `Failed` are not in the run mode: the live model of a start is not complete, and a failed construct does not run.

Alternative: gate on `stage.state === 'connected'`. Rejected: the link can be connected for a short time after Stop, and it does not tell `Paused`.

### D2: The live value of a row

`EntityInspector` gets the live model as an optional prop. For each field row of a component, it finds the component with the same ID in the live model.

- No such component: the row shows the saved value, as with no run.
- Else: `value` of the row is the live value. When the live value is not equal to the saved value (deep equality of the JSON value), the row also gets `saved` with the saved value.

The pure function `liveRow(savedValues, liveValues, field)` in `components/live-values.ts` gives `{ value, saved? }`. It has unit tests.

### D3: The edit rule

A commit of a row sends the same input as with no run: `product/<operation>` to the saved model. `productChanges` then sets the live value. So the running game gets the edit, and Stop keeps it. The run mark states this rule in one place. A row does not repeat it.

Reason: a wish and a hand edit of a file change the saved model during a run in the same way. One rule for the three paths is simple to learn.

Alternative: an edit during a run changes only the running game, and Stop drops it. Rejected: it makes the inspector different from a wish and a hand edit.

### D4: The button `Keep live value`

A row with `saved` shows the button `Keep live value` (variant `quiet`, accessible name `Keep live value of <field label>`). A press calls `onKeepLive`. `ProductTool` sends `product/set-field` with the live value, or `product/clear-field` when the live field has no value. The row uses its states `saving` and `not-saved` for this change, with the same texts as a commit. While the change waits, the button is disabled with `aria-busy="true"`. After an accepted change, the saved value equals the live value, so the button and the text `Saved value` go away. Then the focus goes to the control of the row.

A press during a run can give a value that the next tick changes again. The button keeps the live value of the press. The next tick then shows a new `Saved value` line. This is correct: the saved model holds the value of the press.

### D5: The text of the saved value

The function `savedText(field, value, context)` in `components/live-values.ts` gives the text after `Saved value: `:

| Value                                        | Text                                      |
| -------------------------------------------- | ----------------------------------------- |
| no value                                     | `no value`                                |
| `string`, `number`, `color`, `bytes`         | the value as text                         |
| `boolean`                                    | `on` or `off`                             |
| `reference`, `component`, `asset`            | the text of the option, else the short ID |
| `reference-list`, `asset-list`, `image-list` | `<n> items` (`1 item`)                    |

`context` holds the options, the groups, and the assets that the row already has.

### D6: The run mark

`ProductPanel` gets the prop `run?: 'running' | 'paused'`. With a value:

- Above the list, a `Callout` of the variant `info`, title `Running` or `Paused`, with the text `Running: the inspector shows live values.` (or `Paused: ...`) and `An edit changes the saved model and the running game.`. The words carry the mode, so the mark is not only a color.
- The `section` of the inspector gets `border-s-4 border-info`.

`ProductTool` gives `run` only in the run mode of D1.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private).

```ts
// components/live-values.ts
export interface LiveRow {
  value: FieldValue | undefined
  /** The saved value, only when it is different from the live value. */
  saved?: { value: FieldValue | undefined }
}
export const liveRow: (
  saved: Readonly<Record<Id, FieldValue>>,
  live: Readonly<Record<Id, FieldValue>> | undefined,
  field: Id,
) => LiveRow
export interface SavedTextContext {
  options?: readonly ReferenceOption[]
  groups?: readonly ComponentOptionGroup[]
  assets?: readonly AssetOption[]
}
export const savedText: (field: FieldDefinition, value: FieldValue | undefined, context: SavedTextContext) => string

// components/FieldRow.tsx: new props of FieldRowProps
saved?: { value: FieldValue | undefined }
onKeepLive?: () => Promise<ChangeOutcome>

// components/EntityInspector.tsx: new props of EntityInspectorProps
/** The live values of each component, by component ID. With a value, the inspector is in the run mode. */
live?: Readonly<Record<Id, Readonly<Record<Id, FieldValue>>>>
run?: 'running' | 'paused'
onKeepLive?: (component: Id, field: Id, value: FieldValue | undefined) => Promise<ChangeOutcome>

// components/ProductPanel.tsx: new props of ProductPanelProps
/** The live values of the components of the selected entity, by component ID. */
live?: Readonly<Record<Id, Readonly<Record<Id, FieldValue>>>>
run?: 'running' | 'paused'
onKeepLive?: (change: { component: Id; field: Id; value: FieldValue | undefined }) => Promise<ChangeOutcome>
```

## UI

The option: the live value is the value of the control, and a small line gives the saved value. The designer edits the value that the game uses. A second control for the saved value is rejected: two controls in each row double the height of the inspector.

Wireframe of the product panel while the product runs:

```
+--------------------------------------------------------------+
| (i) Running                                                  |
|     Running: the inspector shows live values.                |
|     An edit changes the saved model and the running game.    |
+--------------------------------------------------------------+
| Model [Game v]                                               |
| Entities:  > Counter, Color  e_99969ed3                      |
+==============================================================+
|# Counter, Color                                              |
|# E_99969ED3                                                  |
|# Counter C_1A2B3C4D                                          |
|#   count  [ 7          ]  [Clear]                            |
|#          Saved value: 0   [Keep live value]                 |
|# Color C_5E6F7A8B                                            |
|#   color  [ #1d4ed8    ]  [Clear]                            |
+--------------------------------------------------------------+
  # = the border `border-s-4 border-info` of the inspector
```

The line `Saved value: 0` uses `text-label text-fg-muted`, as the text `no value`.

States in the style guide (light and dark, each with a screenshot test and an axe test):

- The field row with a different live value: `number`, `string`, `boolean`, and `reference-list`.
- The field row with a different live value while `Keep live value` waits (`Saving`), and after a refusal.
- The product panel with the mark `Running`, and with the mark `Paused`.

Narrow viewport: the line `Saved value` and the button wrap below the control. The callout wraps its text.

Keyboard and focus: the button `Keep live value` is in the tab order after the control and the button `Clear` of the row. After an accepted keep, the focus goes to the control of the row. After a refusal, the focus stays on the button. A live value that changes does not move the focus, and it does not replace text that the designer did not commit (the requirement "A change of the value while the designer types").

## Risks / Trade-offs

- [The part `store` changes on each tick (`stepMs` 50 of `clock/src/clock.ts`), so the product panel renders 20 times each second: the list, the assets section, and the inspector] → `ProductTool` gives only the live values of the selected entity. `usePart` gives one render for each part change. Task 3 measures that the row follows within one second. If the page is slow, report it; do not add a throttle in this change.
- [A text field of a live value that changes on each tick is hard to edit] → The row keeps the text of the designer while it has a draft (existing requirement). Pause stops the changes.
- [`state.json` gets the value of the press of `Keep live value`, not of a later tick] → This is the defined behavior (D4).

## Architecture and README

Add these texts in Task 3:

- `nodejs/wishem/docs/architecture/README.md`, row `Product panel`: after "It reads the part `product` and the part `store` from the output port." add "It reads the entry `play` of the part `constructs` of the output port for the run status. While `play` runs or is paused, and the select `Model` is `Game`, it reads the part `store` of the stage link, shows the live values in the inspector with the run mark, and sends `product/set-field` or `product/clear-field` for the button `Keep live value`."
- `nodejs/wishem/docs/architecture/render.mjs`, `componentsPage.description`: after "...(product/<operation> or store/<operation>)." add "During a run of the product, it reads the part constructs for the run status and the part store of the stage, and shows the live values." Add one relation `quiet` from the product panel to the stage with the label `Reads part store during a run [stage link]`, and add `constructs` to the label of the relation of the product panel to the client: `Reads part product or store, as the select Model gives, and part constructs`. Run `node nodejs/wishem/docs/architecture/render.mjs`, then `node nodejs/wishem/docs/architecture/render.mjs --check`.
- `nodejs/wishem/workbench-app/README.md`, section `## The product panel`: add a bullet: "While `play` runs or is paused (`runState` of the part `constructs`), the select `Model` is `Game`, and the stage link has a port, `ProductTool` reads the part `store` of the stage link and gives `ProductPanel` the live values of the selected entity (`live`) and the run status (`run`). Each row shows the live value. A row with a different saved value shows `Saved value: <text>` and the button `Keep live value`, which sends `product/set-field` or `product/clear-field` with the live value. The panel shows the run mark (a `Callout` of the variant `info`) and the inspector has the border `border-s-4 border-info`."

## Package Impact

| Package                            | Published or private | Bump  | Why                                                                   |
| ---------------------------------- | -------------------- | ----- | --------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app` | private              | minor | The inspector shows live values, the run mark, and `Keep live value`. |

## The test guide

Add the section `## The live values of the inspector` to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, before `## What the milestone did not build`. The results are the behavior after this change. Steps:

1. Start the workbench with the sample product (as the section "What you need"). Select `Counter, Color`.
2. Press `Run`. Result: the panel shows `Running: the inspector shows live values.`. In one second the row `count` shows a count that goes up, and the text `Saved value: 0`.
3. Press `Pause`. Result: the mark says `Paused`. Press `Step`. Result: the count goes up by 1. Press `Step back`. Result: the count goes down by 1.
4. Set `color` to `#ff0000` and press Enter. Result: the stage shows the new color, and `state.json` holds `#ff0000`.
5. While the product is paused, press `Keep live value` on `count`. Result: `state.json` holds the live count, and the text `Saved value` goes away.
6. Press `Stop`. Result: the mark goes away. The row `count` shows the saved count, and `color` shows `#ff0000`.
7. With a screen reader, focus the control of `count` during a run. Result: it reads `Live value` and `Saved value: <n>`.
