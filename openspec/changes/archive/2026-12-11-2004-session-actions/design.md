# Design

## Context

See proposal.md "Why". The facts that shape the design:

- The hub keeps the record of inputs (`RecordedInput`: `seq`, `source`, `type`, `payload`). The record is in memory, has no time, and has a limit. A port gives `subscribe(listener)` with the event `{ type: 'applied', input }` after the hub commits the input, and `read()` gives the joined state after it. `scripts/start.ts` of `workbench-app` already subscribes to `applied` (the generator of the view types).
- The joined state of the workbench has the workbench store (`store`) and the product store (`product`). A product asset change from the page, from the agent, or from the product storage is an input of the workbench hub.
- A generator is agent-made code, but its pattern is in `agent/guide/generators.md`: each candidate is a workbench asset with an image component and a component of the type `Generation`, added by a `tasks/result` input (`TaskResultPayload`: `component`, `result`, `error`). The task also sets the field `picked` (type `asset`) to the newest candidate. A select step pushes the picked image into a product asset in a later input.
- The page connects with the subsystem prefix `page` (`src/hub-client.ts`). The routes `/@wishem/secrets` (`scripts/secret-routes.ts`) show the trust checks of a page route.
- The page shows errors in many places: `role='alert'` paragraphs (AppBar, FieldRow, EntityInspector, RunBar, AddPackageForm, SecretKeyForm, RemoveSecretCheck, ScriptFault), `Callout variant='danger'` (WishTurn, ViewError, InstallStatus), the `failed` `TaskStatus`, the error text of the `ui` `Field` (`<p id={errorId}>` with no role, for example the name check of AddPackageForm), and `text-danger-text` paragraphs with no role (WishDock, PackageApproval, ImportControls).
- `wishem workbench` gives no command-line arguments to the start. `workbenchOptions()` of `workbench-archive/src/launcher/workbench.ts` builds a `ProjectWorkbenchOptions` object and calls `runWorkbench(options)` in the same process. It loads `@thrashplay/wishem-workbench-app/scripts/start` (`start.js` in an installed workbench). The archive builds only `start.js` from `workbench-app`. `workbench-archive` already depends on `host-nodejs`.
- The storage of each model folder watches `assets/`. A hand swap of an asset file while the workbench runs sends `set-field` with the source of the input subsystem of that storage. The first asset scan after the start sends the bytes of a file that changed while no construct ran (`host-nodejs/README.md`). The start gives `onAssetScan(store, scan)` and `onStorageIdle(store)`.
- `rules.md`: the record holds only what makes a replay give the same result. A wall-clock time in the record is not one.

## Goals / Non-Goals

**Goals:**

- One file for each run of the workbench with the actions of the designer and their times.
- Counts that a test can check from a known list of actions.
- No change of the record, of the link messages, or of a look of the page.

**Non-Goals:**

- No count of the actions in a product build, in `wishem start`, or in `wishem test`.
- No rotation or size limit of the log (a trial session is short).
- No count of a view, a click on a panel, or a key that changes no state.
- No report of a shown error when no page is open.

## Decisions

### D1: The session log is an observer of the hub, not a part of the record

The start script subscribes to `applied` events when two things are true: it printed `workbench at`, and the first asset scan of each mounted store (`store`, and `product` when the start has a product) ended. The start wraps `onAssetScan` to see the end of each first scan, and also calls the `onAssetScan` of its options. An input before that point is part of the start, not an action: the first scan, a repair, the package report of `packageStorage.loaded`, and the restore of the state. A hand swap of an asset file after that point is an `asset-change` (D2 rule 6). For each event it reads the joined state after, keeps the state before from the last event, and calls the classifier. It stamps the time of the event (`Date.now()` through an option `now`, for tests) and appends one line for each action. The record and its replay do not change.

Rejected: a time in `RecordedInput`. A time is not needed to replay, and it changes the link messages and each test of the record.
Rejected: a new input `session/action`. It puts data of an observer in the record and in each checkpoint.

### D2: The classifier knows the roles of the sources

`classifyInput` is pure. The start script gives it `SourceRoles`: `isPage(source)` (the sources of the page port), `isProductStorage(source)` (the source of the storage subsystem of the product folder), and `isAgent(source)` (the source of the agent subsystem and the tool server). Task 2 reads the exact source IDs from `start.ts` and from a probe run, and writes them in the report. The rules, in order, for one input:

1. Type `hub/*`: no action.
2. Type `agent/wish`: `wish` with `payload.id` (or the wish ID that the payload holds) in `wish`. Type `agent/undo`: `undo`. Each other `agent/*`: no action.
3. `isAgent(source)`: no action (the changes of a wish).
4. Type `tasks/result` with no `error`: count the workbench assets in `after.store` that are not in `before.store` and that have a component of the type with the label `Generation`. When the count is 1 or more: `generation` or `regeneration` (D3) with `images` and `generator` = `payload.component`. Then stop.
5. Type `product/add-asset` from `isPage`: `import` with the new asset ID (the asset in `after.product` that is not in `before.product`). Then stop.
6. From `isPage` or `isProductStorage`: one `asset-change` for each product asset that is added, removed, or not `isEqual` between `before.product` and `after.product`, with `asset` and `input` = the input type.
7. Any source that is not the agent (rule 3), when rule 4 found no `Generation` asset: for each component of `after.store` with a field of the type `asset` whose value changed and names a workbench asset with a `Generation` component: `select` with `asset` = the new value.

Rule 6 and rule 7 can both give actions for one input. A task result (rule 4 with no candidate), a script write, and a select step push give no `asset-change`, because their sources are not the page or the storage.

### D3: A regeneration is a later generation of the same generator in the session

The classifier gets the earlier actions of the session. A generation of a `generator` that already has a `generation` or `regeneration` line in this session is a `regeneration`. Each fresh trial copy starts with no candidate, so the session and the state give the same answer there.

Rejected: a regeneration when the generator already has candidates in the state. It needs the field names of the generator pattern (`outputs`), which an agent-made generator can change.

### D4: The page reports what it shows, with one observer

`src/session/shown-errors.ts` starts one `MutationObserver` on `document.body` (`childList`, `subtree`, `characterData`, attribute filter `role` and `data-shown-error`). After each batch it finds each element that matches `[role="alert"], [data-shown-error]`, takes its `textContent` with the white space made single and trimmed, cuts it to 500 characters, and posts it when the element has a text that it did not report for that element. A `WeakMap<Element, string>` keeps the last reported text. The post is `fetch('/@wishem/session/errors', { method: 'POST', keepalive: true })`. A failed post writes one `console.warn` for each page load and is not tried again.

The marks: `ui` adds `data-shown-error` to the root of `Callout` when `variant` is `danger`, and to the root of `TaskStatus` when `status` is `failed`, and to the error `<p>` of `Field` when the field has an error. `workbench-app` adds `data-shown-error` to the `text-danger-text` paragraphs with no role in `WishDock` (`undoLine`, `sendLine`), `PackageApproval` (`problem`), `ImportControls` (the text of a `failed` result, and the skipped line), `ComponentTypePanel` (the secrets problem, the stored problem, and `sendLine`), and `FieldRow` (the reference problem). When a match is inside another match, the observer reports only the outer match. An attribute has no look, so no style guide screenshot changes.

The page reports an element in each open tab of the page, and an error that two places show (for example the `failed` task status and its row in the problems panel) is two lines. The summary counts what the page showed.

Rejected: errors from the record (`tasks/result` with `error`, `update/reload-failed`, a failed `agent/report`). The issue counts what the page shows. The record does not hold a refused input, a view error, or an import error.
Rejected: a call at each error site. The observer needs only the marks.

### D5: The route of shown errors

`scripts/session-routes.ts` holds `createSessionRoutes(log, options)` and `sessionPlugin(log, options)` with the trust checks of `createSecretRoutes` (the same `pageOrigin` option): the method `POST`, the exact host of the page, and the exact `Origin` of the page. The body is at most 4096 bytes, JSON, an object with a `text` string of 1 to 500 characters after the trim. Answers: 204 written, 400 a bad body, 403 the trust checks, 405 another method, 413 a body over 4096 bytes. The start adds the plugin only when it has a session log.

### D6: The format, the writer, and the summary live in `host-nodejs`

`host-nodejs/src/session-log.ts` (the subpath `@thrashplay/wishem-host-nodejs/session-log`) holds the line types, `parseSessionLine`, `sessionId`, `createSessionLog`, `listSessions`, `summarizeSession`, and `formatSummary`. `workbench-app` writes with it, and the launcher in `workbench-archive` reads with it. Both packages already depend on `host-nodejs`, so the package graph does not change, and the archive needs no second built script.

The writer creates the folder (`recursive`) and the file with the flag `wx` (a second run in the same millisecond gets `-1` after the ID), and appends each line with `appendFileSync`. A write is synchronous so that the order of the lines is the order of the events. When a write fails, the log prints the line of the spec one time, sets itself to closed, and each later `append` does nothing.

### D7: The command `wishem actions`

