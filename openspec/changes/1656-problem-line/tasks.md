# Tasks

## Task 1: A duplicate ID of an entity or an asset names the whole owner

Read: design.md "Context", D1, "Rules of the tests"; spec `wishem/core/model` "The problem of two owners with one ID names the second owner"

Files: `nodejs/wishem/core/src/validate-model.ts`, `nodejs/wishem/core/src/validate-model.test.ts`, `nodejs/wishem/core/src/problem-thing.test.ts`, `.changeset/<new>.md`
Interfaces: produces `Problem.path` `[key, index]` for the problem `<Kind> <id> has an ID that another <kind> has`

- [x] 1.1 Change the tests of the duplicate entity ID and of the duplicate asset ID in `validate-model.test.ts` to expect the path `['entities', 1]` and `['assets', <index>]`, and add a test that a wrong form of an owner ID keeps the path `[key, index, 'id']`; verify that the changed tests fail on the current code
- [x] 1.2 Change `readOwners` so that the duplicate ID problem has the path `[...path]` with no `'id'`; verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-core test` (exit 0)
- [x] 1.3 Add a test to `problem-thing.test.ts` that `modelProblemThing(data, ['entities', 1])` gives the kind `entity` and the label of the second entity, and the same for an asset; verify that the core tests pass
- [x] 1.4 Search `nodejs/wishem/` for each consumer of the path `[..., 'id']` of a duplicate owner ID, and report each one that the change affects; add a changeset for `@thrashplay/wishem-core` (patch)

## Task 2: The terminal line names the line and the column

Read: design.md "Context", D2, D3, D4, "Interfaces", "Examples", "Rules of the tests"; spec `wishem/host-nodejs/model-folder` "The terminal line of a problem names its line", "The message of text that is not valid JSON has one line", "Each line about the product model names the product", "A problem of a model file holds no path in its message"; spec `wishem/host-nodejs/cli` "The command does not start with a product that is not correct"

Files: `nodejs/wishem/host-nodejs/src/format.ts`, `nodejs/wishem/host-nodejs/src/format.test.ts`, `nodejs/wishem/host-nodejs/src/read-model-folder.ts`, `nodejs/wishem/host-nodejs/src/read-model-folder.test.ts`, `nodejs/wishem/host-nodejs/src/model-folder-storage.ts`, `nodejs/wishem/host-nodejs/src/model-folder-storage.test.ts`, `nodejs/wishem/host-nodejs/src/start-construct.test.ts`, `nodejs/wishem/command/src/cli.test.ts`, `nodejs/wishem/product-build/src/run/main.test.ts`, `nodejs/wishem/core/src/model.ts` (doc comment of `Problem.line`), `.changeset/<new>.md`
Interfaces: consumes `locateProblems`; produces the terminal form `wishem: <problem|warning> in <file>:<line>:<column>: <message>` of `formatProblem`

- [x] 2.1 Add tests to `format.test.ts` for a problem with a line and a column, with a line and no column, and with no line; verify that they fail on the current code
- [x] 2.2 Change `formatProblem` (D2) and the doc comment of `Problem.line`; verify that `format.test.ts` passes
- [x] 2.3 Change the tests of `read-model-folder.test.ts` that expect `the text is not valid JSON (line N)` to expect `the text is not valid JSON` with the line and the column of `jsonc-parser`; change `readJson` (D3); verify that the read tests pass
- [x] 2.4 In `model-folder-storage.ts`, locate the problems one time and give the located list to `logProblems` and to `modelProblemRows` in each of the three places (D4); add a storage test in which the terminal line of a check problem names its line; verify that it fails before the change and passes after it
- [x] 2.5 Change the expected terminal lines with `(line 1)` in `model-folder-storage.test.ts`, `start-construct.test.ts`, and `command/src/cli.test.ts` to the form `<file>:1:2: the text is not valid JSON`; change `product-build/src/run/main.test.ts:175` to expect `wishem: problem in state.json:1:2: the text is not valid JSON`; search `nodejs/wishem/` for each other test that expects `(line ` or `in <file>: the text is not valid JSON` in a terminal line and change it; verify with `heavy.mjs pnpm --filter @thrashplay/wishem-host-nodejs test`, `heavy.mjs pnpm --filter @thrashplay/wishem-command test`, and `heavy.mjs pnpm --filter @thrashplay/wishem-product-build test` (exit 0 each); run `cli.test.ts` and `product-build/src/run/main.test.ts` 3 times plain and 2 times with `under-load.mjs`, and give each result line
- [x] 2.6 Run the type check of `host-nodejs`, `core`, and `command` through `heavy.mjs`; add a changeset: `@thrashplay/wishem-host-nodejs` minor, `@thrashplay/wishem-core`, `@thrashplay/wishem-command`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-workbench-app`, `@thrashplay/wishem-three-renderers` patch

## Task 3: Acceptance tests of the lines at the level of the storage

Read: design.md D1, D2, D4, "Examples", "Rules of the tests"; spec `wishem/host-nodejs/model-folder` "A problem of a model file has its place", "The terminal line of a problem names its line"

Files: `nodejs/wishem/host-nodejs/src/model-folder-storage.problems.test.ts`, `.changeset/<new>.md`
Interfaces: consumes `attachModelFolderStorage` with `onProblems` and `log`, the path of Task 1, and the terminal form of Task 2

- [x] 3.1 Add a test with real files: a `state.json` with the text `"ten"` in a `number` field at line 14 gives a row with the line 14 and the column of `"ten"`, and the terminal line `wishem: problem in state.json:14:<column>: <message>` (AC 1, AC 4)
- [x] 3.2 Add a test: a definition file with the field type `money` at line 6 gives a row with the file of the definition and the line 6, and the terminal line with the same line and column (AC 2, AC 4)
- [x] 3.3 Add a test: a `state.json` in which the second entity has the ID of the first entity and starts at line 20 gives a row with the line 20, the column of its `{`, and the thing of the kind `entity`; the terminal line has the same line and column (AC 3, AC 4)
- [x] 3.4 Break each test one time on purpose (for example, the old path `[key, index, 'id']`, or `logProblems` before `locateProblems`), and give the failing run in the report; run the file 3 times plain and 2 times with `under-load.mjs` through `heavy.mjs`, and give each result line; add a changeset for `@thrashplay/wishem-host-nodejs` (patch)

## Task 4: The location of a 2 MB file costs no more than 60 %

Read: design.md "Context", D5, D6, "Interfaces", "Rules of the tests", "Risks / Trade-offs"; spec `wishem/host-nodejs/model-folder` "The location of the problems costs little time", "A problem of a model file has its place"

Files: `nodejs/wishem/host-nodejs/src/read-model-folder.timing.test.ts` (new), `openspec/changes/1656-problem-line/design.md` (section "Numbers" of D5); `.changeset/<new>.md`; only when D6 is used: `nodejs/wishem/host-nodejs/src/locate-json.ts` (new), `nodejs/wishem/host-nodejs/src/locate-json.test.ts` (new), `nodejs/wishem/host-nodejs/src/read-model-folder.ts`
Interfaces: consumes `readModelFolder`, `validateModel`, `withSource`, `locateProblems`; produces (only with D6) `locateJsonPaths(text, paths)`

- [x] 4.1 Write the timing test of D5; run it 3 times with the command of the limit of AC 5 (D5) and 2 times with `under-load.mjs` and no `WISHEM_TIMING`, and give each result line; write the times and the ratio of the 3 plain runs in "Numbers" of D5
- [x] 4.2 When each of the 3 plain runs gives a ratio of 1.6 or less, add a changeset for `@thrashplay/wishem-host-nodejs` (patch), stop the task here, and say so in the report. Otherwise go on with 4.3
- [x] 4.3 Write the tests of `locate-json.ts`: for texts with escaped keys, nested arrays, a missing path (the nearest value), a path that ends in a primitive, and several paths in one text, `locateJsonPaths` gives the position that `parseTree` and `findNodeAtLocation` give; verify that they fail with no implementation
- [x] 4.4 Implement `locateJsonPaths` (D6), use it in `locateProblems` and in `positionOf`, and verify that the tests of `locate-json.ts`, `read-model-folder.test.ts`, and `model-folder-storage.problems.test.ts` pass
- [x] 4.5 Run the timing test 3 times with the command of the limit of AC 5 (D5) and 2 times with `under-load.mjs` and no `WISHEM_TIMING`; write the times and the ratio after D6 in "Numbers"; verify that each run passes

## Task 5: The specification and the test guide give the line

Read: design.md D1, D2, D3, "Examples", "The test guide"; spec `wishem/host-nodejs/model-folder` "A problem of a model file has its place", "The terminal line of a problem names its line", "The message of text that is not valid JSON has one line"

Files: `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/milestones/a1-construct.md`, `.changeset/<new>.md` (empty, if no package changes)
Interfaces: consumes the terminal form of Task 2, the path of Task 1, and the test files of Tasks 3 and 4

- [x] 5.1 Change the steps 11, 13, and 14 of "The problems panel" so that each gives the terminal line with the line and the column (see "The test guide" of the design); verify each line against the fixture `workbench-app/tests/fixtures/problems/model` and the storage tests of Task 3
- [x] 5.2 Add the step of the duplicate entity ID after step 16 with its `sed` or `node -e` command and its result; renumber the later steps, and change each reference to a step number of the section in `nodejs/wishem/`
- [x] 5.3 Add a step to "The problems panel as a program" that runs the tests of Tasks 3 and 4 with their result line; run the command as written and verify the result line
- [x] 5.4 Change the terminal lines with `(line N)` in `docs/designer-guide.md:185` and `docs/milestones/a1-construct.md:158,238` to the form `<file>:<line>:<column>: the text is not valid JSON`. Write `wishem: problem in /home/ana/games/my-game/product/model/state.json:18:5: the text is not valid JSON` in `designer-guide.md:185` (an illustration, no run). Take each line and column of `a1-construct.md` from a run on the branch of the change, and say that it is the result after #1656
- [x] 5.5 Run Prettier on the guide; add an empty changeset when no package changed in this task
