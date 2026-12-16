---
issue: https://github.com/twin-digital/opus/issues/1641
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The problems panel of #1636 shows each problem of the product in a fixed order. The code check (#1642) and the sources of #1637, #1638, and #1639 can give many rows: one fault of a definition gives a row for each script and each view that uses the field. The owner asked on 2026-12-08 for a panel like the Problems panel of an IDE (marker issue #1634). Each such panel has filters by severity and by text, a filter for the thing in work, and a sort by column.

## What Changes

- `ui` gets the component `ToggleButton` (a button with `aria-pressed`) and a sort header for `Table`: a sortable column has a button in its header cell, and the sorted column has `aria-sort` and an arrow.
- The problems panel gets a filter bar above the table: the toggle buttons `Errors`, `Warnings`, and `Messages`, each with its count; the text box `Filter problems`; and the toggle button `Selected entity only`.
- A click on a column header sorts the rows by that column. A second click turns the order. The start order is the fixed order of #1636, which is the sort by `Severity`, ascending.
- When the filters or the limit hide rows, the line `<shown> of <total> shown.` shows above the table, with the button `Clear filters` when a filter hides rows. Filters with no matching row show `No problem matches the filters.` and `Clear filters`.
- The count of the tab `Problems` and the counts of the severity buttons count each problem of the list, not the shown rows.
- The page keeps the filters and the sort while it is open. A reload gives the start values.
- The style guide, the specifications, the READMEs, and the test guide of the milestone give the filters and the sort.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/problems-panel`: the filter bar, the sort, the shown line, the empty state of the filters, and the state of the filters on the page. The order and the limit of the rows change.
- `wishem/workbench/problem-navigation`: the selection of a row follows the shown rows, and Tab reaches the sort buttons before the rows.
- `wishem/design-system/component-catalog`: the toggle button, the sort header of the table, and the specimens of the filter bar.

## Impact

- Packages: `ui` (minor), `workbench-app` (minor). `@thrashplay/wishem` (`wishem workbench`), `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` depend on `workbench-app` and get a patch.
- No new process, store, part, input, or package. The architecture document does not change.
- Apply after #1636 and #1640 merge (design-record.md, "The apply order").
