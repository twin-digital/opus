# Ledger

Plan of #1660.

## Decisions of the planner

- Ruling: one change with 4 tasks (design-record.md, "The outline"). Cost if wrong: one more final review.
- Ruling: the delta spec modifies "The stage is a closed area" and adds four requirements. The first paragraph of the modified text states the same rules in 578 characters, which is shorter than the current text, so `openspec validate --strict` passes (strict warns only on a MODIFIED text that is longer than the current text). Its limits paragraph moves to the added requirement "The limits of the closed area", with no sentence about the global CSS of a view. Cost if wrong: a text fix of the main spec at the archive.
- Ruling: the error state of a view (`ViewError`) is a workbench island: an outer `div` with `data-stage-workbench` and no class, and an inner `div` with the classes (D1), because a plain selector in `@scope` does not match the scope root. The root rules of the workbench CSS use `:scope` (`:root:scope`, `html:scope`). The probe of Task 1 checks both in the browser. Cost if wrong: one attribute, one scope root, and one inner `div`.
- Ruling: the page path changes the CSSOM, not the text of a `style` element (D5), so that React keeps its text nodes. Cost if wrong: a rewrite of `scopeViewStyles`.
- Ruling: a CSS file of the product views folder gets the scope (D6), although the issue names only `style` elements, because the CSS import of a view otherwise breaks the rule of the issue. Cost if wrong: Task 3 is extra.

## Apply

- Task 1: done, commit 2bfec6bd9. Review: 0 Critical, 0 Important, 2 Minor (logged). Step 1.1: run (.superpowers/probe2-run.txt): the result that D1 needs; the first page of the task had no limit and is corrected.
- Task 2: done, commit 61b945275. Review: 0 Critical, 0 Important, 2 Minor (logged).
- Task 3: done, commits 7b8e28a0b and fix fbf46f18c. Review: 1 Important (fixed, re-review 0), 2 Minor (logged).
- Task 4: done, commits b63810817 and fix 6b44f7249. Review: 1 Important (fixed), 4 Minor (2 fixed, 2 logged). Re-review: T4-I2 Important, escalated: the new test never ran. Not run: UI run: step 1.1, 4.1 failing run, 4.2, and the steps of the guide. The gate runner with the UI run does these.
- The implementer of Task 4 ran pkill -f opus-test and heavy.mjs (T4-M3): runs of other worktrees may be killed.
