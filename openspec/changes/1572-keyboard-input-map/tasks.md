# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for the packages of the task. Use no port from 4771 to 4773. Commit and push with `--no-verify`. Follow the rules of `@thrashplay/wishem-lint-rules`: each doc comment on more than one line, each inline comment on one line, no fixed wait, and the time limits of each test below its timeout. Each test with a browser or a real process keeps the margin rule of "Tests and fixtures", and the implementer runs it 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command>`) and reports the 5 result lines. Merge `main` before a task that edits a file of "Open work in the same files", and report each conflict. Add one changeset for each task, with each package of the task and each dependent (see "Package Impact").

Order: Task 1, 2, 3, 4, 5, 6, 7. Task 3 needs no other task. Task 4 needs Task 1 and Task 3. Task 6 and Task 7 need Task 2 and Task 3. Task 6 also needs Task 4.

## Task 1: The input map and its rules in renderer-react

Read: design.md "Context", D1, D2, D4, D7, "Interfaces", "Data Model", "Tests and fixtures"; spec `wishem/renderer-html/input-map` "An input map is a sidecar of the product views folder", "The three kinds of action", "The rules of an input map"

Files: `renderer-react`: `src/input-map.ts`, `src/input-map.test.ts`, `src/index.ts`, `src/index.test.ts`, `README.md` (new section "The input map"); `.changeset/1572-01-input-map.md`
Interfaces: produces `INPUT_MAP_SUFFIX`, `KEY_NAMES`, `InputAction`, `InputMap`, `InputMapProblem`, `inputMapProblems`, `valueNames`, `InputState`, `actionValues`, `releasedValues`, `NamedInputMap`, `InputMapTable`, `collectInputMaps` (Task 2, 4, 6, 7 use them). Consumes `EVENT_VALUE_LIMITS` and `isCustomEventName` of `@thrashplay/wishem-scripts`.

- [x] 1.1 Write the tests first: each scenario of the three requirements, each message of the spec and of D1 and D2 with its path, an unknown key at the top level and in an action, an empty key list, an event name that is not a custom name, a direction action name of 32 characters (its value `X` name is too long), the order of `valueNames`, `actionValues` for each kind (both axis keys give `0`, left and right of a direction give `0`, the diagonal gives `Math.SQRT1_2`), `releasedValues`, and `collectInputMaps` with a text, an object, a text that is not JSON, a file that does not end with `.input.json`, and a second map of one type (D4). Show the failing run.
- [x] 1.2 Write `src/input-map.ts` (D1, D2, D4) and export it from `src/index.ts`. Verify: the tests of 1.1 and the test of the root entry pass.
- [x] 1.3 Write the README section and the changeset (minor of `@thrashplay/wishem-renderer-react`). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-renderer-react` pass.

## Task 2: The player input subsystem

Read: design.md "Context", D3, D5, D6, D7, "Interfaces", "The flow of a key", "Failure Modes", "Tests and fixtures"; spec `wishem/renderer-html/input-map` "The player input subsystem sends the values when a value changes", "The player input subsystem sends the released values when the focus leaves", "The player input subsystem keeps the other keys"

Files: `renderer-react`: `src/player-input.ts`, `src/use-player-input.ts`, `src/player-input.test.ts`, `src/index.ts`, `src/index.test.ts`, `README.md` (section "The player input subsystem"); `nodejs/wishem/docs/concepts.md` (the player input subsystem is built), `nodejs/wishem/docs/glossary.md` (**Input map**, **Player input subsystem**); `.changeset/1572-02-player-input.md`
Interfaces: consumes Task 1. Produces `PlayerInputOptions`, `attachPlayerInput`, and `usePlayerInput` (Task 6 and Task 7 use them).

- [x] 2.1 Write the tests first (jsdom), each scenario of the three requirements and each case of "Tests and fixtures" for `player-input.test.ts`: the release test holds two keys first, so each released value differs from the value before; a key held before the focus came is taken at its next keydown, also a repeat; the order of the inputs for two components; one `console.error` line for a refused send. Show the failing run.
- [x] 2.2 Write `attachPlayerInput` and `usePlayerInput` (D3, D5, D6, D7) and export them. Verify: the tests of 2.1 pass.
- [x] 2.3 Write the README section, the text of `concepts.md` and `glossary.md`, and the changeset (minor of `@thrashplay/wishem-renderer-react`). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-renderer-react` pass.

## Task 3: The fixture input-map

Read: design.md D1, D3, D12, "Tests and fixtures"; spec `wishem/sample-product/model` (all); spec `wishem/distribution/product-page` "The page of a build gives the same fields as the stage"

