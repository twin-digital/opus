# Tasks

Each implementer follows "Tests and fixtures" of the design. Write each unit test first and show the failing run. Each wait of a test with real processes or a browser has its own limit of at least 3 times the expected time, and the sum of the limits is less than the test timeout. A test leaves no process on a pass or on a failure. Run each new or changed test with real processes or a browser 5 times (3 plain, 2 with `under-load.mjs`) and report each result line. A test of real processes that is written after its code is broken on purpose once, and the report shows the failing run. Run each heavy command as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Node.js is the default `node` (Node.js 26). Report each finding outside the task and do not correct it.

## Task 1: The impact of a removal and the remove check

Read: design.md "Context", D1, D5, D6, D10, D11, "Interfaces", "UI", "Package Impact", "Tests and fixtures"; spec `wishem/workbench/product-panel` ("The impact of a removal", "The check before a removal", "The check lists the fields that a removal breaks", "The check lists the fields that block a removal", "The focus of the check"); spec `wishem/design-system/component-catalog` ("The remove check", "The states of the remove check", "The style guide shows the structure controls")

Files: `workbench-app`: `src/components/new-id.ts` and `src/components/new-id.test.ts` (new), `src/components/removal.ts` and `src/components/removal.test.ts` (new), `src/components/RemoveCheck.tsx` and `src/components/RemoveCheck.test.tsx` (new), `src/style-guide/sections/components/StructureSpecimens.tsx` (new, the specimens of the check), `src/style-guide/sections/Components.tsx` (the group `structure`), `tests/style-guide.spec.ts` (the group in `groups`), `tests/__screenshots__/components-structure-{light,dark}.png` (new)
Interfaces: produces `newId`, `entityRemoval`, `componentRemoval`, `hasImpact`, `RemovalImpact`, `RemovalHolder`, and `RemoveCheck` of "Interfaces" (Task 3 uses them).

