# Design record

This file holds text that no implementer needs: the outline, the alternatives, and the overlaps with other work.

## The outline

Written before the design, at 2026-12-08.

Parts:

- **A. Store inputs of a label** (`core`). Two new inputs: `set-component-type-label` and `set-field-label`.
- **B. The field editor** (`workbench-app`). The component type panel gets `Add field`, and a `Rename` and a `Remove` on each field row. A removal that loses values asks first.
- **C. The type editor** (`workbench-app`). The panel gets `Rename` and `Remove component type`.
- **D. New component type** (`workbench-app`). A section `Component types` in the product panel with the button `New component type`. The new type opens in the panel.
- **E. The test guide and the documents** (`workbench-app`, `docs`). A Playwright guide test with real processes, the guide of the milestone, the designer guide, and the READMEs.

Seams:

- A to B and C: `storeInputs(...).setComponentTypeLabel` and `setFieldLabel` (the input types `<store>/set-component-type-label` and `<store>/set-field-label`).
- B, C, and D share `src/tools/new-id.ts` and `src/components/type-edit.ts` (the pure checks and counts).
- D to the page: `OpenType` gets the origin `new`, so the close of the panel moves the focus to `New component type`.

Tasks:

1. Core label inputs, tests, README, spec.
2. The pure helpers of the editor: new IDs, label checks, the field definition of a draft, the counts of values and of uses.
3. The field editor in the panel and the tool, with the style guide.
4. The type editor (rename and remove) in the panel and the tool, with the style guide.
5. `New component type` in the product panel, the tool, and the page, with the style guide.
6. The e2e mode `--type-edit`, the guide test, and the documents.

Dependencies: 3 and 4 need 1 and 2. 5 needs 2. 6 needs 3, 4, and 5. 4 needs 3 (the same files).

Decomposition: 6 tasks, fewer than 9. Part A can merge alone, but it is small (one task) and has no user without B and C. Keep one change: a second change repeats a final review for one small task.

## Alternatives

- **A label change through `replace-definitions`.** Rejected. The page sends the full list of definitions as the page last saw it. A wish or a hand edit between the read and the send is lost. Two small inputs change one label only, and the record shows what changed.
- **Labels that are read only, and a remove and add again.** Rejected. A removal loses the values and a new field ID breaks the prop map of each script.
- **`New component type` in the app bar.** Rejected. The type belongs to the model of the select `Model`, and the product panel holds that select. The section `Component types` is also the place of the list of #1661.
- **A modal dialog for each question.** Rejected. The workbench has no modal dialog. The remove check of a package (`RemovePackageCheck`) is an inline `Callout`, and the new checks use the same form.
- **The requirement list of a `component` field in the form.** Not in this change. The field is correct with no `requires`: it accepts each component. An editor of the list is a follow-up (see design.md "Follow-up").

## Open work in the same files

| Work                                                          | Shared files                                                                                                                                                                                                    | What to do                                                                                                                                                                                                                                            |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #713 (add and remove an entity or a component, being planned) | `ProductPanel.tsx`, `ProductTool.tsx`, `ProductPanelSpecimens.tsx`, `components-product-*.png`, `product-*.png`, spec `wishem/workbench/product-panel`, `src/tools/new-id.ts`                                   | The section `Component types` is below the entity list and above `Assets`. #713 changes the entity list. When #713 merged first with its own ID helper, use that helper and drop `new-id.ts`. Update the screenshots again after the merge of `main`. |
| PR #1644 (#1636, the problems panel, not merged)              | `Page.tsx` (the dock), `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts` (the mode `--problems`), `docs/milestones/manual-game-creation-r1.md`, `docs/milestones/README.md`, `product-*.png` | Each change adds its own lines. When #1644 merged first, add a section to its guide of the milestone. Else create the guide with its frame, and #1644 adds its section.                                                                               |
| #1640 and #1662 (the tab `Code`)                              | `ComponentTypePanel.tsx`                                                                                                                                                                                        | This change does not touch the tabs.                                                                                                                                                                                                                  |
| #1661 (the list of the component types)                       | the section `Component types` of `ProductPanel.tsx`                                                                                                                                                             | #1661 adds the list to this section.                                                                                                                                                                                                                  |
| #1653 (a number field keeps bad text, `Bug`)                  | none                                                                                                                                                                                                            | This change does not touch `FieldRow`.                                                                                                                                                                                                                |
