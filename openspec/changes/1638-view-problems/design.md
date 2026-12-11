# Design

## Context

See proposal.md, "Why". Apply this change after #1636 merges. The contract of #1636 is: the part `problems`, `Construct.problems` (`ProblemList.set(key, rows)`), `ProductProblem` and `ProblemThing` of `core`, `joinProblems(part, pageLists)` and `useProblems(port)` of `src/tools/problem-sources.ts` (D9 of #1636), and the limits `PROBLEM_LIMITS` (D10 of #1636). "Open work in the same files" of `design-record.md` names #1626 and #1637.

The current state of `workbench-app`:

- `scripts/view-files.ts`: `logRefusedViewFiles` prints one line for each refused file at the start. `viewFilesPlugin` refuses to serve a refused file and prints the same line. `productViewPairs` gives the pairs of the list; a refused file is in no pair.
- `scripts/start.ts`, `viewsListPlugin`: answers `/@wishem/product-views.json`. With `checkTransform`, it records in a set `failed` each view file that the page server cannot transform, at each request of the list and in `hotUpdate`. A save that fails, and the next save after a failure, reload the page (`full-reload`). The list does not tell the page which file failed, so the page imports the file. Vite then sends its `error` payload, and the page shows the overlay. `hmr.overlay` is `false` only with `--views`.
- `src/tools/product-views.ts`, `loadProductViews`: imports each sidecar and each view file, then calls `collectViews`. Each failure (an import or a `ViewCollectionError`) gives `error: 'The views of the product are not correct.'` for the full table, and one console line.
- `src/view-guard.tsx`: the `Boundary` of each view shows `ViewError` after a throw, and calls `onFailure(file, message)` once for each pair. Nothing records when the view draws again. `failedView(file, message)` makes a view that throws at each draw (used by `project-views.ts`).
- `collectViews` does not check that the component type of a sidecar exists. Such a view never draws, with no message.

A probe on 2026-12-08 with the Vite 8.3.4 of the workspace (`transformRequest` of a `.tsx` and a `.view.json` with a syntax error):

- `.tsx` (plugin `vite:oxc`): `message` is `Transform failed with 1 error:` and a frame with ANSI codes and a relative path. `errors[0]` has `message` (`[PARSE_ERROR] Unterminated regular expression` and the frame), `loc.line` 3 (from 1), `loc.column` 17 (from 0; the frame shows `:3:18`), and `loc.file` (absolute). The error has no `loc`.
- `.view.json` (plugin `builtin:vite-json`): `message` is `key must be a string at line 1 column 10` (both from 1). `id` is an object, not a path. No `loc`.

## Goals / Non-Goals

Goals: acceptance criteria 1 to 9 of #1638, with the changes of D5 and D9.

