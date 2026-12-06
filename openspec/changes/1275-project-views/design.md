# Design

## Context

See proposal.md for the reason. The goals, the non-goals, the alternatives, the state of `main`, and the other work are in `design-record.md`.

On `main`, `src/main.tsx` draws the page with one table of views: `collectAppViews()` of `src/views.ts` (an eager `import.meta.glob` of `src/views/`). The stage gets the views of the product from `loadProductViews` (`src/tools/product-views.ts`), which fetches `/@wishem/product-views.json` and imports each file through `/@fs/<path>`. `productViewsPlugin` of `scripts/start.ts` answers the list, clears the cached transforms of the folder, and reloads the page when a file is added or removed. A saved change of a product view goes through the hot update of Vite (React Refresh). `--views` (default `src/views/` of the package) goes to the code storage, the tool server, the generator, and `viewFilesPlugin`, but not to the page. No part of the page catches an error of a view.

## Decisions

### D1. Two sets of views: built-in and project

The **built-in views** are the files of `src/views/`, bundled as now. The **project views** are the files of the `--views` folder when that folder is not `src/views/` of the package (compare the real paths). The page draws one table: the built-in table, in which each project view replaces the built-in view of its component type (`mergeViews`). Reason: the part `code` holds the `--views` folder, so a project view is the state; a project with no view of `AppBar` still gets the built-in app bar. With no `--views`, the list is empty and the page is the same as on `main`. A `--views` folder that does not exist gives an empty list, no `fs.allow` entry, and the line `wishem: the workbench views folder <path> does not exist` in place of the line of D2. The start does not fail.

### D2. The list of the project views

A second use of the plugin of the product views. Make one factory `viewsListPlugin({ path, folder, list })` in `scripts/start.ts`; `productViewsPlugin` keeps its behavior through it. The list of the project views is `/@wishem/workbench-views.json`, made by `workbenchViewList(folder)` in `scripts/view-files.ts`: one entry for each sidecar that `viewFileProblem` accepts, with `view: null` and `problem` when the view file is missing or refused. A refused sidecar has no entry (the start already logs its line). The project folder and `realpathSync(folder)` are added to `server.fs.allow` (Vite checks the real path of a file, so a symbolic link to a folder outside the workspace needs its real path), and `resolve.dedupe: ['react', 'react-dom']` is set when there is a product views folder or a project views folder. The `start` script prints `wishem: workbench views <path>` for a project folder.

### D3. Each project view loads alone

`loadProjectViews` (`src/tools/project-views.ts`) fetches the list (404 or an empty list gives an empty table), then for each entry imports the sidecar and the view file and calls `collectViews` with that one pair. A failure of one pair (an import that fails, a `ViewCollectionError`, a `null` view) gives a **failed entry**: the component type of the sidecar when its JSON has a `componentType` text, `props: {}`, and a view that throws the message (`failedView`). A sidecar with no component type gives one `console.error` and no entry. Two pairs with the same component type give one failed entry with the message of `collectViews` for two sidecars. `loadProductViews` keeps its behavior (one failure stops all product views, the stage shows `The views of the product are not correct.`).

### D4. The guard: an error boundary for each view

`guardViews(table)` (`src/view-guard.tsx`) gives a table in which each view is wrapped in a class component with `getDerivedStateFromError`. An error draws `ViewError` with the sidecar's view file name and the message, and `componentDidCatch` writes `wishem: the view <file> failed: <message>` to the console. The boundary resets when a field prop differs (shallow compare of the props without `wishem`, because `ViewHost` makes a new props object at each draw) or when the view function changes. The guard writes the console line once for each pair of view file and message. `guardViews` keeps one wrapper component for each `CollectedView` (a `WeakMap`), so an entry that did not change keeps its component and its state when `main.tsx` draws the second table. The guard also calls an optional `onFailure(file, message)` once for each new pair. `src/main.tsx` draws `guardViews(mergeViews(builtIn, project), onFailure)`, passes `onCaughtError` to `createRoot` that drops the errors that the guard reported (React 19 would log each of them again), and draws one hidden `role="status"` element that says `The view <file> cannot be drawn.` for each `onFailure` call. The guard covers the built-in views too. `renderer-react` does not change, so a product build does not change. A view of a held entity is a prop of its holder; its own wrapper catches its own error.

### D5. A change of a project view

