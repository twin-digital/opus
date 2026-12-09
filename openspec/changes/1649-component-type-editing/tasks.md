# Tasks

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout; each test with real processes kills each process it started, also on a failure. A test written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`.

## Task 1: The store input set-label

Read: D1, "Interfaces", "Examples"; spec wishem/core/store (requirement "An input sets the label of a component type or of a field").

Files: `nodejs/wishem/core/src/store.ts`, `nodejs/wishem/core/src/store.test.ts`, `nodejs/wishem/core/src/store.hub.test.ts`, `nodejs/wishem/core/src/index.ts`, `nodejs/wishem/core/README.md`
Interfaces: produces `SetLabelPayload`, `StoreInputs.setLabel`, and the input `<store>/set-label`.

- [ ] 1.1 Write failing tests for each scenario of the requirement (the rewind scenario in `store.hub.test.ts`), with the exact problem texts. Verify they fail.
- [ ] 1.2 Add `set-label` to `OPERATIONS` and `handlers`, the handler, `SetLabelPayload`, and the builder `setLabel`. Export the type from the root entry. Verify the tests pass.
- [ ] 1.3 Add the row of `store/set-label` to the input table of `core/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-core` passes.

## Task 2: The form of a new component type in the product panel

Read: D2, D3, D7, "Interfaces", "UI"; spec wishem/workbench/product-panel (requirements "New component type makes a component type", "The form of a new component type refuses a label"); spec wishem/design-system/component-catalog (requirement "The style guide shows the controls of a component type").

Files: `nodejs/wishem/workbench-app/src/components/new-id.ts`, `new-id.test.ts`, `remove-count.ts`, `remove-count.test.ts`, `NewComponentTypeForm.tsx`, `NewComponentTypeForm.test.tsx`, `ProductPanel.tsx`, `ProductPanel.test.tsx` (all in `src/components/`), the style guide section of the components (`src/style-guide/sections/components/`), `nodejs/wishem/workbench-app/tests/style-guide.spec.ts` and its baselines in `tests/__screenshots__/`
Interfaces: produces `newId`, `OwnerCount`, `typeUse`, `fieldUse`, `countText`, `NewComponentTypeForm`, and the prop `onMakeType` of `ProductPanel`.

- [ ] 2.1 Write failing tests: `newId('ct')` matches `^ct_[0-9a-f-]{36}$`; `typeUse`, `fieldUse`, and `countText` for 0, 1, and 2 entities, 1 asset, and 2 entities and 1 asset; the form: closed and open, `Make` disabled for an empty or blank label, the trimmed label goes to `onMake`, the label-exists text with no call, the refusal text with the text kept, Enter and Escape, the focus back on `New component type`, disabled with no `onMakeType`. Verify they fail.
- [ ] 2.2 Implement the helpers, the form, and its place in `ProductPanel` (`data-new-type`). Verify the tests pass.
- [ ] 2.3 Add the specimens "New component type", "New component type, form", "New component type, label exists", "New component type, refused", "New component type, saving", and "New component type, disabled", and their baselines in light and dark mode. Update the specimen "Product panel" for the button `New component type`, and its baselines in light and dark mode. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-workbench-app` passes. Run no `test:ui` unless the brief gives this task the one UI test run; then run `test:ui --project=style-guide` with the update of the baselines.

## Task 3: The field form, the label form, and the remove check of a field

Read: D5, D6, D7, "Interfaces", "UI"; spec wishem/workbench/component-type-panel (requirements "Add field adds a field", "Add field asks for the values that a field type needs", "The form of a field refuses a label", "Rename changes a label", "The label form refuses a label", "The count of the owners in a check", "Remove asks before it loses values"); spec wishem/design-system/component-catalog (requirement "The style guide shows the controls of a component type").

Files: `nodejs/wishem/workbench-app/src/components/FieldForm.tsx`, `FieldForm.test.tsx`, `LabelForm.tsx`, `LabelForm.test.tsx`, `RemoveFieldCheck.tsx`, `RemoveFieldCheck.test.tsx` (all in `src/components/`), the style guide section of the components, `tests/style-guide.spec.ts` and its baselines
Interfaces: consumes `OwnerCount`, `countText` (Task 2); produces `NewField`, `FieldForm`, `LabelForm`, `RemoveFieldCheck`.

