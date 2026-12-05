# Tasks

Rules for each task: write the test first and show its failing run in the report. Run lint, typecheck, test, and build only through `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with a turbo filter of the changed package. A test with real processes keeps the margin rule of design "The test guide" (each wait has its own limit of at least 3 times the expected time, the sum is under the test timeout, and no process stays after a pass or a failure). It runs with Node.js 24 and with Node.js 26: `PATH=/home/sean/.nvm/versions/node/v26.13.1/bin:$PATH node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. The report gives the Node.js version of each run. The change has one changeset, `.changeset/917-keep-live-values.md`. Each task adds its package to it with the bump of design "Package Impact".

## Task 1: The store input replace-definitions

Read: design "Decisions" D1, "Interfaces", "Examples"; spec `wishem/core/store` requirements "An input replaces the definitions", "A replacement of the definitions removes the values of a changed field", "The store refuses a replacement of the definitions that it cannot apply", "The input replace-definitions is in the record".
Files: `nodejs/wishem/core/src/store.ts`, `nodejs/wishem/core/src/store.test.ts`, `nodejs/wishem/core/src/store.hub.test.ts`, `nodejs/wishem/core/src/index.ts`, `nodejs/wishem/core/src/index.test.ts` (when it lists the exports), `nodejs/wishem/core/README.md`, `.changeset/917-keep-live-values.md`
Interfaces: produces `ReplaceDefinitionsPayload`, `StoreInputs.replaceDefinitions`, and the input type `<storeId>/replace-definitions`.

- [ ] 1.1 Write the tests of each scenario of the four requirements (`store.test.ts` for the handler, `store.hub.test.ts` for the rewind and the replay). Copy the exact message and path of the refusal of a missing type from the run. Show the failing run.
- [ ] 1.2 Add the handler, `'replace-definitions'` in `OPERATIONS` after `'remove-component'`, `replaceDefinitions` in `StoreInputs` and `storeInputs`, and the export of `ReplaceDefinitionsPayload`. Verify that the tests of 1.1 pass and that each other test of `core` passes.
- [ ] 1.3 Add the row of `store/replace-definitions` to the table of `core/README.md` ("The store applies nineteen inputs") with its effect and its refusals. Create `.changeset/917-keep-live-values.md` with `@thrashplay/wishem-core` minor and a summary in ASD-STE100. Verify `lint`, `typecheck`, `test`, and `build` of `@thrashplay/wishem-core`.

## Task 2: productChanges keeps the live values

Read: design "Context", "Decisions" D2, D3, D4, "Failure Modes", "The test guide" step 8; spec `wishem/workbench/construct-manager` (each requirement of the delta).
Files: `nodejs/wishem/construct-manager/src/product-changes.ts`, `nodejs/wishem/construct-manager/src/product-changes.test.ts`, `nodejs/wishem/construct-manager/src/construct-manager.test.ts`, `nodejs/wishem/construct-manager/src/construct-manager.child.test.ts`, `nodejs/wishem/construct-manager/README.md`, `.changeset/917-keep-live-values.md`
Interfaces: consumes `storeInputs().replaceDefinitions` of Task 1; `productChanges` keeps its signature.

- [ ] 2.1 Write the unit tests of `productChanges` for each step of D3: the first and the last `replace-definitions`, `add-component` with and without `index` (also two additions to one owner and an addition before a removed component), `remove-component`, the matching by component ID, the `set-field` of a field with a changed type, no `clear-field` of a removed or changed field (also in the clears of removed owners), and each case of D2 that still gives `replace-model`. Apply each result to a store that holds `before` and check that the store accepts each input and ends with a model equal to `after`. Show the failing run.
- [ ] 2.2 Write the tests of `construct-manager.test.ts` for each scenario of the ADDED requirements and the changed scenarios of the MODIFIED requirements: a paused `play` with the count `25` keeps `25` after `product/add-component-type`, `add-field`, `add-component`, `remove-component`, `remove-field`, `remove-component-type`, a new label, a field with a new type, and the undo cases (the count `30` after the undo, a value that differs from `25` and from `0`). Change the tests that expect `replace-model` for a new label (`sends one replace-model for a change of a label`, `sends one replace-model for an addition with a new label of a component type`) to the new results. Show the failing run.
- [ ] 2.3 Write the test of the scenario "An added field before a step back across the processes" in `construct-manager.child.test.ts`, next to `adds an entity before a step back across the processes`. The restored tick count (11) differs from the current one (12). Show the failing run.
- [ ] 2.4 Change `needsReplace` (D2) and `productChanges` (D3). Verify that the tests of 2.1 to 2.3 pass, and each other test of `construct-manager` passes, with Node.js 24 and Node.js 26.
- [ ] 2.5 Change the list of phases in `construct-manager/README.md` and the doc comment of `productChanges` to D2 and D3. Add `@thrashplay/wishem-construct-manager` minor to the changeset. Verify `lint`, `typecheck`, `test`, and `build` of `@thrashplay/wishem-construct-manager`.

