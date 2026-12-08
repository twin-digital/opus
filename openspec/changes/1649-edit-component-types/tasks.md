# Tasks

Write each test first and show the failing run. A task with real processes or a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Report each finding outside the task and do not correct it. Before the merge, read "Open work in the same files" of design-record.md.

## Task 1: The label inputs of the store

Read: design.md D1, "Interfaces", "Rules of the tests", "Step 1: the label inputs in one process"; spec `wishem/core/store` requirement "An input sets the label of a component type", requirement "An input sets the label of a field", requirement "The label inputs are in the record"

Files: `core`: `src/store.ts` (the two handlers, `OPERATIONS`, `handlers`, the payload types, `StoreInputs`, `storeInputs`), `src/store.test.ts`, `src/store.hub.test.ts`, `src/index.ts` and `src/index.test.ts` (the payload types, if `index.test.ts` lists type exports), `README.md` (the table of the inputs: twenty-one inputs); `.changeset/1649-01-core-label-inputs.md`
Interfaces: produces `setComponentTypeLabel`, `setFieldLabel`, `SetComponentTypeLabelPayload`, `SetFieldLabelPayload` (Tasks 4 and 3 consume them).

- [ ] 1.1 Write the tests of `store.test.ts` first, one for each scenario of the two requirements (a new label, the same label keeps the part, a label of another type, an empty label, a missing type, a missing field, a label that a `component` requirement names (the store applies the input; `validateModel` of the new part gives the warning `which has no field`), a `label` that is not a string). Show the failing run, then write the handlers. Check the model with the validation as `addField` does.
- [ ] 1.2 Write the tests of `store.hub.test.ts` first: the rewind restores the label (the history `set-field-label` `color` to `tint`, rewind before it: `color`); a replay of one input of each type gives an equal part. Name each test so that `-t "label"` selects it (Step 1). Show the failing run.
- [ ] 1.3 Update the README of `core`. Add the changeset (minor of `@thrashplay/wishem-core`). Run build, typecheck, lint, and test of `@thrashplay/wishem-core`.

## Task 2: The helpers of the editor

Read: design.md D2, D3, D5, D6, "Interfaces"; spec `wishem/workbench/component-type-panel` requirement "Add field adds a field to the type", requirement "The page checks a label before the send", requirement "Remove removes a field after a check of its values", requirement "Remove component type refuses a type in use"

Files: `workbench-app`: `src/tools/new-id.ts` (new), `src/tools/new-id.test.ts` (new), `src/components/type-edit.ts` (new), `src/components/type-edit.test.ts` (new); `.changeset/1649-02-workbench-app-type-edit.md`
Interfaces: produces `newId`, `FieldDraft`, `fieldFromDraft`, `typeLabelError`, `fieldLabelError`, `OwnerCount`, `valueCount`, `useCount`, `countText` (Tasks 3, 4, and 5 consume them).

