# Tasks

Order: task 1 and task 2 start at once. Task 3 starts after task 2, and task 4 starts after tasks 1 and 2. Tasks 5 to 7 (`workbench-app`) start only after #1654 and the pull request #2001 (#1917) merge into `main`. Before task 5, merge `main` into the branch of the change.

## Task 1: The text of each entity and the problem label in core

Read: design.md D3, D4, "Interfaces", "Rules of the tests"; spec `wishem/core/store` requirement "The text of each entity"; spec `wishem/workbench/problem-list` requirement "The label of the thing of an entity with a name"

Files: `core`: `src/names.ts`, `src/names.test.ts`, `src/problem-thing.ts`, `src/problem-thing.test.ts`, `src/index.ts`, `src/index.test.ts` (when it lists the exports), `README.md` (the name rule); `workbench-app`: `src/components/entity-name.ts` (import and re-export `typeLabels` of `core`), `src/components/entity-name.test.ts` (move the tests of `typeLabels` to `core`); `.changeset/1665-01-core-entity-texts.md`, `.changeset/1665-02-core-problem-label.md`, `.changeset/1665-03-core-dependents.md`
Interfaces: produces `typeLabels` and `entityNames` of `@thrashplay/wishem-core` (Task 5 consumes them).

- [x] 1.1 Write the tests of `entityNames` in `src/names.test.ts` first: each scenario of "The text of each entity", a disabled component that counts, and a component whose type has no definition. Move the tests of `typeLabels` from `workbench-app`. Show the failing run, then write D3 and export both functions from `src/index.ts`.
- [x] 1.2 Make `workbench-app/src/components/entity-name.ts` import `typeLabels` from `core` and re-export it. Verify that typecheck and test of `@thrashplay/wishem-workbench-app` pass with no other change.
- [x] 1.3 Write the tests of `src/problem-thing.test.ts` first: each scenario of the problem-list requirement, a raw `components` that is not a list, a raw `definitions` that is not a list, and a long name that `cut` shortens. Show the failing run, then write D4. Verify that the present tests of `core` that expect `Entity <short ID>` still pass with no change.
- [x] 1.4 Update the README of `core` (the text of each entity, the problem label). Add three changesets: minor of `@thrashplay/wishem-core` for the text of each entity, minor of `@thrashplay/wishem-core` for the problem label, and one changeset file `1665-03` with a patch for each dependent of `core` (list them with `check-change.mjs`). Run build, typecheck, lint, and test of `@thrashplay/wishem-core` and `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 2: The input set-entity-name

Read: design.md D1, D2, "Interfaces", "Failure modes", "Rules of the tests"; spec `wishem/core/store` requirement "An input sets the name of an entity", requirement "An entity name input adds a Name component", requirement "An empty name clears the name of an entity", requirement "The store refuses an entity name input that it cannot apply", requirement "The entity name input is in the record"

Files: `core`: `src/store.ts` (`setOwnerName`, `setAssetName`, `setEntityName`, `SetEntityNamePayload`, `OPERATIONS`, `handlers`, `StoreInputs`, `storeInputs`), `src/store.test.ts`, `src/store.hub.test.ts`, `src/index.ts` (`SetEntityNamePayload`), `README.md` (the row `store/set-entity-name`); `update`: `src/update.test.ts` (the list of the store inputs); `.changeset/1665-04-core-set-entity-name.md`
Interfaces: produces the input type `<store>/set-entity-name` and `storeInputs(id).setEntityName` (Tasks 3, 4, and 6 consume them).

- [x] 2.1 Write the tests of `store.test.ts` first, one for each scenario of the five requirements. Check that each asset, each other entity, and the definitions stay the same object where the scenario says so. Show the failing run.
- [x] 2.2 Make `setAssetName` the common function of D2, and add `set-entity-name`. Verify that each present test of `set-asset-name` passes with no change, and that the new tests pass.
- [x] 2.3 Write the tests of `store.hub.test.ts` first: the rewind and the replay of "The entity name input is in the record", and a rewind of a rename: the history `Gold coin`, then `Silver coin`, a rewind to the seq of `Gold coin`, and a check that the name is `Gold coin` (the restored value differs from the current one). Name each test so that `-t "entity name"` selects it. Show the failing run.
- [x] 2.4 Add `product/set-entity-name` to the list of `update/src/update.test.ts`. Update the README table of `core`. Add the changeset (minor of `@thrashplay/wishem-core`). The dependents changeset of Task 1 covers the dependents. Run build, typecheck, lint, and test of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`, each in a slot.

## Task 3: The agent reads and gives the name of an entity

