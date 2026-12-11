# Design

## Context

#1636 gives each problem of a model file a line and a column (D6 of #1636). `locateProblems` (`host-nodejs/src/read-model-folder.ts`) parses each file that a problem names with `parseTree` of `jsonc-parser`, and finds the node at the `path` of the problem with `findNodeAtLocation`. When no node has the full path, it uses the nearest node that holds it. `positionOf` gives the line and the column of an offset. The storage subsystem (`model-folder-storage.ts`) sends the located problems to `onProblems`. The panel shows `<line>:<column>`.

Current gaps:

- `readOwners` of `core/src/validate-model.ts` gives a duplicate ID of an entity or an asset the path `[key, index, 'id']`. The row gets the line of the `id` value.
- `logProblems` of the storage prints the problems before `locateProblems`. `formatProblem` (`host-nodejs/src/format.ts`) prints no line.
- A parse failure has the message `the text is not valid JSON (line N)`. The `N` comes from the V8 error text. The line and the column of the problem come from `jsonc-parser`. The two lines can differ. `modelRowMessage` removes `(line N)` from the row.
- The cost of the location on a large file is not measured.

A probe (Node.js 26, 2026-12-11, a `state.json` of 2.0 MB with 4800 entities, shortest of 12 runs): `JSON.parse` 5.9 ms; `parseTree` and `findNodeAtLocation` 34.7 ms; a full pass of `createScanner` 15.5 ms; a hand-written pass that skips strings with `indexOf` 3.6 ms; the line of an offset near the end with `split` 1.9 ms, with an `indexOf` loop 0.7 ms. The full read (file read, `JSON.parse`, `validateModel`) was not measured.

## Goals / Non-Goals

**Goals:**

- The row and the terminal line of a problem give the same line and column (AC 1 to AC 4).
- The location adds no more than 60 % to the read of a 2 MB `state.json` with one problem (AC 5; the limit is in D5).

**Non-Goals:**

- A line for a problem that no file has (out of scope in the issue).
- A whole-thing path for a duplicate ID of a component type, a field, or a component. These keep the path of the `id` value. The issue names entities as the example of AC 3.
- A change of the panel or of the workbench app.

## Decisions

### D1: A duplicate ID of an entity or an asset names the whole owner

`readOwners` gives the problem `<Kind> <id> has an ID that another <kind> has` the path `[key, index]`, with no `'id'`. Only this one problem changes. A wrong form of the ID (`checkId`) keeps the path `[key, index, 'id']`, because the fault is in the value.

`locateProblems` then finds the node of the object of the second owner. Its offset is the `{` of the owner. `modelProblemThing` gives the kind `entity` or `asset` for `[key, index]` and for `[key, index, 'id']` (it reads `section !== 'components'`). So the thing of the row does not change.

Alternative: keep the path, and map `'id'` to the owner in `locateProblems`. Rejected: the location would need to know which messages are about the whole owner.

### D2: The terminal line names the line and the column

`formatProblem` writes `in <source>:<line>:<column>` when the problem has a `line`, and `in <source>:<line>` when it has a `line` and no `column`. A problem with no `line` keeps its form. The form `<file>:<line>:<column>` is the form that editors and terminals open.

Each caller of `formatProblem` gets this form. A caller that gives a problem with no line prints the same text as before. The callers that give a parse failure (with a line from `readJson`) are the storage subsystem, `start-construct.ts`, `command/src/cli.ts`, `command/src/test-command.ts`, and `product-build`. Their output gets the line. This is correct: it is the same problem.

The doc comment of `Problem.line` in `core/src/model.ts` says that `formatProblem` does not use it. It changes to say that `formatProblem` prints it.

### D3: The message of a parse failure has one line

`readJson` writes `the text is not valid JSON` with no `(line N)` when `parseFailureAt` gives a position. When `parseFailureAt` gives no position, the message keeps the line of the V8 text (`describeParseError`). So a problem never has two different lines. `modelRowMessage` keeps its removal of `(line N)`, for the case with no position.

### D4: The storage subsystem prints the located problems

