# Design

## Context

See proposal.md - Why. The spike #2299 (branch `2299-spike`, `nodejs/wishem/spike-2299/`, do not merge) proved each part of this design on Windows and Linux: `app/main.cjs`, `app/launch.mjs`, `pack.mjs`. Read them before Tasks 1 and 2.

- `wishem build` writes a product build (`product-build/README.md`): `run.mjs`, `construct.mjs`, `product.json` (`name`, `stepMs`, `page`, `godot`), `model/`, `page/`, notices. `run.mjs --port 0` prints `wishem: page at http://127.0.0.1:<port>/`. On `SIGTERM` it stops the construct process and ends with code 0.
- #1664 adds the part `build` (`product-build/src/part.ts`), `attachBuildRunner` and `relativeLines` (`workbench-app/scripts/build-runner.ts`), `buildProductInChild`, the option `project`, `MenuButton`, and the menu `Project` of `AppBar`. This change starts its apply after #1664 merges, and copies those forms.
- The workbench routes are Vite plugins (`workbench-app/scripts/secret-routes.ts`, `session-routes.ts`).
- The workbench archive holds the closure of the workspace dependencies of its start (`workbench-archive/src/archive/packages.ts`).

## Goals / Non-Goals

**Goals:** the zip of D1 from a build; the game window of D4; `wishem export`; the export from the page with a download; no system tool; the guide text.

**Non-goals:** a Linux or macOS export; an installer; a single file; a signature; updates; an icon of the game; a smaller Electron (locales, `asar`); a way for the player to set a secret (the guide says that the store is `%APPDATA%\wishem\secrets.json`); a Godot-only build.

## Decisions

### D1: The package windows-export and the zip

New private package `nodejs/wishem/windows-export` (`@thrashplay/wishem-windows-export`), layer `Commands` of `render.mjs`. Dependencies: `@thrashplay/wishem-hub` (types and `InputRefusedError` for the part), `yauzl` and `yazl` (zip read and write, pure JavaScript, streams), `resedit` 3.1.1 (version text). Exports: `.` (`exportWindows`, `ExportError`, `ELECTRON_RELEASE`, `electronCacheFolder`, `windowsNameProblem`), `./part` (D7), `./testing` (D3). `package.json` `files` holds `shell`.

`exportWindows(options)` does these steps in order. A step that fails throws `ExportError` and the later steps do not run.

1. Check `out` (ends with `.zip`; exists and no `replace`: reason `out`).
2. Check the build: `product.json`, `run.mjs`, and `construct.mjs` exist, else `wishem: <build> is not a product build` (reason `build`); `page !== true` gives the no-page line of the spec (reason `build`).
3. Check the name (`windowsNameProblem(name)`, D2; reason `name`).
4. Get the release (D3), and report the step `electron` through `onStep`.
5. Report `zip`. Write `<out>.partial` with yazl: each entry of the release zip under `<name>/` (streamed from yauzl, with no extract to disk), except `electron.exe` and `resources/default_app.asar`; `<name>/<name>.exe` from `electron.exe` with the version text of D2; `<name>/resources/app/package.json`; the three files of `shell/`; each file of the build under `<name>/resources/app/build/` (`lstat`: a link in the build stops the export with reason `build`). Then `rename(<out>.partial, out)`.
6. On a failure after step 1: `rm(<out>.partial, { force: true })`.

`resources/app/package.json`: `{ "name": "wishem-game", "productName": "<name>", "version": "1.0.0", "main": "main.cjs", "private": true }`. `productName` sets the folder of the logs (D4).

### D2: The name and the version text

`windowsNameProblem(name): string | undefined` gives the reason text of the spec: `it is empty`, `it has more than 100 characters`, `it holds "<c>"` (a control character as `\u{<hex>}`), `it ends with a dot or a space`, `it is a reserved name of Windows`. The line is `wishem: the name "<name>" cannot be a Windows file name: <reason>`.