`workbench-archive/src/launcher/actions.ts` parses `[<folder>] [--session <id>] [--json]` with `parseArgs` (strict). It uses `projectPaths` for the check of the project, reads `<root>/.wishem/sessions`, picks the newest file by the session ID (the IDs sort as text) or the file of `--session`, parses each line, and prints `formatSummary` or `JSON.stringify(summary, null, 2)`. `ProjectWorkbenchOptions` gets `sessions?: string`, and `workbenchOptions` sets `sessions: join(project.root, '.wishem', 'sessions')` next to `cacheDir`. `runWorkbench` gives it to the start option `sessions`. The command-line option `--sessions <folder>` is only for the start script (its `OPTION_SPEC`). The usage gets the line `       wishem actions [<folder>] [--session <id>] [--json]`.

The time of a summary is from the `at` of the first action line to the `at` of the last action line, in the form `1h 2m 3s`, `12m 31s`, or `4s` (the largest unit that is not 0 first, and seconds rounded down). With no action it is `0s`.

## Interfaces

`@thrashplay/wishem-host-nodejs/session-log`:

```ts
export type ActionKind =
  'wish' | 'generation' | 'regeneration' | 'import' | 'asset-change' | 'select' | 'undo' | 'error'

export const ACTION_KINDS: readonly ActionKind[]

export interface SessionStartLine {
  kind: 'session-start'
  session: string
  at: string
  version: 1
}

export type Action =
  | { kind: 'wish'; seq: number; wish?: string }
  | { kind: 'undo'; seq: number }
  | { kind: 'generation' | 'regeneration'; seq: number; generator: string; images: number }
  | { kind: 'import'; seq: number; asset: string }
  | { kind: 'asset-change'; seq: number; asset: string; input: string }
  | { kind: 'select'; seq: number; asset: string }
  | { kind: 'error'; text: string }

export type ActionLine = Action & { at: string }
export type SessionLine = SessionStartLine | ActionLine

/** Gives the line, or `undefined` when the text is not one correct line. */
export const parseSessionLine: (text: string) => SessionLine | undefined

/** `2026-12-11T09:14:02.118Z` gives `2026-12-11T09-14-02-118Z`. */
export const sessionId: (time: Date) => string

export interface SessionLogOptions {
  folder: string
  now?: () => Date
  log?: (line: string) => void
}

export interface SessionLog {
  readonly id: string
  readonly file: string
  /** Appends one line with the time of `now`. Does nothing after a failed write. */
  append(action: Action): void
  /** The actions of this run, in order. */
  actions(): readonly Action[]
}

/** Creates the folder and the file, and writes the `session-start` line. Throws when that fails. */
export const createSessionLog: (options: SessionLogOptions) => SessionLog

/** The session IDs of the folder, oldest first. `[]` when the folder does not exist. */
export const listSessions: (folder: string) => readonly string[]

export interface SessionSummary {
  session: string
  file: string
  counts: Record<ActionKind, number>
  images: { generation: number; regeneration: number }
  first?: string
  last?: string
  durationMs: number
  errors: readonly { at: string; text: string }[]
  skipped: number
}

export const summarizeSession: (file: string, text: string) => SessionSummary
export const formatSummary: (summary: SessionSummary) => string
```

`workbench-app`, `scripts/session/classify.ts`:

```ts
import type { RecordedInput, JoinedState } from '@thrashplay/wishem-hub'
import type { Action } from '@thrashplay/wishem-host-nodejs/session-log'

export interface SourceRoles {
  isPage(source: string): boolean
  isProductStorage(source: string): boolean
  isAgent(source: string): boolean
}

export const classifyInput: (
  input: RecordedInput,
  before: JoinedState,
  after: JoinedState,
  earlier: readonly Action[],
  roles: SourceRoles,
) => readonly Action[]
```

`workbench-app`, `scripts/session/attach.ts` and `scripts/session-routes.ts`:

```ts
/** Subscribes to `applied` and appends the actions. Gives the function that unsubscribes. */
export const attachSessionLog: (port: HubPort, log: SessionLog, roles: SourceRoles) => () => void

export const SESSION_ERRORS_PATH = '/@wishem/session/errors'
export const createSessionRoutes: (
  log: SessionLog,
  options: { pageOrigin: () => string },
) => (request: IncomingMessage, response: ServerResponse, next: () => void) => void
export const sessionPlugin: (log: SessionLog, options: { pageOrigin: () => string }) => Plugin
```

The start script option: `sessions?: string` (the folder), from the command line `--sessions <folder>` of the start script. `workbench-archive`: `ProjectWorkbenchOptions.sessions?: string`, set by `workbenchOptions`.

`workbench-app`, `src/session/shown-errors.ts`:

```ts
export interface ShownErrorsOptions {
  root: Element
  post: (text: string) => Promise<void>
  warn?: (message: string) => void
}
/** Starts the observer. Gives the function that stops it. */
export const watchShownErrors: (options: ShownErrorsOptions) => () => void
```

`workbench-archive`, `src/launcher/actions.ts`:

```ts
/** Gives the exit code. */
export const runActions: (args: readonly string[], out?: (line: string) => void, err?: (line: string) => void) => number
```

## Data Model

The session log is a new store of persisted data: the folder `.wishem/sessions` of a project.

```mermaid
erDiagram
  Session ||--o{ ActionLine : Holds
  Session {
    string id PK "the UTC start time"
    string at
    number version
  }
  ActionLine {
    string session_id FK
    number line PK
    string kind
    string at
    number seq "the input of the record, absent for error"
  }
```

```mermaid
classDiagram
  class SessionLine
  class SessionStartLine
  class ActionLine
  class Action
  class SessionSummary
  SessionLine <|-- SessionStartLine
  SessionLine <|-- ActionLine
  ActionLine --> Action : kind and fields
  SessionSummary ..> ActionLine : counts
```

## The flows

```mermaid
sequenceDiagram
  participant P as Page
  participant V as Vite server (route)
  participant H as Hub of the workbench
  participant W as Session log writer
  participant F as .wishem/sessions/<id>.jsonl
  P->>H: agent/wish (link)
  H-->>W: applied(input)
  W->>H: read()
  W->>W: classifyInput(before, after)
  W->>F: append {"kind":"wish",...}
  Note over P: a danger callout shows
  P->>V: POST /@wishem/session/errors {"text":...}
  V->>F: append {"kind":"error",...}
  V-->>P: 204
  alt the write fails
    W->>W: print one line, close the log
    V-->>P: 204, no line
  end
```

## Failure Modes

| Failure                                           | Behavior                                                                                                                                        | Recovery                                        |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| The folder cannot be created at the start         | The start prints `wishem: the session log cannot be written (<reason>). The workbench goes on with no session log.`, adds no route, and goes on | Correct the folder and start again              |
| A write fails in a run                            | The same line one time; no more lines in that run                                                                                               | The lines before stay; the summary reads them   |
| The process ends in a write                       | The last line is not complete                                                                                                                   | The summary skips it and counts it in `skipped` |
| A post of the page fails or the route answers 404 | One `console.warn` for each page load; the page goes on                                                                                         | None needed                                     |
| Two tabs of the page                              | Each tab reports each shown error                                                                                                               | Documented in the guide                         |
| Two starts in one millisecond                     | The second file gets `-1` after the ID (`wx` refuses the first name)                                                                            | None needed                                     |
| A classifier throw on a strange input             | The writer catches it, prints one line `wishem: the session log skipped the input <seq> (<reason>)`, and goes on                                | None needed                                     |

An append is not idempotent: one applied event gives its lines one time, because the hub emits each `applied` event one time.

## Examples

```console
$ wishem actions
wishem: session 2026-12-11T09-14-02-118Z
file: /home/ana/invaders/.wishem/sessions/2026-12-11T09-14-02-118Z.jsonl
wish           3
generation     1   (2 images)
regeneration   2   (2 images)
import         1
asset-change   2
select         1
undo           1
error          2
time: 12m 31s (09:14:40 to 09:27:11 UTC)
errors:
  09:20:03 The wish failed. The agent ended with no answer.
  09:25:47 The asset is not added. The name image-3 is in use.
$ echo $?
0
$ wishem actions --session 2026-01-01T00-00-00-000Z
wishem: no session 2026-01-01T00-00-00-000Z in /home/ana/invaders/.wishem/sessions
$ echo $?
1
```

A session log:

```jsonl
{"kind":"session-start","session":"2026-12-11T09-14-02-118Z","at":"2026-12-11T09:14:02.118Z","version":1}
{"kind":"wish","seq":41,"wish":"w_3k9","at":"2026-12-11T09:14:40.002Z"}
{"kind":"generation","seq":57,"generator":"c_8f2","images":2,"at":"2026-12-11T09:16:12.540Z"}
{"kind":"error","text":"The asset is not added. The name image-3 is in use.","at":"2026-12-11T09:25:47.311Z"}
```

The route:

```console
POST /@wishem/session/errors  {"text":"The wish failed."}   -> 204
POST /@wishem/session/errors  {"text":""}                   -> 400
```

## Package Impact