- [ ] 2.1 Write `new-id.test.ts` first: each prefix gives `<prefix>_` and a lowercase UUID that the validation of `core` accepts; two calls differ. Show the failing run, then write `newId`.
- [ ] 2.2 Write `type-edit.test.ts` first: `fieldFromDraft` for each field type of D5 (a trimmed label; `accept` split at commas with no empty item; `Type one media type or more.` on `accept`; `requires` only for a selected asset type of `asset` and `asset-list`; no `accept` and no `requires` for each other type); the label errors of D2, also with `self` (a rename to the own label is no error); `valueCount` and `useCount` with entities and assets, and with a component of another type that has the same field ID key; `countText` (`1 entity`, `2 entities`, `1 entity and 1 asset`, `2 assets`). Show the failing run, then write the module.
- [ ] 2.3 Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` for the new files.

## Task 3: The field editor in the component type panel

Read: design.md D4, D5, D6, D8, D9, "Interfaces", "UI", "Failure modes", "Step 3: the style guide"; spec `wishem/workbench/component-type-panel` requirement "The panel shows the parts of the component type", requirement "The panel with a keyboard", requirement "The row Fields", requirement "The edit controls in the focus order", requirement "The form of Add field", requirement "Add field adds a field to the type", requirement "The page checks a label before the send", requirement "Rename changes the label of a field", requirement "Remove removes a field after a check of its values", requirement "The edit controls and the link"; spec `wishem/design-system/component-catalog` requirement "The style guide shows the edit controls of a component type", requirement "The roles of the edit controls"

Files: `workbench-app`: `src/components/ComponentTypePanel.tsx` and its test (the row `Fields`: the field rows, `Add field`, the add form, the rename form, the remove check; the prop `edit`), `src/components/FieldEditor.tsx` (new, if the panel grows past about 450 lines) and its test, `src/tools/ComponentTypeTool.tsx` and its test (`addField`, `renameField`, `removeField`, `values`, `fieldLabelError`, `assetTypes`; the sends with `storeInputs`), `src/style-guide/sections/components/ComponentTypePanelSpecimens.tsx` (the field specimens of the catalog spec), `tests/style-guide.spec.ts` (only if a specimen needs a new check), `tests/__screenshots__/components-type-panel-{light,dark}.png`, `README.md` ("The component type panel": the fields); `.changeset/1649-02-workbench-app-type-edit.md` (the same changeset)
Interfaces: consumes Task 1 (`setFieldLabel`) and Task 2. Produces `TypeEditProps` with the field callbacks.

- [ ] 3.1 Write the panel tests first: the rows and the accessible names; `Add field` opens the form with the focus on `Label`; the extra controls of `bytes`, `asset`, and `asset-list`; Enter and Escape; the label errors; the loading state and the disabled controls during a send; a refused outcome keeps the form open with its text; the rename form; the remove check text with the counts, and the removal at once with no value; the focus after each close and each removal; with no `edit`, each control is disabled. Show the failing run, then write the code.
- [ ] 3.2 Write the tool tests first with a fake input port: each callback sends one input of the right type to `product` or `store` by the target; a refused outcome gives the text of `outcomeText`. Show the failing run, then write the code.
- [ ] 3.3 Add the field specimens. Update the screenshots with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui:update --project=style-guide --grep "type-panel"`, look at each image, and run `test:ui --project=style-guide --grep "type-panel"` (screenshots and axe, light and dark).
- [ ] 3.4 Update the README. Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.

## Task 4: Rename and remove the component type

Read: design.md D1, D2, D6, D9, D10, "Interfaces", "UI", "Step 3: the style guide"; spec `wishem/workbench/component-type-panel` requirement "Rename changes the label of the type", requirement "The page checks a label before the send", requirement "Remove component type refuses a type in use", requirement "Remove component type removes a type that nothing uses", requirement "The edit controls and the link", requirement "The panel with a keyboard"; spec `wishem/design-system/component-catalog` requirement "The style guide shows the edit controls of a component type", requirement "The roles of the edit controls"

Files: `workbench-app`: `src/components/ComponentTypePanel.tsx` and its test (`Rename` and `Remove component type` below the heading, the rename form, the check, the refused callout), `src/tools/ComponentTypeTool.tsx` and its test (`rename`, `remove`, `labelError`, `uses`; `onBack` after a removal), `src/style-guide/sections/components/ComponentTypePanelSpecimens.tsx` (the type specimens), `tests/__screenshots__/components-type-panel-{light,dark}.png`, `README.md`; `.changeset/1649-02-workbench-app-type-edit.md`
Interfaces: consumes Task 1 (`setComponentTypeLabel`), Task 2, and Task 3 (`TypeEditProps`).

- [ ] 4.1 Write the panel tests first: the two buttons and their names; the rename form with the label error `A component type has the label <label>.` and no send for an equal label; the refused callout with the counts and no send; the check with and without a script path; `Remove` sends; the focus after `Cancel`. Show the failing run, then write the code.
- [ ] 4.2 Write the tool tests first: `rename` sends `set-component-type-label`; `remove` sends `remove-component-type` and then calls `onBack` on success only. Show the failing run, then write the code.
- [ ] 4.3 Add the type specimens, update and look at the screenshots of `type-panel`, and run `test:ui --project=style-guide --grep "type-panel"`. Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.