Read: design.md D5, "Interfaces", "Examples"; spec `wishem/agent/tool-server` requirement "The tool query gives the name of each entity", requirement "The tool setEntityName names an entity", requirement "The guide names setEntityName", requirement "The tool server is an MCP endpoint on the loopback address", requirement "The change tools"; spec `wishem/agent/guide` requirement "The system prompt is one Markdown file"

Files: `agent`: `prompt/system.md` (one line `- \`setEntityName\`: gives a name to an entity, or clears it with an empty name.`, after the line of `setEnabled`), `src/system-prompt.test.ts`(the loop over`TOOL_NAMES`must pass),`src/tools/query.ts`, `src/tools/query.test.ts`, `src/tools/schemas.ts`, `src/tools/entities.ts`, `src/tools/entities.test.ts`, `src/mcp.ts`(the tool`setEntityName`), `src/tool-server.test.ts`(the tool list),`src/guide-topics.test.ts`, `guide/model-contract.md`, `guide/script-api.md`, `README.md`(the table of the change tools and the line on`query`); `.changeset/1665-05-agent-query-entity-name.md`, `.changeset/1665-06-agent-set-entity-name.md`Interfaces: consumes`nameOf`of`core`and`storeInputs(id).setEntityName` (Task 2).

- [x] 3.1 Write the tests of `query.test.ts` first: each scenario of "The tool query gives the name of each entity", and the key order `id`, `name`, `enabled`, `components`. Show the failing run, then write the `query` part of D5.
- [x] 3.2 Write the tests of `entities.test.ts` first: each scenario of "The tool setEntityName names an entity", with a check that the input holds three new IDs of the forms `ct_`, `fld_`, and `c_`. Show the failing run, then write the schema, the tool, and its registration in `src/mcp.ts`, after `setEnabled` and before `putImage`. Update the tool list of `src/tool-server.test.ts` in the same order, add the line to `prompt/system.md`, and check that `src/system-prompt.test.ts` passes.
- [x] 3.3 Write the test of `guide-topics.test.ts` first (each topic holds `setEntityName`; add `setEntityName` to the list of the change tools with their events). Show the failing run, then update the two guide topics.
- [x] 3.4 Update the README of `agent`. Add two changesets: minor of `@thrashplay/wishem-agent` for `name` in `query`, and minor for the tool `setEntityName`. Run build, typecheck, lint, and test of `@thrashplay/wishem-agent`, each in a slot.

## Task 4: The guide test of the entity name, and the test guide

Read: design.md "The test guide", "Rules of the tests"; spec `wishem/core/store` requirement "An entity name input adds a Name component", requirement "The text of each entity"; spec `wishem/agent/tool-server` requirement "The tool query gives the name of each entity"

Files: `command`: `src/cli.entity-name.guide.test.ts`; `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (the section "Give an entity a name", steps 1, 2, 7, and 8); `.changeset/1665-07-command-guide-test.md` (an empty changeset: a test file changes no behavior of the package)
Interfaces: consumes the input `product/set-entity-name` (Task 2), and the helpers of `src/test/bytes-guide.ts`.

- [x] 4.1 Write `src/cli.entity-name.guide.test.ts` on the model of `src/cli.asset-name.guide.test.ts`: the command as a child process with `--product`, a model with two `Counter` entities and no type `Name`, a `set-entity-name` that adds the type and the component, a stop and a start, a check that `state.json` and the definition file hold the name, and an empty name that clears it. After the start, check that `entityNames(model)` of `core` gives `Counter, Color`, `Counter`, `Counter 2` (steps 1 and 2 of the test guide). Step 8 is covered by `agent/src/tools/query.test.ts` (3.1), not by this test. Each time limit is at least 3 times the time that you measured, and each wait has its own limit below the test timeout. Tasks 1 and 2 are done before this task, so break the code on purpose (the handler ignores `name`), show the failing run, and restore the code.
- [x] 4.2 Run the test 5 times: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`. Give the result line of each run in the report.
- [x] 4.3 Add the section "Give an entity a name" to the test guide with steps 1, 2, 7, and 8 of design.md "The test guide", and the line that names the automated test. Run Prettier on it. Run build, typecheck, lint, and test of `@thrashplay/wishem-command`, each in a slot.

## Task 5: The text of each entity in the page

This task starts only after #1654 and the pull request #2001 merge.

Read: design.md D3, D7; spec `wishem/workbench/product-panel` requirement "The name of an entity and the text of an asset"

