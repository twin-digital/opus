# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for the packages of the task. Use no port from 4771 to 4773. Commit and push with `--no-verify`. Follow the rules of `@thrashplay/wishem-lint-rules`: each doc comment on more than one line, each inline comment on one line, no fixed wait, and the time limits of each test below its timeout. Each test with a browser or a real process keeps the margin rule of "Tests and fixtures", and the implementer runs it 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command>`) and reports the 5 result lines. #1572 must be on `main`. Merge `main` before each task and report each conflict. Add one changeset for each task, with each package of the task and each dependent that `check-change.mjs` names.

Order: Task 1, 2, 3, 4, 5, 6. Task 2 and Task 3 need Task 1. Task 4 needs Task 1 and Task 3. Task 5 and Task 6 need Task 2 and Task 3.

## Task 1: Gamepad sources, their rules, and their values

Read: design.md "Context", D1, D2, D3, D4, D5, D7, "Interfaces", "Tests and fixtures"; spec `wishem/renderer-html/input-map` "An action can name gamepad sources", "The names of the gamepad buttons", "The rules of the gamepad sources", "The value of a stick", "The order of the sources of a value", "The value gamepad"

Files: `renderer-react`: `src/input-map.ts`, `src/input-map.test.ts`, `src/index.ts`, `src/index.test.ts`, `README.md` (section "The input map": the gamepad sources); `.changeset/1573-01-gamepad-sources.md`
Interfaces: produces `GAMEPAD_BUTTONS`, `GAMEPAD_VALUE`, `STICK_STEP`, `DEFAULT_DEAD_ZONE`, the three `Gamepad*Sources` types, `GamepadSnapshot`, `InputState.gamepad`, `usesGamepad`, `StickSteps`, `stickSteps`, `actionValues(map, state, sticks)`, `axisValue`, `stickValue` (Task 2, 3, 4 use them). Consumes the input map of #1572.