Non-goals: the problems of TypeScript (#1642); the views of the workbench itself and the project views (`--views`); the page of a build and the three-renderers page (#1627); the scripts (#1637); the run (#1639).

## Decisions

### D1: Two sources, one in the process and one on the page

The workbench process reports the problems that it finds in the files under the key `views` of the part `problems`: refused files and transform errors. They stay after a reload, also when no view draws. The page reports the problems that only the page knows in one page list: a sidecar that is not correct, a component type that does not exist, a view file that cannot be loaded, and a view that throws. `joinProblems` joins the two (D9 of #1636). Reason: only the process sees a refused file and the line of a transform error; only the page imports the modules and draws the views. See `design-record.md` for the options that were not taken.

### D2: The process source scans the folder

`createViewProblems` (`scripts/view-problems.ts`) scans the product views folder and calls `set('views', rows)`:

1. For each file name, in code-point order: `viewFileProblem(folder, name)`. A reason gives a `warning` row with the file and the reason. A refused file gets no transform.
2. For each other file, that is, each name that isCodeFileName('views', name) accepts and that is not a test file: `transformRequest('/@fs<folder>/<name>')` of the client environment. A failure gives an `error` row (`transformErrorRow`):
   - with `errors[0]`: the message is the first line of `errors[0].message`, with no ANSI codes (`stripVTControlCharacters`) and no leading `[<CODE>] `; the line is `loc.line`; the column is `loc.column + 1`.
   - else: the first line of `message` with no ANSI codes. A last part ` at line <n> column <m>` gives the line and the column (both from 1) and leaves the message.
   - else: no line and no column.
3. Each text of a row replaces each occurrence of `<folder>/` and `<real path of the folder>/` with nothing (D8).

Each scan calls invalidateFolder(server, folders) before its transforms, as the list request does. `startWorkbench` gives this call as the option `invalidate`.

A changed file of the folder that is not a view file or a sidecar and that has no importer in the module graph gets no update and no reload (`hotUpdate` returns `[]`). Reason: the scan transforms such files, for example `<Name>.input.json`, but the page does not import them.

The source scans when the server listens (`start()`), at each event `add`, `change`, or `unlink` of the Vite watcher for a file of the folder, and at each request of the list. One scan runs at a time. A request during a scan gives one more scan after it, not one for each request. `ProblemList.set` sends no input when the rows are equal (Task 1 of #1636). The source sends nothing after `close()`. A scan that throws prints one line `wishem: the problems of the product views cannot be read: <message>` and keeps the last rows.

The rows have no thing: a file of the folder is not always a view. A transform prints no terminal line; the terminal lines of a refused file do not change.

### D3: No overlay for a file of the product views

`viewsListPlugin` with `problems` adds a middleware in `configureServer`, before the middlewares of Vite. For a request whose path (with no query) is `/@fs<folder>/<name>` or `/@fs<real path>/<name>`, it calls `transformRequest` of the URL. On a failure it answers `500` with the text `The file has an error. See the problems panel.` and does not call `next`. Thus Vite does not call `logError`, and sends no `error` payload. On success it calls `next()`; Vite then gives the cached result. Reason: the `error` payload of a JSON file has no path (`id` is an object), so a filter of the payload cannot find the file. Criterion 7: the middleware does nothing for each other path, so a file of the workbench itself keeps the overlay.

The middleware handles only GET and HEAD; other methods call next(). It decodes the path with decodeURI after it removes the timestamp query; a URIError calls next(). It removes the query (also `?import`), compares the decoded path with `/@fs<folder>/`, and transforms it in the client environment. It answers 500 `See the problems panel` only for a transform error. ERR_LOAD_URL calls next(); ERR_DENIED_ID, ERR_CLOSED_SERVER, and ERR_OUTDATED_OPTIMIZED_DEP call next(error), as Vite does.

### D4: The list marks a pair that cannot be transformed

`productViewPairs` entries get `failed?: true` when the request of the list finds that the view file or the sidecar cannot be transformed. The existing check of `checkTransform` gives the view file; the product list also checks the sidecar. `loadProductViews` does not import the view file of a marked pair. When the sidecar can be imported, the view of the pair is `failedView(<view file>, 'The file has an error. See the problems panel.')`. When the sidecar cannot be imported, the pair is left out. The page adds no row for a marked pair: the process row has the line. `failed` is set only on the product list (when `problems` is given), not on the workbench list. The reload rule of `hotUpdate` does not change (see `design-record.md`).

### D5: The page loads each pair alone

`loadProductViews` imports each pair in its own `try`. `ProductViews` gets `loadFailed: ReadonlySet<string>`, the URLs (with no query) of the view files whose import failed. At `vite:afterUpdate`, `main.tsx` reloads the page when a changed path is in `loadFailed`, in the same way as for the set `failed` of the project views. This reload stays when #1626 merges: #1626 removes only the reload of the set `thrown`. A view file that fails gives the view `failedView(<view file>, <message>)` and one row: `error`, the view file, the message `The view file cannot be loaded: <first line of the error>`, the thing of D8. When the sidecar of an unmarked pair fails to import, the pair is left out and gives one row: `error`, the sidecar, the first line of the error. Then `collectViews` runs once on the full set. A `ViewCollectionError` keeps the behavior of `main`: the full table fails with `The views of the product are not correct.` on the stage. It also gives one row for each name of `error.files`: `error`, the sidecar, the message of the error with no leading `wishem: `, and the thing of D8. A failure of the list (a status, a body that is not correct) gives one row with no file: `The list of the product views cannot be read.` A module that throws when it loads during a hot update keeps the last picture: Vite does not apply the update. Its row comes at the next load of the page. A repair save of a file in `loadFailed` reloads the page.

Change of criterion 2 of #1638: `collectViews` accepts a sidecar that names a component type that does not exist, so that case gives no stage message. D7 gives its row. The step of a `ViewCollectionError` uses a sidecar whose `props` is not a map.

### D6: The view guard keeps a failure list

`createViewFailures()` (`src/view-failures.ts`) holds one failure for each `Boundary` that shows `ViewError` now. `guardViews(table, onFailure, failures)` gives the list to each boundary of the table:

- `componentDidCatch`: `failures.add(this, { file, componentType, message })`. The message is the first line of the error.
- `componentDidMount` and `componentDidUpdate` with `failed` false: `failures.remove(this)`. React calls them only after the view drew with no throw.
- `componentWillUnmount`: `failures.remove(this)`.
- A view made by `failedView` is not added: its row comes from D4 or D5. `failedView` records each view that it makes in a `WeakSet`.

`current()` gives one failure for each distinct triple (file, component type, message), at most 100, and the same array object until a change. The list calls its listeners in a microtask after a change, once for each microtask. The page reads it with `useSyncExternalStore`. A failure leaves when no boundary holds it: the view drew again, its entity left the stage, or the stage stopped.

This works with and without #1626. Without it, a save of a view that threw reloads the page, and the new list is empty. With it, React Fast Refresh mounts a new boundary; the old one unmounts, and the new one draws.

### D7: A component type that does not exist

`viewProblemRows` gives one `error` row for each view of the table for whose component type no definition has the id (`definitions` of the part `product`): the sidecar file, the message `The sidecar <sidecar> names the component type <ID>, which does not exist.`, and the thing of D8. No part `product` gives no such row.

### D8: The thing, the file, and the paths

- The file of each row is the name in the product views folder, for example `Count.tsx`.
- The thing of a page row is `{ kind: 'view', view: <view file>, componentType, label }`. The label is `View <base name>`, then ` · <label of the component type>` when the part `product` has it, for example `View Count · Counter`.
- No text of a row holds an absolute path. The process source replaces the folder (D2). `ProductViews.prefix` is the `/@fs<folder>/` part of the URLs of the list; `viewProblemRows` replaces `<origin><prefix>` and `<prefix>` with nothing in each text of a page row.
- The page list cuts each message to `PROBLEM_LIMITS.message` characters with `…`.

### D9: The test product

The mode `--view-problems` of `scripts/e2e-server.ts` copies the sample product, as `--run` does, to the folders `.e2e-view-problems-{product,scripts,views,model}/`, which the server removes when it stops. The sample product has three views (`Count`, `Sprite`, `ClearColor`) and runs on the stage. Change of the text of #1638 ("a new product with two views"): see `design-record.md`.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private).

```ts
// scripts/view-problems.ts (new)
export interface ViewProblems {
  /** Scans now, and after each change of the folder that `watch` gives. */
  start(): Promise<void>
  /** Asks for one scan. Resolves after the scan that covers the request. */
  scan(): Promise<void>
  close(): void
}
export interface ViewProblemsOptions {
  folder: string
  set: (rows: readonly ProductProblem[]) => Promise<void> | void
  /** Calls `invalidateFolder(server, folders)`; each scan calls it before its transforms. */
  invalidate: () => void
  /** Rejects with the error of the page server. */
  transform: (url: string) => Promise<unknown>
  watch: (listener: (file: string) => void) => () => void
  log: (line: string) => void
}
export const createViewProblems: (options: ViewProblemsOptions) => ViewProblems
export const transformErrorRow: (folders: readonly string[], name: string, error: unknown) => ProductProblem
export const refusedRow: (folders: readonly string[], name: string, reason: string) => ProductProblem
/**
 * The middleware of D3. The middleware handles only GET and HEAD; other methods call next(). It decodes the path with decodeURI after it removes the timestamp query; a URIError calls next(). It removes the query (also `?import`), compares the decoded path with `/@fs<folder>/`, and transforms it in the client environment. It answers 500 `See the problems panel` only for a transform error. ERR_LOAD_URL calls next(); ERR_DENIED_ID, ERR_CLOSED_SERVER, and ERR_OUTDATED_OPTIMIZED_DEP call next(error), as Vite does.
 */
export const productViewsMiddleware: (
  folders: readonly string[],
  transform: (url: string) => Promise<unknown>,
) => (request: IncomingMessage, response: ServerResponse, next: (error?: unknown) => void) => void

// scripts/view-files.ts
export interface ProductViewPair {
  sidecar: string
  view: string
  /** The view file or the sidecar cannot be transformed. */
  failed?: true
}

// scripts/start.ts (not exported): viewsListPlugin gets `problems?: ViewProblems` (D2, D3, D4)

// src/view-failures.ts (new)
export interface ViewFailure {
  file: string
  componentType: Id
  message: string
}
export interface ViewFailures {
  add(owner: object, failure: ViewFailure): void
  remove(owner: object): void
  current(): readonly ViewFailure[]
  subscribe(listener: () => void): () => void
}
export const createViewFailures: () => ViewFailures

// src/view-guard.tsx
export const guardViews: (table: ViewTable, onFailure?: OnFailure, failures?: ViewFailures) => ViewTable
export const isFailedView: (view: unknown) => boolean

// src/tools/product-views.ts
export interface ProductViews {
  views: ViewTable
  error?: string
  /** Rows of D5, with no absolute path. */
  problems: readonly ProductProblem[]
  /** The `/@fs<folder>/` part of the URLs of the list. */
  prefix?: string
  /** The URLs (with no query) of the view files whose import failed (D5). */
  loadFailed: ReadonlySet<string>
}

// src/tools/view-problems.ts (new)
export const viewProblemRows: (input: {
  productViews: ProductViews | undefined
  failures: readonly ViewFailure[]
  product: Model | undefined
  origin: string
}) => ProductProblem[]
export const useViewProblems: (
  port: PagePort | undefined,
  productViews: ProductViews | undefined,
  failures: ViewFailures | undefined,
) => readonly ProductProblem[]

// src/tools/problem-sources.ts (changed interface of #1636)
export const useProblems: (
  port: PagePort,
  pageLists?: readonly (readonly ProductProblem[])[],
) => readonly ProductProblem[]

// src/Page.tsx: PageProps gets `viewFailures?: ViewFailures`
```

When #1626 merged first, `ProductViews` has no `urls`; do not add it again.

## Data model

New: `ViewFailure`, `ViewFailures`. Changed: `ProductViews` (`problems`, `prefix`, `loadFailed`), `ProductViewPair` (`failed`).

```mermaid
classDiagram
  class ViewFailures {
    add(owner, failure)
    remove(owner)
    current()
  }
  class ViewFailure {
    file
    componentType
    message
  }
  class ProductViews {
    views
    error?
    problems
    prefix?
    loadFailed
  }
  class ProductProblem
  ViewFailures "1" --> "*" ViewFailure
  ProductViews "1" --> "*" ProductProblem
  ViewFailure ..> ProductProblem : viewProblemRows
```

## The flow

```mermaid
sequenceDiagram
  participant D as Designer
  participant V as Page server (Vite)
  participant S as View problems
  participant L as Problem list
  participant P as Page
  D->>V: saves Count.tsx with a syntax error
  V->>S: watcher change
  S->>V: transformRequest (fails)
  S->>L: set('views', rows)
  L-->>P: part problems (link)
  V->>P: full-reload (hotUpdate, as before)
  P->>V: GET product-views.json
  V-->>P: Count pair with failed: true
  P->>P: failedView for Count, no import
  Note over P,V: a request of a failed file gets 500, no overlay
  D->>V: saves a repair
  V->>S: watcher change
  S->>L: set('views', [])
  V->>P: full-reload
  P->>P: Count draws
```

## Failure modes

| Failure                                        | Behavior                                                 | Recovery                         |
| ---------------------------------------------- | -------------------------------------------------------- | -------------------------------- |
| Saves during a scan                            | One more scan after it                                   | The last scan wins               |
| A scan throws (the folder is removed)          | One terminal line; the last rows stay                    | The next event of the folder     |
| `set` is refused (`invalid`)                   | The rule of D3 of #1636 (`onRefused`, one message row)   | The next scan                    |
| A page imports a failed file (a race)          | `500` and no overlay; D5 gives a failed view and one row | The next save reloads the page   |
| A view throws in many entities                 | One row for each distinct message                        | Each boundary removes its own    |
| A sidecar and a view module of one pair change | Two watcher events; scans are serialized and idempotent  | No duplicate input (`set` equal) |

## Examples

The terminal does not change. A session with the product views folder `/tmp/game/views` and a symbolic link `Leak.tsx`:

```
wishem: product views /tmp/game/views
wishem: /tmp/game/views/Leak.tsx is refused, so the view does not run: Leak.tsx: the file is not state: it is not a regular file
```

The part after a save of a `Count.tsx` with a syntax error at line 3:

```json
{
  "views": [
    {
      "severity": "warning",
      "message": "Leak.tsx: the file is not state: it is not a regular file",
      "source": "view",
      "file": "Leak.tsx"
    },
    {
      "severity": "error",
      "message": "Unterminated regular expression",
      "source": "view",
      "file": "Count.tsx",
      "line": 3,
      "column": 18
    }
  ]
}
```

A page row of a view that throws:

```json
{
  "severity": "error",
  "message": "Cannot read properties of undefined (reading 'value')",
  "source": "view",
  "file": "Count.tsx",
  "thing": { "kind": "view", "view": "Count.tsx", "componentType": "ct_6af38bd9-…", "label": "View Count · Counter" }
}
```

An error case: `GET /@fs/tmp/game/views/Count.tsx` while the file has the error gives `500` with `The file has an error. See the problems panel.`

## UI

No new component and no new token. The rows use the panel of #1636. The stage uses `ViewError` in the place of a view that cannot be loaded. The group `problems` gets the specimen "Problems, views": one row of each kind of this change (a warning of a refused file; an error with a line and no thing; an error with the thing `View Count · Counter`). Light and dark, and the narrow rules of #1636, apply.

## Package Impact

| Package                              | Published | Bump  | Why                                                                       |
| ------------------------------------ | --------- | ----- | ------------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | private   | minor | the view problems, no overlay for product views, per-pair load, the guard |
| `@thrashplay/wishem`                 | private   | patch | `wishem workbench` shows the problems of the views                        |
| `@thrashplay/wishem-three-renderers` | private   | patch | depends on workbench-app                                                  |
| `@thrashplay/wishem-docs-check`      | private   | patch | depends on workbench-app                                                  |

## Rules of the tests

- Each time limit is at least 3 times the expected time. Each wait has its own limit, less than the timeout of the test. A test with real processes kills each process that it starts, also on a failure.
- Each new or changed test with real processes or a browser runs 5 times: 3 plain, 2 with `under-load.mjs`. The report gives each result line.
- A test that was written after its code is broken once on purpose, and the report gives the failing run.
- No absolute path in a row: each test of a row checks that no text of the row holds the temporary folder or the folder of the fixture.
- A test of a repair uses a broken text that differs from the repaired text, and checks that the row leaves and the view draws.

## The test guide

Each step is an automated test. The results are the results after the change.

1. The process source in a real workbench.
2. The views in the browser.
3. The workbench views keep the overlay.
4. The style guide.

### Step 1: the process source in a real workbench

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.view-problems.test.ts` (new). `startWorkbench` with a copy of the sample product, `--product-views` of a temporary folder, port 0. Each wait for the part has a limit of 5 s (expected 1 s); timeout 60 s.

- A symbolic link `Leak.tsx` before the start: the part `views` has one `warning` with the file `Leak.tsx`. Remove the link: the key `views` leaves.
- Save `Count.tsx` with the broken text `export default function A() {\n  const x = 1\n  return <div>{x</div>\n}\n`: one `error` with the file `Count.tsx`, the message `Unterminated regular expression`, line 3, and column 18. `GET` of `product-views.json` gives the pair of `Count` with `failed: true`. `GET /@fs<folder>/Count.tsx` gives `500`.
- Restore `Count.tsx` first. Save `Count.view.json` with `{ "a": 1,, }`: one `error` with the file `Count.view.json`, line 1, column 10.
- Save the original files: the key `views` leaves, and the pair has no `failed`.
- No text of the part holds the temporary folder.

### Step 2: the views in the browser

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=view-problems` (new file `tests/view-problems.guide.spec.ts`). Start `play`, then pause it, as `tests/run.guide.spec.ts` does. Each save waits 5 s for the panel or the stage (expected 1 s); timeout 90 s. Each test restores the files in `finally`.

- 2.1: Add a symbolic link `Leak.tsx`: the tab `Problems` shows `1 warning`; a row `Warning` with the file `Leak.tsx`.
- 2.2: Save `Count.view.json` with `"props": 5` (the keeper of the prop maps fills a sidecar with no `props`): the stage shows `The views of the product are not correct.`, and a row `Error` with the file `Count.view.json` and the message of the sidecar.
- 2.3: Save `Count.view.json` with a component type `ct_missing`: a row `Error` with the message `The sidecar Count.view.json names the component type ct_missing, which does not exist.`; the views `Sprite` and `ClearColor` draw.
- 2.4: Save `Count.tsx` with the broken text of step 1: a row `Error` with `Count.tsx` and `3:18`; the page has no element `vite-error-overlay`; the stage shows `The view Count.tsx cannot be drawn.`; the button `Step` works.
- 2.5: Save the repair: the row leaves, and the stage shows `Count` with no reload by hand.
- 2.6: Save a `Count.tsx` that reads a property of `undefined`: the stage shows the error box, and a row with `Count.tsx`, the thing `View Count · Counter`, and the message.
- 2.7: Save the repair: the row leaves when the stage draws `Count`.
- 2.8: Save a `Count.tsx` whose module throws `Error('boom')` when it loads, and reload the page: a row with `Count.tsx` and `The view file cannot be loaded: boom`; the stage shows the error box of `Count`, and `Sprite` and `ClearColor` draw. Save the repair: the page loads again, the row leaves, and the stage shows `Count`.
- 2.9: No text of the panel holds the folder of the copy.

### Step 3: the workbench views keep the overlay

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/view-problems.test.ts -t "productViewsMiddleware"`: a request of `/src/views/AppBar.tsx` and of a `/@fs` path outside the product views folder calls `next` with no transform; a request of a failed file of the folder answers `500` and does not call `next`. Then `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=project-views` passes with no change of a test.

### Step 4: the style guide

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide --grep "problems"`: the screenshots of the group `problems` match, in light and dark, and axe finds no violation.

## Risks / Trade-offs

- [A scan transforms each view file at each save] → A product has few views; Vite caches each result that did not change.
- [The middleware transforms a file before Vite does] → Vite gives the cached result; a failure stops one request only.
- [The `errors` shape of Vite 8 changes] → `transformErrorRow` falls back to the first line of `message`; the test of step 1 fails on a change of the line.
- [A reload after a failed save loses page state] → The rule of `main`, unchanged; see `design-record.md`.

## Migration Plan

No migration. Each start begins with the part `{}`.
