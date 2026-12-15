# Design

## Context

The app bar of the workbench (`workbench-app/src/components/AppBar.tsx`, view `src/views/AppBar.tsx`) shows the title and the button `Reset title`. The build of a product is the command `wishem build` (`command/src/cli.ts`), which calls `buildProduct` of `@thrashplay/wishem-product-build`. The command has no default `--out`. The designer guide uses `--out build/my-game`, and `--replace` for a second build.

The launcher (`workbench-archive/src/launcher/workbench.ts`) gives the paths of the project to `runWorkbench` (`workbench-app/scripts/start.ts`), but not the root. The page reads the joined state through a `PortReader` (`usePart` of `src/tools/use-part.ts`). A view of the view table gets only its fields and `wishem` (`ViewTools`, with `submit`).

#1906 adds `Menu` to `ui`, the shared popup classes `src/components/popup.ts`, and the type `MenuItem`. This change starts its apply after #1906 merges.

## Goals / Non-Goals

**Goals:** the project name in the app bar; a menu `Project` with `Build`; a build from the workbench, in a child process, that writes the same files as `wishem build`; the running mark, one build at a time, and the result; the running product stays; the keys of a menu button; specimens and tests.

**Non-goals:** the settings of a build; a release; a control that opens a different project; the `Guide` item (#1921); a build control in a project view that replaces `AppBar`.

## Decisions

### D1: The part `build`

The model subsystem `build` is in the new browser-safe file `product-build/src/part.ts` (subpath `@thrashplay/wishem-product-build/part`). It imports only `@thrashplay/wishem-hub` types and `InputRefusedError`, and no `node:` module, so the page can import it. It follows `createConstructList` of `construct-manager`.

- `createBuildState({ project })` gives a `ModelSubsystem<BuildPart>` with the ID `build`. The first part is `{ project, state: { status: 'idle' } }`.
- `build/start` (payload `{}`): with the status `running`, it refuses with `A build runs. One build runs at a time.` Else the part becomes `{ status: 'running', startSeq: input.seq }`.
- `build/report`: only the source `build-runner` (`BUILD_RUNNER_ID`) reports. The payload is `{ startSeq, status: 'done', folder }` or `{ startSeq, status: 'failed', lines }`. A report with a `startSeq` that is not the `startSeq` of the running part changes nothing. A report when the status is not `running` changes nothing.
- A payload of the wrong shape is refused with `InputRefusedError` and a path, as in `construct-list.ts`.

### D2: The build runner

`attachBuildRunner(options)` in `workbench-app/scripts/build-runner.ts` attaches the input subsystem `build-runner` and the output subsystem `build-runner-reader` to the hub (as `attachConstructManager`). When the reader sees the status `running` with a `startSeq` that it has not run, it runs one build:

1. `const { buildProductInChild, BuildError } = await import('@thrashplay/wishem-product-build')` (a dynamic import, as the command, so the start of the workbench does not load Vite build and tar).
2. `buildProductInChild({ product, productScripts, productViews, name: project, stepMs: 50, out: join(root, 'build', project), replace: true })`. `product`, `productScripts`, and `productViews` are the options of the workbench. `stepMs` 50 is the default of `wishem build`. No `log`. `buildProductInChild` runs `buildProduct` in a child Node.js process with `NODE_ENV=production` (`build-child.ts`, IPC). The Vite development server sets `NODE_ENV=development` in the workbench process, and a build in that process would write a development build. The child gives the same files as `wishem build`. A `BuildError` of the child rejects as a `BuildError` with the same `lines`.
3. On success: report `done` with `folder` = `build/<project>` (with `/`, relative to the root).
4. On a `BuildError`: report `failed` with `relativeLines(error.lines, root)`. On a different error: `failed` with `[`wishem: ${message}`]`, the same line as the command.

`relativeLines` replaces each `root + sep` with nothing and each remaining `root` with `.`. No line of a report holds the root.

At the attach, a part with the status `running` at the attach (a `build/start` before the attach) gets a `failed` report with `wishem: the workbench stopped during the build. Build again.` The runner runs one build at a time. The load check of `buildProduct` forks its own child, and the runner touches no construct, so the play construct stays (AC6). `close()` waits for a build that runs, with no limit. Thus a stop of the workbench during a build waits until the build ends (about the time of one build).

### D3: The option `project`

`WorkbenchOptions` gets `project?: { root: string }`. `OPTION_SPEC` gets `project` (string), and `optionsFromValues` resolves it as the other folders. `--project` needs `--product`: in `startWorkbench`, as `--product-views`, `log('wishem: --project needs --product')` and `throw new StartError('--project needs --product')`. With `project`, the start adds `createBuildState({ project: basename(root) })` to `subsystems` and attaches the runner after the construct manager, and closes it before the construct. Without `project`, nothing changes. `workbenchOptions` of the launcher adds `project: { root: project.root }`, and `ProjectWorkbenchOptions` gets the same key.

### D4: The page context of the parts

`src/tools/page-parts.ts` exports `PagePartsContext` (a React context of `PortReader | undefined`) and `useBuildPart(): BuildPart | undefined`. `useBuildPart` reads the part `build` with `useSyncExternalStore` when the context has a port, and gives `undefined` when not. `Page` renders `<PagePartsContext value={port}>` around `Renderer`. A view keeps its props; only the `AppBar` view reads the context.

### D5: The AppBar view

`src/views/AppBar.tsx` reads `useBuildPart()` and passes to `AppBar`:

- `project`: `part.project`;
- `build`: `{ state: part.state.status, folder, lines }`;
- `onBuild`: `() => void wishem.submit(startBuild())`. `startBuild` is `buildInputs.start` and `tools/page-parts.ts` exports it, because `checkView` refuses a product import in a view. A refused submit changes nothing (AC5).

With no part, it passes none of them, and the bar is the same as now.

### D6: The AppBar component

New optional props (see Interfaces). With `project`:

- After the title, a separator `/` (`text-on-night` with `opacity-60`, `aria-hidden`) and the name in the mono typeface (`font-mono text-ui`, `truncate`, `title` = the name). The name does not take the place of the title.
- With `onBuild`, a `MenuButton` with the label `Project`, at the end of the bar (`ml-auto`), before `Reset title`. Items: `Build` (disabled while `running`), and `Guide` with `href = guideHref` only when `guideHref` is set.
- While `running`: a `Spinner` and the text `Building` (`font-mono text-label font-medium uppercase`), with `role='status'`, beside the menu button.
- Result line under the bar (as the alert of `Reset title`): `done` gives `p role='status'` (`bg-ground px-4 py-2 text-ui text-fg`) with `Built: build/my-game`; `failed` gives `div role='alert'` (`text-danger-text`) with `The build failed.` and the lines in a `pre` (`font-mono text-label whitespace-pre-wrap`). A new build hides the line of the last result.

### D7: The MenuButton component

`ui/src/components/MenuButton.tsx` uses `Menu.Root`, `Menu.Trigger`, `Menu.Portal`, `Menu.Positioner` (`side='bottom'`, `align='end'`, `sideOffset={4}`), `Menu.Popup`, and `Menu.Item` of `@base-ui/react/menu`, with `modal={false}`. The popup and the items use the classes of `popup.ts` of #1906 (the look of `Menu`). The portal container is `useThemeScopeElement() ?? undefined`. The trigger is a `Button` with the variant of the prop `variant` (default `neutral`; the app bar uses `night`), and a caret `▾` with `aria-hidden`.

Keys (Base UI): Tab reaches the trigger; Enter, Space, or Down Arrow opens the menu and highlights the first item that is not disabled; Up Arrow, Down Arrow, Home, and End move; Escape closes the menu and the trigger gets the focus; Enter on an item chooses it, closes the menu, and the trigger gets the focus. A choice calls `onSelect(id)` from the `onClick` of the item. An item with `href` renders an `a` element through the `render` prop of `Menu.Item`, and calls no `onSelect`. With `open`, the menu shows with no interaction, for the style guide.

### D8: The specimens

`ui` has no style guide of its own. The style guide of `workbench-app` gets:

- the group `menu-button` (`MenuButtonSpecimens.tsx`): "Menu button, closed"; "Menu button, open" (`open`, items `Build`, `Guide`, `Export` disabled); "Menu button, try it" with a line `Last choice: none` (`aria-live='polite'`).
- the group `app-bar` (`AppBarBuildSpecimens.tsx`): "App bar, project name" (`my-game`); "App bar, long project name" (260 pixels); "App bar, menu open" (the menu button with `open`); "App bar, building"; "App bar, built" (`build/my-game`); "App bar, build failed" (two lines of a `product-scripts` failure).

Both groups go in `groups` of `tests/style-guide.spec.ts` (screenshot and axe in light and dark). No baseline of another group changes.

### D9: The e2e server mode `--project-build`

`scripts/e2e-server.ts` gets `--project-build` and `--build-root <folder>`. The mode copies the fixture `tests/fixtures/project-build/my-game` to `<build-root>/my-game` when the folder has no `product/model/state.json`, and starts the workbench with the paths of that project (`product/model`, `product/scripts`, `product/views/react`, `workbench/model`), `project: { root }`, and no workbench script. The fixture is a project with one component type, one entity, one product script, and one React view, so it builds. `playwright.config.ts` starts no server of this mode: the spec starts its own server on the port of `e2eUrl('project-build')`, as `names.guide.spec.ts`. The mode also takes `--hold-build <file>`: the runner (its option `build`) waits until the file exists before it calls `buildProduct`.

## Interfaces

Package `@thrashplay/wishem-product-build`, file `src/part.ts` (subpath `./part`):

```ts
import type { Input, ModelSubsystem } from '@thrashplay/wishem-hub'

export const BUILD_ID = 'build'
export const BUILD_RUNNER_ID = 'build-runner'

export type BuildState =
  | { readonly status: 'idle' }
  | { readonly status: 'running'; readonly startSeq: number }
  | { readonly status: 'done'; readonly folder: string }
  | { readonly status: 'failed'; readonly lines: readonly string[] }

export interface BuildPart {
  /** The name of the project folder, with no path. */
  readonly project: string
  readonly state: BuildState
}

export type BuildReport =
  { startSeq: number; status: 'done'; folder: string } | { startSeq: number; status: 'failed'; lines: string[] }

export const createBuildState: (options: { project: string }) => ModelSubsystem<BuildPart>

export const buildInputs: {
  start: () => Input
  report: (payload: BuildReport) => Input
}
```

Package `@thrashplay/wishem-workbench-app`, file `scripts/build-runner.ts`:

```ts
export interface BuildRunnerOptions {
  hub: Hub
  root: string
  project: string
  product: string
  productScripts?: string
  productViews?: string
  /** For tests. Default: `buildProduct` of `@thrashplay/wishem-product-build`. */
  build?: (options: BuildProductOptions) => Promise<ProductBuild>
}
export interface BuildRunner {
  close: () => Promise<void>
}
export const attachBuildRunner: (options: BuildRunnerOptions) => BuildRunner
export const relativeLines: (lines: readonly string[], root: string) => string[]
```

`scripts/start.ts`: `WorkbenchOptions.project?: { root: string }`; `OPTION_SPEC.project: { type: 'string' }`.

Package `@thrashplay/wishem-ui`, file `src/components/MenuButton.tsx`:

```ts
import type { MenuItem } from './Menu.js'

export interface MenuButtonItem extends MenuItem {
  /** Makes the item a link. A link item calls no `onSelect`. */
  href?: string
}
export interface MenuButtonProps {
  /** The text of the button and the accessible name of the menu. */
  label: string
  items: readonly MenuButtonItem[]
  onSelect: (id: string) => void
  variant?: ButtonVariant
  disabled?: boolean
  /** Holds the menu open with no interaction, for the style guide. */
  open?: boolean
}
export const MenuButton: (props: MenuButtonProps) => ReactNode
```

`workbench-app/src/components/AppBar.tsx`, new props of `AppBarProps`:

```ts
project?: string
build?: { state: 'idle' | 'running' | 'done' | 'failed'; folder?: string; lines?: readonly string[] }
onBuild?: () => void
guideHref?: string
/** Holds the menu open with no interaction, for the style guide. */
menuOpen?: boolean
```

`workbench-app/src/tools/page-parts.ts` exports `startBuild: () => Input` (the value of `buildInputs.start`) for the `AppBar` view.

## Data Model

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> running: build/start
  done --> running: build/start
  failed --> running: build/start
  running --> running: build/start (refused)
  running --> done: build/report done (same startSeq)
  running --> failed: build/report failed (same startSeq)
```

`BuildPart` is new. The part is not persisted. No store and no persisted schema changes.

## Flow

```mermaid
sequenceDiagram
  participant P as Page (AppBar view)
  participant H as Hub (part build)
  participant R as build runner
  participant B as buildProduct
  P->>H: build/start
  H-->>P: state running (Build disabled, Building)
  H-->>R: state running, startSeq
  R->>B: product, scripts, views, out build/my-game, replace
  alt success
    B-->>R: folder
    R->>H: build/report done build/my-game
  else BuildError
    B-->>R: lines
    R->>H: build/report failed (relative lines)
  end
  H-->>P: done or failed
```

## Failure Modes

| Failure                                            | Behavior                                                                      | Recovery                          |
| -------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------- |
| A second `build/start` while a build runs          | Refused; the part does not change; the view shows nothing                     | Wait for the result               |
| A script that cannot load, or another `BuildError` | `failed` with the relative lines; the earlier build stays (replace semantics) | Correct the product, build again  |
| `build/my-game` exists and is not a Wishem build   | `failed` with `wishem: build/my-game is not a Wishem build, so --replace ...` | Move the folder, build again      |
| An error that is not a `BuildError`                | `failed` with `wishem: <message>`                                             | Build again                       |
| The workbench stops during a build                 | `buildProduct` leaves `build/my-game.building`; the next build removes it     | At the next attach, `failed` (D2) |
| A late report of an earlier start                  | Ignored (`startSeq` differs)                                                  | None                              |

A build is idempotent in its result: each build replaces `build/<project>` and its archive.

## Examples

The project `/home/ana/games/my-game`. The person opens the menu `Project` and selects `Build`. The bar shows `Building`. At the end:

```
Built: build/my-game
```

A product script that throws at load. `checkProductScripts` gives one line; the command prints `wishem: the product scripts /home/ana/games/my-game/product/scripts cannot be loaded: <message>`, and the page shows:

```
The build failed.
wishem: the product scripts product/scripts cannot be loaded: <message>
```

`<message>` is the text of `checkProductScripts`; the implementer of Task 2 copies a real line into the test. The page shows the same lines as the command, with `/home/ana/games/my-game/` removed.

## UI

The option chosen: the name and the menu button in the bar, the result line under the bar as the line of `Reset title`. The other options are in design-record.md.

```
+--------------------------------------------------------------------------------+
| wishem. / my-game                         [Project v]  (o) BUILDING  [Reset title] |
+--------------------------------------------------------------------------------+
| Built: build/my-game                                                           |
+--------------------------------------------------------------------------------+
                                            +-----------+
                                            | Build     |
                                            | Guide     |  (only with guideHref)
                                            +-----------+
```

- States: no project (the bar as now), name, menu open, building (`Build` disabled), done, failed, light and dark. Empty: no project gives no name and no menu.
- Narrow viewport: the name truncates first; the title keeps `min-w-0`; the menu button and the running mark do not shrink.
- Keyboard and focus: D7. After `Build`, the focus is on the trigger. The running mark and the result line are live regions (`status`, `alert`).

## Package Impact

| Package                                | Published | Bump  | Why                                                          |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------ |
| `@thrashplay/wishem-product-build`     | private   | minor | The subpath `part`.                                          |
| `@thrashplay/wishem-ui`                | private   | minor | The component `MenuButton`.                                  |
| `@thrashplay/wishem-workbench-app`     | private   | minor | The build runner, `--project`, the app bar, the style guide. |
| `@thrashplay/wishem-workbench-archive` | private   | patch | The launcher gives the project root.                         |

The gate runner adds the dependents at patch as `~/.claude/rules/changesets.md` says. Task 2 adds the dependency `workbench-app` → `product-build`. The build child process is a new container. No store is new.

Task 2 updates the architecture document `nodejs/wishem/docs/architecture/README.md`:

- Row "Workbench process": "With --project, it starts the build child process with buildProductInChild".
- Row "Build child process": it runs buildProduct (Vite), writes build/<project> and the archive, and starts the construct process of the build with --check for the load check.
- Row "Product build": "The folder that `wishem build` or a build from the workbench page writes".
- Row "Page": the page imports `@thrashplay/wishem-product-build` (subpath `part`).

Task 2 puts the same text in the containers description of `render.mjs`, and adds the box of the build child process with an edge workbench process → build child process (starts, child process, IPC), an edge build child process → product build (writes), and an edge build child process → construct process of a build (load check, child process). Then it runs `node nodejs/wishem/docs/architecture/render.mjs`; `render.mjs --check` passes.

## Rules of the tests

- jsdom tests use `useRender` of `ui/src/test/render.ts` or the helpers of `workbench-app`. Node tests of the runner use a stub `build` and a real hub.
- Each wait in a Playwright test has its own limit, less than the test timeout, and at least 3 times the expected time. A build takes about 20 seconds: `BUILD_MS = 120_000`. A menu opens in about 100 ms: `MENU_MS = 3000`. The server start: `START_MS = 90_000`. Each `cli.js build` run: `COMMAND_MS = 120_000` (the `execFile` timeout). `TEST_MS` is the sum of each limit plus 20%, set with `test.setTimeout`, and is greater than each wait.
- The server and each `cli.js` run start with `detached: true`. A `finally` block kills each process group (`SIGTERM`, then `SIGKILL` after 10 s), on a pass and on a failure, as `names.guide.spec.ts`.
- A test of an event during a build holds the build at a hold point: the stub build returns a promise that the test resolves, or the e2e server mode waits for the file of `--hold-build`. No test relies on the duration of a build.
- Each new Playwright test runs 5 times before the review: 3 plain runs and 2 runs with `under-load.mjs`. The report gives the result line of each run.
- Only the agent that has the one UI test run runs `test:ui` and updates baselines. No test uses a port from 4771 to 4773 or a port of `docs/flow/ports.md`.

## The test guide

The results below are the results after the change.

### Step 1: the part and the runner

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/product-build exec vitest run src/part.test.ts` and `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --dir nodejs/wishem/workbench-app exec vitest run scripts/build-runner.test.ts src/start.project.test.ts` pass.

### Step 2: the build from the page, by hand

The program of Step 3 does the sub-steps 2 to 6 in a real browser. A person does them by hand only to see the page.

1. `wishem new my-game` in a temporary folder. Add a React view: copy `Ball.tsx` and `Ball.view.json` of `nodejs/wishem/workbench-app/tests/fixtures/project-build/my-game/product/views/react/` to `my-game/product/views/react/`. Run `cd my-game && wishem workbench --port 5199 --hub-port 5198`. Open the page.
2. The app bar shows `wishem. / my-game`.
3. Press Tab until `Project` has the focus. Press Enter. The menu opens with `Build` highlighted. Press Down Arrow, Up Arrow. Press Escape: the menu closes and `Project` has the focus.
4. Press `Run`. Open `Project` and select `Build`. The bar shows `Building`, and `Build` is disabled. The stage still runs.
5. At the end, the line shows `Built: build/my-game`. `build/my-game` and `build/my-game.tar.gz` exist. The stage still runs.
6. Add `product/scripts/broken.ts` with `throw new Error('broken at load')`. Build again. The alert shows `The build failed.` and lines with `product/scripts/...`, and no absolute path.

### Step 3: the same steps as a program

`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=project-build -- tests/project-build.guide.spec.ts` passes, and `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project=style-guide --grep "menu-button|app-bar" -- tests/style-guide.spec.ts` passes. Build the packages `@thrashplay/wishem-product-build`, `@thrashplay/wishem-command`, and `@thrashplay/wishem-agent` first.

## Risks / Trade-offs

- [The build writes in the project folder while the workbench watches it] → The guide test checks that the play construct keeps its `startSeq` and that the page does not reload during the build.
- [A Vite build in the process of the Vite dev server] → The build runs in a child process with `NODE_ENV=production` (D2). `build-in-child.test.ts` compares its files with a production build when the parent has `NODE_ENV=development`. `tests/project-build.guide.spec.ts` compares the build of the page with `wishem build`.
- [The bundle output is not the same in two runs] → The guide test compares file lists and bytes. A file that differs stops the task with a report. The test has no size-only comparison without a ruling.
- [The fixture script that throws at load also breaks the play construct] → The failure step runs after the checks of AC6.