Files: `sample-product`: `fixtures/input-map/model/` (definitions and `state.json`), `fixtures/input-map/scripts/Runner.ts`, `Runner.script.json`, `Runner.script.gen.ts`, `fixtures/input-map/views/Runner.tsx`, `Runner.view.json`, `Runner.input.json`, `fixtures/input-map/expected-fields.json` (the fields after the steps of the scenario "The same steps" of `wishem/distribution/product-page`), `src/ids.ts`, `src/index.ts`, `src/input-map-fixture.test.ts`, `src/root-entry.test.ts`, `package.json` (only when the fixture must be in `files`), `README.md`; `.changeset/1572-03-input-map-fixture.md`
Interfaces: consumes nothing of Task 1 or Task 2 (no new dependency; Task 4 checks the fixture map with `checkInputMap`). Produces the fixture folder, `RUNNER_TYPE`, `RUNNER_ENTITY`, `RUNNER_COMPONENT`, and the five field IDs (Task 4, 5, 6, 7 use them).

- [x] 3.1 Write the tests first: each scenario of the spec, with three different values of `x` across the steps (the replay restores values that differ from the current ones). Show the failing run.
- [x] 3.2 Write the fixture (D12). Make the IDs with the ID rules of `core` (no hand-made pattern that the validation refuses). Verify: the tests of 3.1 pass, and the type check of the fixture script passes.
- [x] 3.3 Write the README and the changeset (minor of `@thrashplay/wishem-sample-product`). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-sample-product` pass.

## Task 4: The agent tools of the input map

Read: design.md "Context", D4, D10, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/agent/input-map-tools` (all); spec `wishem/agent/tool-server` "The tool server is an MCP endpoint on the loopback address"

Files: `agent`: `src/check/problems.ts`, `src/check/default-export.ts`, `src/check/check-program.ts` (or the file that builds `CodeCheck`), `src/check/checker.ts` and `src/check/worker.ts` (when `handlers` crosses the worker boundary of the checker), their tests, `src/tools/input-map.ts`, `src/tools/input-map.test.ts`, `src/tools/schemas.ts`, `src/mcp.ts`, `src/tool-server.test.ts`, `README.md` (the tool list and a section on the three tools); `.changeset/1572-04-input-map-tools.md`
Interfaces: consumes Task 1 (`inputMapProblems`, `INPUT_MAP_SUFFIX`) and the fixture of Task 3 (tests copy it by its path). Produces `CodeCheck.handlers`, `readInputMap`, `checkInputMap`, `writeInputMap` (Task 5 names them in the guide).