- [ ] 3.1 Write failing tests: the ten types in the order of `FIELD_TYPES`; `bytes` shows `Media types` with `image/*` and gives `accept: ["audio/wav", "audio/ogg"]` for `audio/wav, audio/ogg`; `asset` and `asset-list` show `Required type` with `Any` and the type labels and give `requires` only for a type; each other type gives no `accept` and no `requires`; the label checks and texts of the spec; the refusal keeps the values; Escape; `LabelForm` holds the label, Enter saves, Escape cancels, the same label closes with no call; the check text `Remove the field x? 2 entities have a value. The values are lost.` and its Escape. Verify they fail.
- [ ] 3.2 Implement the three components with the catalog components only. Verify the tests pass.
- [ ] 3.3 Add the specimens "Field form", "Field form, bytes", "Field form, asset", "Field form, label exists", "Field form, refused", "Field form, saving", "Label form", "Label form, label exists", "Label form, refused", "Label form, saving", "Remove check of a field", "Remove check of a field, removing", and "Remove check of a field, refused", and their baselines in light and dark mode. Verify the build, type check, lint, and test of `@thrashplay/wishem-workbench-app` pass through `heavy.mjs`. Run `test:ui` only under the rule of 2.3.

## Task 4: The controls in the component type panel

Read: D6, D7, D8, "Interfaces", "UI"; spec wishem/workbench/component-type-panel (requirements "The panel shows the parts of the component type", "The panel shows the controls of a definition", "The panel with a keyboard", "The focus order of the controls of a definition", "Remove asks before it loses values", "Remove component type is refused while a component has the type", "Remove component type removes a type with no component", "The controls of the panel need the input port", "The layout of the panel"); spec wishem/design-system/component-catalog (requirements "The style guide shows the controls of a component type", "The style guide shows the component type panel").

Files: `nodejs/wishem/workbench-app/src/components/ComponentTypePanel.tsx`, `ComponentTypePanel.test.tsx`, `RemoveTypeControl.tsx`, `RemoveTypeControl.test.tsx` (all in `src/components/`), the style guide section of the components and each existing specimen of the panel, `tests/style-guide.spec.ts` and its baselines
Interfaces: consumes Task 2 and Task 3; produces `RemoveTypeControl` and the props `fields` (with `id` and `count`), `typeLabels`, `types`, `typeCount`, and `edit` of `ComponentTypePanel`.

- [ ] 4.1 Write failing tests: each field line has `Rename the field <label>` and `Remove the field <label>`; `Add field` below the fields and with `No fields`; `Rename the component type <label>` opens `LabelForm` in place of the heading; `Remove` of a field with a count of 0 calls `onRemoveField` at once, and with a count above 0 shows the check first; `Remove component type` with a count above 0 shows the refusal text with `Close` and makes no call, and with 0 shows the check and calls `onRemoveType`; a refusal shows its text; with no `edit` each control is disabled; the focus order of the spec; the focus after each cancel, save, and remove (D6, "UI"). Verify they fail.
- [ ] 4.2 Implement `RemoveTypeControl` and the changes of the panel. Update the existing specimens of the panel for the new props. Verify the tests pass.
- [ ] 4.3 Add the specimens "Remove component type, used", "Remove component type, check", "Remove component type, removing", "Remove component type, refused", "Component type panel, fields", "Component type panel, no fields", "Component type panel, disabled controls", and "Component type panel, fields, narrow", and update the baselines of each changed specimen of the panel, in light and dark mode. Verify the build, type check, lint, and test of `@thrashplay/wishem-workbench-app` pass through `heavy.mjs`. Run `test:ui` only under the rule of 2.3.

## Task 5: The tools send the inputs and open the panel of a new type

Read: D2, D3, D4, D8, D9, "Sequence", "Failure Modes", "Examples"; spec wishem/workbench/product-panel (requirement "New component type makes a component type"); spec wishem/workbench/component-type-panel (requirements "The panel shows in place of the product panel", "Add field adds a field", "Rename changes a label", "Remove component type removes a type with no component", "The controls of the panel need the input port").

Files: `nodejs/wishem/workbench-app/src/tools/ProductTool.tsx`, `ProductTool.test.tsx`, `ComponentTypeTool.tsx`, its test (`src/tools/ComponentTypeTool.test.tsx`, new when it does not exist), `nodejs/wishem/workbench-app/src/Page.tsx`, `Page.test.tsx`
Interfaces: consumes `setLabel` (Task 1), `newId` and the counts (Task 2), the panel props (Task 4); produces `OpenType.component?`, `ComponentTypeTool.onRemoved`.

