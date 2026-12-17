# Design

## Context

See proposal.md, "Why". The facts of the code on `main` (`3a9e6e0fc`). The issues that #1661 depends on are closed and their code is on `main`: #713 (`Create entity`, `Add component`), #1649 (`New component type`, the edits of the component type panel), #1662 (the editor of the tab `Code`), #1640 (the go-to of a row of the problems panel), and #859 (the prop maps of new view sidecars).

In `nodejs/wishem/workbench-app/src/`:

- `components/ProductPanel.tsx`: `ComponentTypesSection({ newType })` is a `section` with the name `Component types` (`data-component-types`), a title row with the label `Component types` and no count, and `NewTypeForm` (#1649). It has no row of a type. `ProductPanel` gives `EntityList` and `AssetList` the prop `key={source}`. The prop `onOpenType(component, type)` opens a type from the inspector.
- `tools/ProductTool.tsx` reads the parts `product`, `store`, and `product-code` (only for the problem marks of the entities). It does not read the part `code`. It calls `onOpenType({ target, type, component?, origin })` with the origin `component` (the inspector) or `new` (`New component type`).
- `Page.tsx`: `OpenType.origin` is `'component' | 'new' | 'problem'`. `ProductTool` stays mounted in a `div` with `hidden` while `ComponentTypeTool` shows. After a close, a layout effect moves the focus to `[data-new-type]` for the origin `new`, to the `[data-type-button]` of the component for the origin `component`, else to the `nav` of the entity list.
- `components/script-status.ts` (`scriptStatus`) and `components/problem-place.ts` (`codeFiles`) find the sidecars of a type in a code part with the patterns `^scripts/([^/]+)\.script\.json$` and `^views/([^/]+)\.view\.json$` and the parsed `componentType`. Each has its own private `parseObject`.
- `components/type-edit.ts`: `useCount(model, type): OwnerCount` (entities and assets with a component of the type) and `countText(count)` (`0 entities`, `1 entity and 1 asset`).
- `components/EntityList.tsx`: the model of a list in the left column: a title row (`font-mono text-label font-medium text-fg-muted uppercase`, label and count), rows of `button`, and ArrowDown, ArrowUp, Home, and End on a row. Each row of the entity list is a tab stop.
- The part `product` follows the model folder: the storage watches the `definitions` folder and sends `replace-model` (spec `wishem/host-nodejs/model-folder`). The parts `product-code` and `code` follow the scripts folder and the views folder (spec `wishem/host-nodejs/code-storage`).
- `src/style-guide/sections/components/ProductPanelSpecimens.tsx` has the specimens `Component types`, `Component types, new type form`, `Component types, label error`, `Component types, creating`, and `Component types, disabled` of `ComponentTypesSection`.
- The problems panel already opens the panel of a type with no use (#1640, the origin `problem`). This change does not change that path.

## Goals / Non-Goals

**Goals:** the acceptance criteria of #1661: the list of the component types, its marks and uses, the open of a type, the keys, the group `No component type`, the live update, 50 types, the style guide, and the test guide.

**Non-goals:** a filter box (#1918); a table of the entities of one type (#714); a new store input; a change of the component type panel; a sort control; a link from an item of the group `No component type` to its file; a check of a sidecar beyond the name of its type.

## Decisions

### D1: The rows come from one pure function

`src/components/type-list.ts` holds `typeList(model, code)`. It gives the rows of the types and the loose files. `ProductPanel` calls it on each render, as it makes the entity items. The function reads each sidecar of the code part one time. Alternatives: call `scriptStatus` for each type (it parses each sidecar again for each type, so 50 types parse each sidecar 50 times); keep the state in `ProductTool` (it moves view logic out of the panel and the style guide).

`typeList` uses the patterns of `script-status.ts`. A sidecar names a type when its JSON is an object and `componentType` is equal to the ID of a type of the model. Each other sidecar of the two patterns is a loose file. The mark `Script` is true when a script sidecar names the type, also when the code file is missing. This is the rule of the row `Script` of the component type panel (`scriptStatus`), so the list and the panel agree. A new shared `parseObject` is not in scope: `type-list.ts` has its own, as the two other files do.

### D2: The order and the uses

The rows are in the order of `a.label.localeCompare(b.label, 'en', { sensitivity: 'base' })`, then of the IDs. The issue asks for the order of the labels. The fixed locale gives the same order on each computer. The uses text is `countText(useCount(model, type))`, the text of the remove check of #1649. The loose files are in the order of their file names, with the same compare.

### D3: One list component holds the inside of the section

`src/components/ComponentTypeList.tsx` draws the inside of the section: the title row with the count, `NewTypeForm`, the rows or the text `No component types yet.`, and the group `No component type`. `ComponentTypesSection` keeps the `section` element and gives the list its props. The title row with the count is in the list component, so #1918 can change the count to `<shown> of <total>` with its state of the filter in the same component. The count is the number of the rows of the types; the loose files are not in it.

### D4: A row is a button with a roving tab stop

A row is a `button` with `data-type-row={id}` in a `li` of a `ul` with the name `Component types`. The list holds `active` (the ID of the row that last had the focus). The row with `tabIndex={0}` is `active` when it is a row, else the first row. Each other row has `tabIndex={-1}`. The `onFocus` of a row sets `active`. ArrowDown, ArrowUp, Home, and End call `focus()` on the target row and `preventDefault()`. There is no wrap at the ends. Enter and Space are the native keys of the button: they call `onOpen(id)`, as a click does.

Alternative: a tab stop on each row, as the entity list has. With 50 types, a keyboard user needs 50 presses of Tab to pass the list (acceptance criterion 7). Alternative: `role='listbox'` with options. A row does one action (open), and an option of a listbox selects; a list of buttons is the simpler pattern, and the screen reader reads each row as a button with its label, uses, and marks.

### D5: The open from a row and the focus after the close

`ComponentTypeList` calls `onOpen(type)`. `ProductPanel` gets the new prop `onOpenListType?: (type: Id) => void`. `ProductTool` gives it with `onOpenType({ target: source, type, origin: 'list' })`. `Page` adds `'list'` to `OpenType.origin`. After the close of a panel of the origin `list`, the layout effect of `Page` moves the focus to `[data-type-row="<type>"]`, else to `[data-new-type]` (the type is gone, for example after `Remove component type`). `closed` keeps the type for this: the effect needs the type, and the origin `component` keeps its component. The panel opens for the model of the select `Model` (the target `product` or `workbench`).

### D6: The code part of each model

`ProductTool` reads the part `code` also, and gives `ProductPanel` the new prop `code`: the part `product-code` for the source `product`, the part `code` for the source `workbench`. A missing part is `{}`: the rows show no mark and the section shows no group. The spec requirement "The parts that the product panel reads" adds the two parts, and the new requirement "The code parts that the list of the component types reads" limits their use.

### D7: The group No component type

The group shows only with one or more loose files. It has the label `No component type` in the style of the title row, one line of help (`The sidecar of each file names no component type of the model.`), and a `ul` with the name `No component type`. Each item shows the file name of the code file (`<name>.ts` for a script, `<name>.tsx` for a view) in `font-mono` and the badge `Script` or `View`. An item is not a button and not a tab stop: no panel can show a file with no type. The file name comes from the sidecar name, so a sidecar with no code file still shows.

### D8: No limit of the rows

The list shows each row, with no `LongListLine` and no limit. A row is two short lines, and the left column scrolls. 50 rows are one tab stop (D4). The assets section has a limit because a row has a thumbnail; a row of a type has none.

### D9: The live update needs no new code

The rows come from the props on each render. The parts `product`, `store`, `product-code`, and `code` change when a file changes on the disk. The browser test checks the time of 5 seconds of the issue: it writes a definition file by hand and waits at most 5 seconds for the row.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private).

```ts
// src/components/type-list.ts (new)
import type { CodePart, Id, Model } from '@thrashplay/wishem-core'
import type { OwnerCount } from './type-edit.js'

export interface TypeRow {
  id: Id
  label: string
  uses: OwnerCount
  /**
   * True when a script sidecar names the type.
   */
  script: boolean
  /**
   * True when one or more view sidecars name the type.
   */
  view: boolean
}

export interface LooseFile {
  kind: 'script' | 'view'
  /**
   * The file name of the code file, for example `Orphan.ts` or `Orphan.tsx`.
   */
  file: string
  /**
   * The path of the sidecar, for example `scripts/Orphan.script.json`.
   */
  sidecar: string
}

export interface TypeList {
  rows: readonly TypeRow[]
  loose: readonly LooseFile[]
}

export const typeList: (model: Model, code: CodePart) => TypeList
```

```ts
// src/components/ComponentTypeList.tsx (new)
export interface ComponentTypeListProps {
  rows: readonly TypeRow[]
  loose: readonly LooseFile[]
  /**
   * The new component type. With no value, `New component type` is disabled.
   */
  newType?: NewType
  /**
   * Opens the component type panel of the type. With no value, a row opens nothing.
   */
  onOpen?: (type: Id) => void
}
export const ComponentTypeList: (props: ComponentTypeListProps) => ReactNode
```

```ts
// src/components/ProductPanel.tsx (changed)
export const ComponentTypesSection: (props: {
  list: TypeList
  newType?: NewType
  onOpen?: (type: Id) => void
}) => ReactNode

export interface ProductPanelProps {
  // ...as on main, plus:
  /**
   * The code part of the model of the panel: `product-code` for `product`, `code` for `workbench`. Default: `{}`.
   */
  code?: CodePart
  /**
   * Opens the component type panel of a type of the list.
   */
  onOpenListType?: (type: Id) => void
}
```

```ts
// src/tools/ProductTool.tsx and src/Page.tsx (changed)
// The origin of an open: 'component' | 'new' | 'problem' | 'list'.
// The origin `list` has no component. `Page` keeps the type of the closed panel for the focus.
```

### Types

`TypeRow`, `LooseFile`, and `TypeList` are new. `Model`, `CodePart`, and `OwnerCount` do not change.

```mermaid
classDiagram
  class TypeList {
    rows: TypeRow[]
    loose: LooseFile[]
  }
  class TypeRow {
    id: Id
    label: string
    uses: OwnerCount
    script: boolean
    view: boolean
  }
  class LooseFile {
    kind: script | view
    file: string
    sidecar: string
  }
  class OwnerCount {
    entities: number
    assets: number
  }
  TypeList "1" o-- "*" TypeRow
  TypeList "1" o-- "*" LooseFile
  TypeRow --> OwnerCount
```

### The open and the close

```mermaid
sequenceDiagram
  actor Person
  participant List as ComponentTypeList
  participant Tool as ProductTool
  participant Page
  participant Type as ComponentTypeTool
  Person->>List: click or Enter on the row Image
  List->>Tool: onOpen(Image ID)
  Tool->>Page: onOpenType({ target, type, origin: 'list' })
  Page->>Type: show the panel of Image (the product panel stays mounted and hidden)
  Person->>Type: Back to the product panel
  Type->>Page: onClose
  Page->>Page: closed = { origin: 'list', type }
  alt the row of the type is in the list
    Page->>List: focus [data-type-row=Image ID]
  else the type is gone
    Page->>List: focus [data-new-type]
  end
```

## UI

The option: rows in the pattern of the entity list, with the badges of the catalog. Recorded alternatives:

- A. Rows of two lines like the entity list: the label and the badges on line 1, the uses on line 2. **Planned, until the owner answers Q1.** A change to B or C changes only Task 2 and its specimens. The column is 288 pixels wide, and the entity list and the asset list above and below it use the same pattern. The badges are text, so a screen reader reads `Script` and `View`.
- B. The `Table` of the catalog with the columns Label, Uses, Script, and View. Four columns do not fit in 288 pixels. A table row is not a button.
- C. One line for each row with the letters `S` and `V`. The letters are not clear to a new person, and they need extra names for a screen reader.

No new component of `@thrashplay/wishem-ui` and no new token. `ComponentTypeList` is a new component of `workbench-app`. It uses `Badge` (variant `neutral`) and `NewTypeForm`.

```text
+-------------------------------+
| COMPONENT TYPES  3            |
| [New component type]          |
| Coin          [Script] [View] |
| 4 ENTITIES                    |
| Image                         |
| 2 ENTITIES AND 1 ASSET        |
| Position                      |
| 0 ENTITIES                    |
|-------------------------------|
| NO COMPONENT TYPE             |
| The sidecar of each file      |
| names no component type of    |
| the model.                    |
|   Orphan.ts        [Script]   |
|   Broken.tsx       [View]     |
|-------------------------------|
| ASSETS  23                    |
+-------------------------------+
```

No type:

```text
| COMPONENT TYPES  0            |
| [New component type]          |
| No component types yet.       |
```

- Row: `button` with the classes of a row of the entity list (`grid w-full gap-0.5 px-4 py-2 text-start hover:bg-ground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent`), no `aria-current` and no selected border: the list has no selection. Line 1: the label (`text-ui text-fg break-words`) and the badges in a `flex flex-wrap` row. Line 2: the uses in the style of the short ID of the entity list.
- The text `No component types yet.`: `px-4 py-2 text-small text-fg-muted`.
- The group: a `div` with `data-loose-files` and `border-t border-line`, the label in the style of the title row, the help line in `px-4 text-small text-fg-muted`, and items in `px-4 py-1` with the file name in `font-mono text-small text-fg break-all`.
- States: no type; rows with and with no badges; the group; the focus ring on a row (`Forced state='focus'`); `New component type` disabled (no input port). Light and dark. Loading and error: the list has no state of its own for them; the page shows the zero state until the part `product` comes.
- Specimens (group `product`): "Component type list, no type" (no row, `newType`), "Component type list" (the rows `Coin` with `Script` and `View`, `Image` with no badge and `2 entities and 1 asset`, `Sprite` with only `View`, the focus ring on `Image`), "Component type list, no component type" (two rows and the loose files `Orphan.ts` and `Broken.tsx`). The specimens `Component types ...` of #1649 get the rows of their model, so their baselines change.
- Narrow viewport: the section is in the left column, which is the full width below 768 pixels. The badges wrap below the label in a short row. A long file name breaks (`break-all`).
- Keyboard and focus: see D4 and D5. The order in the section: `New component type`, its form when open, the row with the tab stop, then the next section.

## Package Impact

| Package                            | Published | Bump  | Why                                                                        |
| ---------------------------------- | --------- | ----- | -------------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app` | no        | minor | The product panel lists the component types, with their scripts and views. |

## Tests and fixtures

Unit tests, with vitest and Testing Library:

- `src/components/type-list.test.ts` (new): the order `Coin`, `Image`, `item` from the definitions `item`, `Coin`, `Image`; two types with equal labels in the order of the IDs; the uses of `useCount`; the mark `Script` from `scripts/Coin.script.json`, also with no `scripts/Coin.ts`; the mark `View` from one view and from two views; no mark with an empty code part; the loose files: a `componentType` that no type has, no `componentType`, a JSON that is not valid (`{`), a JSON that is an array, each with the file name `<name>.ts` or `<name>.tsx` and the kind; the order of the loose files; a path outside the two patterns (`scripts/Coin.script.gen.ts`, `views/sub/A.view.json`) is not a loose file; the same input gives an equal result.
- `src/components/ComponentTypeList.test.tsx` (new): the title row count; the rows and their text; the badges; `No component types yet.` with no row; the group with its items, no group with no loose file; an item of the group is not a button; a click and Enter call `onOpen` with the ID; one row has `tabIndex` 0 (the first); ArrowDown, ArrowUp, Home, End move the focus with no wrap; the tab stop follows the focus; after a rerender with the row of the tab stop gone, the first row has the tab stop; 50 rows: 50 buttons and one with `tabIndex` 0; with no `onOpen`, a click does nothing and throws nothing; `New component type` disabled with no `newType`.
- `src/components/ProductPanel.test.tsx`: the order of the section (title row, `New component type`, the rows, the group, then `Assets`); the props `code` and `onOpenListType` reach the list; with no `code`, no mark and no group; a change of `model` (a new definition) shows the new row with no new mount.
- `src/tools/ProductTool.test.tsx` (or `ProductTool.type.test.tsx`): the source `product` uses the part `product-code`, the source `workbench` the part `code` (the row `AppBar` has `Script`); a click on a row calls `onOpenType` with the origin `list`, the target, and the type.
- `src/Page.test.tsx`: open `Position` (not the first row) from its row, then `Back to the product panel`: the focus is on the row `Position`, not on the first row; after the type is gone, the focus is on `New component type`.
- `src/style-guide/sections/components/ProductPanelSpecimens.test.tsx`: the three new specimens render with their rows and badges.
- Style guide: the specimens of "UI" in light and dark, with the screenshot and axe tests of `tests/style-guide.spec.ts`. The task takes the baselines from the CI run of its pull request.

Browser test (Task 4): `tests/type-list.guide.spec.ts` (new) on its own server, as `tests/list-filter.guide.spec.ts`, with the new Playwright project `type-list` and the new name `type-list` in `E2E_SERVERS` (`tests/e2e-urls.ts`). `runPorts` gives its port. The fixture `tests/fixtures/type-list/` (new):

- `model/`: the model of a new project: the definitions `Image` and `Position` of `workbench-archive/src/launcher/new-project.ts` (same IDs and fields), `state.json` with no entity and no asset.
- `scripts/`: `Coin.ts`, `Coin.script.json` (the `componentType` `ct_0c01ce00-0000-4000-8000-000000000001`, `props` `{}`), and `Coin.script.gen.ts`, in the form of `sample-product/scripts/Count.*`. The handler changes nothing.
- `coin.json`: the definition of the type `Coin` with that ID and no field. It is outside `model/`: the test copies it into `definitions` by hand.

The server starts with `--product <copy>/model --product-scripts <copy>/scripts --model <copy of the workbench model> --scripts <copy of the workbench scripts> --no-view-types (a start with --model and no --scripts runs no workbench script, so the type AppBar shows no Script) --hub-port 0`. When the start refuses the script of a type that is not in the model, the implementer reports it and writes the script files after the start, in place of the fixture copy.

## The test guide

Task 4 adds the section "The list of the component types" to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, after "Make and change a component type":

1. Make copies of the fixture and of the workbench model, and start the workbench on them:

   ```bash
   D=$(mktemp -d)
   F=nodejs/wishem/workbench-app/tests/fixtures/type-list
   cp -r "$F/model" "$D/model" && cp -r "$F/scripts" "$D/scripts"
   cp -r nodejs/wishem/workbench/model "$D/wb-model"
   cp -r nodejs/wishem/workbench/scripts "$D/wb-scripts"
   pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --scripts "$D/wb-scripts" \
     --product "$D/model" --product-scripts "$D/scripts" --no-view-types --hub-port 0
   ```

   Open the page address that the command prints. Result: the section `Component types` shows the count `2` and the rows `Image` and `Position`, each with `0 entities` and no badge. The group `No component type` shows `Coin.ts` with the badge `Script`.

2. Click the row `Image`. Result: the component type panel of `Image` shows `No entity`. Press `Back to the product panel`. Result: the focus is on the row `Image`.
3. Press Shift+Tab. Result: the focus is on `New component type`. Press Tab, then ArrowDown. Result: the focus is on the row `Position`. Press Enter. Result: the panel of `Position` shows. Press `Back to the product panel`. Result: the focus is on the row `Position`. Press Home, then Enter. Result: the panel of `Image` shows. Press `Back to the product panel`.
4. Run `cp "$F/coin.json" "$D/model/definitions/"`. Result: in 5 seconds or less, with no reload, the row `Coin` shows first with the badge `Script`, the count shows `3`, and the group `No component type` is gone.
5. Select `Workbench (tools)` in the select `Model`. Result: the list shows the types of the workbench, and the row `AppBar` has the badge `Script`.

Stop the workbench with Ctrl+C.

6. The subsection "The list as a program" runs `pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=type-list`. Result: `1 passed`.

## Other work

- #1918 (the filter box of this list) has the plan PR #2565 (change `1918-component-type-filter`), which expects from this change: one list component in `src/components/` (here `ComponentTypeList`) with one row for each type (label, uses, marks), the title row with the count in the list component (D3), a roving tab stop with the arrow keys (D4), Enter that opens the panel, and the group `No component type` below the rows (D7). The order of D3 (title row, `NewTypeForm`, rows, group) leaves the place of its filter box between `NewTypeForm` and the rows. Its D5 applies to the rows of D4. `ProductPanel` gives the list no `key`; #1918 adds `key={source}` (its D6).
- The change `1917-filter-entity-asset-lists` is not archived. Its delta of `wishem/workbench/product-panel` modifies three requirements of the entity list and the assets section, and no requirement that this change modifies.
- `ProductTool` reads `product-code` for the problem marks of the entities. The spec requirement "The parts that the product panel reads" on `main` does not name `product-code`. This change adds it, and states the use of the two code parts for the list only. The missing use text for the problem marks is a finding outside the scope of the change.

## Risks / Trade-offs

- [The start refuses a product script of a type that is not in the model] → The browser test then writes the script files after the start (see "Tests and fixtures"). The unit tests cover the group in each case.
- [The label order of `localeCompare` differs from the order that a person expects for labels with digits, for example `Item 10` before `Item 2`] → The issue asks for the order of the labels only. A natural sort is a later choice.
- [A product with many loose files makes a long group] → The group lists faults; a long group tells the person to correct the sidecars. No limit.
- [The roving tab stop differs from the entity list, where each row is a tab stop] → The issue asks for the arrow keys and a usable page with 50 types. The entity list keeps its keys.
- [The owner selects a different look for a row (Q1)] → Task 2 and its specimens change; the spec delta does not change.
