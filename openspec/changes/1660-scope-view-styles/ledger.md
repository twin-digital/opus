# Ledger

Plan of #1660.

## Decisions of the planner

- Ruling: one change with 4 tasks (design-record.md, "The outline"). Cost if wrong: one more final review.
- Ruling: the delta spec adds three requirements and modifies none. The requirement "The stage is a closed area" keeps its text, because its description is longer than 500 characters, and a MODIFIED block fails `openspec validate --strict`. The new requirement says that it covers the CSS that the closed area leaves out. Cost if wrong: a text fix of the main spec at the archive.
- Ruling: the page path changes the CSSOM, not the text of a `style` element (D5), so that React keeps its text nodes. Cost if wrong: a rewrite of `scopeViewStyles`.
- Ruling: a CSS file of the product views folder gets the scope (D6), although the issue names only `style` elements, because the CSS import of a view otherwise breaks the rule of the issue. Cost if wrong: Task 3 is extra.
