# Design

## Context

See proposal.md for the reason. The goals, the non-goals, the alternatives, the state of `main`, and the other work are in `design-record.md`.

On `main`, `src/main.tsx` draws the page with one table of views: `collectAppViews()` of `src/views.ts` (an eager `import.meta.glob` of `src/views/`). The stage gets the views of the product from `loadProductViews` (`src/tools/product-views.ts`), which fetches `/@wishem/product-views.json` and imports each file through `/@fs/<path>`. `productViewsPlugin` of `scripts/start.ts` answers the list, clears the cached transforms of the folder, and reloads the page when a file is added or removed. A saved change of a product view goes through the hot update of Vite (React Refresh). `--views` (default `src/views/` of the package) goes to the code storage, the tool server, the generator, and `viewFilesPlugin`, but not to the page. No part of the page catches an error of a view.

The components of the catalog are in `src/components/`, and the token values and the Tailwind entry are in `src/styles/` (`tokens.css`, `theme.css`). Tailwind scans the Vite root (`workbench-app`) with no git-ignored file, and no folder outside it. A project view has no `node_modules`, so it cannot import a component of the page. The owner decided the import name in [Question #1278](https://github.com/twin-digital/opus/issues/1278): `@thrashplay/wishem-ui` (D7 to D9).

## Decisions

### D1. Two sets of views: built-in and project

The **built-in views** are the files of `src/views/`, bundled as now. The **project views** are the files of the `--views` folder when that folder is not `src/views/` of the package (compare the real paths). The page draws one table: the built-in table, in which each project view replaces the built-in view of its component type (`mergeViews`). With no `--views`, the list is empty and the page is the same as on `main`. A `--views` folder that does not exist gives an empty list, no `fs.allow` entry, and the line `wishem: the workbench views folder <path> does not exist`; the start does not fail. A project folder prints `wishem: workbench views <path>`.

### D2. The list of the project views

A second use of the plugin of the product views. Make one factory `viewsListPlugin({ path, folder, list })` in `scripts/start.ts`; `productViewsPlugin` keeps its behavior through it. The list of the project views is `/@wishem/workbench-views.json`, made by `workbenchViewList(folder)` in `scripts/view-files.ts`: one entry for each sidecar that `viewFileProblem` accepts, with `view: null` and `problem` when the view file is missing or refused. A refused sidecar has no entry (the start already logs its line). The project folder and `realpathSync(folder)` are added to `server.fs.allow` (Vite checks the real path of a file, so a symbolic link to a folder outside the workspace needs its real path), and `resolve.dedupe: ['react', 'react-dom']` is set when there is a product views folder or a project views folder.

### D3. Each project view loads alone

`loadProjectViews` (`src/tools/project-views.ts`) fetches the list (404 or an empty list gives an empty table), then for each entry imports the sidecar and the view file and calls `collectViews` with that one pair. A failure of one pair (an import that fails, a `ViewCollectionError`, a `null` view) gives a **failed entry**: the component type of the sidecar when its JSON has a `componentType` text, `props: {}`, and a view that throws the message (`failedView`). A sidecar with no component type gives one `console.error` and no entry. Two pairs with the same component type give one failed entry with the message of `collectViews` for two sidecars. `loadProductViews` keeps its behavior (one failure stops all product views, the stage shows `The views of the product are not correct.`).

### D4. The guard: an error boundary for each view

`guardViews(table)` (`src/view-guard.tsx`) gives a table in which each view is wrapped in a class component with `getDerivedStateFromError`. An error draws `ViewError` with the sidecar's view file name and the message, and `componentDidCatch` writes `wishem: the view <file> failed: <message>` to the console. The boundary resets when a field prop differs (shallow compare of the props without `wishem`, because `ViewHost` makes a new props object at each draw) or when the view function changes. The guard writes the console line once for each pair of view file and message. `guardViews` keeps one wrapper component for each `CollectedView` (a `WeakMap`), so an entry that did not change keeps its component and its state when `main.tsx` draws the second table. The guard also calls an optional `onFailure(file, message)` once for each new pair. `src/main.tsx` draws `guardViews(mergeViews(builtIn, project), onFailure)`, passes `onCaughtError` to `createRoot` that drops the errors that the guard reported (React 19 would log each of them again), and draws one hidden `role="status"` element that says `The view <file> cannot be drawn.` for each `onFailure` call. The guard covers the built-in views too. `renderer-react` does not change, so a product build does not change. A view of a held entity is a prop of its holder; its own wrapper catches its own error.

### D5. A change of a project view

A saved view file goes through the hot update of Vite, as a product view does (React Refresh; a view that now throws is caught by D4, and React Refresh retries a failed boundary after the next save). The plugin reloads the page on `add` and `unlink` of a view file or a sidecar, and on `change` of a sidecar. The check of a view file is in the `hotUpdate` hook of the plugin, because the hook runs after Vite invalidates the module. On a change of a view file in the folder, the hook calls `server.transformRequest` for it; when the transform fails (syntax, an import that cannot resolve), the hook sends `full-reload` and returns `[]`, so that D3 shows the error state. The plugin keeps the set of the files whose last check failed; the next change of such a file that passes also sends `full-reload`, because the page holds a failed entry for it and no module to update. A request of the list also checks each view file and fills that set, so a file that was broken before the first page load is in it. The check (`checkTransform`) runs for the project views and for the product views; a broken product view reloads the page into the message of the stage. The page server sets `server.hmr.overlay: false` only when the start has a project views folder, so that the overlay of Vite does not cover the error state; the terminal and the console keep the error. With no project folder, the overlay shows the errors of the page source as on `main`.

A failed entry of a render error (D4) has a module, so React Refresh updates it. A failed entry of a load (D3) is not the module, so a hot update of its file changes nothing on the page. Thus `src/main.tsx` listens to `vite:afterUpdate` (`import.meta.hot`), and reloads the page when an updated path is the view file or the sidecar of a failed entry of the project table (for example, a view file with no default export that a person corrects).

### D6. The e2e servers

Each e2e server removes `.e2e-<mode>-wb-views/` and makes it again empty before the start (`rm` with `recursive: true, force: true` of that one fixed path), and copies no file of `src/views/` into it. An earlier run can leave files there (the server deletes nothing), and a stale `AppBar.tsx` would replace the built-in app bar. The mode `--project-views` does the same for its own `.e2e-project-views-views/` and `-model/` folders. A copy of `AppBar.tsx` would fail (it imports `../components/AppBar.js`).

### D7. The toolkit package `@thrashplay/wishem-ui`

A new private package in `nodejs/wishem/ui`. It holds the general components of the catalog: `Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Panel`, `Quote`, `Select`, `Spinner`, `Tabs`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState` (the reason for each is in `design-record.md`). Their tests and their helpers (`native.ts`, `textControl.ts`, a copy of `src/test/render.ts`) move with them. `workbench-app` keeps its own `src/components/native.ts` with only `TextProps`, for `MakerLine`, `SpiritLine`, and `SpiritAside`. The barrel `src/index.ts` exports each of these components, and with `export type` the types of their props (Interfaces). It exports no hook and no helper: `useFieldControl`, `useFocusOnlyLabel`, `useThemeScopeElement`, and `useThemeScopeTheme` stay inside the package. The other components (the parts of the page, for example `AppBar`, `ProductPanel`, `PackagesPanel`, `WishTurn`, and `ViewError` of D4) stay in `workbench-app/src/components/` and import the general components from the package.

**The tokens and the CSS** move to `ui/src/styles/` (`tokens.css`, `theme.css`). This is the one place of the token values and of the Tailwind entry. The package exports `./theme.css` (a CSS file, not a module) and `./package.json`. `src/main.tsx` and `src/style-guide/main.tsx` import `@thrashplay/wishem-ui/theme.css`. `theme.css` adds `@source '..';` (the source of the package), because the scan of the Vite root does not reach the package. The token list of the style guide and the token checks (`tokens.ts`, `tokens.test.ts`, `theme-css.test.ts`, `test/token-colors.ts`, `components/state-contrast.test.ts`) stay in `workbench-app` with the style guide, and read the two files through `createRequire(import.meta.url).resolve('@thrashplay/wishem-ui/theme.css')`. Each reader of the token file reads `ui/src/styles/tokens.css`: `docs/architecture/render.mjs`, the tests of `docs-check`, the input in `turbo.json`, and the READMEs. Each package has its own `no-raw-colors.test.ts` for its components.

**Manifest.** `exports`: `.` (`source` `./src/index.ts`, `types`, `import` of `dist/`), `./theme.css`, `./package.json`. `dependencies`: `@base-ui/react`, `@fontsource-variable/bricolage-grotesque`, `@fontsource-variable/inter`, `@fontsource/jetbrains-mono` (`catalog:`), and `tailwindcss` (`^4.3.3`), because `theme.css` imports them by bare name from its own folder. `peerDependencies`: `react`. `devDependencies`: `react`, `react-dom`, `@types/react`, `@types/react-dom`, `jsdom`, `@vitejs/plugin-react` (as `renderer-react`), and the shared dev tools. `tsconfig.options.json` is a copy of that of `renderer-react` (`jsx: react-jsx`, DOM lib). `.repo-kit.yml` gets `package-manifest: false` with its reason (one barrel), and `eslint.config.d/` and `vitest.config.d/` are copies of those of `renderer-react`. `workbench-app` and `workbench-archive` (the launcher `@thrashplay/wishem`) add `"@thrashplay/wishem-ui": "workspace:*"`.

**The style guide** stays in `workbench-app` and imports the components from the package. `SpecimenGroup` gets the theme from a context of `Section.tsx` (the barrel has no `useThemeScopeTheme`). Each specimen and baseline stays.

**The package dependency view.** `ui` goes to the layer "Hosts, renderers, and products". New arrow: `workbench-app` to `ui`. `agent` has `ui` in `devDependencies` only (the test of D8), so its card names it under "Tests with". The containers do not change. The package lists (`nodejs/wishem/CLAUDE.md`, the root README) get `ui`.

### D8. The map of the toolkit name

`start.ts` makes one map `viewPackages`: `{ '@thrashplay/wishem-ui': <the real folder of the package that workbench-app resolves> }` (`createRequire` from `workbench-app/package.json`, subpath `./package.json`). The page server and the checker use this map:

- `viewPackagesPlugin` (`enforce: 'pre'`, `resolveId`): for a name of the map imported by a file whose real path is in the real folder of the project views or in `src/views/` of the package, it returns `this.resolve(name, <packageRoot>/src/main.tsx, { skipSelf: true })`. A product view (any other importer) gets no map: its import fails as on `main`. Thus a project view gets the module that the page has: one React, one copy of each component, one CSS. A subpath of the name and each other bare name are not mapped, and their import fails as on `main` (D3 shows the error).
- The tool server gets `folders.workbench.viewPackages`. `checkView` and `writeView` of the target `workbench` give it to the checker (`CodeFiles.packages`). The checker accepts a value import of a name of the map, and resolves its types from `<folder>/package.json` with the `types` condition (`dist/index.d.ts`), as it resolves `@thrashplay/wishem-renderer-react`. The target `product` gets no map, because a product build has no toolkit. For the target `workbench`, the message of a refused module names `@thrashplay/wishem-ui`.
- The topic `view-api` says that a workbench view imports the components from `@thrashplay/wishem-ui`, not from the page source, and has one `tsx` example that imports `Badge`. The test of the examples gives the check the map.

### D9. The classes of a project view

The scan of D7 does not reach a project folder, so a class that only a project view uses is not in the CSS of the page. With a project folder, `projectStylesPlugin(folder)` (`enforce: 'pre'`, `load`) gives the text of the file `theme.css` of the package plus `@source "<real path of the folder>";`. A `load` hook runs before each `transform`, so the order of the Tailwind plugin does not matter. An explicit `@source` also scans a git-ignored folder, such as `.e2e-<mode>-wb-views/` (a test of Task 3). Tailwind watches the folder, so the CSS gets a new class of a saved view with a hot update. Tailwind does not rebuild for a file that has no module, so on `add` and `unlink` of a file in the project folder the same watcher handler first invalidates the module of `theme.css` and the modules that import it, then sends the `full-reload` of D5.

## Interfaces

`@thrashplay/wishem-ui` (private, new), its one module entry `src/index.ts`:

```ts
// One `export { X } from './components/X.js'` for each component of D7, and `export type` of:
// BadgeProps, BadgeVariant, ButtonProps, ButtonVariant, CalloutProps, Status, CheckboxProps, DividerProps,
// DividerVariant, FieldProps, PanelProps, QuoteProps, SelectOption, SelectProps, TabItem, TabsProps,
// TextAreaProps, TextInputProps, Theme, ThemeScopeProps, ThumbnailProps, ZeroStateProps.
// package.json "exports": ".", "./theme.css", "./package.json"
```

`@thrashplay/wishem-agent` (private):

```ts
export interface TargetFolders {
  // ...the members of main
  /** Package name → real package folder. A view of this target imports these names (D8). */
  viewPackages?: Readonly<Record<string, string>>
}
export interface CodeFiles {
  // ...the members of main
  readonly packages?: Readonly<Record<string, string>>
}
```

The others are in `@thrashplay/wishem-workbench-app` (private). No package exports them.

```ts
// scripts/start.ts (not exported), D8 and D9
const resolveViewPackages: (packageRoot: string) => Record<string, string>
const viewPackagesPlugin: (packages: Record<string, string>, packageRoot: string, projectViews?: string) => Plugin
const projectStylesPlugin: (folder: string | undefined) => Plugin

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
    S->>S: viewPackagesPlugin: @thrashplay/wishem-ui → the module of the page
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
wishem: secret store at /home/ada/.config/wishem/secrets.json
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

**Option.** The error state is in the place of the picture, so the person sees which component failed, and the page keeps its layout. It reuses `Callout` (`danger`); no new token.

```text
┌─ (danger rule) ───────────────────────────────────────────┐
│ The view Note.tsx cannot be drawn.                (bold)  │
│ The note is broken.                                       │
└───────────────────────────────────────────────────────────┘
```

**Component.** `ViewError` of the catalog: a `div` with `role="group"`, `aria-label` = the title, and the margin `mx-4 my-2`, around `Callout variant='danger' title=...`. The message is the first line, cut at 300 characters with `…`, in `font-mono text-sm`. Each component of a failed type shows one `ViewError`.

**States.** Error is the only state. No loading state: until the list loads, the page draws the built-in views (D1). No empty or disabled state. Light and dark come from the tokens.

**Keyboard and focus.** No control and no tab stop. The focus does not move to it. `ViewError` has no live region. The hidden `role="status"` element of D4 (class `sr-only`) is the notice for a screen reader.

**Narrow viewport.** `Callout` has `break-words`; the file name and the message wrap at 320 pixels with no horizontal scroll.

**The toolkit package (D7).** No visual change, no new token, and each baseline stays.

**Style guide.** A new group `views` (test id `components-views-<theme>`) in `src/style-guide/sections/Components.tsx` (a new file `sections/components/ViewSpecimens.tsx`) with the specimens of the spec `wishem/design-system/component-catalog`. New baselines: `components-views-{light,dark}.png`.

## Security

A project view runs in the page as a built-in view and as a product view of the stage run: same origin, same JavaScript realm. It can read the DOM, open a link at `/link` (the link refuses the code and package inputs of a page client), call each route of the page server (for example `/import`, and the routes of #950, with the keys of the Settings panel), and use the network of the browser. A product view on the stage has the same reach on `main`, so the change gives no new reach. A follow-up issue is proposed for the isolation of views (a sandboxed frame). The page server serves one more folder (`--views`) through `/@fs/` (checked against `fs.allow`), and `viewFilesPlugin` still refuses a file that the part `code` does not hold. The list route takes no input and is behind the host check and the CORS rule of Vite. `renderer-react`, `product-build`, and the product page do not change.

The toolkit (D7 to D9) gives no new reach. The map is fixed in `start.ts`; no input changes it. A project view gets only modules that the page already runs, and no subpath or other bare name is mapped. The checker reads only the type files of the mapped folder, and runs none. Tailwind reads the text files of the project folder for class names; a class only adds a CSS rule, and a project view can already change the DOM.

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
| A project view imports a subpath of the toolkit    | the import fails: `ViewError` (D3); the check refuses it  | import the barrel                  |
| A project view imports a name `ui` lacks           | load: `ViewError`; save: old view stays, console error    | import a name of the barrel        |
| A product view imports the toolkit                 | no map: the import fails; the check refuses it            | import only `react`                |
| `ui` has no `dist/` (not built)                    | the check gives a problem for the import; the page draws  | `pnpm build` of the package        |

## Package Impact

| Package                              | Published or private | Bump  | Why                                                                            |
| ------------------------------------ | -------------------- | ----- | ------------------------------------------------------------------------------ |
| `@thrashplay/wishem-ui`              | private (new)        | minor | changeset 1: the general components, the tokens, and the CSS (D7)              |
| `@thrashplay/wishem-workbench-app`   | private              | patch | changeset 2: the page and the style guide use `@thrashplay/wishem-ui`          |
| `@thrashplay/wishem-workbench-app`   | private              | minor | changeset 3: the project views on the page (list, load, merge, reload)         |
| `@thrashplay/wishem-workbench-app`   | private              | minor | changeset 4: a project view imports the toolkit; its classes (D8, D9)          |
| `@thrashplay/wishem-workbench-app`   | private              | minor | changeset 5: the guard, the notice, and `ViewError`                            |
| `@thrashplay/wishem-agent`           | private              | minor | changeset 6: a workbench view imports the toolkit (check, `view-api`)          |
| `@thrashplay/wishem`                 | private              | patch | changeset 7: the launcher depends on `ui`, and the archive holds it            |
| `@thrashplay/wishem-docs-check`      | private              | patch | changeset 8: the architecture document and the token path                      |
| `@thrashplay/wishem-three-renderers` | private              | patch | changeset 9: the dev dependency `workbench-app` takes its components from `ui` |

One changeset for each row (one change each; nine files). The e2e folders and modes need none (tests only). No published package changes. `renderer-react` and `product-build` do not change; the final review runs the checks of the dependents of `workbench-app` and `agent` (`...@thrashplay/wishem-workbench-app`, `...@thrashplay/wishem-agent`), which include `workbench-archive` and `three-renderers`.

## The test guide

The expected results are the results after the change. The fixture is `workbench-app/tests/fixtures/project-views/`: `model/` (the definition of `AppBar` of the base workbench, the component types `Note` with the text field `text` and `Lamp` with no field, and `state.json` with the app bar `Wishem`, one `Note` with `First note`, and one `Lamp`), `views/` (`Note.view.json`, and `Note.tsx`, which imports `Badge` from `@thrashplay/wishem-ui` and draws `<div><p>Note: {text}</p><Badge variant='info'>Project</Badge></div>`; no file of the repository holds the class `tracking-[0.37em]`), `calls/check-note.json` (call 1: `checkView` of the target `workbench` with the name `Note` and the text of `views/Note.tsx`; call 2: the same with the import `@thrashplay/wishem-ui/src/index.ts`), and `extra/` (`Lamp.view.json` and `Lamp.tsx`, which draws `Lamp is on`; `AppBar.view.json` and `AppBar.tsx`, which draws `Project bar`). `tests/project-views-link.ts` takes a `MARK` and rewinds through a client of the link: `node nodejs/wishem/workbench-app/tests/project-views-link.ts <link> mark` prints the sequence number, and `... rewind <seq>` rewinds.

1. Copy the fixture to `/tmp/t1275/`. In the copy of `views/Note.tsx`, give the `<p>` the class `tracking-[0.37em]`. Run `node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/t1275/model --no-scripts --views /tmp/t1275/views`. The terminal shows the lines of the Examples.
2. Open the page. It shows the app bar `Wishem`, `Note: First note`, and the badge `Project` with the look of the `info` badge of the style guide. The computed `letter-spacing` of the note text is `0.37em`. Nothing shows for `Lamp`.
3. In `Note.tsx`, change `Note:` to `Memo:` and save. The page shows `Memo: First note`, and the page does not load again.
4. Make the view throw `new Error('The note is broken.')` and save. The place of the note shows `The view Note.tsx cannot be drawn.` and `The note is broken.`; the console has `wishem: the view Note.tsx failed: The note is broken.`. Rename the title to `Bench` in the app bar: it shows `Bench`.
5. Copy `Note.tsx` of the fixture over it. The page shows `Note: First note`.
6. Add `import 'not-a-package'` to `Note.tsx` and save. The page loads again, shows the error state of `Note.tsx` and the app bar, and no overlay of Vite. Remove the line: the page loads again and shows `Note: First note`.
7. Copy `extra/Lamp.view.json` and `extra/Lamp.tsx` into the folder. The page loads again and shows `Lamp is on`. Remove `Lamp.tsx`: the page loads again and shows `The view Lamp.tsx cannot be drawn.` with the reason. Remove `Lamp.view.json`: nothing shows for `Lamp`, and no error.
8. Copy `extra/AppBar.view.json` and `extra/AppBar.tsx`. The page shows `Project bar` in the place of the app bar. Remove both: the app bar `Bench` shows.
9. Run `... project-views-link.ts <link> mark`. In `Note.tsx`, change `Note:` to `Memo:`; the page shows `Memo: First note`. Run `... rewind <seq>`. `Note.tsx` has its first bytes again, and the page shows `Note: First note` with no action.
10. Stop the start with Ctrl+C. Run `node nodejs/wishem/workbench-app/scripts/call-tools.ts --calls nodejs/wishem/workbench-app/tests/fixtures/project-views/calls/check-note.json --model /tmp/t1275/model --no-scripts --views /tmp/t1275/views`. The terminal shows `wishem: call 1 checkView: ok {"passes":true,"problems":[]` (then the other members), and `wishem: call 2 checkView: ok {"passes":false,` with a problem that names `@thrashplay/wishem-ui/src/index.ts` and says what a view can import.

Automated tests (limits in `tasks.md`, Tasks 3 and 5): `src/start.view-packages.test.ts` holds the checks of D8 and D9 and, in its own test, step 10. The e2e mode `--project-views` (port 4207, in the `modeName` chain, folders `.e2e-project-views-{model,views,wb-views}/`, no scripts) and two Playwright specs, `project-views.guide.spec.ts` (steps 2 to 5 and 8) and `project-views-files.guide.spec.ts` (steps 6, 7, and 9). A spec proves "does not load again" with a mark on `window` that a load clears. The first spec writes its own `Note.tsx` with the class (built from parts in code) into its temporary project folder, checks the badge and the computed letter spacing of step 2, and checks that the CSS of a workbench with no project views lacks the class. Task 1 tests the list, the line, and the files with real processes (`src/start.project-views.test.ts`) on Node.js 24 and 26.

Run the Playwright tests of `workbench-app` with `pnpm --dir nodejs/wishem/workbench-app run test:ui`, and name the servers in `WISHEM_E2E_SERVERS`, for example `WISHEM_E2E_SERVERS=project-views,workbench` for the project `project-views`. Turbo does not pass the variable to the script. Run the 30 projects in groups of less than 150 s.

## Deviations from the plan

- The specs `project-views.guide.spec.ts` and `project-views-files.guide.spec.ts` hold the sums of their waits in their header comments: 145 s with a test timeout of 240 s, and 220 s with a test timeout of 300 s. Each wait has its own limit below the test timeout.
- `scripts/start.ts` exports `viewPackagesPlugin`, so that `src/start.view-packages.test.ts` tests it.
- The test "the check gives a problem when `ui` has no `dist/`" is in `nodejs/wishem/agent/src/check/check-program.view.test.ts`, next to the other checks of a view program.
- The sidecars `extra/Lamp.view.json` and `extra/AppBar.view.json` of the fixture hold `"props": {}`.