The version text uses `resedit` as `pack.mjs` of the spike: `NtExecutable.from(bytes, { ignoreCert: true })`, `VersionInfo.fromEntries`, `setStringValues` for each language of the file, `setFileVersion(1, 0, 0, 0)`, `setProductVersion(1, 0, 0, 0)`. The icon does not change. The `.exe` bytes stay in memory for this step only, with a peak RSS of about 1.3 GB (resedit on the 250 MB exe).

### D3: The Electron release and the cache

```ts
export const ELECTRON_RELEASE = {
  version: '45.7.0',
  fileName: 'electron-v45.7.0-win32-x64.zip',
  url: 'https://github.com/electron/electron/releases/download/v45.7.0/electron-v45.7.0-win32-x64.zip',
  sha256: '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82',
}
```

The SHA-256 is the line of the `SHASUMS256.txt` of the release (the planner read it on 2026-12-13). The size is 158 514 720 bytes.

`getRelease({ release, cacheFolder, fetch })`:

1. `<cache>/<fileName>` exists: hash it (stream). The same value: use it. A different value: remove it, then go on.
2. Download with `fetch(url)` (global `fetch`, redirects followed) to `<cache>/<fileName>.<pid>.partial`, hash while it streams. A gap of 60 seconds with no chunk aborts (`AbortController`). A status that is not 2xx fails with the status.
3. A different hash: remove the partial file; line `wishem: the Electron release has the SHA-256 <actual>, not <expected>`. The same hash: rename it to `<cache>/<fileName>`.

The URL scheme `file:` reads a local file with the same hash check (for tests only). `WISHEM_TEST_ELECTRON_RELEASE` (only tests set it) names a JSON file with an `ElectronRelease`; the command and the export runner read it through `releaseFromEnv()`. `electronCacheFolder(env, platform, home)` gives the folder of the spec.

`./testing` exports `writeFakeRelease(folder): Promise<ElectronRelease>`: a zip with `electron.exe` (an empty PE from `NtExecutable.createEmpty()` with a version text of `GitHub, Inc.`), `resources/default_app.asar`, `LICENSE`, `LICENSES.chromium.html`, `locales/en-US.pak`, and a `file:` URL with its SHA-256. No test downloads the real release.

### D4: The game window

Three files in `windows-export/shell/`, plain CommonJS and ESM with no build step, copied to `resources/app/`:

- `main.cjs` (about 10 lines): `require('./shell.cjs').startShell({ electron: require('electron'), ... })`.
- `shell.cjs`: `startShell(deps)` with the logic, so a vitest test drives it with a fake `electron`, a fake `spawn`, and a fake `fs`.
- `launch.mjs`: the spike file: `process.on('message', stop)` and `process.on('disconnect', stop)`, where `stop` is `process.emit('SIGTERM') || process.exit(0)` (with no listener yet, run.mjs has started nothing), then `import(pathToFileURL(runFile))`.

`startShell`:

1. `app.requestSingleInstanceLock()` is false: `app.quit()` and return. On `second-instance`: `win.restore()` when minimized, then `win.focus()`.
2. `Menu.setApplicationMenu(null)`. At `whenReady`: open `<logs>/game.log` (`app.getPath('logs')`, truncate). Spawn `process.execPath` with `[launch.mjs, build/run.mjs, '--port', '0']`, `env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }`, `stdio: ['ignore', 'pipe', 'pipe', 'ipc']`, `windowsHide: true`. Never `utilityProcess` (the spike: it drops `--permission` with no error).
3. Split stdout and stderr into lines; write each to the log; keep the last 20. At the first `wishem: page at <url>` line, open `BrowserWindow({ title: name, width: 1280, height: 800, show: false, autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } })`, prevent `page-title-updated`, `setWindowOpenHandler(() => ({ action: 'deny' }))`, prevent `will-navigate` to another origin, `loadURL(<url>?log=<encoded log path>)`, show at `ready-to-show`.
4. Start limit 40 seconds (longer than the 20 seconds of `run.mjs`). No page line in time, or an exit before the page line: stop `run.mjs`, `dialog.showErrorBox(name, 'The game did not start.\n\n' + last lines)`, `app.quit()`.
5. `window-all-closed`: `stopRun()` (send `{ type: 'stop' }` when connected, else `kill('SIGTERM')`; `kill('SIGKILL')` after 7 seconds; resolve at `exit`), then `app.quit()`.
6. `run.mjs` ends while the window shows and no stop was asked: `showErrorBox(name, 'The game stopped.\n\n' + last lines)`, `app.quit()`.

