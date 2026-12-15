# Tasks

## Task 1: The copy rule of an entity in core

Read: design.md "Context", D1, "Interfaces", "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/core/model` requirement "The core gives the copy of an entity"; spec `wishem/core/model` requirement "The copy of a component reference to the same entity names the copy"

Files: `core`: `src/duplicate.ts` (new), `src/duplicate.test.ts` (new), `src/index.ts`, `README.md` (the list in "API": `duplicateEntity` and `DuplicateIdPrefix`); `.changeset/1654-01-core-duplicate.md`, `.changeset/1654-02-core-dependents.md`
Interfaces: produces `duplicateEntity(entity, definitions, makeId): NewEntity` and `DuplicateIdPrefix` from `@thrashplay/wishem-core`

- [x] 1.1 Write `src/duplicate.test.ts` first (each scenario of the two requirements, plus: the original is not changed, the order of the components, a component of a type that the definitions do not hold keeps its values, a `string` field with the text of a component ID keeps it), and show its failing run
- [x] 1.2 Write `duplicateEntity` (D1) and export it with `DuplicateIdPrefix` from `src/index.ts`; verify with test guide step 1 and `heavy.mjs pnpm turbo run typecheck lint --filter @thrashplay/wishem-core`
- [x] 1.3 Add the two changesets: core minor, and each other dependent of core patch (the list of `pnpm turbo ls --filter ...@thrashplay/wishem-core`, without core)

## Task 2: The agent tool duplicateEntity

Read: design.md D2, "Interfaces", "Examples", "Failure Modes", "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/agent/tool-server` requirement "duplicateEntity adds a copy of an entity"; spec `wishem/agent/tool-server` requirement "duplicateEntity refuses an ID that is not an entity"; spec `wishem/agent/tool-server` requirement "The tool server is an MCP endpoint on the loopback address"; spec `wishem/agent/guide` requirement "The system prompt gives the tool duplicateEntity"

Files: `agent`: `src/tools/schemas.ts`, `src/tools/entities.ts`, `src/tools/entities.test.ts`, `src/mcp.ts`, `src/tool-server.test.ts`, `src/system-prompt.test.ts`, `src/runner/undo.test.ts`, `prompt/system.md`, `README.md`; `.changeset/1654-03-agent-duplicate-tool.md`, `.changeset/1654-04-agent-dependents.md`
Interfaces: consumes `duplicateEntity` of Task 1; produces the MCP tool `duplicateEntity`

- [x] 2.1 Write the tests first, each with `duplicateEntity` in its name: the copy with a link inside the entity (one `add-entity` input, the index, the result IDs) and the refusal of an asset ID in `entities.test.ts`; the tool list in `tool-server.test.ts` (rename the test to the new count of tools); the prompt line and the rule in `system-prompt.test.ts`; one undo of a wish with `duplicateEntity` in `runner/undo.test.ts`. Show the failing run
- [x] 2.2 Add `duplicateEntitySchema`, the tool, and its registration after `removeEntity` (D2); verify with test guide step 2
- [x] 2.3 Add the prompt line and the rule to `prompt/system.md`, and the row of the tool to the table of the change tools of `README.md`; verify with `system-prompt.test.ts` and `heavy.mjs pnpm turbo run typecheck lint --filter @thrashplay/wishem-agent`
- [x] 2.4 Add the two changesets of "Package Impact" (agent minor; workbench-app, workbench-archive, and docs-check patch)

## Task 3: The actions of the entity list in the product panel

Read: design.md "Context", D3, D4, D6, "Interfaces", "Failure Modes", "Package Impact", "Merge order", "Rules of the tests"; spec `wishem/workbench/product-panel` requirement "Duplicate sends one add-entity input with the copy"; spec `wishem/workbench/product-panel` requirement "The copy is selected"; spec `wishem/workbench/product-panel` requirement "The items of the menu of a row"; spec `wishem/workbench/product-panel` requirement "The focus after a removal from the entity list"; spec `wishem/workbench/product-panel` requirement "The focus of the check"

Files: `workbench-app`: `src/components/ProductPanel.tsx`, `src/components/ProductPanel.test.tsx`, `src/components/EntityList.tsx` (the types `EntityListActions`, the props `actions` and `duplicateError`, the alert, and `data-entity-row` on each row; no menu and no key yet), `src/tools/ProductTool.tsx`, `src/tools/ProductTool.test.tsx`, `README.md` (the Create entity flow and the focus after a removal: Duplicate, `onDuplicated`, and the focus rules of D6); `.changeset/1654-05-duplicate-by-hand.md`
Interfaces: consumes `duplicateEntity` of Task 1; produces `EntityListActions` (`duplicate`, `remove`, `addComponent`) that `ProductPanel` passes to `EntityList`, the prop `onDuplicated` of `ProductPanel`, and `data-entity-row`