A saved view file goes through the hot update of Vite, as a product view does (React Refresh; a view that now throws is caught by D4, and React Refresh retries a failed boundary after the next save). The plugin reloads the page on `add` and `unlink` of a view file or a sidecar, and on `change` of a sidecar. The check of a view file is in the `hotUpdate` hook of the plugin, because the hook runs after Vite invalidates the module (a `change` listener of the watcher can read the cached transform of the old file). On a change of a view file in the folder, the hook calls `server.transformRequest` for it; when the transform fails (syntax, an import that cannot resolve), the hook sends `full-reload` and returns `[]`, so that D3 shows the error state. The plugin keeps the set of the files whose last check failed; the next change of such a file that passes also sends `full-reload`, because the page holds a failed entry for it and no module to update. A request of the list also checks each view file and fills that set, so a file that was broken before the first page load is in it. The check (`checkTransform`) runs for the project views and for the product views; a broken product view reloads the page into the message of the stage. The page server sets `server.hmr.overlay: false` only when the start has a project views folder, so that the overlay of Vite does not cover the error state; the terminal and the console keep the error. With no project folder, the overlay shows the errors of the page source as on `main`.

A failed entry of a render error (D4) has a module, so React Refresh updates it. A failed entry of a load (D3) is not the module, so a hot update of its file changes nothing on the page. Thus `src/main.tsx` listens to `vite:afterUpdate` (`import.meta.hot`), and reloads the page when an updated path is the view file or the sidecar of a failed entry of the project table (for example, a view file with no default export that a person corrects).

### D6. The e2e servers

Each e2e server removes `.e2e-<mode>-wb-views/` and makes it again empty before the start (`rm` with `recursive: true, force: true` of that one path, which is built from the fixed mode names), and copies no file of `src/views/` into it. An earlier run can leave files there (the server deletes nothing), and a stale `AppBar.tsx` would replace the built-in app bar. The mode `--project-views` does the same for its own `.e2e-project-views-views/` and `-model/` folders. Reason: with D1 a copy of `AppBar.tsx` replaces the built-in view and fails, because it imports `../components/AppBar.js`. The empty folder still keeps each rewind out of `src/views/`.

## Interfaces

All in `@thrashplay/wishem-workbench-app` (private). No package exports them.

```ts
// scripts/view-files.ts
export interface WorkbenchViewEntry {
  sidecar: string // `/@fs/<absolute path>`
  view: string | null
  problem?: string // why `view` is null
}
export const workbenchViewList: (folder: string) => Promise<WorkbenchViewEntry[]>

// scripts/start.ts (not exported)
const viewsListPlugin: (options: {
  path: '/@wishem/product-views.json' | '/@wishem/workbench-views.json'
  folder: string | undefined
  list: (folder: string) => Promise<unknown[]>
  checkTransform: boolean // D5, true for the project views and the product views
}) => Plugin

// src/tools/project-views.ts
export interface LoadProjectViewsOptions {
  fetch?: typeof fetch
  load?: (url: string) => Promise<unknown>
}
export interface ProjectViews {
  views: ViewTable
  /** The `/@fs/` paths of the sidecars and view files of the failed entries (D5). */
  failed: ReadonlySet<string>
}
export const loadProjectViews: (options?: LoadProjectViewsOptions) => Promise<ProjectViews>

// src/view-guard.tsx
export const failedView: (file: string, message: string) => ComponentType<ViewProps>
export const mergeViews: (builtIn: ViewTable, project: ViewTable) => ViewTable
export const guardViews: (table: ViewTable, onFailure?: (file: string, message: string) => void) => ViewTable

// src/components/ViewError.tsx
export interface ViewErrorProps {
  file: string // for example `Note.tsx`
  message: string
}
export const ViewError: (props: ViewErrorProps) => JSX.Element
```

## Sequence

```mermaid
sequenceDiagram
  participant P as Page (main.tsx)
  participant S as Workbench process (Vite)
  participant F as --views folder
  P->>S: GET /@wishem/workbench-views.json
  S->>F: read the names, viewFileProblem
  S-->>P: { views: [{ sidecar, view, problem? }] }
  loop each entry
    P->>S: import /@fs/.../Note.view.json and Note.tsx
    alt the import fails or collectViews throws
      P->>P: failed entry (failedView)
    end
  end
  P->>P: guardViews(mergeViews(builtIn, project)), draw
  Note over F,S: a person saves Note.tsx
  S->>S: hotUpdate: transformRequest(Note.tsx)
  alt the transform passes
    S-->>P: hot update (React Refresh)
  else it fails
    S-->>P: full-reload
  end
```