Merge `main` before this task starts (#1602 and #1603, see "Open work in the same files"). Import the rules from `@thrashplay/wishem-renderer-react/input-map`.

- [x] 4.1 Write the tests first: `handlers` of a script check (the order of the code; no value for a view; a script with a type problem still gives them); each scenario of `wishem/agent/input-map-tools`; each problem of AC 11 of the issue with its message and path (component type, key name, action name, 17 values, event name with no handler); a type with no script; a second map; a wrong name for each of the three tools (no input in the record); a map `Old-Runner.input.json` of the same type in the code part does not block the write of `Runner`; the unchanged write; the workbench target; the new tool list. Show the failing run.
- [x] 4.2 Add `handlers` to the script check, and write the three tools and their schemas (D10). Register them in `src/mcp.ts` after `writeView`. Verify: the tests of 4.1 pass, and each existing test of the code checker still passes.
- [x] 4.3 Write the README and the changeset (minor of `@thrashplay/wishem-agent`, and a patch of each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-agent` pass.

## Task 5: The guide, the system prompt, and the play-test of the values

Read: design.md D1, D2, D3, D4, D5, D11, D12, "Examples"; spec `wishem/agent/guide` (all)

Files: `agent`: `guide/sidecars.md`, `guide/view-api.md`, `prompt/system.md`, `src/guide-topics.test.ts`, `src/system-prompt.test.ts`, `src/guide-examples.test.ts` (only when the new examples need a case), `src/tools/play-test.process.test.ts`; `.changeset/1572-05-guide-input-map.md`
Interfaces: consumes Task 1 (`inputMapProblems` checks the example of the topic), Task 3 (the fixture), and Task 4 (the tool names).

- [ ] 5.1 Write the tests first: each scenario of the four new requirements and of the modified requirement of `wishem/agent/guide`, and the test of `play-test.process.test.ts`: the fixture, a `send` step with `{ moveX: 1, moveY: 0, sword: false }`, 18 ticks, a `send` with the released values, and `x` is `63` (AC 10). Show the failing run of the guide tests. The play-test test passes with no change of code: report it as the proof of AC 10, run it 5 times, and report the 5 result lines. The test of the system prompt asserts the full rule sentence of D11, because the tool names are already in `prompt/system.md`.
- [ ] 5.2 Write the section "The input map" of `sidecars`, the new section "A player input" of `view-api` with the example of four buttons (D11), and the rule of the system prompt. Verify: the tests of 5.1 and the type check of the guide examples pass, and the existing scenario "The view example" of `view-api` still passes.
- [ ] 5.3 Write the changeset (patch of `@thrashplay/wishem-agent`). Verify: lint and test of `@thrashplay/wishem-agent` pass.

## Task 6: The stage takes the keys

Read: design.md "Context", D5, D6, D8, D10, D12, "Interfaces", "UI", "Architecture", "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/workbench/stage` (all); spec `wishem/design-system/component-catalog` "The stage frame", "The run controls are in the style guide"

Files: `workbench-app`: `src/tools/RunTool.tsx`, `src/tools/RunTool.test.tsx`, `src/components/StageFrame.tsx`, `src/components/StageFrame.test.tsx`, each caller of the prop `note` of `StageFrame`, the style guide specimens of the stage and their baselines in `tests/__screenshots__/`, `scripts/e2e-server.ts` (mode `--input-map`, see "Tests and fixtures": the new folders `.e2e-input-map-{model,product,scripts,views}-<id>/`, no `Runner.input.json`), `tests/fixtures/input-map/scripts.json`, `.gitignore` (these four folder patterns and `.e2e-input-map-wb-views/`), `playwright.config.ts` (project `input-map`), `tests/input-map.guide.spec.ts`, `README.md`; `nodejs/wishem/docs/architecture/README.md` (the row "Stage"); `.changeset/1572-06-stage-keys.md`
Interfaces: consumes Task 1 (`collectInputMaps`), Task 2 (`usePlayerInput`), Task 3 (the fixture and its IDs), and Task 4 (`writeInputMap`). Produces the e2e mode `--input-map`, which "The test guide" uses.

- [ ] 6.1 Write the tests first: `StageFrame` with `takesKeys` (tabIndex 0, the focus class, `notes` with two lines), `RunTool` (the maps of the part `product-code`, a new map with no reload, the note of a wrong map, no `tabIndex` and no key send with no map). Show the failing run.
- [ ] 6.2 Write the code of D8 and the UI. Verify: the tests of 6.1 and each existing test of `RunTool` and `StageFrame` pass.
- [ ] 6.3 Add the two specimens "Stage, taking keys" and "Stage, an input map that is not correct" in light and dark, update the baselines with the command of the style guide, and run the screenshot and axe tests of the style guide. Verify: they pass.
- [ ] 6.4 Write the e2e mode with the scripted adapter and `tests/input-map.guide.spec.ts` (AC 1–6, 8, 12, 13; the wish that writes the map, the hand edit of that file, **Stop** then **Run**; the overflow case with ArrowDown and PageDown; see "Tests and fixtures"). Show a failing run with the call of `usePlayerInput` removed, and restore it. Run the project 5 times and report the 5 result lines.
- [ ] 6.5 Do steps 1–12 of "The test guide" and report each result. Write the README text, the row "Stage" of the architecture document, and the changeset (minor of `@thrashplay/wishem-workbench-app`, patch of `@thrashplay/wishem`). Verify: build, typecheck, lint, test, and `test:ui` of `@thrashplay/wishem-workbench-app` pass, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes.

## Task 7: The page of a build takes the keys

Read: design.md "Context", D4, D5, D6, D9, "Interfaces", "Examples", "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/distribution/product-page` (all); spec `wishem/distribution/product-build` (all)

Files: `product-build`: `src/build/page-config.ts`, `src/build/page-config.test.ts`, `src/build/build-product.ts` (it imports from `@thrashplay/wishem-renderer-react/input-map`), `src/build/build-product.test.ts`, `src/page/input-maps-module.d.ts`, `src/page/virtual-input-maps.stub.ts` (as `virtual-views.stub.ts` for the unit tests), `src/page/main.tsx`, `src/page/ProductPage.tsx`, `src/page/ProductPage.test.tsx`, `tests/input-map.page.ui.test.ts`, `README.md`; `nodejs/wishem/docs/milestones/player-input.md` (the steps of the input map, and the list "What the milestone did not build" without the input map); `.changeset/1572-07-page-keys.md`
Interfaces: consumes Task 1 (`inputMapProblems`, `collectInputMaps`), Task 2 (`usePlayerInput`), and Task 3 (the fixture and `expected-fields.json`).

- [ ] 7.1 Write the tests first: the virtual module holds the maps of the folder (and an empty table with no map); the builder refuses a wrong map with the line of the spec and writes no file; a wrong file name stops the build with the line of the spec; `Old-Runner.input.json` and `Runner.input.json` of one type give the problem of the second in the order of the names; `ProductPage` sends the keys after `Start` and none while the cover shows; the release at a pause. Show the failing run.
- [ ] 7.2 Write the code of D9. Verify: the tests of 7.1 and each existing test of `product-build` pass.
- [ ] 7.3 Write `tests/input-map.page.ui.test.ts` (the scenario "The same steps" against `expected-fields.json`, no scroll, Tab leaves the element of the views, axe). Show a failing run with the call of `usePlayerInput` removed, and restore it. Run it 5 times and report the 5 result lines.
- [ ] 7.4 Do steps 13–16 of "The test guide" and report each result. Write the milestone test guide, the README text, and the changeset (minor of `@thrashplay/wishem-product-build`, patch of `@thrashplay/wishem-command` and `@thrashplay/wishem`). Verify: build, typecheck, lint, test, and `test:ui` of `@thrashplay/wishem-product-build` pass.

## Workflow follow-up

- The gate runner, the final review, the archive, and the finish of the branch follow `docs/flow/briefs-and-reviews.md`.