- [ ] 5.1 Write failing tests with a fake port and a recorded input port: `Make` sends `product/add-component-type` (and `store/add-component-type` for the workbench model) with the payload of "Examples", and the panel of the new type opens with the focus on its heading; `Back` from it moves the focus to `New component type`; each panel control sends one input to `product/` or `store/` with the payload of D8; a refused input keeps the form text and shows `outcomeText`; `remove-component-type` accepted closes the panel with the focus on `New component type`; with no input port each control is disabled; the counts come from the model of the target. Verify they fail.
- [ ] 5.2 Implement D3, D4, and D8. Verify the tests pass and the build, type check, lint, and test of `@thrashplay/wishem-workbench-app` pass through `heavy.mjs`.

## Task 6: The end-to-end tests, the test guide, and the documents

Read: D10, "The test guide", "Other work and open bugs", "Package Impact"; spec wishem/workbench/component-type-panel (requirement "The controls work while the product runs"); spec wishem/core/store (requirement "An input sets the label of a component type or of a field").

Files: `nodejs/wishem/workbench-app/src/start.type-edit.guide.test.ts` (new), `nodejs/wishem/workbench-app/scripts/e2e-server.ts`, `nodejs/wishem/workbench-app/src/e2e-server.modes.test.ts`, `nodejs/wishem/workbench-app/tests/e2e-urls.ts`, `nodejs/wishem/workbench-app/playwright.config.ts`, `nodejs/wishem/workbench-app/tests/type-edit.guide.spec.ts` (new), the `.gitignore` entry of the temporary folders of the mode, `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, `nodejs/wishem/workbench-app/README.md`, `nodejs/wishem/CLAUDE.md` (the line of `workbench-app`)
Interfaces: consumes each earlier task.

- [ ] 6.1 Write `start.type-edit.guide.test.ts`: start the workbench with real processes and an empty product model folder (`state.json` with no entity); through the link send `product/add-component-type`, two `add-field`, `set-label`, `remove-field`, and `remove-component-type`; after each, wait for the model folder: the file `definitions/<id>.json` exists with the label and the fields, the new label, the field gone, and no file after the removal. Break it on purpose once (for example skip the wait of the write) and report the failing run. Each wait of the model folder has its own limit of 15 s (expected under 2 s; the limit is more than 3 times the slowest run under load), below the test timeout of 120 s. The test stops the workbench in `finally`, also on a failure. Run it 5 times: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command>`, and give the result line of each run.
- [ ] 6.2 Add the e2e mode `--type-edit` (a copy of the sample product, its model and its scripts, in `.e2e-type-edit-<name>-*`) to `e2e-server.ts`, `e2e-urls.ts`, the modes test, the `.gitignore`, and the project `type-edit` of `playwright.config.ts`. Use no port of `nodejs/wishem/docs/flow/ports.md` and none from 4771 to 4773. Give the server of the mode a start timeout of at least 3 times its measured start time.
- [ ] 6.3 Write `tests/type-edit.guide.spec.ts` for steps 2 to 9 of "The test guide": make `Player`; add `x` and `title`; give two entities a `Player` component through the link (`product/add-entity`); add a `reference` and an `asset` field and use each in the inspector; remove `x` with the check that names 2; rename the type and check the entity list and the inspector; the refusal and then the removal of the type; with the product running, add the field `speed` to `Counter` and rename it to `Ticker`, and check the inspector and no page error; then remove `count` of `Ticker`, and check the waiting mark and no page error. Run it only when the brief gives this task the one UI test run; else report it as not run. When the brief gives the UI run, run the spec 5 times (3 plain, 2 under load) and give each result line.
- [ ] 6.4 Add the section of the controls to `docs/milestones/manual-game-creation-r1.md` (the steps of "The test guide" in the form of that file), and name the new controls in `workbench-app/README.md` and in the line of `workbench-app` in `nodejs/wishem/CLAUDE.md`. Run Prettier on each changed file. Verify the build, type check, lint, and test of `@thrashplay/wishem-workbench-app` pass through `heavy.mjs`.

## Workflow follow-up

- The gate runner writes the changesets of "Package Impact" and runs "The test guide".
- Archive the change after the final review.