## Examples

```text
$ node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/t1275/model --no-scripts --views /tmp/t1275/views
wishem: model /tmp/t1275/model
wishem: workbench views /tmp/t1275/views
wishem: link at ws://127.0.0.1:4747/link
wishem: tool server at http://127.0.0.1:41873/mcp
wishem: workbench at http://127.0.0.1:5173/
```

`GET /@wishem/workbench-views.json`, with `Lamp.tsx` missing:

```json
{
  "views": [
    { "sidecar": "/@fs/tmp/t1275/views/Lamp.view.json", "view": null, "problem": "Lamp.tsx does not exist." },
    { "sidecar": "/@fs/tmp/t1275/views/Note.view.json", "view": "/@fs/tmp/t1275/views/Note.tsx" }
  ]
}
```

With no project folder, or a folder that does not exist: `{ "views": [] }`. The browser console of a view that throws: `wishem: the view Note.tsx failed: The note is broken.`

## UI

**Option.** The error state is in the place of the picture, so the person sees which component failed, and the page keeps its layout. It reuses `Callout` (`danger`); no new token. A banner at the top of the page was rejected (see `design-record.md`).

```text
┌─ (danger rule) ───────────────────────────────────────────┐
│ The view Note.tsx cannot be drawn.                (bold)  │
│ The note is broken.                                       │
└───────────────────────────────────────────────────────────┘
```

**Component.** `ViewError` of the catalog: a `div` with `role="group"`, `aria-label` = the title, and the margin `mx-4 my-2`, around `Callout variant='danger' title=...`. The message is the first line, cut at 300 characters with `…`, in `font-mono text-sm`. Each component of a failed type shows one `ViewError`.

**States.** Error is the only state. No loading state: until the list loads, the page draws the built-in views (D1). No empty or disabled state. Light and dark come from the tokens.

**Keyboard and focus.** No control and no tab stop. The focus does not move to it. `ViewError` has no live region: a page with many components of one type would say the same error many times. The page has one hidden `role="status"` element (class `sr-only`) that says `The view <file> cannot be drawn.` once for each new pair of file and message, so a render error after a save has a notice for a screen reader.

**Narrow viewport.** `Callout` has `break-words`; the file name and the message wrap at 320 pixels with no horizontal scroll.

**Style guide.** A new group `views` (test id `components-views-<theme>`) in `src/style-guide/sections/Components.tsx` (a new file `sections/components/ViewSpecimens.tsx`) with the specimens of the spec `wishem/design-system/component-catalog`. New baselines `components-views-{light,dark}.png`. The group is new, so no other screenshot moves.

## Security

