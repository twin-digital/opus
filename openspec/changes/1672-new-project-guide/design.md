# Design

## Context

See proposal.md, "Why". The facts on `main` that this design uses:

- `wishem new` is a verb of the launcher of an installed workbench (`workbench-archive/src/launcher/cli.ts`), not of the `command` package. `writeLayout` of `src/launcher/new-project.ts` writes the files into a staging folder, and `newProjectWith` renames the folder at the end or removes it on a failure. `README.txt` comes from the function `readme` of the same file.
- The guide topics of the agent are the files `agent/guide/*.md`. `GUIDE_FOLDER` of `agent/src/guide.ts` names the folder. The archive copies the folders `guide` and `prompt` of the agent (`RUNTIME_FILES` of `workbench-archive/src/archive/copy-rules.ts`). `src/guide-examples.test.ts` type-checks each `ts` and `tsx` block of each topic, and parses each `json` block. `tests/markdown-blocks.ts` reads the fenced blocks.
- `workbench-app/scripts/start.ts` gets the project root as `options.project.root` (`--project`). The routes of the page server are Vite plugins in `scripts/*-routes.ts` (for example `exportPlugin` with `EXPORT_DOWNLOAD_PATH`).
- `AppBar` of `workbench-app` has the prop `guideHref`. With a value, the menu `Project` shows the link `Guide` (#1664). The view `src/views/AppBar.tsx` gives no value. Issue #1921 gives the value.
- The stage gives the keys to the focused element of a view, also with no input map (#1643, "The stage takes the keys with no input map" of the milestone test guide). The page has no control for an input map (#2146 is in a later milestone).
- `docs-check` has each Wishem package as a development dependency. Its tests run `render.mjs --check` and check the `test` scripts.
- On `main`, the page has `New component type`, `Add field`, `Remove field`, the entity list, `Add component`, the inspector, and the editor of the tab `Code` (#713, #1649, #1662). `New script` and `New view` come from #1667, which is open. #1672 is blocked by #1667 on GitHub.

- The install has its own `GUIDE.md`, a copy of `docs/designer-guide.md`. It stays the guide of the workbench. The guide of a project is the different file `PROJECT-GUIDE.md`. The section "Make a project" of `designer-guide.md` lists `PROJECT-GUIDE.md` in the layout and says: "Read `PROJECT-GUIDE.md` of the project for the steps of a first game and the format of each file."

Open issues of the type `Bug` on the same files: #2348 and #2321 (`tests/project.guide.test.ts` of `workbench-archive` times out). This change adds no step to that file. Its new test is a vitest test of `src/launcher/`. Three more open `Bug` issues are near this change, and this change does nothing about them: #1761 (the lint of `workbench-archive` fails before its own build; Tasks 1 and 3 build before the lint), #2174 (a focus race in a guide spec; the test of Task 5 uses a focused view button), and #1673 (the stage message of a product with no view). No other open `Bug` issue touches the launcher, the guide topics, or the routes of the page server.

## Goals / Non-Goals

**Goals:**

- One guide file that a new project holds, with the steps in the page and the file formats.
- No second copy of a format text that can go apart from the topic of the agent.
- A hook for #1921: an address that gives the guide of the project.

**Non-Goals:**

- The menu item `Guide` of the app bar, and criterion 6 of the issue. Issue #1921 does them with `GUIDE_PATH` of D5.
- A formatted HTML page of the guide (plan decision Q1: the route gives `text/plain`; D5 can change later with no change of #1921).
- A tutorial in the page, and a guide for the agent.
- A change of the guide of an existing project. `wishem new` writes the guide only into a new project.

## Decisions

### D1: The source of the guide is a file of the agent package

The source is `nodejs/wishem/agent/project-guide/PROJECT-GUIDE.md`. `agent/src/project-guide.ts` exports `PROJECT_GUIDE_FILE`, its absolute path, in the same way as `GUIDE_FOLDER`. The launcher imports the subpath `@thrashplay/wishem-agent/project-guide`, which loads no other module of the agent. `agent/package.json` adds `project-guide` to `files`, and `RUNTIME_FILES` of the archive adds `project-guide` for `@thrashplay/wishem-agent`.

Reason: the guide and the topics are in one package, so one test package can compare them, and one change of a format changes both files in one place. The workbench archive already depends on the agent.

Rejected: a folder of `workbench-archive` (the archive writer copies only `bin/` and `dist/` of the launcher, so it needs a new copy rule for the launcher). A TypeScript string (Prettier and the Markdown checks do not read it).

### D2: Shared parts keep the formats the same

A shared part is the text between `<!-- shared: <name> -->` and `<!-- /shared -->`, each marker on its own line. The guide and one topic hold the same text. The docs check compares them (D8). The parts and their topics:

| Name           | Topic            | Text                                                                                                                 |
| -------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| `ids`          | `model-contract` | The sentence of the ID form and the table of prefixes                                                                |
| `field-types`  | `model-contract` | The table of the field types                                                                                         |
| `model-files`  | `model-contract` | The two items: `definitions/<ID>.json` and `state.json`                                                              |
| `script-files` | `script-api`     | The two items: `<Name>.ts` and `<Name>.script.json`                                                                  |
| `view-files`   | `view-api`       | The two items: `<name>.tsx` and `<name>.view.json`                                                                   |
| `view-sidecar` | `sidecars`       | The view sidecar example and the sentence of `kind`                                                                  |
| `prop-map`     | `sidecars`       | The rules of the prop map (the list after "The entry")                                                               |
| `input-map`    | `sidecars`       | The file name of an input map and its properties (the section "The input map" of the topic, up to its first example) |

The implementer can add a part. A shared part names no tool of the agent and does not say "the topic" (spec `wishem/agent/guide`). Where a topic sentence names a tool, the sentence stays outside the markers. The implementer rewrites a sentence inside a part only to remove such a word, and keeps the meaning for the agent.

Reason: one source for each format text, with a test that fails on a difference. The test is in the docs check, as the issue asks.

Rejected: an include step that builds `PROJECT-GUIDE.md` from the topics (a build step for a Markdown file, and the full topics name tools). A test of the formats only (it does not find a sentence that goes apart).

### D3: The example game

One entity `Player` with one component of the type `Player`. The fields are numbers: `x`, `move`, `coinX`, and `score`. No `Position`, no reference, and no input map.

- The script `Player.ts` has two handlers. `move` sets `move` from `event.values.direction` (`-1`, `0`, or `1`; else `0`). `time/advance` moves `x` by `move * 4`, from 0 to 300. When `x` is at most 12 from `coinX`, it adds 1 to `score` and sets `coinX` to `Math.floor(random() * 300)`. An absent value starts at `x` 20, `coinX` 200, and `score` 0.
- The view `Player.tsx` draws the score as `Score <n>`, a button `Player` at `left: x`, and a coin at `left: coinX`. The button sends `move` with `direction` on `keydown` of `ArrowLeft` and `ArrowRight`, and `direction: 0` on `keyup`. A click on the stage gives the focus to the button (#1643). `Player.ts` imports its types with `import type` from `./Player.script.gen.js`, as the topic `script-api` says. The type check of `PROJECT-GUIDE.md` makes that file in memory from the sidecar block. `Player.tsx` declares its own `Props` and imports only types of `@thrashplay/wishem-renderer-react`, so it needs no generated file.
- The kept play-test `product/tests/coin.playtest.json` sets `x` to 190 and `coinX` to 200, sends `move` with `direction: 1`, and advances one tick. It expects `x` 194 and `score` 1.
- The example has its own fixed IDs, made with `wishem id`. Part 1 gives the person the same code: a step says "type the code of `Player.ts` of part 2". The code holds no ID, so it fits the IDs that the page makes.

Reason: each step of part 1 has a control on `main` or in #1667. One entity and one type keep part 1 short.

Rejected: two entities with `Position` (#1659 is open, and the coin needs a reference field with a requirement). An input map (no control in the page, so part 1 cannot make it).

### D4: wishem id is a verb of the launcher

`workbench-archive/src/launcher/new-id.ts` holds `ID_KINDS` and `newId`. `cli.ts` adds the verb `id`, and `usage.ts` adds its line. The ID is `<prefix>_<randomUUID()>` of `node:crypto`. The kinds and the errors are in spec `wishem/distribution/project`. The verb is in the launcher because a person runs the launcher (`wishem new`, `wishem workbench`), and the `command` package has no verb for a person outside a checkout.

### D5: The route of the guide

`workbench-app/scripts/guide-routes.ts` exports `GUIDE_PATH` (`/@wishem/guide`) and `guidePlugin`. `start.ts` adds the plugin with `file: () => project === undefined ? undefined : join(project.root, 'PROJECT-GUIDE.md')`. `src/tools/page-parts.ts` exports the same `GUIDE_PATH` for the page, as `EXPORT_DOWNLOAD_PATH`. The answer is the text of the file (spec `wishem/workbench/start`). The route reads only that one file name, so a request cannot name a different file. A read error that is not `ENOENT` gives 500 with `The guide cannot be read.` and no path.

Issue #1921 passes `guideHref={GUIDE_PATH}` to `AppBar` in `src/views/AppBar.tsx` when the part `build` has a project, and adds the specimen. This change does not touch `AppBar`.

### D6: wishem new copies the guide

`writeLayout` copies a guide path (a parameter, default `PROJECT_GUIDE_FILE`) to `<staging>/PROJECT-GUIDE.md` with `copyFile`. A failure of the copy is a failure of `writeLayout`: `newProjectWith` removes the staging folder, and no project is at the folder. `README.txt` gets these lines after the first line:

```text
Read PROJECT-GUIDE.md: how to make a game in the page, and the format of each file of the project.
Make a new ID for a file that you write by hand: wishem id <entity|component|component-type|field|asset>
```

### D7: Part 1 and the controls of #1667

Part 1 starts with `wishem new my-game`, `cd my-game`, and `wishem workbench`, and then has only steps in the page. Each step names a control by the label in the code of `main` at the time of Task 5. Task 5 reads the labels from the components and from the specs `wishem/workbench/product-panel`, `wishem/workbench/component-type-panel`, `wishem/workbench/code-editor`, and `wishem/workbench/run-controls`, and from the change of #1667. Task 5 starts only after #1667 is on `main`.

The Playwright test `guide-walk.guide.spec.ts` does the steps of part 1 in a new project. `workbench-app` cannot run `wishem new` (the workbench archive is a higher layer), so the e2e server mode `--guide-walk` copies the fixture `tests/fixtures/guide-walk/` (the layout of `writeLayout`: the types `Image` and `Position` and no entity) to a new folder and starts the workbench with `--project`. It reads the code of `Player.ts` and `Player.tsx` from the blocks of `PROJECT-GUIDE.md`, so a change of the example changes the test input. The gate runner does the steps of part 1 by hand and records the result (criterion 2). After the merge, one more subagent that did not write the guide does the same steps on `main` and records the result on #1672 (see Workflow follow-up of tasks.md).

### D8: The docs check of the guide

`docs-check/src/project-guide.test.ts` reads `PROJECT_GUIDE_FILE` and each file of `GUIDE_FOLDER`.

- `sharedParts(text, file)` returns a map from a name to `{ line, text }`. It throws for a start marker with no end marker, for an end marker with no start marker, for a nested marker, and for a name two times in one file. The name matches `^[a-z0-9]+(-[a-z0-9]+)*$`.
- The test checks the rules of spec requirement "A shared part has the same text in the guide and in a guide topic". A failure names the part, the two files, and the first line that is different.
- The test fails on each line of the guide that matches the path rule of spec requirement "The guide names no path of a computer", and names the line.

The agent tests (Task 2) check that no shared part holds a tool name in backticks or `the topic`, and type-check the blocks of `PROJECT-GUIDE.md`.

### D9: One change

The plan has 5 tasks. Task 1 (`wishem id`) could merge alone, but it is one small verb. A second change costs a second final review stage, a pull request, and an archive. So the plan keeps one change.

## Interfaces

```ts
// @thrashplay/wishem-agent, src/project-guide.ts (subpath ./project-guide)
export const PROJECT_GUIDE_FILE: string
```

```ts
// @thrashplay/wishem (workbench-archive), src/launcher/new-id.ts
export type IdKind = 'entity' | 'component' | 'component-type' | 'field' | 'asset'
export const ID_KINDS: readonly IdKind[]
export const isIdKind: (value: string) => value is IdKind
export const newId: (kind: IdKind) => string
/** Runs `wishem id`. Returns the exit code. Prints the ID, or the error and the usage. */
export const runId: (args: readonly string[]) => number
```

```ts
// @thrashplay/wishem-workbench-app, scripts/guide-routes.ts
export const GUIDE_PATH = '/@wishem/guide'
export const GUIDE_MISSING = 'This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.'
export interface GuideRoutesOptions {
  /** The absolute path of PROJECT-GUIDE.md of the project, or undefined with no project. Read at each request. */
  file: () => string | undefined
}
export const guidePlugin: (options: GuideRoutesOptions) => Plugin
// src/tools/page-parts.ts
export const GUIDE_PATH = '/@wishem/guide'
```

```ts
// @thrashplay/wishem-docs-check, src/shared-parts.ts
export interface SharedPart {
  readonly line: number
  readonly text: string
}
export const sharedParts: (text: string, file: string) => ReadonlyMap<string, SharedPart>
```

The callers: `writeLayout` gives `PROJECT_GUIDE_FILE` to `copyFile`. `cli.ts` gives `process.argv.slice(3)` to `runId`. `start.ts` gives the root of `options.project` to `guidePlugin`. The docs check gives the text of each file to `sharedParts`.

```mermaid
sequenceDiagram
  participant P as Page (link Guide of #1921)
  participant S as Page server (guidePlugin)
  participant F as PROJECT-GUIDE.md of the project
  P->>S: GET /@wishem/guide
  S->>F: read file
  alt file exists
    F-->>S: bytes
    S-->>P: 200 text/plain
  else no project or ENOENT
    S-->>P: 404 GUIDE_MISSING
  else other read error
    S-->>P: 500 The guide cannot be read.
  end
```

## Examples

```console
$ wishem id entity
e_6f1c2b9a-4d3e-4f7a-9b8c-2e1d0a9f8b7c
$ wishem id field
fld_0b9e8d7c-6a5f-4e3d-8c2b-1a0f9e8d7c6b
$ wishem id player
wishem: the kind of an ID is one of entity, component, component-type, field, asset
usage: wishem new <folder>
       wishem id <entity|component|component-type|field|asset>
       ...
$ echo $?
2
$ wishem new my-game
wishem: project at /home/ana/games/my-game
wishem: start the workbench with: cd my-game && wishem workbench
$ head -3 my-game/README.txt
This is a Wishem project.
Read PROJECT-GUIDE.md: how to make a game in the page, and the format of each file of the project.
Make a new ID for a file that you write by hand: wishem id <entity|component|component-type|field|asset>
```

```http
GET /@wishem/guide HTTP/1.1

HTTP/1.1 200 OK
Content-Type: text/plain; charset=utf-8
Cache-Control: no-store

# Make a game with the Wishem workbench
...
```

```http
GET /@wishem/guide HTTP/1.1

HTTP/1.1 404 Not Found
Content-Type: text/plain; charset=utf-8

This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.
```

## UI

The change adds no component, no token, and no specimen. The route gives text, and the browser shows it. The link of the app bar and its specimen are #1921. Part 1 is text that names the existing controls.

## Package Impact

| Package                                  | Published | Bump  | Why                                                                            |
| ---------------------------------------- | --------- | ----- | ------------------------------------------------------------------------------ |
| `@thrashplay/wishem-agent`               | private   | minor | `project-guide/PROJECT-GUIDE.md`, `PROJECT_GUIDE_FILE`, shared parts in topics |
| `@thrashplay/wishem` (workbench-archive) | private   | minor | `wishem id`; `wishem new` writes `PROJECT-GUIDE.md`; the archive copies it     |
| `@thrashplay/wishem-workbench-app`       | private   | minor | the route `/@wishem/guide` and `GUIDE_PATH`                                    |
| `@thrashplay/wishem-docs-check`          | private   | patch | the check of the guide                                                         |

No package is published. No breaking change. The changesets: `1672-01` (agent: the guide of a project, part 2), `1672-02` (docs-check: the check), `1672-03` (wishem: `wishem id`), `1672-04` (wishem: `wishem new` writes the guide), `1672-05` (workbench-app: the route), `1672-06` (agent: part 1).

The architecture document changes in its text only. No diagram changes: no package, process, or dependency between packages is new. Task 4 adds to the line of the page server, before "It passes no other path.": "With `--project`, it answers `GET` and `HEAD` of `/@wishem/guide` in a plugin of the start script with the file `PROJECT-GUIDE.md` of the project root." Task 3 adds to the text of `wishem new`, after "the empty folder `workbench/views/react/`": ", and the file `PROJECT-GUIDE.md` (the guide of a project, from the package `@thrashplay/wishem-agent`)". Task 1 adds to the launcher sentence: "The command `wishem id <kind>` prints a new ID." Task 2 and Task 3 update the READMEs and the lines of `nodejs/wishem/CLAUDE.md` of the agent, the workbench archive, and the docs check. Task 4 updates the README of `workbench-app`.

## Failure Modes

| Failure                                                 | Behavior                                                    | Recovery                          |
| ------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------- |
| The guide source is not in the install (`wishem new`)   | The copy throws; the staging folder is removed; no project  | Install the workbench again       |
| `PROJECT-GUIDE.md` is not in the project (route)        | 404 with `GUIDE_MISSING`                                    | Copy the guide from a new project |
| A read error of `PROJECT-GUIDE.md` that is not `ENOENT` | 500 with `The guide cannot be read.`, no path in the answer | Repair the file permissions       |
| The client goes away during the answer                  | The server ignores the error of the response                | None                              |

Each operation is idempotent: the route only reads, `wishem id` writes nothing, and `wishem new` refuses a folder that is not empty.

## Rules of the tests

- A test with real processes (`wishem new`, `wishem test`, `wishem build`, the workbench of the Playwright test) runs each child in its own process group and kills the group in `afterEach` (or `afterAll`), on a pass and on a failure. The pattern is `src/launcher/test-command.test.ts`.
- Each time limit is at least 3 times the measured time, and each wait has its own limit below the test timeout. The implementer measures and writes the measured time next to each limit.
- The implementer runs each new test with real processes or a browser 5 times: 3 plain runs and 2 runs with `under-load.mjs`, and reports the 5 result lines.
- The route tests use the Vite middleware with a fake request and response, as `export-routes.test.ts` does. A changed guide is a second write between two requests, with a different text.

## The test guide

Each Result line is the result after this change (no run on `main` is possible). Run the commands from the root of the worktree after a build of `@thrashplay/wishem`.

1. Run `node nodejs/wishem/workbench-archive/bin/wishem.js id entity` two times. Result: two different lines that match `^e_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`.
2. Run `node nodejs/wishem/workbench-archive/bin/wishem.js id player; echo $?`. Result: the line of the kinds, the usage lines with the line of `wishem id`, and `2`.
3. Run `D=$(mktemp -d) && node nodejs/wishem/workbench-archive/bin/wishem.js new "$D/my-game"`. Result: `$D/my-game/PROJECT-GUIDE.md` exists, `cmp nodejs/wishem/agent/project-guide/PROJECT-GUIDE.md "$D/my-game/PROJECT-GUIDE.md"` prints nothing, and `README.txt` names `PROJECT-GUIDE.md` and `wishem id`.
4. Write each block of part 2 that has a `File:` line to its path in `$D/my-game`. Run `node nodejs/wishem/workbench-archive/bin/wishem.js test "$D/my-game"`. Result: the play-test `coin` passes. Run the `wishem build` command of `README.txt` with the launcher. Result: exit code 0, and `build/my-game` exists.
5. Change one word of the shared part `prop-map` in `nodejs/wishem/agent/guide/sidecars.md`. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-docs-check test`. Result: the test fails and names `prop-map`, `sidecars.md`, and `PROJECT-GUIDE.md`. Undo the change.
6. Start the workbench of the project: `pnpm --filter @thrashplay/wishem-workbench-app start --product "$D/my-game/product/model" --project "$D/my-game" --port <free port> --hub-port <free port>`. Use no port from 4771 to 4773 and no port of `nodejs/wishem/docs/flow/ports.md`. Open `http://127.0.0.1:<port>/@wishem/guide`. Result: the browser shows the text of `PROJECT-GUIDE.md`. Remove `PROJECT-GUIDE.md` and reload. Result: `This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.` Stop with Ctrl+C.
7. In a second new project, do the steps of part 1 of `PROJECT-GUIDE.md` in the page, as a person who did not write the guide. Result: the stage shows `Score 0`, the player, and the coin. The arrow keys move the player, and `Score` grows by 1 when the player reaches the coin. Record each step and its result.

The automated tests: steps 1 and 2 are `src/launcher/new-id.test.ts`; steps 3 and 4 are `src/launcher/project-guide.test.ts` of `workbench-archive`; step 5 is `src/project-guide.test.ts` of `docs-check`; step 6 is `scripts/guide-routes.test.ts` and `src/start.project.test.ts` of `workbench-app`; step 7 is `tests/guide-walk.guide.spec.ts` (project `guide-walk`).

## Risks / Trade-offs

- [Part 1 depends on the labels of #1667, which is not merged] → Task 5 starts after #1667 is on `main` and reads the labels from the code. The Playwright test fails when a label changes later.
- [A shared part makes a topic sentence less specific for the agent] → A tool name stays in a sentence outside the markers. The agent tests of the topics still pass.
- [The example script runs only in the product] → The kept play-test and the build of Task 3 run it with the real code. The Playwright test of Task 5 runs it in the workbench.
- [The guide of an old project is out of date after an update of the workbench] → Not in scope. A person can make a new project to get the new guide.