In each of the three places in the read where the storage calls `logProblems` and then `locateProblems` (the read that is not correct, the refused replace, the warnings), it calls `locateProblems` one time first. It gives the located list to `logProblems` and to `modelProblemRows`. So the location is done one time for each read, and the terminal line and the row have the same line. `toAbsoluteSources` stays in `logProblems`: it changes only `source`.

The other calls of `logProblems` (the byte store warnings, the write failures) have no model text. They stay as they are.

### D5: The timing test

A new test `host-nodejs/src/read-model-folder.timing.test.ts` makes a model folder in a temporary folder: one definition file with a `number` field, and a `state.json` of at least 2 000 000 bytes (indent of 2 spaces, as the storage writes it) with the text `"ten"` in the number field of the last entity.

- "The read" is `readModelFolder`, `validateModel`, and `withSource`: the work of the storage before #1636.
- "The read with the location" is the read and then `locateProblems`.
- The test runs the two forms in turn (the read, the read with the location, the read, ...): 3 times each to warm up, then 15 times each. It takes the shortest time of each form. The shortest time is the least sensitive to the load of the machine.
- When `process.env.WISHEM_TIMING === '1'`, it expects that the shortest read with the location is no more than 1.6 times the shortest read (the limit of AC 5). Otherwise (the normal `test` task, CI) it expects no more than 2.0 times. In both cases it expects that the located problem has the line and the column of `"ten"`.
- The test prints the two times and the ratio with `console.info`, so a run gives the numbers for the "Numbers" section below.
- The command of the limit of AC 5: `node nodejs/wishem/docs/flow-scripts/heavy.mjs env WISHEM_TIMING=1 pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/read-model-folder.timing.test.ts`.

Alternative: a script outside the tests. Rejected: the test keeps the limit true for later changes. Alternative: the limit 1.6 in each CI run. Rejected: CI runs up to 8 vitest workers in parallel, and a short spike in one form gives a false failure that blocks unrelated merges.

#### Numbers

The implementer of Task 4 writes here the times of the test on the current `locateProblems`, and, if D6 is used, the times after D6. Each line gives the date, the Node.js version, the two shortest times, and the ratio.

On the current `locateProblems` (`parseTree`), measured with the limit 1.2 (3 plain runs):

- 2026-12-11, Node.js 26.13.1: read 13.6 ms, read with location 54.2 ms, ratio 3.99.
- 2026-12-11, Node.js 26.13.1: read 13.6 ms, read with location 50.7 ms, ratio 3.72.
- 2026-12-11, Node.js 26.13.1: read 13.3 ms, read with location 48.4 ms, ratio 3.65.

After D6 (`locateJsonPaths`), measured with the limit 1.2 (3 plain runs):

- 2026-12-11, Node.js 26.13.1: read 13.6 ms, read with location 20.2 ms, ratio 1.48.
- 2026-12-11, Node.js 26.13.1: read 14.1 ms, read with location 19.2 ms, ratio 1.36.
- 2026-12-11, Node.js 26.13.1: read 14.7 ms, read with location 20.3 ms, ratio 1.38.

After the limit 1.6 (3 plain runs):

- 2026-12-11, Node.js 26.13.1: read 14.0 ms, read with location 19.0 ms, ratio 1.36.
- 2026-12-11, Node.js 26.13.1: read 13.0 ms, read with location 19.3 ms, ratio 1.49.
- 2026-12-11, Node.js 26.13.1: read 12.8 ms, read with location 19.0 ms, ratio 1.49.

The pass of D6 alone takes 4.7 ms on a text of 1.85 MB (the quoted 3.6 ms of the Context is not reached). A loop that only counts the quotes of the text takes 1.4 ms, and the plain loop of the pass takes 2.8 ms. A limit of 1.2 allows about 2.7 ms for the whole location, so no exact pass reaches it.