A project view runs in the page as a built-in view and as a product view of the stage run: same origin, same JavaScript realm. It can read the DOM of the page, open a link at `/link` (the link refuses the code and package inputs of a page client), call each route of the page server (for example `/import`, and the routes of #950), and use the network of the browser. The code of a project view can also read the keys that a person types into the Settings panel of #950, and can set or remove a secret through its routes. A product view on the stage has the same reach on `main`, so the change gives no new reach to the code of a project. A follow-up issue is proposed for the isolation of views (for example, a sandboxed frame). The page server serves one more folder (`--views`) through `/@fs/`, and `viewFilesPlugin` still refuses a file that the part `code` does not hold. The list route takes no input, and it is behind the host check and the CORS rule of Vite, as the list of the product views is. `/@fs/` checks the real path of a file against `fs.allow`. `renderer-react`, `product-build`, and the product page do not change: a product view in a product build reaches what it reaches on `main`. Difference: on `main`, `--views` gave a folder whose code never ran in the page; now its code runs there.

## Failure Modes

| Failure                                            | Behavior                                                  | Recovery                           |
| -------------------------------------------------- | --------------------------------------------------------- | ---------------------------------- |
| The list gives 404 or is not JSON                  | console line; built-in views only                         | the next page load                 |
| One import fails, or `collectViews` throws         | `ViewError` for that type; other views draw               | save the file; the page reloads    |
| A sidecar with no `componentType`                  | console line; no picture                                  | correct the sidecar                |
| A view throws while it draws                       | `ViewError`; console line                                 | save the file, or change a field   |
| A view throws at the top level during a hot update | the old view stays (React Refresh gives no event)         | the next page load shows the error |
| The transform check fails                          | `full-reload`; `ViewError` after the load                 | save a correct file                |
| A product view is broken                           | `full-reload`; the stage shows its message                | save a correct file                |
| A file of the page source is broken                | the overlay of Vite shows it (the overlay is on)          | save a correct file                |
| The `--views` folder does not exist                | empty list; the line of the missing folder                | restart with the folder            |
| The folder is removed while the server runs        | the list throws; the middleware gives 500; built-in views | restart with a folder              |

Each list request and each load reads the files again, so they are idempotent.

## Package Impact

| Package                            | Published or private | Bump  | Why                                                                    |
| ---------------------------------- | -------------------- | ----- | ---------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app` | private              | minor | changeset 1: the project views on the page (list, load, merge, reload) |
| `@thrashplay/wishem-workbench-app` | private              | minor | changeset 2: the guard, the notice, and `ViewError`                    |
| `@thrashplay/wishem-docs-check`    | private              | patch | changeset 3: the architecture document (component diagram of the page) |

One changeset for each row (one change each). The e2e folders and modes need none (tests only). No published package changes. `renderer-react`, `product-build`, and `workbench-archive` do not change; the final review runs the checks of the dependents of `workbench-app` (`...@thrashplay/wishem-workbench-app`).

## The test guide

The expected results are the results after the change. The fixture is `workbench-app/tests/fixtures/project-views/`: `model/` (the definition of `AppBar` of the base workbench, the component types `Note` with the text field `text` and `Lamp` with no field, and `state.json` with the app bar `Wishem`, one `Note` with `First note`, and one `Lamp`), `views/` (`Note.view.json` and `Note.tsx`, which draws `<p>Note: {text}</p>`), and `extra/` (`Lamp.view.json` and `Lamp.tsx`, which draws `Lamp is on`; `AppBar.view.json` and `AppBar.tsx`, which draws `Project bar`). `tests/project-views-link.ts` takes a `MARK` and rewinds through a client of the link: `node nodejs/wishem/workbench-app/tests/project-views-link.ts <link> mark` prints the sequence number, and `... rewind <seq>` rewinds.

1. Copy the fixture to `/tmp/t1275/`. Run `node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/t1275/model --no-scripts --views /tmp/t1275/views`. The terminal shows the lines of the Examples.
2. Open the page. It shows the app bar `Wishem` and `Note: First note`. Nothing shows for `Lamp`.
3. In `Note.tsx`, change `Note:` to `Memo:` and save. The page shows `Memo: First note`, and the page does not load again.
4. Make the view throw `new Error('The note is broken.')` and save. The place of the note shows `The view Note.tsx cannot be drawn.` and `The note is broken.`; the console has `wishem: the view Note.tsx failed: The note is broken.`. Rename the title to `Bench` in the app bar: it shows `Bench`.
5. Copy `Note.tsx` of the fixture over it. The page shows `Note: First note`.
6. Add `import 'not-a-package'` to `Note.tsx` and save. The page loads again, shows the error state of `Note.tsx` and the app bar, and no overlay of Vite. Remove the line: the page loads again and shows `Note: First note`.
7. Copy `extra/Lamp.view.json` and `extra/Lamp.tsx` into the folder. The page loads again and shows `Lamp is on`. Remove `Lamp.tsx`: the page loads again and shows `The view Lamp.tsx cannot be drawn.` with the reason. Remove `Lamp.view.json`: nothing shows for `Lamp`, and no error.
8. Copy `extra/AppBar.view.json` and `extra/AppBar.tsx`. The page shows `Project bar` in the place of the app bar. Remove both: the app bar `Bench` shows.
9. Run `... project-views-link.ts <link> mark`. In `Note.tsx`, change `Note:` to `Memo:`; the page shows `Memo: First note`. Run `... rewind <seq>`. `Note.tsx` has its first bytes again, and the page shows `Note: First note` with no action.

Automated tests (limits in `tasks.md`, Task 3): the e2e mode `--project-views` (port 4207, in the `modeName` chain, folders `.e2e-project-views-{model,views,wb-views}/`, no scripts) and two Playwright specs, `project-views.guide.spec.ts` (steps 2 to 5 and 8) and `project-views-files.guide.spec.ts` (steps 6, 7, and 9). A spec proves "does not load again" with a mark on `window` that a load clears. Task 1 tests the list, the line, and the files with real processes (`src/start.project-views.test.ts`) on Node.js 24 and 26.
