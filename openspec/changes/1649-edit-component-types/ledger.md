# Ledger

Plan of #1649. Base: `origin/main` at `2dbc93993`.

## Decisions of the planner

- Ruling: two new store inputs for a label, not `replace-definitions` (D1). Cost if wrong: one small change of `core`.
- Ruling: one change with 6 tasks (design-record.md, "The outline"). Part A (the inputs) has no user without the controls.
- Ruling: `New component type` is a new section `Component types` of the product panel (D7), the place of the list of #1661.
- Ruling: the form of a `component` field sets no requirement list. The finisher creates the follow-up issue of design.md "Follow-up".
- Overlaps: #713 (being planned) and PR #1644 (#1636, not merged). See design-record.md, "Open work in the same files".

## Rulings of the plan review (ruling agent: opus)

- Ruling: R1 (C1). The store applies a `set-field-label` that leaves a `component` requirement unmet. The validation gives a warning. This change adds no page warning.
- Ruling: R2 (M1). The two MODIFIED requirements of `component-type-panel` keep the text of `main`.
- Ruling: R3 (M2). The expected result of Step 1 of the test guide does not name the value test.
- Ruling: R4 (M3). When the button of the component is gone, the focus goes to the entity list, as on `main`.
- Ruling: R5. The requirement "The panel with a keyboard" uses shorter wording (`the edit controls in their order`) to stay below 500 characters. It is not split.
- Ruling: R1 of the code review of PR #1674: the guide of the milestone exists after #1635. The design-record row of PR #1644 says to add one section to it. Text only; no change of design or scope.

## Apply

Worktree: `.claude/worktrees/1649-apply`, branch `1649-apply`, from `origin/main` at `e76bc22c1`. Sublead run 1.

| Task | State | Notes                                                                                                                                                                      |
| ---- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1   | done  | commit chain 036a50094 + spec text + fix; plan fault: scenario "A label that another type has" said refuse, validation warns; spec and design line 8 corrected, see triage |
| T5   | done  | 3 Minor deferred; screenshots and test:ui of 5.2 not run: UI run (gate runner)                                                                                             |
| T6   | done  | I1 fixed; 5 Minor deferred; 6.1 red run and 6.2 five runs not run: UI run (gate runner)                                                                                    |