- [x] 1.1 Write the tests first: each scenario of the six requirements; each problem of D7 with its path; `valueNames` with and without a gamepad source (a map of #1572 gives the same names); `axisValue` and `stickValue` at 0.2, 0.6, 1, −1, a diagonal, a dead zone of 0 and the default; a slow move from 0 to 1 in steps of 0.01 gives each step once; a shake of ±0.01 around 0.5625 gives no change; keys on a diagonal, then a release with the stick at a scaled 0.72 gives 0.75; a key at 1, then a release with the stick at a scaled 0.93 (stick steps computed while the key is held, from 0) gives 0.875; `stickSteps` with no gamepad gives `{}`; D4 for an axis and a direction; a held up key with the stick at `(1, 0)` gives `moveX` `0` and `moveY` `-1`; `releasedValues` with `gamepad` `false`. Show the failing run.
- [x] 1.2 Write the code of D1–D5 and D7, and export it. Verify: the tests of 1.1, each test of #1572 in `input-map.test.ts`, and the test of the root entry pass.
- [x] 1.3 Write the README text and the changeset (minor of `@thrashplay/wishem-renderer-react` and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-renderer-react` pass.

## Task 2: The player input subsystem reads the gamepad

Read: design.md "Context", D5, D6, D8, "Interfaces", "The flow of a frame", "Failure Modes", "Tests and fixtures"; spec `wishem/renderer-html/input-map` "The player input subsystem reads the gamepad", "The player input subsystem sends the released values when the gamepad goes away"

Files: `renderer-react`: `src/player-input.ts`, `src/player-input.test.ts`, `test-support/fake-gamepad.js`, `src/fake-gamepad.test.ts`, `README.md` (section "The player input subsystem": the poll; a section "The fake gamepad"); `nodejs/wishem/docs/concepts.md` and `nodejs/wishem/docs/glossary.md` (the gamepad is a source of the player input subsystem); `.changeset/1573-02-gamepad-poll.md`
Interfaces: consumes Task 1. Produces the frame loop in `attachPlayerInput` (no change of its signature) and `test-support/fake-gamepad.js` with `wishemFakeGamepad` (Task 5 and Task 6 use it).

- [x] 2.1 Write the tests first (jsdom, a fake `navigator.getGamepads`, fake timers for `requestAnimationFrame`): each scenario of the two requirements and each case of "Tests and fixtures" for `player-input.test.ts` and `fake-gamepad.test.ts`. The release tests push the stick and press a button first. In `player-input.test.ts`, a key event while the stick is held at a scaled 0.72 sends the stick value 0.75 of the last frame and no other stick change. Show the failing run.
- [x] 2.2 Write the frame loop of D6 and the fake of D8. Verify: the tests of 2.1 and each test of #1572 in `player-input.test.ts` pass.
- [x] 2.3 Write the README sections, the text of `concepts.md` and `glossary.md`, and the changeset (minor of `@thrashplay/wishem-renderer-react` and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-renderer-react` pass.

## Task 3: The fixture input-map gets gamepad sources

Read: design.md D1, D5, D9, "Tests and fixtures"; spec `wishem/sample-product/model` (all); spec `wishem/distribution/product-page` "The page of a build gives the same gamepad fields as the stage"

Files: `sample-product`: `fixtures/input-map/model/` (the field `pad`), `fixtures/input-map/scripts/Runner.ts` and `Runner.script.gen.ts`, `fixtures/input-map/views/Runner.tsx`, `Runner.input.json`, `fixtures/input-map/expected-fields.json` (the field `pad` `false`), the new `fixtures/input-map/expected-fields-gamepad.json` (the fields after the steps of the scenario "The same gamepad steps"), `src/ids.ts`, `src/index.ts`, `src/input-map-fixture.test.ts`, `src/root-entry.test.ts`, `README.md`; each test of #1572 that names the values or the fields of the fixture (find them with `grep -rln "input-map" nodejs/wishem --include=*.ts`); `.changeset/1573-03-gamepad-fixture.md`
Interfaces: consumes Task 1 (the rules check the map in the test). Produces the fixture map of D1, `PAD_FIELD`, and `expected-fields-gamepad.json` (Task 4, 5, 6 use them).

- [x] 3.1 Write the tests first: each scenario of the spec, with the restored values of the scenario "A replay of gamepad values" different from the values before. Show the failing run.
- [x] 3.2 Change the fixture (D9). Make the field ID with the ID rules of `core`. Verify: the tests of 3.1 and the type check of the fixture script pass.
- [x] 3.3 Update each test of #1572 that names the values or the fields of the fixture, and the README. Write the changeset (minor of `@thrashplay/wishem-sample-product` and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-sample-product` pass, and the tests of each updated file pass.

## Task 4: The agent check and the guide of the gamepad sources

Read: design.md D1, D2, D3, D4, D5, D7, D9, "Examples"; spec `wishem/agent/input-map-tools` (all); spec `wishem/agent/guide` (all)

Files: `agent`: `src/tools/input-map.test.ts`, `guide/sidecars.md`, `src/guide-topics.test.ts`, `src/guide-examples.test.ts` (only when the new example needs a case), `README.md` (one line: the check knows the gamepad sources); `.changeset/1573-04-gamepad-guide.md`
Interfaces: consumes Task 1 (`inputMapProblems` checks the example of the topic) and Task 3 (the fixture map).

- [x] 4.1 Write the tests first: each scenario of `wishem/agent/input-map-tools` and of `wishem/agent/guide`. Show the failing run of the guide tests. The check tests pass with no change of code: report them as the proof of AC 10.
- [x] 4.2 Write the gamepad text of the section "The input map" of `sidecars`: the member `gamepad`, the table of D2, the sticks, the dead zone, D3, D4, D5, the rules of D7, the press that a browser needs, the `send` step with a gamepad, that the whole vector of a direction comes from one source, and the line "No `Controller ready`: open the console. A gamepad with no standard mapping is not read." Verify: the tests of 4.1 and the type check of the guide examples pass, and each existing test of the topic passes.
- [x] 4.3 Write the changeset (patch of `@thrashplay/wishem-agent` and each dependent that `check-change.mjs` names). Verify: lint and test of `@thrashplay/wishem-agent` pass.

## Task 5: The stage reads the gamepad

Read: design.md "Context", D6, D8, D9, "UI", "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/workbench/stage` (all); spec `wishem/distribution/product-page` "The page of a build gives the same gamepad fields as the stage"

Files: `workbench-app`: `tests/fixtures/input-map/scripts.json` (the wish `add the gamepad to the runner`), `tests/gamepad.guide.spec.ts`, `playwright.config.ts` (the project `input-map-gamepad` runs the new file after the project `input-map`), `README.md` (one line on the gamepad test); `.changeset/1573-05-stage-gamepad.md`
Interfaces: consumes Task 2 (`fake-gamepad.js`) and Task 3 (the fixture and `expected-fields-gamepad.json`).

- [x] 5.1 Write `tests/gamepad.guide.spec.ts` (see "Tests and fixtures"; the steps 3–11 of "The test guide" in order). Show a failing run with the frame loop of `attachPlayerInput` removed, and restore it. Run the project `input-map-gamepad` 5 times and report the 5 result lines.
- [x] 5.2 Do steps 1–12 of "The test guide" and report each result. Write the README line and the changeset (patch of `@thrashplay/wishem-workbench-app` and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, test, and `test:ui` of `@thrashplay/wishem-workbench-app` pass.

## Task 6: The page of a build reads the gamepad

Read: design.md "Context", D6, D8, "Examples", "Tests and fixtures", "The test guide"; spec `wishem/distribution/product-page` (all)

Files: `product-build`: `tests/gamepad.page.ui.test.ts`; `nodejs/wishem/docs/milestones/player-input.md` (the steps of the gamepad with the fake, a step with a real controller on the stage and in a build, and the list "What the milestone did not build" without the gamepad); `.changeset/1573-06-page-gamepad.md`
Interfaces: consumes Task 2 (`fake-gamepad.js`) and Task 3 (the fixture and `expected-fields-gamepad.json`).

- [x] 6.1 Write `tests/gamepad.page.ui.test.ts` (see "Tests and fixtures"). Show a failing run with the frame loop of `attachPlayerInput` removed, and restore it. Run it 5 times and report the 5 result lines.
- [x] 6.2 Do steps 13–16 of "The test guide" and report each result. Write the milestone test guide (the real-controller step has the line "No `Controller ready`: open the console. A gamepad with no standard mapping is not read.") and the changeset (patch of `@thrashplay/wishem-product-build`, `@thrashplay/wishem-command`, and `@thrashplay/wishem` and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, test, and `test:ui` of `@thrashplay/wishem-product-build` pass.

## Workflow follow-up

- The gate runner, the final review, the archive, and the finish of the branch follow `docs/flow/briefs-and-reviews.md`.
- Before the archive, read the main specs `wishem/renderer-html/input-map`, `wishem/agent/input-map-tools`, and `wishem/sample-product/model` after the archive of #1572, and correct the MODIFIED requirements of `wishem/sample-product/model` to the text of `main`.