The `runAsNode` fuse stays on (the spike). On Windows, the job object of Electron also ends the children when the main process crashes. On Linux, the `disconnect` of `launch.mjs` covers it.

### D5: The fault text of the product page

`ProductPage.tsx` reads `new URLSearchParams(location.search).get('log')` one time. With a value, `FAULT_TEXT` is `The game stopped because a script failed. See the log: <value>`. The value is text in a React node, never HTML.

### D6: The command wishem export

`command/src/cli.ts` gets the subcommand `export` with `EXPORT_OPTIONS` `build`, `out`, `replace`. The usage gets `       wishem export --build <folder> --out <file.zip> [--replace]`. It imports `@thrashplay/wishem-windows-export` dynamically, as `build`. `name` comes from `product.json` of the build. A step line goes to the terminal: `wishem: getting Electron 45.7.0` at `electron`, `wishem: writing the zip` at `zip`. `ExportError` prints its lines and exits 1. A different error prints `wishem: <message>` and exits 1.

### D7: The part export

`windows-export/src/part.ts` (subpath `./part`), browser-safe as the part `build` of #1664: it imports only types and `InputRefusedError` of `@thrashplay/wishem-hub`, and no `node:` module.

- `createExportState()` gives `ModelSubsystem<ExportPart>` with the ID `export`; the first part is `{ state: { status: 'idle' } }`.
- `export/start` (payload `{}`): refused with `An export runs. One export runs at a time.` while `running`; else `{ status: 'running', startSeq: input.seq, step: 'build' }`.
- `export/step` `{ startSeq, step: 'electron' | 'zip' }` and `export/report` `{ startSeq, status: 'done', file } | { startSeq, status: 'failed', lines }`: only from `export-runner`; a different `startSeq`, or a state that is not `running`, returns the same part. A wrong shape is refused with a path.

### D8: The export runner

`workbench-app/scripts/export-runner.ts`, `attachExportRunner(options)`, the same form as `attachBuildRunner` (input `export-runner`, reader `export-runner-reader`, one run at a time, `close()` waits, a `running` part at the attach gets the stopped line of the spec). One run:

1. `temp = await mkdtemp(join(tmpdir(), 'wishem-export-'))`.
2. `build({ product, productScripts, productViews, name: project, stepMs: 50, out: join(temp, project), replace: false })` (default `buildProductInChild`).
3. `exportWindows({ build: join(temp, project), out: join(root, 'build', `${project}-windows.zip`), name: project, replace: true, release: releaseFromEnv(), onStep })`. `onStep` submits `export/step`.
4. Report `done` with `build/<project>-windows.zip`, or `failed` with `relativeLines(lines, root)` of `BuildError` or `ExportError` (also `relativeLines(lines, temp)`), or `wishem: <message>`.
5. `finally`: `rm(temp, { recursive: true, force: true })`.

`start.ts` adds `createExportState()` to the subsystems and attaches the runner when `project` is set, next to the build runner, and closes it before the construct. It gives its option `build` to both runners, so the option `--hold-build` of the e2e server also holds the build of an export.

### D9: The download route

`workbench-app/scripts/export-routes.ts`: `exportPlugin({ root, pageHost: () => string, readPart: () => ExportPart | undefined })`, path `/@wishem/export/download`. Order of checks: method (405), `Host` header equal to `pageHost()` (403), a `done` state (404), the file is a regular file below `root` (`realpath`, 404). It streams the file with `Content-Type: application/zip`, `Content-Length`, `Content-Disposition: attachment; filename="<ascii name>"; filename*=UTF-8''<encoded name>`, and `Cache-Control: no-store`. `HEAD` sends the headers only. The JSON error bodies use the form of `secret-routes.ts`.