- [ ] 1.1 Write `new-id.test.ts` and `removal.test.ts` with each case of "Tests and fixtures", show the failing run, then write `new-id.ts` and `removal.ts`. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/new-id.test.ts src/components/removal.test.ts`.
- [ ] 1.2 Write `RemoveCheck.test.tsx` (each text of D6, the focus on `Cancel` at the open, `Cancel` and Escape, no `Remove` with `blocking`, the holder button and its accessible name, the loading state, the alert), show the failing run, then write `RemoveCheck.tsx`.
- [ ] 1.3 Add the group `structure` with the five specimens of the check of D11 and a narrow specimen at 390 pixels. Take the new baselines of the group `structure` only, look at each screenshot in each theme, and verify that no other screenshot changes. Run `heavy.mjs pnpm exec turbo run test:ui --filter @thrashplay/wishem-workbench-app -- --project=style-guide`.
- [ ] 1.4 Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 2: Create an entity and add a component

Read: design.md "Context", D1, D2, D3, D8, D9, "Interfaces", "UI", "Tests and fixtures", "Open work in the same files"; spec `wishem/workbench/product-panel` ("The list creates an entity", "The new entity is selected", "The inspector adds a component", "The options of the select Component type", "A structure control shows the state of its input", "The structure controls with no input port", "The structure controls with each model", "The structure controls while the product runs"); spec `wishem/design-system/component-catalog` ("The structure controls of the entity list", "The structure controls of the inspector", "The structure controls in a narrow viewport", "The style guide shows the structure controls")

Files: `workbench-app`: `src/components/EntityList.tsx`, `src/components/EntityList.test.tsx`, `src/components/EntityInspector.tsx`, `src/components/EntityInspector.test.tsx`, `src/components/ProductPanel.tsx`, `src/components/ProductPanel.test.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.test.tsx`, `src/style-guide/sections/components/StructureSpecimens.tsx` (the list and `Add component` specimens), `src/style-guide/sections/components/ProductPanelSpecimens.tsx` (only when a prop is required), `tests/style-guide.spec.ts`, `tests/__screenshots__/components-{structure,product}-{light,dark}.png`
Interfaces: consumes `newId`. Produces the props `onCreate` of `EntityList`, `types` and `onAddComponent` of `EntityInspector`, `makeId` and `onCreated` of `ProductPanel`, and the operations `add-entity` and `add-component` of `ProductChange` (Task 3 adds the removals beside them).

- [ ] 2.1 Write the tests of `EntityList` and `EntityInspector` (the button in the header and in the zero state, the select and its options in the order of the definitions, two types with one label, no type, no input port, the loading state, the alert, the focus on `Add component` after the outcome), show the failing run, then change the two components.
- [ ] 2.2 Write the tests of `ProductPanel` and `ProductTool` (each payload with fixed IDs from `makeId`, `product/` and `store/` with each model, the selection after the outcome and the part change in each order, the focus on the select `Component type` after the creation, no change of the selection after a refusal), show the failing run, then change the panel and the tool.
- [ ] 2.3 Add the specimens of D11 for the list and the row `Add component`, and the narrow specimen. Take the baselines of the groups `structure` and `product`, look at each new screenshot in each theme, and verify that no other screenshot changes. Run the project `style-guide` with `heavy.mjs`.
- [ ] 2.4 Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 3: Remove an entity and a component

Read: design.md "Context", D4, D5, D6, D7, D8, D9, D10, "Interfaces", "UI", "Tests and fixtures", "Open work in the same files"; spec `wishem/workbench/product-panel` ("The inspector removes an entity and a component", "The impact of a removal", "The check before a removal", "The check lists the fields that a removal breaks", "The check lists the fields that block a removal", "The focus of the check", "The focus after a removal", "A structure control shows the state of its input", "The structure controls with no input port"); spec `wishem/design-system/component-catalog` ("The structure controls of the inspector", "The structure controls in a narrow viewport", "The style guide shows the structure controls")

Files: `workbench-app`: `src/components/EntityInspector.tsx`, `src/components/EntityInspector.test.tsx`, `src/components/ProductPanel.tsx`, `src/components/ProductPanel.test.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.test.tsx`, `src/style-guide/sections/components/StructureSpecimens.tsx` (the inspector with the remove buttons), `tests/__screenshots__/components-{structure,product}-{light,dark}.png`
Interfaces: consumes `entityRemoval`, `componentRemoval`, `hasImpact`, and `RemoveCheck` of Task 1, and the props of Task 2. Produces the props `onRemoveEntity`, `onRemoveComponent`, and the check slots of `EntityInspector`, `holders` of `ProductPanel`, and the operations `remove-entity` and `remove-component` of `ProductChange`.

- [ ] 3.1 Write the tests of `EntityInspector` (the two buttons and their accessible names, the place of each check, no input port), show the failing run, then change the inspector.
- [ ] 3.2 Write the tests of `ProductPanel` and `ProductTool` (a removal with no impact sends at once; a value, a `broken` value of the other model, and a `blocking` field each open the check; `Remove` of the check sends one input; a holder button selects the owner; one check at a time; each focus rule of D7; the alert of a refusal in the check and below a button; `holders` with each model), show the failing run, then change the panel and the tool.
- [ ] 3.3 Add the specimen of the inspector with the remove buttons. Take the baselines of the groups `structure` and `product` again, look at each new screenshot in each theme, and run the project `style-guide` with `heavy.mjs`.
- [ ] 3.4 Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The test guide in the browser and the documents

Read: design.md "Context", D2, D3, D6, D7, D8, D12, "Package Impact", "Tests and fixtures", "The test guide", "Open work in the same files", "Risks / Trade-offs"; spec `wishem/workbench/product-panel` ("The structure controls while the product runs", "A rewind of the workbench is an undo of a structure change", "The focus after a removal", "The focus of the check", "The check lists the fields that block a removal")

Files: `workbench-app`: `tests/structure.guide.spec.ts` (new), `playwright.config.ts` (the project `structure` with the `baseURL` of the server `run`), `README.md` (the product panel: the four new operations, the controls, the check, `holders`, `makeId`; the project `structure`); `nodejs/wishem/docs/designer-guide.md` (create and remove an entity, add and remove a component, the check)
Interfaces: consumes the DOM and the accessible names of Tasks 2 and 3.

- [ ] 4.1 Write `structure.guide.spec.ts` for steps 1 to 8 of the test guide, in the way of `order-enabled.guide.spec.ts` (`within`, `poll`, the link client, `WAIT`, the `finally` of D12). `test.setTimeout` is the sum of the limits plus 20 %, written in a comment. Add the project `structure`.
- [ ] 4.2 Run the project `structure` 5 times (3 plain, 2 with `under-load.mjs`): `WISHEM_E2E_SERVERS=run heavy.mjs pnpm --dir nodejs/wishem/workbench-app run test:ui --project=structure`. Report each result line. Make `Create entity` send no input for a moment, show the failing run, and restore it. Check that no server stays after each run.
- [ ] 4.3 Run the projects that read the product panel once (`product`, `list`, `run`, `order`, `refs`, `import`, `asset-list`), and report each failure that comes from the new buttons. Correct a test that reads the exact text of the list header or of the inspector.
- [ ] 4.4 Update the README of `workbench-app` and the designer guide. Run `node nodejs/wishem/docs/architecture/render.mjs --check`, and lint and typecheck of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Workflow follow-up

- The gate runner writes the changesets of "Package Impact" (one for `workbench-app`, one for the dependents), does each step of "The test guide", and runs `check-change.mjs run --ui`.
- The final review runs `render.mjs --check` and the steps of the guide that the result file marks as `changed`.
- Archive the change, then finish the branch with `superpowers:finishing-a-development-branch`.