Files: `workbench-app`: `src/components/entity-name.ts` (remove `entityName`), `src/components/entity-name.test.ts`, `src/components/ProductPanel.tsx`, `src/components/ProductPanel.test.tsx`, `src/components/component-field.ts`, `src/components/removal.ts`, and their tests, `README.md` (the line on the names); `.changeset/1665-08-workbench-app-entity-texts.md`
Interfaces: consumes `entityNames` of `core` (Task 1).

- [x] 5.1 Write the tests first: in `ProductPanel.test.tsx` the scenario "Two coins with no name" (the list, the inspector heading, the options of a `reference` field, the items of a `reference-list` field); in the tests of `component-field.ts` the owner text `Coin 2 · <short ID>`; in the tests of `removal.ts` the holder text with the number. Show the failing run.
- [x] 5.2 Write D7: one `entityNames` map for each render of `ProductPanel`, and the map in `component-field.ts` and `removal.ts`. Remove `entityName`. Verify that `grep -rn "entityName(" nodejs/wishem/workbench-app/src` finds no caller.
- [x] 5.3 Update the README. Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 6: The rename of an entity row

This task starts only after Task 5. Read `EntityList.tsx` on `main` first, and report each difference from design.md D6 before code.

Read: design.md D6, "Interfaces", "Data model", "Failure modes", "UI", "Rules of the tests"; spec `wishem/workbench/product-panel` requirement "F2 and a double click start the rename of an entity", requirement "Enter saves the name of an entity", requirement "Escape keeps the name of an entity", requirement "An empty name gives the default name of an entity", requirement "A refused rename shows its reason", requirement "A key in the rename box stays in the box"

Files: `workbench-app`: `src/components/EntityList.tsx`, `src/components/EntityList.test.tsx`, `src/components/ProductPanel.tsx` (`onRename` with `makeId`), `src/components/ProductPanel.test.tsx`, `tests/structure.guide.spec.ts` (the rename steps), `README.md`; `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (steps 3 to 6); `.changeset/1665-09-workbench-app-rename.md`
Interfaces: consumes `storeInputs` input type `set-entity-name` (Task 2) and `nameOf` of `core`; produces `EntityListProps.onRename`, `EntityListProps.initialRename`, and `EntityListItem.storedName` (Task 7 consumes them).

- [x] 6.1 Write the tests of `EntityList.test.tsx` first: each scenario of the six requirements, the blur commit, the same text that sends nothing, the `saving` phase that ignores a second Enter, and a list with no `onRename` where F2 and a double click do nothing. Include the keys of #1654 (Delete, arrows, Ctrl+D) in the box. Show the failing run, then write D6 in `EntityList.tsx`.
- [x] 6.2 Write the tests of `ProductPanel.test.tsx` first: Enter sends one change `{ operation: 'set-entity-name', payload: { entity, name, ids } }` with IDs from `makeId`; and the scenario "One undo" of the product-panel spec (a rename, then a rewind to the seq before it, with the model of a test hub of `core`). Show the failing run, then wire `onRename`.
- [x] 6.3 Add the steps of acceptance criteria 1, 2, and 5 to `tests/structure.guide.spec.ts` (steps 3, 4, and 6 of the test guide): F2, `Gold coin`, Enter, and `state.json` read for the `Name` component; a double click and Escape; an empty name. Step 5 (the options of a `reference` select) is covered by `ProductPanel.test.tsx` (5.1). Check each focus (the row after Enter or Escape) with its own `expect(...).toBeFocused({ timeout })`, never with a Tab after a state that is not awaited (the open Bug #2174 touches this file; this change does not fix it). Run it only when the brief gives a UI test run; else report it as not run.
- [x] 6.4 Add steps 3 to 6 to the section "Give an entity a name" of the test guide. Update the README. Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 7: The style guide of the rename state

Read: design.md D6, "UI"; spec `wishem/design-system/component-catalog` requirement "The entity row in the rename state", requirement "The style guide shows the rename state of an entity row"

Files: `workbench-app`: `src/style-guide/sections/components/StructureSpecimens.tsx`, `tests/style-guide.spec.ts`, `tests/__screenshots__/` (the new baselines); `.changeset/1665-10-workbench-app-style-guide.md`
Interfaces: consumes `EntityListProps.initialRename` (Task 6).

- [x] 7.1 Add the five specimens of the requirement with `initialRename` to the group `structure`, the narrow one in a `w-[390px]` box. Add to `tests/style-guide.spec.ts` a check that each specimen has a text box whose accessible name starts with `Name of`.
- [x] 7.2 When the brief gives a UI test run: run the style guide test of the group `structure`, update the baselines in each theme, look at each new image, and verify that axe finds no violation. Else report the run as not run. Not run: the brief gives no UI test run.
- [x] 7.3 Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app`, each in a slot.
