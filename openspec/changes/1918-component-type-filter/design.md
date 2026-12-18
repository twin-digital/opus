# Design

## Context

See proposal.md, "Why". The facts of the code on `main` (`c0b8ff87a`), in `nodejs/wishem/workbench-app/src/components/`:

- `list-filter.ts` (#1917): `matchesFilter(text, terms)` is true when the trimmed text is empty, or when one term holds it. Upper case and lower case are equal.
- `ListFilter.tsx` (#1917): a `TextInput` (type `search`) with `aria-label` and `placeholder` equal to `label`, the `Button` `Clear filter` (variant `quiet`) while `value` is not empty, and `<p role='status' className='sr-only'>`. Escape with text clears it and stops the event. `Clear filter` moves the focus to the box.
- `EntityList.tsx` (#1917) is the model to copy: `useState(initialFilter)`, `filtering = filter.trim() !== ''`, the count `<shown> of <total>`, the status `<shown> of <total> entities shown`, the message `No entity matches the filter.`, and the prop `initialFilter` for the style guide and the tests.
- `ProductPanel.tsx`: `ComponentTypesSection({ list, newType, onOpen })` (line 259) is a `section` with the name `Component types` that draws `ComponentTypeList` (#1661, line 269). `ProductPanel` gives `EntityList` and `AssetList` the prop `key={source}` (lines 706 and 745); the section of the types (line 742) has no key.
- `src/Page.tsx` (not in `src/components/`): the component type panel opens in `ComponentTypeTool`. `ProductTool` stays mounted in a `div` with `hidden` (line 146), so the state of the product panel stays while the component type panel shows.
- `ComponentTypeList.tsx` (#1661): props `rows`, `loose`, `newType`, `onOpen`. It draws the title row (`Component types` and `<span data-type-count>` with `rows.length`), `NewTypeForm`, one `button` with `data-type-row` for each row in a `ul` with the name `Component types`, the group `No component type`, and the text `No component types yet.` for no row. The rows have one tab stop (state `active`), and ArrowDown, ArrowUp, Home, and End move the focus (`move`).

## Goals / Non-Goals

**Goals:** the acceptance criteria of #1918: a filter box for the list of the component types, the match on the label, the count, the clear controls, the message for no match, the name and the status for a screen reader, the style guide, and the test guide.

**Non-goals:** the filter of the entity list and of the asset list (#1917, on `main`); a search in the code; a match on the ID of a type or on a field label; Ctrl+F for this box (Ctrl+F stays on `Filter entities`); a filter that the page keeps after a reload.

## Decisions

### D1: The terms of a type are its label

A row of a type matches with `matchesFilter(filter, [label])`. The issue gives only the label. The rows show the label and no ID, so a match on the ID shows rows with no visible reason. No new term function: the call is inline in the list component.

### D2: The place of the box

The order of the section is: the title row (`Component types` and the count), `NewTypeForm` (the button `New component type` and its form), `ListFilter` with the label `Filter component types`, the rows of the types (or the message for no match), then the group `No component type`. The box is next to the rows that it filters, so the open form of a new type does not come between the box and the rows. With no type, the section shows no box, as the entity list. The lead decided this place (option A of Q2); the owner can change it in the review issue. Option B moves `ListFilter` above `NewTypeForm` and changes only D2 and the order test of `ProductPanel.test.tsx`.

### D3: The count, the status, and the message

The list component holds the text in `useState(initialFilter)`, with `initialFilter` default `''`.

- Count in the title row: `<shown> of <total>` while the trimmed text is not empty, else `<total>`. The count counts the rows of the types only. The count in the title row (`data-type-count`) changes from `rows.length` to this text.
- Status: `<shown> of <total> component types shown` while the trimmed text is not empty, else `''`.
- No match: `<p className='px-4 py-2 text-small text-fg-muted'>No component type matches the filter.</p>` in place of the rows of the types.

### D4: The group No component type is not filtered

The group lists script files and view files whose sidecar names no type of the product. They have no label of a type, so D1 cannot match them. The group is a list of faults. A filter that hides it hides a fault. The group shows below the rows, or below the message for no match, with each of its files. It is not part of the count.

### D5: The keys with a filter

The roving tab stop and the arrow keys of `ComponentTypeList` work on the shown rows only. Home and End go to the first and the last shown row. When the filter hides the row with the tab stop, the first shown row gets it. With no shown row, the list has no tab stop. Enter opens the panel of the row with the focus, as with no filter. Escape in the box with text stops the event (`ListFilter`), so no other Escape handler of the page runs.

### D6: The life of the text

The text is state of the list component. `ProductPanel` gives the list the prop `key={source}` (on `ComponentTypeList` in `ComponentTypesSection`, `ProductPanel.tsx:269`), so a change of the select `Model` clears it. `ProductTool` stays mounted while the component type panel shows, so the text stays after `Back to the product panel`. A reload clears it, as the other two filters.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private). The list component is `ComponentTypeList` (#1661).

```ts
// src/components/ComponentTypeList.tsx (#1661, on `main`)
export interface ComponentTypeListProps {
  // ...as on `main`, plus:
  /**
   * The first text of the filter, for the style guide and the tests.
   */
  initialFilter?: string
}
```

Consumed, with no change: `matchesFilter` (`list-filter.ts`), `ListFilter` and `ListFilterProps` (`ListFilter.tsx`).

## UI

The option: the filter box of #1917, with no change of its look. The look of the two other filters is settled, and the same box in each list of the panel is one pattern for the person. The box uses the full width of the column. No new component and no new token. The lead decided this place (option A of Q2); the owner can change it in the review issue. Option B moves `ListFilter` above `NewTypeForm` and changes only D2 and the order test of `ProductPanel.test.tsx`.

```text
+-------------------------------+
| COMPONENT TYPES 1 of 3        |
| [New component type]          |
| [co_________] [Clear filter]  |
| > Coin        S  V   4 uses   |
|-------------------------------|
| NO COMPONENT TYPE             |
|   Orphan.ts                   |
|-------------------------------|
| ASSETS  23                    |
+-------------------------------+
```

No match:

```text
| COMPONENT TYPES 0 of 3        |
| [New component type]          |
| [zzz________] [Clear filter]  |
| No component type matches     |
| the filter.                   |
|-------------------------------|
| NO COMPONENT TYPE             |
|   Orphan.ts                   |
```

The badges `Script` and `View`, and the uses, are the row of `ComponentTypeList`. This change does not change a row.

- States: no type (no box), empty box, text with a match, text with no match, text with the group `No component type`. Light and dark. The specimens are "Component type list, filter" (3 types, text `co`, 1 match) and "Component type list, filter, no match" (text `zzz`, with the group `No component type`). The specimens "List filter, empty" and "List filter, text" of #1917 already show the box alone.
- Narrow viewport: the section is in the left column, which is one column below 768 pixels. The box and `Clear filter` wrap (`flex flex-wrap` of `ListFilter`). The title row wraps the count below the label when the row is short.
- Keyboard and focus: Tab goes from `New component type` to the box, to `Clear filter` (only with text), then to the list (D5). `Clear filter` and Escape keep the focus in the box.
- Loading and error: the list has no state of its own for these. It shows the definitions of the model of the panel.

## Package Impact

| Package                            | Published | Bump  | Why                                               |
| ---------------------------------- | --------- | ----- | ------------------------------------------------- |
| `@thrashplay/wishem-workbench-app` | no        | minor | The list of the component types has a filter box. |

## Tests and fixtures

Unit tests, with vitest and Testing Library:

- The list component test (`ComponentTypeList.test.tsx`): the box with the name `Filter component types`; 3 types and the text `co`: 1 row, the count `1 of 3`, the status `1 of 3 component types shown`; `HEALTH` matches `Health bar`; the first 6 characters of an ID match no row; `zzz`: the message, `0 of 3`, no row; `Clear filter`: 3 rows, `3`, the focus in the box; Escape with text clears it; no type: no box; the group `No component type` shows with `zzz` and is not in the count; the count follows the props: rerender with the new type `Coin stack` while the text is `co`: 2 rows and `2 of 4`; the tab stop moves to the first shown row when the filter hides its row; ArrowDown skips a hidden row; Enter on a shown row calls the open handler with the ID of its type.
- `ProductPanel.test.tsx`: the order of the section (the title row, `New component type`, the box, the rows); `key={source}` clears the text.
- `ProductTool` test (the file of the type panel, `ProductTool.type.test.tsx`), or the `Page` test that opens a type panel: the text stays after `Back to the product panel`.
- Style guide: the two specimens of "UI" in light and dark, with the screenshot and axe tests of `tests/style-guide.spec.ts`. The task takes the baselines from the CI run of its pull request.
- Browser test (Task 2): a new test in `tests/list-filter.guide.spec.ts`, with the fixture `tests/fixtures/list-filter/model` of #1917. Its definitions are `Coin`, `Image`, and `Item`. No new project and no new port.

## The test guide

Task 2 adds the section "The filter of the list of the component types" to `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, after "The filters of the entity list and the asset list":

1. Start the workbench on copies of the fixture `nodejs/wishem/workbench-app/tests/fixtures/list-filter/model` and of the workbench model, as step 1 of "The filters of the entity list and the asset list". Type `co` in `Filter component types`. Result: the list shows only the row `Coin`, and the count shows `1 of 3`.
2. Press `Clear filter`. Result: the list shows the rows `Coin`, `Image`, and `Item`, the count shows `3`, and the focus is in the box.
3. Type `zzz`. Result: the section shows `No component type matches the filter.`, and no row of a type.
4. Press Escape. Result: the box is empty, and the list shows the 3 rows.
5. Type `co`. Open the row `Coin`. Press `Back to the product panel`. Result: the box has the text `co`, and the list shows only `Coin`.

Then the subsection "The filter as a program" runs `pnpm --dir nodejs/wishem/workbench-app run test:ui --project=list-filter`. Result after the change: `2 passed` (on main: `1 passed`).

## Other work

- #1661 merged into `main` (#2567). Task 1 starts from `main` with `ComponentTypeList`. Merge `main` into the branch first.
- #1661 added the requirements of the list to `wishem/workbench/product-panel` on `main`. This change adds requirements with names that no requirement of `main` uses. It also modifies the three requirements of #1661 that the filter changes: "The section Component types", "The list shows each component type of the model", and "The list of the component types with a keyboard".
- The selection rule of #2604 (the next shown entity gets the selection after a removal from a filtered list, in `EntityList.tsx` and `ProductPanel.tsx`) does not apply to the type filter. A person removes a type in the component type panel, not from the list. The list has no selection and no removal. After `Back to the product panel`, the text stays and the list shows the types that match.
- The change `1917-filter-entity-asset-lists` is not archived. Its delta of `wishem/workbench/product-panel` adds the requirements of the two other filters. This change does not change them.

## Risks / Trade-offs

- The decisions D1 to D6 apply to `ComponentTypeList` of `main`.
- A filter on the label only: a person who types the ID of a type finds no row. The component type panel and the inspector show the label, so the person knows the label.
