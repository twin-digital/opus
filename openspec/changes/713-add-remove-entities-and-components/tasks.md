# Tasks

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout; each test that starts a process or a server closes it, also on a failure, and leaves no process behind. A test of a rewind uses a history in which each restored value differs from the current value. Each new or changed test with real processes or a browser runs 5 times before the review: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`; the report gives the result line of each run. A test with real processes written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The tests run on Node.js 26; a run on Node.js 24 is reported as "not run: not installed". No test uses the ports 4771 to 4773 or a port of `nodejs/wishem/docs/flow/ports.md`. A `test:ui` or Playwright run happens only in the agent that the brief names for the one UI test run; each other agent reports such a step as "not run: no UI slot".

Task 4 needs Task 2. Task 5 needs Tasks 2, 3, and 4. Task 6 needs Tasks 1, 2, 3, and 5. Task 7 needs Tasks 4, 5, and 6. Tasks 1, 2, and 3 can run in any order.

## Task 1: remove-entity clears the references on request

Read: D3, "Interfaces", "Examples"; spec wishem/core/store "An input removes an entity" and "A removal of an entity clears the references to it on request".

Files: `nodejs/wishem/core/src/store.ts`, `nodejs/wishem/core/src/store.test.ts`, `nodejs/wishem/core/src/store.hub.test.ts`, `nodejs/wishem/core/README.md` (only where it lists the payload of `remove-entity`), `.changeset/713-01-remove-entity-clear-references.md`
Interfaces: produces `RemoveEntityPayload.clearReferences?: boolean` and `StoreInputs.removeEntity(entity, options?: { clearReferences?: boolean })`.

- [ ] 1.1 Write failing tests: each scenario of the two requirements (the reference and the list item, the asset, the `component` value that keeps its value, no reference and the same objects, `"yes"` refused at `payload`, `clearReferences`, the refusal with no key and with `false`), the rewind scenario in `store.hub.test.ts` with restored values that differ from the current values, and `storeInputs().removeEntity(id, { clearReferences: true })` and `removeEntity(id)` payloads. Verify they fail.
- [ ] 1.2 Implement D3 in `store.ts`. Verify the tests of 1.1 and each other test of `store.test.ts` and `store.hub.test.ts` pass.
- [ ] 1.3 Add changeset `713-01` (core minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-core` passes.

## Task 2: The new IDs and the effects of a removal

Read: D1, D4, "Interfaces"; spec wishem/workbench/product-panel "The check names what a removal loses" and "A removal that loses data shows the check first".

Files: `nodejs/wishem/workbench-app/src/components/new-ids.ts`, `nodejs/wishem/workbench-app/src/components/new-ids.test.ts`, `nodejs/wishem/workbench-app/src/components/removal-effects.ts`, `nodejs/wishem/workbench-app/src/components/removal-effects.test.ts`, `nodejs/wishem/workbench-app/src/tools/use-import.ts`, `.changeset/713-02-removal-effects.md`
Interfaces: produces `newEntityId`, `newComponentId`, `RemovalTarget`, `RemovalEffects`, `removalEffects(model, target, files?)`, `needsCheck(effects)`.