## Task 3: The guide and the system prompt

Read: design "Decisions" D4, D5; spec `wishem/agent/guide` requirement "The guide and the system prompt say that a change keeps the live values".
Files: `nodejs/wishem/agent/guide/script-api.md`, `nodejs/wishem/agent/prompt/system.md`, `nodejs/wishem/agent/src/guide-topics.test.ts`, `nodejs/wishem/agent/src/system-prompt.test.ts`, `.changeset/917-keep-live-values.md`
Interfaces: none.

- [ ] 3.1 Write the tests of the two scenarios: `script-api` has the paragraph of D5, has no text "replace its model with the authored model", and its item of `addComponentType` and `addField` has no "See \"Live values\" below."; the system prompt has no rule that tells the agent to warn the designer before the four tools. Show the failing run.
- [ ] 3.2 Change the two files as D5 gives. Write ASD-STE100. Verify that the tests of 3.1 pass and that the tests of the guide examples (`guide-examples.test.ts`, `guide-check.test.ts`) still pass. Add `@thrashplay/wishem-agent` patch to the changeset. Verify `lint` and `test` of `@thrashplay/wishem-agent`.

## Task 4: The test guide with the command

Read: design "The test guide" steps 1 to 7 and 11, "Decisions" D4.
Files: `nodejs/wishem/command/src/cli.live-values.guide.test.ts`, `.changeset/917-keep-live-values.md`
Interfaces: consumes the behavior of Task 2 through the command (`dist/cli.js`); uses the helpers of `nodejs/wishem/command/src/test/bytes-guide.ts` (`makeFolders`, `started`, `connect`, `partWhen`, `save`, `line`, `stopped`, `endRuns`, `alive`).

- [ ] 4.1 Write one test that does steps 1 to 7 and 11 with the real command and the real product construct process, as `cli.bytes-play.guide.test.ts` does: a hand edit with `save`, client inputs through the link of the command, the undo as `hub/rewind` of the workbench, and the checks of the count, the definitions, and the components in the part `store` of `play`. Each wait uses `partWhen` or `line` with its own limit (`WAIT_MS`, at least 3 times the expected time). Write the sum of the limits in a comment next to the test timeout. Build `@thrashplay/wishem-command` and its dependencies first. Show the failing run on the code of `main` for the construct manager (break `productChanges` back to one `replace-model` for a definition change, show the failure, and restore it).
- [ ] 4.2 Verify that the test passes with Node.js 24 and with Node.js 26, and that `alive(pid)` of `play` is false after step 11. Add `@thrashplay/wishem-command` patch to the changeset. Verify `lint` and `typecheck` of `@thrashplay/wishem-command`.

## Task 5: The scripted wish with the four tools

Read: design "The test guide" step 9, "Decisions" D4.
Files: `nodejs/wishem/workbench-app/tests/fixtures/agent/live-values.json`, `nodejs/wishem/workbench-app/src/start.live-values.guide.test.ts`, `.changeset/917-keep-live-values.md`
Interfaces: consumes the behavior of Tasks 1 and 2 through the workbench; uses the helpers of `workbench-app/src/test/code-guide.ts` (`makeGuideFolders`, `startGuide`, `drive`, `untilNoProcess`) and `createScriptedAdapter`.

- [ ] 5.1 Write the fixture `live-values.json`: `addComponentType` (label `Speed`), `addField` (the `Color` type, label `alpha`, type `number`), `addComponent` (the `Color` type, the sample entity, color `#b91c1c`), and `removeComponent` (`c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94`), each with the target `product`, and a reply.
- [ ] 5.2 Write the test of step 9 in a new file, with the setup and the cleanup of `start.agent.guide.test.ts`: 3 steps of `play` (`driven.advance()`), the wish, `done` with 4 changes, the count of `play` unchanged, the next step adds 1, then `agentInputs.undo()`, the definitions and the components of `play` equal to the product model before the wish, and the count unchanged. Each wait has its own limit; the `afterEach` ends each process. Show the failing run with the construct manager of `main` (as in 4.1), and restore it.
- [ ] 5.3 Verify that the test passes with Node.js 24 and with Node.js 26. Add `@thrashplay/wishem-workbench-app` patch to the changeset. Verify `lint` and `typecheck` of `@thrashplay/wishem-workbench-app`.

## Workflow follow-up

- Break-test `@thrashplay/wishem-core` (the new handler) and `@thrashplay/wishem-construct-manager` (`productChanges`) with the `break-test` skill before the final review.
- The final review does the test guide, also step 10 by hand with the real model, and runs `node nodejs/wishem/docs/architecture/render.mjs --check`.
- Archive the change, then finish with `superpowers:finishing-a-development-branch`.