## Task 5: New component type in the product panel

Read: design.md D2, D3, D7, "Interfaces", "UI", "Step 3: the style guide"; spec `wishem/workbench/product-panel` requirement "The section Component types", requirement "New component type makes a type and opens its panel", requirement "The form of a new type closes"; spec `wishem/workbench/component-type-panel` requirement "The page checks a label before the send"; spec `wishem/design-system/component-catalog` requirement "The style guide shows the edit controls of a component type", requirement "The roles of the edit controls"

Files: `workbench-app`: `src/components/ProductPanel.tsx` and its test (the section `Component types`, the button, the form; the prop `newType`), `src/components/NewTypeForm.tsx` (new) and its test, `src/tools/ProductTool.tsx` and its test (`add-component-type` to the store of the select, `onOpenType` with the origin `new`), `src/Page.tsx` and `src/Page.test.tsx` (`OpenType.component` optional, `origin`; the focus to `New component type` after a close), `src/style-guide/sections/components/ProductPanelSpecimens.tsx` (the specimens "Component types", ...), `tests/__screenshots__/components-product-{light,dark}.png`, each other baseline that the new section changes (`product-*.png` and others that `test:ui` names), `README.md` ("The product panel"); `.changeset/1649-02-workbench-app-type-edit.md`
Interfaces: consumes Task 2 (`newId`, `typeLabelError`).

- [ ] 5.1 Write the tests first: the section and its place; the form, Enter, Escape, and the errors; one `add-component-type` input with a `ct_` ID, the label, and no field, to `product` or `store`; a refused outcome keeps the form; on success `onOpenType` gets the new ID with the origin `new`; `Page` moves the focus to `New component type` after `Back to the product panel` of such a panel, and to the button of the component for the origin `component` (the behavior of `main`), and to the entity list when that button is gone. Show the failing run, then write the code.
- [ ] 5.2 Add the specimens, update the screenshots of `product` and each page baseline that changes, look at each image, and run `test:ui --project=style-guide --grep "product"` and each project whose baselines changed.
- [ ] 5.3 Update the README. Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.

## Task 6: The guide test in the browser and the documents

Read: design.md D11, "Rules of the tests", test guide; spec `wishem/workbench/component-type-panel` scenario "A script uses the removed field"; spec `wishem/workbench/product-panel` scenario "While the product runs"

Files: `workbench-app`: `scripts/e2e-server.ts` (the mode `--type-edit`: `--wish-box` with its own folders `.e2e-type-edit-{model,product,scripts,views}-<id>/` and the scripts of `tests/fixtures/wish-box/scripts.json`, as `--stage-fit`; the comment at the top), `tests/e2e-urls.ts` (`type-edit`), `playwright.config.ts` (the server and the project `type-edit`), `tests/type-edit.guide.spec.ts` (new), `README.md` (the mode and the project); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (a section "Make and change a component type" with Step 2 of the test guide; create the file with the frame of `docs/flow/milestone-complete.md` when it does not exist), `nodejs/wishem/docs/milestones/README.md` (the row of the guide, when the file is new); `nodejs/wishem/docs/designer-guide.md` ("The component type panel": the controls, and "Make a component type"); `.changeset/1649-03-workbench-app-type-edit-guide.md`

- [ ] 6.1 Add the mode, the URL, and the project. Write `type-edit.guide.spec.ts` with actions 1 to 10 of Step 2 of the test guide, in one serial describe. It reads the folders from `/__wish-requests`, sends the `product/add-entity` inputs of action 4 through the link, and checks the definition files and `state.json` on the disk. Each wait has its own limit (see "Rules of the tests"). Run it once with the send of `remove-field` in `ComponentTypeTool` removed, show the failing run, then restore it.
- [ ] 6.2 Run the test five times (3 plain, 2 with `under-load.mjs`) and give the result lines.
- [ ] 6.3 Write the section of the milestone guide and the designer guide. Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck and lint of `@thrashplay/wishem-workbench-app`.
