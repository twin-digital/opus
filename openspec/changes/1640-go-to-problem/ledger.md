# Ledger

Plan of #1640.

## Decisions of the planner

- Ruling: one change with 6 tasks (design-record.md, "The outline"). No part can merge alone with a use. Cost if wrong: one more final review.
- Ruling: the mark of a go-to stays until the next go-to or a change of the selection, in place of a mark for a short time (Proposed in #1640; D6). Cost if wrong: a timer in the mark and in its tests.
- Ruling: the focus stays on the row after a go-to (D4). Cost if wrong: one focus move in `Page.goTo`.
- Ruling: `Copy location` for each selected row with a file, not only a row with no thing (D5). Cost if wrong: one condition.
- Ruling: a row with a line in a code file goes to the code before its thing (D3 rule 1), so a fault of a run with a line goes to the script. Cost if wrong: the order of two rules.
- Ruling: the browser test sets fixed rows through `Workbench.problems` (D10), as criterion text of #1640 asks. Cost if wrong: a test option in place of a member.
- Ruling: no field mark in the row `Fields` of the component type panel, because #1649 changes that row (design-record.md). Cost if wrong: one more mark later.
- Ruling: the look and feel copies the current item of the entity list and the badges of the catalog; no new token. The autonomous flow decides it with no visual companion.

## Rulings of the plan review

- Ruling: A. Apply this change after #1636, #1639, and #1649 merge; #1637 and #1638 merge before it when they are ready. D2 needs the list of #1639, and this change edits the files and the spec of #1649. Cost if wrong: more merges.
- Ruling: R1. "The panel with a keyboard" is MODIFIED from the text of #1649 with the go-to exception, and "The content of a tab in the focus order" holds the content of each tab. Cost if wrong: two spec texts.
- Ruling: R2. A panel that a go-to opens has the origin `problem` of `OpenType` (#1649). Cost if wrong: one value and one focus case.
- Ruling: R3. Four requirements are split so that each has at most 500 characters. Cost if wrong: spec text only.
- Ruling: R4. design-record.md names the files and specs that this change and #1649 both edit. Cost if wrong: a merge that a task misses.
- Ruling: a type place opens the component type panel with its current tab; only a code place selects the tab `Code` (D8), in place of the tab `Code` for each type (Proposed in #1640). The problem of a type is in its definition. Cost if wrong: one tab selection in `goTo`.
- Ruling: R6. When the code place of D3 rule 1 is `none` or `gone`, rule 2 and the next rules apply. Cost if wrong: one fallback in `problemPlace`.
- Ruling: R7. The examples of a removed entity use `e_1a2b3c4d`, and the fixture adds this entity. Cost if wrong: one ID in the fixture.
- Ruling: R8. Task 1 has two changesets, and "Package Impact" names `@thrashplay/wishem-agent`. Cost if wrong: one changeset file.

## Apply log

- T1 done: implemented (7361bfa4f), reviewed, fixed (606aa920), re-reviewed. Baselines of `tables` wait for the CI run of the PR.
- T2 done (commit of #1640 T2), reviewed once, 2 Minor deferred.
- T3 done: implemented (b8a55cb25), reviewed, T3-I1 fixed with evidence only, re-reviewed.
- T4 done: T4-I1 baselines from CI run 49600524776, T4-I2 and T4-I3 fixed.
- T5 done: T5-I1 fixed with evidence (ruling 1), re-reviewed 0.
- T6 implemented (022ab6c16), reviewed once; T6-I1, T6-I2, and T6-I3 fixed (rulings 1 and 2), T6-M1 deferred.

## Final fixes (rulings 1 to 4)

UI of the dependents at d251f1db7 plus the final fix, all with exit code 0. Each command is `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/ui-run.mjs run <package> <spec>`.

- `@thrashplay/wishem-three-renderers tests/three-renderers.guide.ui.test.ts`: exit 0
- `@thrashplay/wishem-three-renderers tests/three-renderers.lifecycle.guide.ui.test.ts`: exit 0
- `@thrashplay/wishem-designer-driver tests/driver.ui.test.ts`: exit 0 (with `WISHEM_HEAVY_TIMEOUT_MS=480000`, 154 s)
- `@thrashplay/wishem tests/project.guide.test.ts`: exit 0
- `@thrashplay/wishem tests/install.guide.test.ts`: exit 0
- Ruling 1: `ci-workflow.test.mjs` through heavy.mjs: exit 0 (17 pass).
- Ruling 2: baseline `entity-list-menu-highlighted.png` from CI run 49612894453.