| Package                                    | Published | Bump  | Why                                                                                                  |
| ------------------------------------------ | --------- | ----- | ---------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-host-nodejs`           | private   | minor | The subpath `session-log`                                                                            |
| `@thrashplay/wishem-workbench-app`         | private   | minor | The classifier, the writer in the start, the route, the observer, the marks, the option `--sessions` |
| `@thrashplay/wishem-ui`                    | private   | patch | `Callout` danger, `TaskStatus` failed, and the `Field` error set `data-shown-error`                  |
| `@thrashplay/wishem` (`workbench-archive`) | private   | minor | `wishem actions`; `workbenchOptions` sets `sessions`                                                 |
| `@thrashplay/wishem-docs-check`            | private   | none  | Its test runs `render.mjs --check`; no code change                                                   |

No breaking change. No new package and no new dependency between packages.

## Rules of the tests

- The classifier tests use plain `RecordedInput` values and joined states made with the model helpers of `core`; no hub.
- The start test uses the scripted agent (`createScriptedAdapter`) and the fake image service, as `src/start.generators.guide.test.ts` does, in a temporary folder that the test removes.
- Each test that starts real processes (`src/start.session.test.ts`: the Vite server, the script processes, the fake image service) gives each wait its own limit, below the test timeout. Each limit is at least 3 times the time that the wait takes in a normal run. The test waits on a hold point (`onAssetScan`, `onStorageIdle`, a line of the log, a `fetch` answer), never on a fixed delay.
- The test stops each process in `afterEach`, also on a failure, and checks that no child process of the test stays (the check of `start.generators.guide.test.ts`).
- Each new test file with real processes runs 5 times with a pass before the task ends. The report has the result line of each run.
- The observer tests run in jsdom. They wait for the observer with `await` on a microtask or a `vi.waitFor`, never a fixed wait.
- Step 3 of the test guide has one UI test, `tests/session-errors.guide.spec.ts` of `workbench-app`. It uses a new e2e server `session-errors` (`scripts/e2e-server.ts --session-errors`), which starts the workbench with `sessions` and lets the test read the log. Only the agent that has the one UI test run runs it.
- The known session test (spec "A known session") writes the lines with `createSessionLog` and a fixed `now`, and checks the text and the JSON of `wishem actions`.

## The test guide

1. Step 1: a session in the workbench

Make a project (`wishem new /tmp/actions-guide`), start `wishem workbench /tmp/actions-guide --port 31711 --hub-port 31712` (both ports must be free: check with `ss -ltn`), send one wish, import one PNG file, change the asset, and stop the workbench. The wish, the import, and the change need a browser page. Open the address that the workbench prints in a browser that a program drives (Playwright with Chromium: `page.goto(<address>)`). Type the wish in the wish field and send it. Drop or select one PNG file in the product panel. Select the asset, and clear the box "Asset enabled" in the asset inspector (the page has no field to rename an asset; the change is the input `product/set-asset-enabled`). Result: `/tmp/actions-guide/.wishem/sessions` has one file. Its lines are `session-start`, `wish`, `import`, `asset-change`.

2. Step 2: the summary

Run `wishem actions /tmp/actions-guide`. Result: the counts 1 wish, 1 import, 1 asset change, the other kinds 0, and a time.

3. Step 3: a shown error

Start the workbench again, open the page, and add a package with the name `-bad`. Result: the form shows the error, and `wishem actions /tmp/actions-guide` (the newest session) counts 1 error with that text. The UI test `tests/session-errors.guide.spec.ts` does these steps as a program.

## Open bugs

- #1761 "The lint of workbench-archive fails before its own build": Tasks 3 and 5 run `pnpm build --filter ./nodejs/wishem/workbench-archive` before the lint of `@thrashplay/wishem`. The change does not fix the bug.
- #1931 "The example generator does not follow the error and size rules of the topic pixellab": not changed. D2 rule 4 and D3 need only the `Generation` component and the `tasks/result` input, which the bug does not change.
- #1691 "A start removes a second asset file that has the same bytes": not changed. The inputs of the start give no action (D1), so the bug has no effect on the counts.
- #1591 "No undo control for a change that no wish made": not changed. The kind undo counts only `agent/undo`; a later undo input of #1591 needs a rule in `classify.ts`.

## Risks / Trade-offs

- [A site that shows an error with no mark is not counted] → The design lists each site. A new error site needs `role="alert"`, a `danger` callout, or the mark. The guide of the workbench code says so.
- [The source IDs can change] → `SourceRoles` is one object in `start.ts`, and the start test checks a page import and a storage change.
- [A generator that does not follow the pattern gives no generation] → The guide of the agent gives the pattern, and the trial uses it.
- [Duplicate errors from two places or two tabs] → The summary counts what the page showed; the trial uses one tab.
