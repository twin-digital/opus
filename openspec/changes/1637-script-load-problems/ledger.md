# Ledger

Plan of #1637. The branch is based on `1636-problems-panel`. Apply only after #1636 merges.

## Decisions of the planner

- Ruling: the source of the key `scripts` is in the workbench process and runs also while the product runs, and the page adds no row for `reloadError` (D1, D6). Cost if wrong: two rows for one fault, or a second source on the page.
- Ruling: the file of a row comes from the text `<file>: ` of the loader message, with no change to `scripts` (D3). Cost if wrong: a field on `ScriptError` and on the protocol of the check child.
- Ruling: `checkProductScripts` gets a stop signal (D8), so the stop does not wait up to 5 seconds. Cost if wrong: one small option to remove.
- Ruling: a later check prints only the `wishem: check:` lines of its child, and no summary line (design-record.md).
