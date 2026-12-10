# Design

## Context

See proposal.md, "Why". The facts of the code on `main` (`0c8473de8`), in `nodejs/wishem/workbench-app/src/components/`:

- `EntityList.tsx`: a `nav` with the name `Entities`. A header row has the label `Entities` and the count. Each item is a button with `aria-current` for the selected item. `EntityListItem` has `id`, `name`, `shortId`, and flags. With no item, the list shows `ZeroState` `No entities yet.`
- `AssetList.tsx`: a `div` with a header row (`data-assets-header`: `Assets` and the count), then `controls` (the `ImportControls`), then `LongListLine` and the last `LIST_LIMIT` (8) items of a long list (`shownItems` of `list-limit.ts`). `AssetItem` (`assets.ts`) has `id`, `label`, `shortId`, `enabled`, `uses`, and `hash`.
- `ProductPanel.tsx` builds the entity items from `model.entities` with `entityName` and `shortId` (`entity-name.ts`), and the asset items with `assetItems(model, modelFiles)`. `AssetList` has `key={source}`, so a change of the select `Model` resets its state. `EntityList` has no key.
- `entity-name.ts` has `typeLabels(owner, definitions)` (the labels joined with `, `). `assets.ts` has `pathsOf(files, id)`.
- `TextInput` of `@thrashplay/wishem-ui` spreads each native prop (React 19, so `ref` also) on the `input`. `main.tsx` uses a `role='status'` element with the class `sr-only`.
- #713 has two plans: the change `713-add-remove-entities-components` on `main` (PR #1676: the prop `onCreate`, variant `maker`), and the change `713-add-remove-entities-and-components` (PR #1800, draft: the prop `action?: ReactNode`, variant `quiet`). Both put `Create entity` at the end of the title row of the entity list (`ENTITIES  1  [Create entity]`), and in the zero state.

## Goals / Non-Goals

**Goals:** the acceptance criteria of #1917: a filter box for the entity list and for the asset list, the match rules, the count, the clear controls, the message for no match, the selection behind a filter, Ctrl+F, the style guide, and the test guide.