- [ ] 2.1 Write failing tests: the ID forms (`e_`/`c_` and a UUID in lowercase, two calls differ); `removalEffects` for the sample entity (values `Counter · count` and `Color · color`), an entity with no value and no reference (all lists empty, `needsCheck` false), a `reference` and a `reference-list` of a different entity and of an asset (`cleared`, with the owner name and the short ID), a self-reference (no item), a `component` value of a component that stays and that names a removed component (`invalid`), a `component` value inside the removed entity (no item), and the removal of one component. Verify they fail.
- [ ] 2.2 Implement D1 and D4. Change `use-import.ts` to use `newComponentId` and an asset ID of the same form. Verify the tests of 2.1 and of `use-import` pass.
- [ ] 2.3 Add changeset `713-02` (workbench-app patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 3: The zero state with an action, and the removal check

Read: D6, D8, "UI", "Interfaces"; spec wishem/design-system/component-catalog "The zero state" and "The removal check".

Files: `nodejs/wishem/ui/src/components/ZeroState.tsx`, `nodejs/wishem/ui/src/components/ZeroState.test.tsx`, `nodejs/wishem/workbench-app/src/components/RemoveCheck.tsx`, `nodejs/wishem/workbench-app/src/components/RemoveCheck.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/AppBarAndZeroState.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`, `nodejs/wishem/workbench-app/tests/style-guide.spec.ts`, `nodejs/wishem/workbench-app/tests/__screenshots__/` (the new baselines), `.changeset/713-03-zero-state-action.md`, `.changeset/713-04-remove-check.md`
Interfaces: produces `ZeroStateProps.action?: ReactNode` and `RemoveCheck` with `RemoveCheckProps`; consumes `RemovalEffects` of Task 2 only as a type (define the type in `RemoveCheck.tsx` when Task 2 is not merged yet, and import it after).

- [ ] 3.1 Write failing tests: `ZeroState` shows the action below the text and shows no extra element with no action; `RemoveCheck` shows the title `Remove <name>?`, only the lists that have items, the focus on `Cancel` at its open, Escape calls `onCancel`, the busy state (`Remove` loading, both buttons disabled), and the alert with the role `alert`. Verify they fail.
- [ ] 3.2 Implement `ZeroState.action` and `RemoveCheck` (D6, D8). Verify the tests of 3.1 pass.
- [ ] 3.3 Add the specimens of "UI": the zero state with an action, and `RemoveCheck` with each list alone, three lists, busy, refused, and a long list that scrolls, in light and dark. Run the project `style-guide` of `test:ui` (only with the UI test run of the brief), update the baselines, and verify the screenshot tests and the axe tests pass.
- [ ] 3.4 Add changesets `713-03` (ui minor) and `713-04` (workbench-app patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-ui --filter @thrashplay/wishem-workbench-app` passes.

## Task 4: Create entity

Read: D1, D2, D5, D7, D8, "UI"; spec wishem/workbench/product-panel "The entity list has the button Create entity", "Create entity sends one add-entity input", "A refused add or removal shows its reason", and "The controls follow the model of the panel"; spec wishem/design-system/component-catalog "The structure controls of the entity list and the inspector".

Files: `nodejs/wishem/workbench-app/src/components/EntityList.tsx`, `nodejs/wishem/workbench-app/src/components/EntityList.test.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.test.tsx`, `nodejs/wishem/workbench-app/src/tools/ProductTool.tsx`, `nodejs/wishem/workbench-app/src/tools/ProductTool.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`, `nodejs/wishem/workbench-app/tests/__screenshots__/`, `.changeset/713-05-create-entity.md`
Interfaces: consumes `newEntityId` of Task 2 and `ZeroState.action` of Task 3 (Task 4 can pass the button to `ZeroState` only after Task 3; before, `EntityList` puts it below the zero state); produces `EntityListProps.action`, the operation `add-entity` of `ProductChange`, `ProductPanelProps.onCreateEntity?: () => Promise<ChangeOutcome>`, and the selection of the new ID in `ProductTool`.

- [ ] 4.1 Write failing tests: the button in the header and in the zero state; disabled with no input port; busy while the input waits and a second press sends nothing; one `product/add-entity` input with an `e_` ID, no index, and no component; `store/add-entity` with `Workbench (tools)`; after the accepted outcome the new entity is selected; the refused alert `The entity is not created. <reason>` and the focus on the button. Verify they fail.
- [ ] 4.2 Implement D2 (add-entity), D7 (create), D8. Verify the tests of 4.1 and each other test of the three test files pass.
- [ ] 4.3 Add the specimens of `EntityList` with the action, with and without items, disabled, busy, and refused, in light and dark. Run the project `style-guide` of `test:ui` (only with the UI test run of the brief), update the baselines, and verify the screenshot tests and the axe tests pass.
- [ ] 4.4 Add changeset `713-05` (workbench-app minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 5: Add a component and remove a component

Read: D2, D4, D6, D7, D8, "UI"; spec wishem/workbench/product-panel "The inspector has the row Add component", "Add sends one add-component input", "The entity and each component have a button Remove", "A removal that loses nothing goes at once", "A removal that loses data shows the check first", "The check names what a removal loses", "The focus after a removal", and "A refused add or removal shows its reason"; spec wishem/design-system/component-catalog "The structure controls of the entity list and the inspector".

Files: `nodejs/wishem/workbench-app/src/components/EntityInspector.tsx`, `nodejs/wishem/workbench-app/src/components/EntityInspector.test.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.test.tsx`, `nodejs/wishem/workbench-app/src/tools/ProductTool.tsx`, `nodejs/wishem/workbench-app/src/tools/ProductTool.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`, `nodejs/wishem/workbench-app/tests/__screenshots__/`, `.changeset/713-06-add-remove-component.md`
Interfaces: consumes `newComponentId`, `removalEffects`, `needsCheck` (Task 2), `RemoveCheck` (Task 3), `ProductChange` of Task 4; produces `EntityInspectorProps.types`, `onAddComponent`, `onRemoveComponent`, `effectsOf`, `focusAdd`, and the operations `add-component` and `remove-component`.

- [ ] 5.1 Write failing tests: the row `Add component` with the types in the order of the definitions, the first selected, and `No component types` disabled; one `add-component` input with a `c_` ID, `fields: {}`, no index; the focus stays on `Add`; the focus on the select after a create (`focusAdd`); `Remove <type label> · <short ID>`; a component with no value and no reference goes with no check; a component with a value or a `component` reference opens the check; Escape and `Cancel` send nothing and return the focus; `Remove` in the check sends one `remove-component` input; the focus after the removal (next, previous, select); the check closes when the component goes by a hand edit and follows a new reference; the refused alerts; disabled with no input port. Verify they fail.
- [ ] 5.2 Implement D2 (add-component and remove-component), D6, D7, D8 for components. Verify the tests of 5.1 and each other test of the three test files pass.
- [ ] 5.3 Add the specimens of the inspector with the remove buttons and the row `Add component` (with types, no type, busy, refused, disabled, and a component check open), in light and dark. Run the project `style-guide` of `test:ui` (only with the UI test run of the brief), update the baselines, and verify the screenshot tests and the axe tests pass.
- [ ] 5.4 Add changeset `713-06` (workbench-app minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 6: Remove an entity

Read: D2, D3, D4, D6, D7, D8; spec wishem/workbench/product-panel "The entity and each component have a button Remove", "A removal that loses nothing goes at once", "A removal that loses data shows the check first", "The check names what a removal loses", "The focus after a removal", "A refused add or removal shows its reason", and "A rewind is an undo of an add or a removal".

Files: `nodejs/wishem/workbench-app/src/components/EntityInspector.tsx`, `nodejs/wishem/workbench-app/src/components/EntityInspector.test.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.test.tsx`, `nodejs/wishem/workbench-app/src/tools/ProductTool.tsx`, `nodejs/wishem/workbench-app/src/tools/ProductTool.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`, `nodejs/wishem/workbench-app/tests/__screenshots__/`, `.changeset/713-07-remove-entity.md`
Interfaces: consumes `clearReferences` of Task 1, `removalEffects` of Task 2, `RemoveCheck` of Task 3, the check state of Task 5; produces `EntityInspectorProps.onRemoveEntity` and the operation `remove-entity`.

- [ ] 6.1 Write failing tests: `Remove <name> · <short ID>` after the heading; an entity with no value and no reference goes with no check, by one `remove-entity` input with `clearReferences: true`; the sample entity opens the check with its two values; a referenced entity shows the cleared reference and the input has `clearReferences: true`; one check at a time (a press of a component `Remove` closes the entity check); after the accepted outcome the selection clears and the focus goes to the list; the check closes when a hand edit removes the entity; the refused alert in the check with the focus on its `Remove`. Verify they fail.
- [ ] 6.2 Implement D2 (remove-entity), D6, D7, D8 for the entity. Verify the tests of 6.1 and each other test of the three test files pass.
- [ ] 6.3 Add the specimen of the inspector with the entity check open (values and cleared references), in light and dark. Run the project `style-guide` of `test:ui` (only with the UI test run of the brief), update the baselines, and verify the screenshot tests and the axe tests pass.
- [ ] 6.4 Add changeset `713-07` (workbench-app minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 7: The test guide as a program, and the docs

Read: "The test guide", D2, D3, D7, "Package Impact", "Other work and open bugs"; spec wishem/workbench/product-panel (all).

Files: `nodejs/wishem/workbench-app/tests/structure.guide.spec.ts`, `nodejs/wishem/workbench-app/tests/fixtures/structure/` (`definitions/<Pointer type>.json` and `state.json`: the sample entity and the entity `Pointer` whose `target` names it), `nodejs/wishem/workbench-app/playwright.config.ts` (the project `structure` on the server `run`), `nodejs/wishem/workbench-app/README.md` (section "The product panel"), `nodejs/wishem/docs/designer-guide.md` (a section "Make and remove entities and components" after "What you see"), `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (a section with the steps of "The test guide"), `.changeset/713-08-dependents.md`
Interfaces: consumes the controls of Tasks 4, 5, and 6.

- [ ] 7.1 Write `structure.guide.spec.ts` with the steps 3 to 12 of "The test guide": the keyboard-only steps, the count while the product runs with no restart, the check and Escape, the removal with no check, the fixture with the reference, the cleared reference in `state.json`, the rewind through a link client (as `order-enabled.guide.spec.ts`) with restored values that differ, and `Workbench (tools)`. Restore the `state.json` of the run product at the end, also on a failure. Break the `clearReferences` of the page on purpose once, give the failing run, and restore it. Run it 5 times (only with the UI test run of the brief) and give each result line.
- [ ] 7.2 Do steps 1 to 12 of "The test guide" by hand, and write the real result of each step in the report.
- [ ] 7.3 Change the section "The product panel" of `workbench-app/README.md` (the four new operations, the controls, the check, the focus), add the section of the designer guide, and add the steps to the test guide of the milestone. Check with `node nodejs/wishem/docs/architecture/render.mjs --check` that the architecture document needs no change. Add changeset `713-08` (patch for each dependent that `pnpm exec changeset status` names for `core` and `ui`). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-core` passes, in parts of at most 150 seconds.
