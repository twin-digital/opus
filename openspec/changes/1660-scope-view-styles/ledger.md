# Ledger

Plan of #1660.

## Decisions of the planner

- Ruling: one change with 4 tasks (design-record.md, "The outline"). Cost if wrong: one more final review.
- Ruling: the delta spec modifies "The stage is a closed area" and adds four requirements. The modified text states the same rules in less than 500 characters, so `openspec validate --strict` passes. Its limits paragraph moves to the added requirement "The limits of the closed area", with no sentence about the global CSS of a view. Cost if wrong: a text fix of the main spec at the archive.
- Ruling: the error state of a view (`ViewError`) is a workbench island with `data-stage-workbench` in the workbench scope (D1), so it keeps the look of the workbench in the picture. Cost if wrong: one attribute and one scope root.
- Ruling: the page path changes the CSSOM, not the text of a `style` element (D5), so that React keeps its text nodes. Cost if wrong: a rewrite of `scopeViewStyles`.
- Ruling: a CSS file of the product views folder gets the scope (D6), although the issue names only `style` elements, because the CSS import of a view otherwise breaks the rule of the issue. Cost if wrong: Task 3 is extra.