**Non-goals:** the filter of the list of the component types (#1918); a search in the code; a filter by the value of a field (#714); a filter that the page keeps after a reload.

## Decisions

### D1: The match function

`src/components/list-filter.ts` holds pure functions. `matchesFilter(text, terms)` is true when `text.trim()` is empty, or when one term, in lower case, holds `text.trim()` in lower case (`toLowerCase()`). The text is one substring: a space in it is part of the substring.

- `entityTerms(entity, definitions)`: the name of `entityName`, each label of a component type of the entity, and the ID.
- `assetTerms(asset, definitions, paths)`: the label of `assetLabel`, each label of a component type, the ID, and the file name (the part after the last `/`, with its extension) of each path.

`EntityListItem` and `AssetItem` get `terms?: readonly string[]`. `ProductPanel` and `assetItems` fill it. With no `terms`, the list uses `[name or label, id]`, so each specimen and test that makes items by hand still works.

### D2: The component `ListFilter`

`src/components/ListFilter.tsx` (in `workbench-app`, next to the lists that use it; spec "The product panel has a filter box for each list") draws one row: `TextInput` with `type='search'`, `aria-label` and `placeholder` equal to `label`, and, while `value` is not empty, the `Button` `Clear filter` (variant `quiet`). Below them it draws `<p role='status' className='sr-only'>{status}</p>`, which is always in the DOM, so a screen reader reads each change.

- A change of the input calls `onChange` with the new text.
- `Clear filter` calls `onChange('')` and moves the focus to the input.
- Escape in the input, with text: `onChange('')`, `preventDefault()`, and `stopPropagation()`. With no text: no action, and the event goes on.

### D3: The entity list with a filter

`EntityList` holds the filter text in `useState('')`. With one item or more, the header is the title row (label, count, and the controls of #713) and, below it, `ListFilter` with the label `Filter entities`. The rows are the items for which `matchesFilter` is true, in the order of the items.

- Count: `<shown> of <total>` while the trimmed text is not empty, else `<total>`. Status: `<shown> of <total> entities shown` while the trimmed text is not empty, else `''`.
- No match: `<p className='px-4 py-2 text-small text-fg-muted'>No entity matches the filter.</p>` in place of the `ul`.
- With no item: the zero state of #713, and no `ListFilter`.
- `EntityList` gets `filterRef?: Ref<HTMLInputElement>`, which it gives to the input (for D5).
- `ProductPanel` gives `EntityList` the prop `key={source}`, so a change of the select `Model` clears the text. The selection does not depend on the shown rows: `ProductPanel` finds the inspected entity in the model, so a hidden selected entity stays in the inspector.

### D4: The asset list with a filter

`AssetList` holds the filter text in `useState('')`. With one item or more, the header (`data-assets-header`) is the title row and, below it, `ListFilter` with the label `Filter assets`. Then `controls`, then the rows.

- While the trimmed text is not empty: the rows are each matched item, `LongListLine` does not show, and the state `showAll` does not change. When the text is empty: `shownItems(items, showAll)` as now.
- Count, status (`<shown> of <total> assets shown`), and no match (`No asset matches the filter.`) as D3.
- `key={source}` already resets the text with the select `Model`.

### D5: Ctrl+F

The root `div` of `ProductPanel` gets `onKeyDown`. When `event.key.toLowerCase() === 'f'`, `ctrlKey` or `metaKey` is true, `altKey` and `shiftKey` are false, and `filterRef.current` is not null, the handler calls `preventDefault()`, then `focus()` and `select()` on the input. Else it does nothing. The key works only while the focus is in the panel, because the handler is on the panel.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private).

```ts
// src/components/list-filter.ts (new)
export const matchesFilter: (text: string, terms: readonly string[]) => boolean
export const entityTerms: (entity: Entity, definitions: readonly ComponentTypeDefinition[]) => readonly string[]
export const assetTerms: (
  asset: Asset,
  definitions: readonly ComponentTypeDefinition[],
  paths?: readonly string[],
) => readonly string[]

// src/components/ListFilter.tsx (new)
export interface ListFilterProps {
  /** The name of the box and its placeholder, for example `Filter entities`. */
  label: string
  value: string
  onChange: (value: string) => void
  /** The text of the status region; `''` with no filter. */
  status: string
  inputRef?: Ref<HTMLInputElement>
}
export const ListFilter: (props: ListFilterProps) => ReactElement

// src/components/EntityList.tsx
export interface EntityListItem {
  // ...as now, plus:
  terms?: readonly string[]
}
export interface EntityListProps {
  // ...as now and as #713, plus:
  filterRef?: Ref<HTMLInputElement>
}

// src/components/assets.ts
export interface AssetItem {
  // ...as now, plus:
  terms?: readonly string[]
}
```

## UI

The option: the filter box is part of the header of each list, below the title row, so it stays next to `Create entity` of #713 and does not move the rows of the long list. The box uses the full width of the column (18rem on a wide screen). The title row is `flex flex-wrap`: the count and the button wrap below the label when the row is short, for example with the count `123 of 456`.

```text
+-------------------------------+------------------------------------------+
| Model [Game v]                | Player                                   |
|-------------------------------| e_1a2b3c4d-...                           |
| ENTITIES 3 of 30              | (the inspector keeps Player)             |
|           [Create entity]     |                                          |
| [coin______] [Clear filter]   |                                          |
| > Gold coin   e_0f12aa31      |                                          |
|   Coin stack  e_77c0d1e2      |                                          |
|   Lucky coin  e_9b44e810      |                                          |
|-------------------------------|                                          |
| ASSETS  23                    |                                          |
| [Filter assets___]            |                                          |
| [Import PNG] ...              |                                          |
| 8 of 23 shown  Show all 23    |                                          |
+-------------------------------+------------------------------------------+
```

No match:

```text
| ENTITIES 0 of 30              |
|           [Create entity]     |
| [zzz_______] [Clear filter]   |
| No entity matches the filter. |
```

- Components: `TextInput` (type `search`) and `Button` (variant `quiet`) of the catalog, the mono label classes of the header, `text-small text-fg-muted` for the message. `ListFilter` is new and is built only from catalog parts. No new token.
- States: empty box; box with text and matches; box with text and no match; focus on the box (`Forced state='focus'`); light and dark. A list with no item has no box (its zero state does not change).
- Style guide specimens: "List filter, empty" and "List filter, text" (group `product`, `ProductPanelSpecimens.tsx`, Task 2); "Entity list, filter" (`coin`, 3 of 6) and "Entity list, filter, no match" (group `product`, Task 3); "Asset list, filter" (match on a file name) and "Asset list, filter, no match" (group `assets`, Task 4). A specimen sets the text with a prop `initialFilter?: string` of `EntityList` and `AssetList`, for the style guide and the tests only.
- Narrow (below 768 pixels): the list is above the inspector as now. The box takes the width of the row, and `Clear filter` wraps below it when the row is short (`flex flex-wrap`).
- Keyboard: Tab order in the entity list: the title row controls (`Create entity`), the box, `Clear filter`, the rows. In the asset list: the box, `Clear filter`, `controls`, the long list line, the rows. Escape and Ctrl+F of D2 and D5. `Clear filter` moves the focus to the box.

## Package Impact

| Package                            | Published | Bump  | Why                                                    |
| ---------------------------------- | --------- | ----- | ------------------------------------------------------ |
| `@thrashplay/wishem-workbench-app` | private   | minor | The filter boxes of the entity list and the asset list |

No breaking change. Changesets: `1917-01` (patch, the match function), `1917-02` (minor, the entity filter and Ctrl+F), `1917-03` (minor, the asset filter). The plan itself has an empty changeset.

## Tests and fixtures

- Unit tests (Vitest, `@testing-library/react`): `list-filter.test.ts` (empty and space-only text, case, a term in the middle, the ID, the file name with extension, a type label, no match); `ListFilter.test.tsx` (the name, the placeholder, `Clear filter` only with text, its focus move, Escape with and with no text, the status text); new cases in `EntityList.test.tsx` (30 items with 3 matches and the count `3 of 30`, the status text, no match, the clear, no box with no item, `aria-current` of a hidden then shown selected row; the count follows the model: rerender with 31 items (one new `Coin 4`) while the text is `coin`, expect 4 rows and `4 of 31`), `AssetList.test.tsx` (the file name, no limit line with a filter, no match; `showAll` kept after a clear: 23 items, activate `Show all 23` (`showAll` true), type `tile`, clear: expect `23 of 23 shown` and `Show the last 8`), and `ProductPanel.test.tsx` (the terms from a type label, the inspector keeps a hidden selected entity, `key={source}` clears the text, Ctrl+F and Cmd+F from the inspector, no `preventDefault` with no entity, no action with Shift or Alt).
- Style guide: each specimen of "UI" in light and dark, with the screenshot and axe tests of `tests/style-guide.spec.ts`.
- Browser test (Task 6): `tests/list-filter.guide.spec.ts` follows the steps of the test guide on its own server, as `tests/asset-list.guide.spec.ts`.

## The test guide

Task 6 adds the section "The filters of the entity list and the asset list" to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, before "What the milestone did not build":

1. Make copies of the fixture `nodejs/wishem/workbench-app/tests/fixtures/list-filter/model` (30 entities, 3 of them with `coin` in the name or a type label, and assets with paths) and of the workbench model. Start the workbench on them with `pnpm --filter @thrashplay/wishem-workbench-app start --model "$D/wb-model" --product "$D/product" --no-view-types --port <port> --hub-port 0`, as in "The problems panel", and open the address. Type `coin` in `Filter entities`. Result: 3 rows and `3 of 30`.
2. Press `Clear filter`. Result: 30 rows, the count `30`, and the focus in the box.
3. Type the file name of an asset (with its extension) in `Filter assets`. Result: that asset shows.
4. Type `zzz`. Result: `No asset matches the filter.`
5. Select an entity, then type a text that it does not match. Result: the row goes, and the inspector still shows the entity.
6. Put the focus on a field of the inspector, and press Ctrl+F. Result: the focus is in `Filter entities`.

## Other work

- #713 (PR #1800, branch `713-plan`): it changes the title row of `EntityList`, `ProductPanel.tsx`, `ProductPanelSpecimens.tsx`, the baselines of the group `product`, and the spec `wishem/workbench/product-panel`. #1917 is blocked by #713. Task 3 keeps each control of #713 in the title row and puts the box below it. `main` also has the plan `713-add-remove-entities-components` (PR #1676) with the prop `onCreate`; Task 3 follows the code that merges.
- #1905 (change `1905-select-asset-inspector`): `AssetList` becomes a listbox with a selected asset and a roving tab stop. When #1905 merges first, Task 4 filters the options of the listbox; the tab stop rule of #1905 applies to the shown options, and a hidden selected asset stays in the inspector, as D3. When #1917 merges first, #1905 keeps the filter.
- #1693 (the 320 px scroll check of `asset-list.guide.spec.ts` cannot fail): the change does not fix it. `list-filter.guide.spec.ts` does not copy the 320 px check.
- #1907 (rename, replace, and remove an asset row): it also changes `AssetList`. The change that merges second keeps the code of both and takes the shared baselines again.

## Risks / Trade-offs

- A filter state in each list, not in the tool: a reload clears it. This is enough for the goal, and it keeps `ProductTool` out of the change.
- Ctrl+F replaces the find of the browser only inside the panel, and only when the box shows.