### D10: The export control of the app bar

See "UI". `views/AppBar.tsx` reads the part `export` with `useExportPart()` (`src/tools/page-parts.ts` of #1664) and passes `exportState`, `onExport` (`wishem.submit(exportInputs.start())`), and `exportHref`. With no part, no export item.

## Interfaces

`@thrashplay/wishem-windows-export`, `src/export-windows.ts`:

```ts
export interface ElectronRelease {
  version: string
  fileName: string
  url: string
  sha256: string
}
export type ExportStep = 'electron' | 'zip'
export interface ExportWindowsOptions {
  build: string
  out: string
  /** Default: `name` of `product.json`. */
  name?: string
  replace?: boolean
  release?: ElectronRelease
  cacheFolder?: string
  onStep?: (step: ExportStep) => void
  /** For tests. Default: global `fetch`. */
  fetch?: typeof fetch
}
export type ExportErrorReason = 'out' | 'build' | 'name' | 'download' | 'zip'
export class ExportError extends Error {
  readonly reason: ExportErrorReason
  readonly lines: readonly string[]
}
export const exportWindows: (options: ExportWindowsOptions) => Promise<{ file: string; bytes: number }>
export const ELECTRON_RELEASE: ElectronRelease
export const electronCacheFolder: (env: NodeJS.ProcessEnv, platform: NodeJS.Platform, home: string) => string
export const releaseFromEnv: (env?: NodeJS.ProcessEnv) => ElectronRelease | undefined
export const windowsNameProblem: (name: string) => string | undefined
```

`src/testing.ts` (subpath `./testing`): `export const writeFakeRelease: (folder: string) => Promise<ElectronRelease>`.

`shell/shell.cjs`:

```ts
export interface ShellDeps {
  electron: Pick<typeof import('electron'), 'app' | 'BrowserWindow' | 'Menu' | 'dialog'>
  spawn: typeof import('node:child_process').spawn
  fs: Pick<typeof import('node:fs'), 'createWriteStream' | 'mkdirSync'>
  appFolder: string // resources/app
  name: string // productName of package.json
  startLimitMs?: number // default 40_000
  stopLimitMs?: number // default 7_000
}
export function startShell(deps: ShellDeps): void
```

`src/part.ts` (subpath `./part`):

```ts
export const EXPORT_ID = 'export'
export const EXPORT_RUNNER_ID = 'export-runner'
export type ExportState =
  | { readonly status: 'idle' }
  | { readonly status: 'running'; readonly startSeq: number; readonly step: 'build' | 'electron' | 'zip' }
  | { readonly status: 'done'; readonly file: string }
  | { readonly status: 'failed'; readonly lines: readonly string[] }
export interface ExportPart {
  readonly state: ExportState
}
export type ExportReport =
  { startSeq: number; status: 'done'; file: string } | { startSeq: number; status: 'failed'; lines: string[] }
export const createExportState: () => ModelSubsystem<ExportPart>
export const exportInputs: {
  start: () => Input
  step: (payload: { startSeq: number; step: 'electron' | 'zip' }) => Input
  report: (payload: ExportReport) => Input
}
```

`@thrashplay/wishem-workbench-app`:

```ts
// scripts/export-runner.ts
export interface ExportRunnerOptions {
  hub: Hub
  root: string
  project: string
  product: string
  productScripts?: string | undefined
  productViews?: string | undefined
  build?: (options: BuildProductOptions) => Promise<ProductBuild> // default buildProductInChild
  exportWindows?: typeof exportWindows // for tests
}
export const attachExportRunner: (options: ExportRunnerOptions) => { close: () => Promise<void> }
// scripts/export-routes.ts
export const EXPORT_DOWNLOAD_PATH = '/@wishem/export/download'
export const exportPlugin: (options: {
  root: string
  pageHost: () => string
  readPart: () => ExportPart | undefined
}) => Plugin
// src/tools/page-parts.ts
export const useExportPart: () => ExportPart | undefined
// src/components/AppBar.tsx, new props of AppBarProps
exportState?: { state: 'idle' | 'running' | 'done' | 'failed'; step?: 'build' | 'electron' | 'zip'; file?: string; lines?: readonly string[] }
onExport?: () => void
exportHref?: string
```

## Data Model

`ExportPart` is new. It is not persisted. No store changes.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> running: export/start (step build)
  done --> running: export/start
  failed --> running: export/start
  running --> running: export/start (refused)
  running --> running: export/step electron, zip (same startSeq)
  running --> done: export/report done (same startSeq)
  running --> failed: export/report failed (same startSeq)
```

## Flow

The export from the page:

```mermaid
sequenceDiagram
  participant P as Page (AppBar view)
  participant H as Hub (part export)
  participant R as export runner
  participant B as buildProductInChild
  participant X as exportWindows
  participant G as GitHub releases
  P->>H: export/start
  H-->>R: running, startSeq, step build
  R->>B: out <temp>/my-game
  B-->>R: build, or BuildError
  R->>X: build, out build/my-game-windows.zip, replace
  X->>H: export/step electron (through R)
  alt cache has the release with the pinned SHA-256
    X->>X: read the cache
  else
    X->>G: GET electron-v45.7.0-win32-x64.zip
    G-->>X: bytes (hash checked)
  end
  X->>H: export/step zip (through R)
  X-->>R: file, or ExportError
  R->>H: export/report done or failed
  H-->>P: Exported: build/my-game-windows.zip [Download]
  P->>R: GET /@wishem/export/download (Vite route)
```

The game window on the computer of the player:

```mermaid
sequenceDiagram
  participant U as Player
  participant M as Game window (main.cjs)
  participant L as launch.mjs + run.mjs
  participant C as construct.mjs
  U->>M: start my-game.exe
  M->>M: single-instance lock (second start: focus the first window, end)
  M->>L: spawn execPath, ELECTRON_RUN_AS_NODE=1, --port 0, IPC
  L->>C: fork with --permission, --allow-fs-read
  C-->>L: listening
  L-->>M: wishem: page at http://127.0.0.1:52811/
  M->>C: window loads the page (?log=...)
  alt the player closes the window
    M->>L: { type: 'stop' }
    L->>C: SIGTERM
    C-->>L: exit
    L-->>M: exit 0
    M->>M: quit
  else run.mjs ends before the page line, or 40 s
    M->>U: message box: The game did not start. + lines
  end
```

## C4 changes

Context level after the change (all elements):

```mermaid
flowchart TB
  designer["Designer [Person]"]
  enduser["End user [Person]"]
  subgraph wishem["Wishem [Software System]"]
    sys["Wishem"]
  end
  gh["GitHub releases [External]"]
  electron["Electron releases [External] (new)"]
  claude["Claude command [External]"]
  anthropic["Anthropic [External]"]
  net["Network service [External]"]
  npm["npm registry [External]"]
  designer -->|Starts, edits, looks at| sys
  enduser -->|Runs a product build or the game exe| sys
  designer -->|Downloads the archive| gh
  sys -->|Downloads the Electron release HTTPS| electron
  sys -->|Starts claude -p| claude
  claude -->|Prompts HTTPS| anthropic
  sys -->|A task calls HTTP/S| net
  sys -->|Gets packages HTTPS| npm
```

Container level: only these elements change; the other containers and relationships of `docs/architecture/README.md` stay.

```mermaid
flowchart TB
  enduser["End user [Person]"]
  subgraph wishem["Wishem"]
    wb["Workbench process [Node.js]"]
    cmd["Wishem command process [Node.js]"]
    cache[("Electron release cache [folder] (new)")]
    gw["Game window process [Electron] (new)"]
    pp["Product process [run.mjs]"]
    cp["Construct process [construct.mjs]"]
  end
  electron["Electron releases [External] (new)"]
  wb -->|Reads and writes the Electron release| cache
  cmd -->|Reads and writes the Electron release| cache
  wb -->|Downloads HTTPS| electron
  cmd -->|Downloads HTTPS| electron
  enduser -->|Starts the game and looks at it| gw
  gw -->|Starts and stops, child process, IPC| pp
  gw -->|Shows the product page, HTTP, WebSocket| cp
  pp -->|Starts| cp
```

New: "Electron releases", "Electron release cache", "Game window process", and the seven relationships. The package dependency view gets `windows-export` and the arrows `command -> windows-export`, `workbench-app -> windows-export`, `windows-export -> hub`. `@thrashplay/wishem` (`workbench-archive`) depends on `windows-export`; the view leaves that package out, so it gets no arrow.

## Failure Modes

| Failure                                                    | Behavior                                                                                                       | Recovery                                |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| No network, a status that is not 2xx, or 60 s with no data | `download` with the line of the spec; no zip; the partial file is removed                                      | Connect, export again                   |
| Wrong bytes (a changed release, a proxy)                   | `download` with both SHA-256 values; the file is removed                                                       | Report it; the pin changes only in code |
| A cached file that is damaged                              | Hash differs: removed, then downloaded                                                                         | None                                    |
| Two exports at the same time (page and terminal)           | Each downloads to `<fileName>.<pid>.partial`; the rename of the second one replaces a file with the same bytes | None                                    |
| A second `export/start`                                    | Refused; the part does not change                                                                              | Wait                                    |
| The build fails                                            | `failed` with the relative lines; the earlier zip stays                                                        | Correct the product                     |
| A full disk during the zip                                 | `zip` with `wishem: <message>`; `<out>.partial` removed; the earlier zip stays                                 | Free space                              |
| The workbench stops during an export                       | The temporary folder can stay in the temp folder of the system; at the next attach, `failed`                   | Export again                            |
| `run.mjs` does not start on the player PC                  | Message box with the lines; `game.log`                                                                         | Send `game.log` to the designer         |
| `run.mjs` does not stop in 7 s                             | `SIGKILL` (on Windows, `TerminateProcess`); the job object ends the children                                   | None                                    |

The export is idempotent in its result: the same build gives the same file list. A run replaces the zip with `replace`. The download writes only the cache.

## Examples

```
$ wishem build --product product/model --product-scripts ./product/scripts --product-views product/views/react --name my-game --out build/my-game --replace
wishem: build at /home/ana/games/my-game/build/my-game
$ wishem export --build build/my-game --out build/my-game-windows.zip
wishem: getting Electron 45.7.0
wishem: writing the zip
wishem: Windows export at build/my-game-windows.zip
$ wishem export --build build/my-game --out build/my-game-windows.zip
wishem: build/my-game-windows.zip exists; use --replace
$ echo $?
1
```

```
GET /@wishem/export/download HTTP/1.1
Host: 127.0.0.1:5199

HTTP/1.1 200 OK
Content-Type: application/zip
Content-Length: 158301442
Content-Disposition: attachment; filename="my-game-windows.zip"; filename*=UTF-8''my-game-windows.zip
Cache-Control: no-store
```

```
GET /@wishem/export/download HTTP/1.1
Host: 127.0.0.1:5199

HTTP/1.1 404 Not Found
Content-Type: application/json
Cache-Control: no-store

{"error":"No export to download."}
```

## Package Impact

| Package                                | Published     | Bump  | Why                                                              |
| -------------------------------------- | ------------- | ----- | ---------------------------------------------------------------- |
| `@thrashplay/wishem-windows-export`    | private (new) | minor | The export, the game window, the part `export`, the fake release |
| `@thrashplay/wishem-product-build`     | private       | minor | The fault text with `log`                                        |
| `@thrashplay/wishem-command`           | private       | minor | `wishem export`                                                  |
| `@thrashplay/wishem-workbench-app`     | private       | minor | The runner, the route, the app bar, the specimens                |
| `@thrashplay/wishem-workbench-archive` | private       | patch | Depends on `windows-export`, and the archive holds it            |
| `@thrashplay/wishem-docs-check`        | private       | patch | Depends on `windows-export` for development                      |

No published package changes. No breaking change.

## UI

The option chosen: (A) the item `Export to Windows` in the menu `Project` of #1664, a status mark beside the build mark, and a result line under the bar, as the result of a build. The lead agent did the brainstorm alone (autonomous flow). Options B and C are in design-record.md.

```
+------------------------------------------------------------------------------------------+
| wishem. / my-game              [Project v]  (o) EXPORTING Getting Electron  [Reset title] |
+------------------------------------------------------------------------------------------+
                                 +---------------------+
                                 | Build               |
                                 | Export to Windows   |   (disabled while an export runs)
                                 +---------------------+
+------------------------------------------------------------------------------------------+
| Exported: build/my-game-windows.zip   Download                                           |
+------------------------------------------------------------------------------------------+
+------------------------------------------------------------------------------------------+
| ! The export failed.                                                                     |
|   wishem: the download of Electron 45.7.0 failed: getaddrinfo ENOTFOUND github.com       |
+------------------------------------------------------------------------------------------+
```

- Components: no new component. `MenuButton`, `Spinner`, and the result lines of #1664 are reused. The mark is `Spinner` + `Exporting` (`font-mono text-label font-medium uppercase`) + the step text (`text-label`), in one element with `role='status'`. The `Download` link uses the link style of the bar (`text-ui underline`, focus ring of `ui`), not a button: it is a navigation to a file.
- States: idle (no mark, no line); running in each step; done; failed; building and exporting (two marks, then two lines, build first). Each in light and dark. The item is disabled while running.
- Narrow viewport (below 640 px): the step text hides (`sr-only` below `sm`), `Exporting` stays. The result lines wrap; a file name wraps with `break-all`.
- Keyboard and focus: the menu keys of #1664. `Export to Windows` closes the menu and the focus goes to `Project`. The `Download` link is the next Tab stop after the result text. No focus move at the end of an export; the `status` role announces the result.
- Style guide: the group `app-bar` gets the five specimens of the spec.

## Rules of the tests

- No test downloads the real release. Each test uses `writeFakeRelease` and a cache in a temporary folder (`WISHEM_ELECTRON_CACHE`), or the option `release`. A test of the download uses a local HTTP server on port 0 that the test starts and closes.
- The shell test drives `startShell` with fakes; it starts no Electron. The `launch.mjs` test starts real Node.js processes with a fixture build (`product-build/src/run/fixture-build.ts`), and kills each process group in a `finally`.
- Limits: a build about 20 s, `BUILD_MS = 120_000`; an export with the fake release about 2 s, `EXPORT_MS = 60_000`; a stop of `run.mjs` about 1 s, `STOP_MS = 15_000`; the server start `START_MS = 90_000`. `TEST_MS` is the sum plus 20%.
- A test of an event during an export holds the export at a hold point: a stub `build` or `exportWindows` that returns a promise that the test resolves. No test relies on a duration.
- Each new test with real processes or a browser runs 5 times (3 plain, 2 with `under-load.mjs`). Only the agent with the one UI test run runs `test:ui`.

## The test guide

The results below are the results after the change. The gate runner does steps 1 to 3. Steps 4 to 6 need Windows; they are person steps, and the owner does them.

### Step 1: the package

1. `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-windows-export test` passes.

### Step 2: the command on Linux

2. Do the four checks:
   - In a project `my-game` with a React view (`wishem new my-game`, then the folder `product/` of the fixture `workbench-app/tests/fixtures/project-build/my-game`), run the `wishem build` and `wishem export` commands of "Examples" with `PATH` that has no `zip` and no `unzip`. The export commands print the lines of "Examples". The build prints the `wishem: build at` line among its other lines. The first export downloads 158 514 720 bytes to `~/.cache/wishem/electron/`.
   - `unzip -l build/my-game-windows.zip` (with the tool, after the export) lists `my-game/my-game.exe` and `my-game/resources/app/build/run.mjs`, and no `electron.exe`.
   - Run the export again with `--replace`: no download (the cache), and the zip is replaced.
   - Set `WISHEM_ELECTRON_CACHE=cache`: the line `wishem: WISHEM_ELECTRON_CACHE must be an absolute path`, exit code 1.

### Step 3: the export from the page

3. Do the four checks:
   - `wishem workbench --port 5199 --hub-port 5198` in `my-game`. Press `Run`. Open `Project`, select `Export to Windows`. The bar shows `Exporting` with `Building the game`, then `Writing the zip`. `Export to Windows` is disabled. The stage still runs.
   - The line shows `Exported: build/my-game-windows.zip`. Select `Download`: the browser saves `my-game-windows.zip`. `build/my-game` does not change.
   - Replace the content of `product/scripts/Roll.ts` (a script with the sidecar `Roll.script.json`) with `throw new Error('broken at load')`, then export again: the alert `The export failed.` with the line `wishem: the product scripts are not correct: Roll.ts: the code file cannot be loaded: broken at load`, and no absolute path.
   - `pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=project-export` passes.

### Step 4 (person, Windows): the game

- Copy the zip of step 3 to Windows 10 or 11 with no Node.js. Extract it. Start `my-game.exe`. SmartScreen can warn ("Windows protected your PC"): select "More info", "Run anyway".
- One window `my-game` opens with the page. Press `Start`. The game plays with the same art, sound, and scripts as the stage of the workbench (AC3).
- Task Manager: `my-game.exe` processes; its "Details" show `my-game` as the description.

### Step 5 (person, Windows): one instance and the close

- Start `my-game.exe` again: the first window comes to the front, no second window, no port message.
- Close the window. In 10 seconds, Task Manager shows no `my-game.exe` process.

### Step 6 (person, Windows): a fault

Export a product whose script calls `readFileSync('C:\\Windows\\win.ini')` at the event `time/advance`. Start the game, press `Start`. The page shows `The game stopped because a script failed. See the log: C:\Users\<you>\AppData\Roaming\my-game\logs\game.log`, and the file holds the fault line with `ERR_ACCESS_DENIED`.

## Risks / Trade-offs

- [The `.exe` has no signature; SmartScreen warns] → The guide says it (AC9). A certificate is a decision of the owner.
- [Electron 45 has Node.js 24: no `--allow-net`, so the network of a script is not limited by flags] → The same as `node run.mjs` on Node.js 24, which `product-build` supports. Move to Electron 46 when it is stable (a new pin and SHA-256).
- [The open bugs #1697 and #1698 (one fault): a product script can read and write a database file outside its permissions with `node:sqlite`] → This change does not correct them. The exported game runs the same processes, so treat it as open to the same fault: "A read outside the build" holds for `node:fs`, not for `node:sqlite`. The bugs report a test on Node.js 26.13.1; no test ran on the Node.js 24.23.0 of Electron.
- [`runAsNode` stays on: a local program can use the game `.exe` as Node.js] → Accepted by the spike; the player runs the exe as their own user.
- [The zip is about 162 MB, and the first export downloads about 159 MB] → The step text `Getting Electron` shows the cause. No trim of locales.
- [The `.exe` in memory for `resedit`: a peak RSS of about 1.3 GB (resedit on the 250 MB exe)] → One step, one file; the workbench process has room. A heap failure gives `failed` with the message.
- [A game with a secret: the player has no way to set it] → Non-goal; the guide names the store path.
- [No automated run on Windows in CI] → The steps 4 to 6 are person steps. A Windows CI job is outside the files that this change can change.

## Migration Plan

New feature; nothing to migrate. Rollback: revert the change; the cache folder can stay.