- [x] 3.1 Check that `main` holds PR #2001 ("Merge order"); else stop and report to the lead agent
- [x] 3.2 Write the tests first. The tests of `ProductPanel.test.tsx` take the `actions` that `ProductPanel` passes from a `vi.mock` of `./EntityList.js` that keeps the last props, and call them: `duplicate` (the `add-entity` input with the copy and the index, the alert `The entity is not duplicated.` after a refusal, no second input while one waits), `remove` (at once with no impact; the check with an impact; Escape and `Cancel` focus the row; after a saved removal the next entity is selected and its row has the focus, else `Create entity`), and `addComponent` (the focus on the select `Component type`). `ProductTool.test.tsx`: the copy is selected and its row has the focus, in either order of the outcome and the part. Show the failing run
- [x] 3.3 Write D3, the actions of D4, and D6; verify with `vitest run` of the three test files and `heavy.mjs pnpm turbo run typecheck lint --filter @thrashplay/wishem-workbench-app`
- [x] 3.4 Add the changeset (workbench-app minor)

## Task 4: The menu and the keys of the entity list

Read: design.md "Context", D4, D5, D7, D8, "UI", "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/workbench/product-panel` requirement "Each row of the entity list has a menu"; spec `wishem/workbench/product-panel` requirement "The arrow keys move the selection of the entity list"; spec `wishem/workbench/product-panel` requirement "Delete and Ctrl+D act on the row with the focus"; spec `wishem/workbench/product-panel` requirement "A key of the entity list acts only on a row of the list"; spec `wishem/workbench/product-panel` requirement "The style guide shows the menu of a row of the entity list"

Files: `workbench-app`: `src/components/EntityList.tsx`, `src/components/EntityList.test.tsx`, `README.md` (the props of `EntityList` and its keys), `nodejs/wishem/docs/designer-guide.md` (the menu, the keys, and Duplicate), `src/components/ProductPanel.test.tsx` (the test of Delete in a text box of the inspector only), `src/style-guide/sections/components/StructureSpecimens.tsx`, `tests/style-guide.spec.ts` (the hover test of the item); `.changeset/1654-06-entity-list-menu-keys.md`
Interfaces: consumes `Menu` of `@thrashplay/wishem-ui` and `EntityListActions` of Task 3; produces the prop `menuOpen` of `EntityList`

- [x] 4.1 Write the tests first, in `EntityList.test.tsx` with `vi.fn()` actions: the right click, Shift+F10, and the menu key (`ContextMenu`) select the row and open the menu with its three items and the name `Actions of <name> <short ID>`; Escape returns the focus to the row; each item calls its action with the ID; no `actions` keeps the menu closed and Delete and Ctrl+D do nothing; ArrowDown, ArrowUp, Home, and End select and focus the right row with no wrap; Delete calls `remove`; Ctrl+D calls `duplicate` and is `defaultPrevented`. In `ProductPanel.test.tsx`: Delete in a string field of the inspector removes a character and sends no input. Show the failing run
- [x] 4.2 Write D4 (the menu) and D5 (the keys); verify with `vitest run` of the two test files and `heavy.mjs pnpm turbo run typecheck lint --filter @thrashplay/wishem-workbench-app`
- [x] 4.3 Add the four specimens of D8 in `StructureSpecimens.tsx` (menu open, narrow, item highlighted, no input port), and the hover test of `Duplicate` in `tests/style-guide.spec.ts` (write it first, and show its failing run); verify with test guide step 5 (axe, light and dark). Take the screenshot baselines from the CI run of the pull request
- [x] 4.4 Add the changeset (workbench-app minor)

## Task 5: The test guide of the milestone and the guide test

Read: design.md "Rules of the tests", "The test guide", "Merge order"; spec `wishem/workbench/product-panel` requirement "Duplicate sends one add-entity input with the copy"; spec `wishem/workbench/product-panel` requirement "The arrow keys move the selection of the entity list"; spec `wishem/workbench/product-panel` requirement "A key of the entity list acts only on a row of the list"

Files: `workbench-app`: `tests/duplicate.guide.spec.ts` (new), `playwright.config.ts` (the new project `duplicate` on the server `run`), `README.md` (the line `duplicate` in the list of the UI tests); `nodejs/wishem/docs/flow-scripts/ui-select.mjs` (the entry `duplicate` in `UI_MAP`; run `ui-select.test.mjs`); `docs/milestones/manual-game-creation-r1.md`; `.changeset/1654-07-duplicate-guide-test.md` (workbench-app patch)
Interfaces: consumes the page of Tasks 3 and 4

- [x] 5.1 Write the section "Duplicate an entity, the menu, and the keys" of `docs/milestones/manual-game-creation-r1.md`, with its steps 1 to 8 (design "The test guide" step 4) as exact actions and results, and a part "The same steps as a program" that names the spec file
- [x] 5.2 Write `tests/duplicate.guide.spec.ts` with the test "steps 1 to 8: duplicate, the menu, the keys, a run, and a rewind"; each focus check waits first for the state of the page, the limits are 3 times the expected times, and a `finally` rewinds the hub, stops `play`, and writes the original `state.json` ("Rules of the tests"); break the code once (for example, no map of the component reference in D1) and show that the test fails, then restore it (break: with no map of the component reference in `duplicate.ts`, the spec failed; restored)
- [x] 5.3 Run the spec 5 times (3 plain, 2 with `under-load.mjs`) through `heavy.mjs`, and give the result line of each run in the report
- [x] 5.4 Add the changeset

## Workflow follow-up

- Run the break-test of `core` (the new function) per `docs/break-test-rules.md` before the final review.
- The gate runner runs the test guide and `check-change.mjs run --ui`.
- Archive the change after the final review, and sync the specs.