The limit of AC 5 is 1.6. AC 5 of the issue compares with the read before this change. Before this change, the read with a problem located with `parseTree` and had the ratio 3.65 to 3.99. D5 measures against the read with no location, which is a stricter base. The exact pass of D6 gives 1.36 to 1.48, which is below 1.6 and about 2.7 times faster than the location before this change. A model with no problem gets no location. Alternative: skip an array element by the indent of its line. Rejected: a person edits `state.json`, and a file with a different indent gives a wrong line in the row. Alternative: the limit 1.2. Rejected: the loop that only visits the quotes takes 1.4 ms of the 2.7 ms that 1.2 allows.

### D6: A cheaper location, only when the test of D5 fails

When the ratio of D5 is more than the limit of AC 5 with `parseTree`, a new module `host-nodejs/src/locate-json.ts` replaces `parseTree` and `findNodeAtLocation` in `locateProblems`:

- One pass over the text for each file, for all paths of the problems of that file. The paths go into a tree of keys (a trie).
- The pass reads only valid JSON: `locateProblems` gets only texts that `JSON.parse` accepted. It skips a string with `indexOf('"')` and a count of the `\` before the quote. It skips a value that no wanted path enters by a count of the depth of `{`/`[` and `}`/`]`.
- An object key is compared after `JSON.parse` of its string text, so escapes in keys work. An array index is a count of the values of the array.
- For each wanted path, the pass keeps the offset of the start of the deepest value that it found on that path. The pass stops when each path has its full value or the text ends.
- The line of an offset is a count of `\n` with an `indexOf` loop. The column is the offset after the last `\n`, from 1. `positionOf` uses this way also.
- `containerEnd` has `/* istanbul ignore next */`. The coverage of Vitest is on in each `test` run, and the instrumented loop makes the location about 1.5 times slower. `locate-json.test.ts` runs the loop.

`parseFailureAt` keeps `parse` of `jsonc-parser`, so the dependency stays.

The probe of the Context gives 3.6 ms for a pass over all of 2 MB. `parseTree` gives 34.7 ms.

Alternative: `createScanner` of `jsonc-parser` with the same trie. Rejected: the probe gives 15.5 ms for a full pass, which can be more than 20 % of a read.

## Interfaces

`host-nodejs` (no change of an exported signature):

```ts
// format.ts: the same signature; the text gets `:<line>:<column>`.
export const formatProblem: (problem: Problem) => string

// read-model-folder.ts: the same signature.
export const locateProblems: (
  problems: Problem[],
  result: Pick<ModelFolderResult, 'texts' | 'definitionFiles'>,
) => Problem[]

// locate-json.ts (new, only with D6; not exported from the package).
export type JsonPath = readonly (string | number)[]
export interface JsonPosition {
  line: number
  column: number
}
/** For each path: the position of the deepest value on the path, or undefined when the text has no value of the path, not even the root. */
export const locateJsonPaths: (text: string, paths: readonly JsonPath[]) => (JsonPosition | undefined)[]
```

`core`: no type change. `Problem.path` of a duplicate owner ID is `[key, index]` (D1).

## Examples

The terminal lines after the change. The storage of the store `store` gives relative files. The storage of the product gives absolute files.

```text
wishem: problem in state.json:14:23: Entity e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d has the value "ten" for the field "Max" of "Health", but the type of the field is "number"
wishem: the last correct model stays
wishem: problem in definitions/coin.json:6:15: Field "Value" of component type "Coin" has the type "money", but the types are "text", "number", …
wishem: problem in state.json:20:5: Entity e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d has an ID that another entity has
wishem: problem in /tmp/a4-product/state.json:1:2: the text is not valid JSON
wishem: product: the last correct model stays
wishem: problem in state.json: the file does not exist
```

The texts of the messages are the texts of `validateModel` on `main`. The tests take each message from `validateModel`, not from this list.

## Package Impact

| Package                              | Published | Bump  | Why                                                                        |
| ------------------------------------ | --------- | ----- | -------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`            | private   | patch | the path of a duplicate owner ID; the doc comment of `Problem.line`        |
| `@thrashplay/wishem-host-nodejs`     | private   | minor | the terminal line with the line, the parse failure message, the timing     |
| `@thrashplay/wishem-command`         | private   | patch | `wishem` prints the line of a parse failure (through `formatProblem`)      |
| `@thrashplay/wishem-product-build`   | private   | patch | the build prints the line of a parse failure (through `formatProblem`)     |
| `@thrashplay/wishem-workbench-app`   | private   | patch | the start script prints the line (through `formatProblem`)                 |
| `@thrashplay/wishem-three-renderers` | private   | patch | the error of the sample construct names the line (through `formatProblem`) |
| Each dependent that the gate finds   | private   | patch | a dependency bump                                                          |

