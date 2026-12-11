# Tasks

## Task 1: A duplicate ID of an entity or an asset names the whole owner

Read: design.md "Context", D1, "Rules of the tests"; spec `wishem/core/model` "The problem of two owners with one ID names the second owner"

Files: `nodejs/wishem/core/src/validate-model.ts`, `nodejs/wishem/core/src/validate-model.test.ts`, `nodejs/wishem/core/src/problem-thing.test.ts`, `.changeset/<new>.md`
Interfaces: produces `Problem.path` `[key, index]` for the problem `<Kind> <id> has an ID that another <kind> has`

- [ ] 1.1 Change the tests of the duplicate entity ID and of the duplicate asset ID in `validate-model.test.ts` to expect the path `['entities', 1]` and `['assets', <index>]`, and add a test that a wrong form of an owner ID keeps the path `[key, index, 'id']`; verify that the changed tests fail on the current code
- [ ] 1.2 Change `readOwners` so that the duplicate ID problem has the path `[...path]` with no `'id'`; verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-core test` (exit 0)
- [ ] 1.3 Add a test to `problem-thing.test.ts` that `modelProblemThing(data, ['entities', 1])` gives the kind `entity` and the label of the second entity, and the same for an asset; verify that the core tests pass
- [ ] 1.4 Search `nodejs/wishem/` for each consumer of the path `[..., 'id']` of a duplicate owner ID, and report each one that the change affects; add a changeset for `@thrashplay/wishem-core` (patch)

## Task 2: The terminal line names the line and the column

Read: design.md "Context", D2, D3, D4, "Interfaces", "Examples", "Rules of the tests"; spec `wishem/host-nodejs/model-folder` "The terminal line of a problem names its line", "The message of text that is not valid JSON has one line", "Each line about the product model names the product", "A problem of a model file holds no path in its message"

Files: `nodejs/wishem/host-nodejs/src/format.ts`, `nodejs/wishem/host-nodejs/src/format.test.ts`, `nodejs/wishem/host-nodejs/src/read-model-folder.ts`, `nodejs/wishem/host-nodejs/src/read-model-folder.test.ts`, `nodejs/wishem/host-nodejs/src/model-folder-storage.ts`, `nodejs/wishem/host-nodejs/src/model-folder-storage.test.ts`, `nodejs/wishem/host-nodejs/src/start-construct.test.ts`, `nodejs/wishem/command/src/cli.test.ts`, `nodejs/wishem/core/src/model.ts` (doc comment of `Problem.line`), `.changeset/<new>.md`
Interfaces: consumes `locateProblems`; produces the terminal form `wishem: <problem|warning> in <file>:<line>:<column>: <message>` of `formatProblem`

- [ ] 2.1 Add tests to `format.test.ts` for a problem with a line and a column, with a line and no column, and with no line; verify that they fail on the current code
- [ ] 2.2 Change `formatProblem` (D2) and the doc comment of `Problem.line`; verify that `format.test.ts` passes
- [ ] 2.3 Change the tests of `read-model-folder.test.ts` that expect `the text is not valid JSON (line N)` to expect `the text is not valid JSON` with the line and the column of `jsonc-parser`; change `readJson` (D3); verify that the read tests pass
- [ ] 2.4 In `model-folder-storage.ts`, locate the problems one time and give the located list to `logProblems` and to `modelProblemRows` in each of the three places (D4); add a storage test in which the terminal line of a check problem names its line; verify that it fails before the change and passes after it
- [ ] 2.5 Change the expected terminal lines with `(line 1)` in `model-folder-storage.test.ts`, `start-construct.test.ts`, and `command/src/cli.test.ts` to the form `<file>:1:2: the text is not valid JSON`; search `nodejs/wishem/` for each other test that expects `(line ` in a terminal line and change it; verify with `heavy.mjs pnpm --filter @thrashplay/wishem-host-nodejs test` and `heavy.mjs pnpm --filter @thrashplay/wishem-command test` (exit 0 each)
- [ ] 2.6 Run the type check of `host-nodejs`, `core`, and `command` through `heavy.mjs`; add a changeset: `@thrashplay/wishem-host-nodejs` minor, `@thrashplay/wishem-core`, `@thrashplay/wishem-command`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-workbench-app` patch

## Task 3: Acceptance tests of the lines at the level of the storage

Read: design.md D1, D2, D4, "Examples", "Rules of the tests"; spec `wishem/host-nodejs/model-folder` "A problem of a model file has its place", "The terminal line of a problem names its line"

Files: `nodejs/wishem/host-nodejs/src/model-folder-storage.problems.test.ts`
Interfaces: consumes `attachModelFolderStorage` with `onProblems` and `log`, the path of Task 1, and the terminal form of Task 2

- [ ] 3.1 Add a test with real files: a `state.json` with the text `"ten"` in a `number` field at line 14 gives a row with the line 14 and the column of `"ten"`, and the terminal line `wishem: problem in state.json:14:<column>: <message>` (AC 1, AC 4)
- [ ] 3.2 Add a test: a definition file with the field type `money` at line 6 gives a row with the file of the definition and the line 6, and the terminal line with the same line and column (AC 2, AC 4)
- [ ] 3.3 Add a test: a `state.json` in which the second entity has the ID of the first entity and starts at line 20 gives a row with the line 20, the column of its `{`, and the thing of the kind `entity`; the terminal line has the same line and column (AC 3, AC 4)
- [ ] 3.4 Break each test one time on purpose (for example, the old path `[key, index, 'id']`, or `logProblems` before `locateProblems`), and give the failing run in the report; run the file 3 times with `heavy.mjs` and give each result line

## Task 4: The location of a 2 MB file costs no more than 20 %

Read: design.md "Context", D5, D6, "Interfaces", "Rules of the tests", "Risks / Trade-offs"; spec `wishem/host-nodejs/model-folder` "The location of the problems costs little time", "A problem of a model file has its place"

Files: `nodejs/wishem/host-nodejs/src/read-model-folder.timing.test.ts` (new), `openspec/changes/1656-problem-line/design.md` (section "Numbers" of D5); only when D6 is used: `nodejs/wishem/host-nodejs/src/locate-json.ts` (new), `nodejs/wishem/host-nodejs/src/locate-json.test.ts` (new), `nodejs/wishem/host-nodejs/src/read-model-folder.ts`, `.changeset/<new>.md`
Interfaces: consumes `readModelFolder`, `validateModel`, `withSource`, `locateProblems`; produces (only with D6) `locateJsonPaths(text, paths)`

- [ ] 4.1 Write the timing test of D5; run it on the current `locateProblems` through `heavy.mjs`, and write the times and the ratio in "Numbers" of D5
- [ ] 4.2 When the ratio is 1.2 or less, stop the task here and say so in the report. Otherwise go on with 4.3
- [ ] 4.3 Write the tests of `locate-json.ts`: for texts with escaped keys, nested arrays, a missing path (the nearest value), a path that ends in a primitive, and several paths in one text, `locateJsonPaths` gives the position that `parseTree` and `findNodeAtLocation` give; verify that they fail with no implementation
- [ ] 4.4 Implement `locateJsonPaths` (D6), use it in `locateProblems` and in `positionOf`, and verify that the tests of `locate-json.ts`, `read-model-folder.test.ts`, and `model-folder-storage.problems.test.ts` pass
- [ ] 4.5 Run the timing test 3 times plain and 2 times with `under-load.mjs`; write the times and the ratio after D6 in "Numbers"; verify that each run passes; add a changeset for `@thrashplay/wishem-host-nodejs` (patch)

## Task 5: The specification and the test guide give the line

Read: design.md D1, D2, D3, "Examples", "The test guide"; spec `wishem/host-nodejs/model-folder` "A problem of a model file has its place", "The terminal line of a problem names its line", "The message of text that is not valid JSON has one line"

Files: `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, `.changeset/<new>.md` (empty, if no package changes)
Interfaces: consumes the terminal form of Task 2, the path of Task 1, and the test files of Tasks 3 and 4

- [ ] 5.1 Change the steps 11, 13, and 14 of "The problems panel" so that each gives the terminal line with the line and the column (see "The test guide" of the design); verify each line against the fixture `workbench-app/tests/fixtures/problems/model` and the storage tests of Task 3
- [ ] 5.2 Add the step of the duplicate entity ID after step 16 with its `sed` or `node -e` command and its result; renumber the later steps, and change each reference to a step number of the section in `nodejs/wishem/`
- [ ] 5.3 Add a step to "The problems panel as a program" that runs the tests of Tasks 3 and 4 with their result line; run the command as written and verify the result line
- [ ] 5.4 Run Prettier on the guide; add an empty changeset when no package changed in this task