Each task adds its own changeset for the packages that it changes.

## Rules of the tests

- A test of a line counts the line in the text that the test writes: it finds the line of the value with `text.split('\n').findIndex(...) + 1`, or it builds the text so that the value is on a known line (14, 6, 20). It does not use a line number from a fixture that another test can change.
- A test of a terminal line takes the message from `validateModel` or from the problem, and checks the full line.
- The timing test (D5) uses the shortest time, not the mean. Its expected time is at most 5 s (36 timed reads of 2 MB and the write of the file). It sets `{ timeout: 20_000 }`. When the slowest of its 5 runs takes more than 6.5 s, the implementer sets the timeout to 3 times that run, rounded up to the next 10 s, and records it in "Numbers". The file of 2 MB is written in `beforeAll` and the temporary folder is removed in `afterAll`.
- Each wait of a storage test for `onProblems` has its own limit of 5 000 ms, less than the test timeout of 20 000 ms. The test closes the storage and removes its folder in `afterEach`, on a pass and on a failure. No fixed wait (`no-fixed-wait`).
- Each new or changed test with real files or processes runs 5 times: 3 times plain and 2 times with `under-load.mjs`, each through `heavy.mjs`. The report gives the result line of each run.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.

## The test guide

The guide is `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, section "The problems panel". Task 5 changes it. The expected results below are the results after this change; the implementer runs each changed step on the branch of the change and copies the line and the column of the run:

- Step 11: the terminal line is `wishem: problem in <folder>/product/state.json:18:5: the text is not valid JSON`.
- Step 13: add the terminal line `wishem: problem in <folder>/product/state.json:12:57: ` and the message.
- Step 14: add the terminal lines of `definitions/coin.json` with `4:92` and of `state.json` with `27:57`.
- Line 99: change to `The terminal shows the same problems, each with the file, the line, and the column.`
- A new step after step 16: give the second entity of `state.json` the ID of the first entity. Result: one row `ERROR` with the line and the column of the `{` of the second entity, the thing of the second entity, and the terminal line with the same line and column. The implementer reads the line from the fixture file.
- "The problems panel as a program": a new step that runs the storage tests of Task 3 and the timing test of Task 4, with the result line of each. The timing test runs with the command of the limit of AC 5 (D5).

The steps after the new step get new numbers. The implementer looks for each reference to a step number of this section in `nodejs/wishem/` and changes it. `workbench-app/tests/problems.guide.spec.ts` names the steps of the change `1636-problems-panel`, not of this guide, so it does not change.

## Risks / Trade-offs

- [The timing test fails on a machine under load] → The two forms run in turn and the test takes the shortest of 15 runs of each. CI asserts 2.0, not 1.6. The limit 1.6 runs only with `WISHEM_TIMING=1` (Task 4 and the test guide). A failure of 1.6 in a plain run is a fault of the change, not a reason to change the limit.
- [The walker of D6 gives a different place than `parseTree`] → The tests of `locate-json.ts` compare it with `parseTree` and `findNodeAtLocation` on texts with escaped keys, nested arrays, a missing path, and a path that ends in a primitive.
- [A consumer uses `[key, index, 'id']` of the duplicate owner ID] → A search on `main` finds none in `workbench-app` and `ui`. The change `1640-go-to-problem` uses the thing, not the path.
- [Other tools parse the terminal line] → The terminal lines are for people. No test outside the listed packages expects `(line N)`.

## Migration Plan

No data migration. A revert of the change gives the earlier lines back.
