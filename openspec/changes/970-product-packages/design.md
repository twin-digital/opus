# Design

## Context

See `proposal.md` for the reason. `buildProduct` (`product-build/src/build/build-product.ts`) checks the model, the bytes, and the product scripts (`checkProductScripts`), then makes three Vite bundles. `runConfig` (`run-config.ts`) builds `construct.mjs` with `ssr.noExternal: true`, the conditions `source` and the server conditions, and `codeSplitting: false`. The virtual module `virtual:wishem-product-scripts` imports each code file of the scripts folder by its absolute path. `checkScripts` of the builder refuses a product with `dependencies` (`PACKAGES_LINE`); the test is "a product with packages" in `build-product.test.ts`. `run.mjs` starts `construct.mjs` with `--permission` and one read path, the build folder (`constructProcessOptions`).

Facts from probes with Vite 8.3.4 on Node.js 26.13.1 and a hand-made pnpm layout (`design-record.md` "Probes"):

- A script in `product/scripts` that imports `noise` gets the code of the real file in `node_modules/.pnpm` into the bundle, with no change of the configuration. A CommonJS package works: Rolldown adds `createRequire(import.meta.url)`.
- A package with `import s from '<root>/product/model/state.json?raw'` puts the text of the model into the bundle. A plugin `resolveId` with `enforce: 'pre'` sees the importer and the specifier, and `this.error` stops the build.
- A package whose code reads `./data.txt` at the load bundles with no error, and its load fails with `ENOENT` in the build folder. Rolldown moves the code of a package into the `//#region` of a different module, so a region does not name the package. A hidden source map (`sourcemap: 'hidden'`) and `SourceMap.findOrigin` of `node:module` give the file of the package.
- A package with only the condition `browser` fails the bundle. The error text holds the path of the package after `Caused by:`. A lazy `require('./x.node')` fails the bundle with `[PARSE_ERROR]` and a path relative to the root of Vite.
- A missing `module` file or a missing target of the condition `source` does not fail: Vite falls back.

## Goals / Non-Goals

**Goals:** every item of the scope of #970.

**Non-Goals:** a build with no Node.js (#962); a package with an install script or a native module (#967); the packages of a view (a view that imports a product package stops the page bundle, D4); an install by `wishem build`; the read paths of the script processes (#1199).

## Decisions

### D1: The bundler (question 4 of #967)

The bundler is the Vite (Rolldown) build of `construct.mjs` that exists. It resolves a bare import from the real path of the importer, so a product script finds the packages of `product/node_modules`, and a package finds the packages that its slot links. Tree shaking keeps only the code that the scripts use. The build has no `node_modules`, so `construct.mjs` keeps its one read path. Record this decision in the section of the product build in `docs/architecture/README.md`.

### D2: The order of the build

1. `checkOutput`, `checkModel`, `checkBytes` (as today).
2. With `--product-scripts` in a project (`scriptPackages(folder)?.side === 'product'`): the link stop (D5), the not-installed check (D3), then `checkProductScripts` (D7, stage 1).
3. The views, Docker (as today).
4. Remove `<folder>/construct.mjs.map` when it exists. Then the page bundle with the view guard (D4), `run.mjs`, and `construct.mjs` with the guard (D4) and a hidden source map. A rejected bundle: D4 refusal, else D7 stage 2, else the error as today.
5. `findWorkbenchModule`, then `findProjectModule` (D4; the page bundle gets `page: true`).
6. The load check (D6), then remove `construct.mjs.map`.
7. The Godot export, the model copy, `bytes`, `product.json`, `README.txt`, the notices, the archive (as today).

Remove `PACKAGES_LINE` and its refusal. `BuildErrorReason` gets `packages` for each line of D3 to D7. Each check before step 4 writes no file. A failure after it removes the files of the run (as today).

### D3: The not-installed check

For each name in `dependencies` of `product/package.json`, `product/node_modules/<name>` must be a link whose real path is a folder strictly below `<real root>/node_modules/.pnpm/<slot>/node_modules/` and holds a `package.json` (`isProductPackageFolder`). A link to a missing folder, a real folder (another installer), and a link out of `.pnpm` give the line (not installed by the workbench). One line for each such name, in the order of the file. `wishem build` runs no install: the build holds what the workbench runs.

### D4: The closure, the guard, and the module check

`sidePackageFolders(root, 'product')` (`scripts/node`): start from each link in `product/node_modules` (and in `@scope` folders). For each link, take its real path. Keep it only when `isProductPackageFolder` holds (D3); `.pnpm` itself and a real folder are never kept. Then visit each link in the `node_modules` folder that holds the package (for a scoped name, the folder two levels up), once for each folder. Follow no link out of `.pnpm`. With `hoist=false`, a slot links only the declared packages, so the set is the closure.

`productSources(scriptsFolder)` (`product-build`) gives `{ root, scripts, packages }` with real paths, or `undefined` outside a project. The guard plugin `productImportsPlugin(sources, refusals)` (`enforce: 'pre'`) judges each import whose importer has a real path below `scripts` or below a folder of `packages`:

- A specifier with `?` is refused.
- `this.resolve(source, importer, { ...options, skipSelf: true })`. `null`: return `null`. An unresolved ESM import fails the bundle (D7). An unresolved CommonJS `require` stays a runtime `require` in `construct.mjs`. The construct process resolves it in the build folder only (permission model), so a `try { require('x') } catch {}` of a package builds and runs.
- An external ID: allowed when `isBuiltin(id)`; else refused.
- An ID that starts with `\0`: allowed (a virtual module).
- An ID with `?`: refused. Else its real path must be below a folder of `packages`, or below `scripts` when the importer is below `scripts`. Else refused.

A refusal pushes `{ importer, specifier, packageFolder }` and calls `this.error`. `buildProduct` prints the line of the spec for the first refusal. `<specifier>` is the text of the import. `<file>` is the path of the script below the scripts folder.

`findProjectModule(ids, sources, { views, page, wishemRoot })` (`module-check.ts`): for each cleaned ID with a real path below `<root>/product`, `<root>/workbench`, or `<root>/node_modules/.pnpm`, it gives the first ID that is not below `scripts`, `views`, or a folder of `packages`. `views` is a real path (`realpath` of `options.productViews`, so a project below a link works). The line is `workbenchModuleLine`. It runs on the IDs of the three bundles. For the page bundle (`page: true`), a folder of `packages` is not allowed, and an absolute ID that is below neither `<root>` nor `wishemRoot` is refused. `wishemRoot` is the folder above the first `node_modules` segment of the real path of `product-build`, else the folder with `pnpm-workspace.yaml` above it.

The page bundle (`pageConfig(views, outDir, guard?)`) gets `viewImportsPlugin(sources, views, refusals)` (`enforce: 'pre'`) when `sources` is set. For an importer below `views`, it resolves the import with `skipSelf`. When the real path of the result is below a folder of `packages` or below `<root>/product/node_modules`, it pushes `{ importer, specifier, packageFolder }` and calls `this.error`. `buildProduct` prints `wishem: the view <file> imports the package <name>; a view cannot use a product package` (`<file>` is the path below the views folder). A view that uses a product package is out of scope. No product package reaches the page bundle, so no `?raw` of a package can put a file of the project in `page/assets`.

### D5: The link stop

`outsideLinks(root)` filtered to `side === 'product'` or `side === undefined`. One line of the spec for each link. The bundler follows links, so a warning (as in the workbench) is not enough.

### D6: The load check

`construct.ts` gets the option `--check` (`parseArgs`): it registers the signal listeners as today, loads the scripts and runs `checkScripts`, and does no other step. It sends the messages of the spec `wishem/distribution/product-process`, prints its line, and ends. `stack` is read in `try`: a value that throws gives `''`.

`checkLoad({ folder, limitMs = 20_000, preload })` (`product-build/src/build/load-check.ts`) forks `<folder>/construct.mjs --check` with `constructProcessOptions(folder, { preload })`, `cwd: folder`, `stdio: ['ignore', 'pipe', 'pipe', 'ipc']`, and `startReaper(child.pid)`. It reads and drops all data of stdout and stderr (a full pipe never blocks the child). It never rejects. It gives `loaded`, `failed` (text, stack), `limit` (after `SIGKILL`), or `exit` (code, signal). It waits for `close` before it returns. The reaper (a detached process) ends up to about 500 ms after the child.

In `--check`, `construct.ts` awaits the callback of `process.send`, then calls `process.exit(0)` or `process.exit(1)`: a package that starts an interval at its load cannot keep the process alive, and no message is lost.

A package can read `--check` in `process.argv` and act differently. `--check` is a diagnostic, not a security boundary. The permission model of `run.mjs` is the boundary. The designer guide says that `run.mjs` is the way to run a build. `BuildProductOptions` gets `loadCheckMs` and `loadCheckPreload` for tests.

`runConfig` sets `sourcemap: 'hidden'` and `sourcemapExcludeSources: true` for the entry `construct` only: the map has no `sourcesContent`. `stackPackage(stack, folder, sources)` takes each frame with `construct.mjs:<line>:<column>` in order, calls `findOrigin` of the map `<folder>/construct.mjs.map`, resolves `fileName` against `folder`, and gives the first `packageFolderOf` result whose real path is in `sources.packages`.

### D7: The package line

`<name>` and `<version>` come from `name` and `version` of `<folder>/package.json`. When a field is not a string, use the base name of the folder (two segments for `@scope`) and `(no version)`. `reasonLine(text)` removes each ESC sequence (CSI and OSC), replaces each other C0 or C1 control character and DEL with `\u{<hex>}` (NUL gives `\u{0}`), takes the first line that is not empty after a line `Caused by:`, else the first line that is not empty and does not start with `Build failed with`, trims it, and cuts it to 500 characters with `...`. `readNotice` of `notices.ts` uses the same fallback for a product package (no string `name` or `version` gives no TypeError).

- Stage 1, the check: a result with `packageFolder` whose real path is in `sources.packages` gives the package line with `reasonLine(message without "<file>: the code file cannot be loaded: ")`, then the line of the check that exists.
- Stage 2, the bundle: in the error text and in `errors[].id`, find each path with a `node_modules` segment (absolute, or relative: resolve it against `process.cwd()`, the base of Rolldown). The first `packageFolderOf` result in `sources.packages` gives the package line with `reasonLine(message)`.
- Stage 3, the load check: `stackPackage` gives the package; the reason is `reasonLine(text)`. With no package: the script line of the spec.

### D8: The package folder of a load error

`ScriptError` gets `packageFolder` (constructor option). `readScriptSources` computes it in `inScript`, in `try`. It reads no file of the project root: the check process denies the read of `<root>/pnpm-workspace.yaml` and `<side>/package.json`. It takes the project root and the side from the path `<root>/<side>/scripts` of the scripts folder, and takes the allowed folders from `sidePackageFolders(root, side)`, which reads only `<side>/node_modules` and `node_modules/.pnpm`. A path of another form, or a side with no package folder, gives `undefined`. For each path with `/node_modules/` in the frames of `error.stack` (a `file://` URL is changed with `fileURLToPath`), in order, else in the message, take `packageFolderOf` and its real path. Keep the first one that is below the real project root and in `sidePackageFolders(root, side)`. Skip each other path: a path of Wishem itself (for example `.../node_modules/@thrashplay/wishem-scripts/dist/read-sources.js` in an installed workbench) never counts. The process of the check sends `{ t: 'refused', reason: 'scripts', message, packageFolder }` when it is set. `checkProductScripts` copies a string `packageFolder` into its result.

## Security

How the build keeps each rule of #968:

| Rule of #968                                              | In the build                                                                                                                                             |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No install script (`--ignore-scripts`, `allowBuilds: {}`) | The build runs no pnpm and no lifecycle script. Package code runs at the build only in the check process and the load check, under the permission model. |
| `--ignore-pnpmfile`                                       | No pnpm runs, so no pnpmfile runs.                                                                                                                       |
| The pinned pnpm and the pinned layout options             | The build does not install. It reads the layout that the workbench made. The closure needs the isolated layout.                                          |
| `hoist=false`                                             | The bundler looks in parent folders. With a hidden hoist folder of a different pnpm, the guard still refuses a file outside the closure.                 |
| `hoistWorkspacePackages: false`                           | The guard and `findProjectModule` refuse a file of `workbench/` and of `product/` outside the scripts and the views.                                     |
| No file outside the project in a bundle                   | The page bundle holds no product package (`viewImportsPlugin`), and `findProjectModule` refuses a page module outside the project and Wishem (D4).       |
| The link check                                            | A link out of the project stops the build (D5).                                                                                                          |
| The read paths of the script processes                    | The check process keeps them. The construct process keeps one read path, the build folder. The load check uses the same flags.                           |
| `product/model` unreadable                                | The construct process reads `model/` of the build, as today. No bundle holds a file of `product/model` (D4).                                             |
| An empty environment of the script processes              | The load check gets the environment of `run.mjs` (empty).                                                                                                |

The limit of #1199 (a script reads `.pnpm` by path) applies to the check process of the build, as in the workbench. It does not apply to a product build.

## Interfaces

`@thrashplay/wishem-scripts`:

```ts
// entry node, src/packages.ts
export const sidePackageFolders: (root: string, side: ScriptSide) => ReadonlySet<string>
export const packageFolderOf: (path: string) => string | undefined
// root entry, src/types.ts
export class ScriptError extends Error {
  readonly packageFolder: string | undefined
  constructor(message: string, options?: { packageFolder?: string | undefined })
}
```

`@thrashplay/wishem-construct-manager` (entry `node`):

```ts
export type ProductScriptsCheck =
  { ok: true; count: number } | { ok: false; reason: 'load' | 'scripts'; message: string; packageFolder?: string }
```

`@thrashplay/wishem-product-build` (internal modules of `src/build/`):

```ts
export type BuildErrorReason = /* as today */ 'packages'
export interface ProductSources {
  root: string
  scripts: string
  packages: ReadonlySet<string>
}
export const productSources: (scriptsFolder: string) => ProductSources | undefined
export interface ImportRefusal {
  importer: string
  specifier: string
  packageFolder: string | undefined
}
export const productImportsPlugin: (sources: ProductSources, refusals: ImportRefusal[]) => Plugin
export const viewImportsPlugin: (sources: ProductSources, views: string, refusals: ImportRefusal[]) => Plugin
export const isProductPackageFolder: (root: string, folder: string) => boolean
export const findProjectModule: (
  ids: readonly string[],
  sources: ProductSources,
  options?: { views?: string; page?: boolean; wishemRoot?: string },
) => string | undefined
export const reasonLine: (text: string) => string
export const packageLine: (folder: string, reason: string) => string
export const bundleErrorPackage: (error: unknown, sources: ProductSources) => string | undefined
export type LoadCheck =
  | { ok: true }
  | { ok: false; reason: 'failed'; text: string; stack: string }
  | { ok: false; reason: 'limit'; limitMs: number }
  | { ok: false; reason: 'exit'; code: number | null; signal: NodeJS.Signals | null }
export const checkLoad: (options: { folder: string; limitMs?: number; preload?: string }) => Promise<LoadCheck>
export const stackPackage: (stack: string, folder: string, sources: ProductSources) => string | undefined
// BuildProductOptions gets: loadCheckMs?: number; loadCheckPreload?: string
// RunConfigOptions gets: sources?: ProductSources; refusals?: ImportRefusal[]
// pageConfig gets: guard?: { sources: ProductSources; views: string; refusals: ImportRefusal[] }
```

```mermaid
classDiagram
  class ScriptError { message; packageFolder? }
  class ProductScriptsCheck { ok; reason; message; packageFolder? }
  class ProductSources { root; scripts; packages }
  class ImportRefusal { importer; specifier; packageFolder? }
  class LoadCheck { ok; reason; text; stack }
  ScriptError --> ProductScriptsCheck : refused
  ProductSources --> ImportRefusal : guard
```

New: `ProductSources`, `ImportRefusal`, `LoadCheck`. Modified: `ScriptError`, `ProductScriptsCheck`, `BuildErrorReason`.

## Sequence

```mermaid
sequenceDiagram
  participant C as wishem build (command process)
  participant K as Check process
  participant V as Vite (in C)
  participant L as construct.mjs --check
  C->>C: outsideLinks, not-installed check
  C->>K: checkProductScripts (read paths of the side)
  K-->>C: refused {message, packageFolder} / checked
  C->>V: bundles; guard on each import of the project
  V-->>C: rejected (refusal, or error with a package path) / module IDs
  C->>C: findWorkbenchModule, findProjectModule
  C->>L: fork, --permission, read path = build folder, empty env, reaper
  L-->>C: loaded / load-failed {text, stack}; limit: SIGKILL
  C->>C: stack + hidden source map -> package; remove construct.mjs.map
  C->>C: Godot, model, notices, archive
```

## Container diagram

The whole level, with the containers of #968. New: the two relationships marked `new`.

```mermaid
flowchart LR
  designer([Designer])
  enduser([End user])
  registry[(npm registry - external)]
  subgraph wishem [Wishem]
    page[Page]; wp[Workbench process]; pcp[Product construct process]; reaper[Reaper]; check[Check process]
    wsp[Workbench script process]; ccp[Code check process]; pnpm[pnpm process]
    mf[(Model folder)]; pmf[(Product model folder)]; blobs[(Hidden byte stores)]; psf[(Product scripts folder)]
    wsf[(Workbench scripts folder)]; views[(Views folders)]; pkgs[(Project packages)]
    cmd[Wishem command process]; pixi[PixiJS page]; rps[React page server]; rp[React page]; pp[PixiJS process]
    scp[Sample construct process]; gr[Godot runner]; ga[Godot application]; ge[Godot export]
    pb[(Product build)]; ppage[Product page]; cproc[Construct process]; rb[Reaper of a build]; prod[Product process]
    gab[Godot app of a build]; aw[Archive writer]; arch[(Workbench archive)]
  end
  designer -->|Starts| cmd
  cmd -->|Reads the product packages to bundle them - file system - new| pkgs
  cmd -->|Starts for the load check - child process, IPC - new| cproc
  cmd -->|Writes - file system| pb
  cmd -->|Reads - file system| psf
  cmd --> check
  enduser -->|Runs| prod
  prod -->|Starts and stops - child process, IPC| cproc
  cproc -->|Reads - file system| pb
  pnpm -->|Installs - file system| pkgs
  pnpm -->|Gets the packages - HTTPS| registry
```

## Failure Modes

| Failure                                       | Result                                                      | Recovery                         |
| --------------------------------------------- | ----------------------------------------------------------- | -------------------------------- |
| A dependency not installed                    | D3 line; no file                                            | Start the workbench              |
| A link out of the project                     | D5 line; no file                                            | Remove the link                  |
| A package import with a query or out of it    | Guard line; files removed                                   | Remove the package or the import |
| A view imports a product package              | View line; files removed                                    | Remove the import                |
| A package fails in the check, bundle, or load | Package line; files removed                                 | Remove the package or the import |
| The load check hangs                          | `SIGKILL` after 20 s; limit line; files removed             | Find the loop                    |
| The builder ends during the load check        | The reaper kills the check process                          | Build again                      |
| A package uses an API that Node.js 24 lacks   | The build passes; the handler fails at the run (pause line) | Not found by the build           |

Each check is idempotent. A failed build leaves no build folder and no archive.

## Examples

```console
$ wishem build --product product/model --product-scripts product/scripts --product-views product/views/react --name my-game --out build/my-game
wishem: product /home/ana/my-game/product/model
wishem: product scripts /home/ana/my-game/product/scripts
wishem: views /home/ana/my-game/product/views/react
wishem: 4 component types, 1 entity
wishem: build at /home/ana/my-game/build/my-game
wishem: archive at /home/ana/my-game/build/my-game.tar.gz
```

Error cases (each ends with exit code 1):

```console
wishem: the package late of product/package.json is not installed. Start the workbench to install the packages, then build again.
wishem: the link product/node_modules/x leads to /home/ana/outside, which is outside the project. A build bundles no file outside the project.
wishem: the package leak 1.0.0 imports ../../../../../product/model/state.json?raw, which is not a file of a product package
wishem: the view Count.tsx imports the package leak; a view cannot use a product package
wishem: the package selfread 1.0.0 cannot run in the product construct: ENOENT: no such file or directory, open '/home/ana/my-game/build/my-game/data.txt'
wishem: the package native-lazy 1.0.0 cannot run in the product construct: [PARSE_ERROR] Invalid Character `\u{0}`
wishem: the package browser-only 1.0.0 cannot run in the product construct: No "exports" main defined in /home/ana/my-game/product/node_modules/browser-only/package.json imported from /home/ana/my-game/product/scripts/Count.ts
wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: No "exports" main defined in /home/ana/my-game/product/node_modules/browser-only/package.json imported from /home/ana/my-game/product/scripts/Count.ts
```

The reasons come from Node.js and Rolldown (the text above is the text of Node.js 24 and 26). A test matches the package line up to the reason, and the stable part of the reason.

## Package Impact

| Package                                    | Published | Bump  | Why                                                                        |
| ------------------------------------------ | --------- | ----- | -------------------------------------------------------------------------- |
| `@thrashplay/wishem-product-build`         | private   | minor | packages in `construct.mjs`, guard, module check, package line, load check |
| `@thrashplay/wishem-scripts`               | private   | minor | `sidePackageFolders`, `packageFolderOf`, `ScriptError.packageFolder`       |
| `@thrashplay/wishem-construct-manager`     | private   | minor | `packageFolder` in `checkProductScripts` and in `refused`                  |
| `@thrashplay/wishem-command`               | private   | patch | `wishem build` builds a product with packages (no code change)             |
| `@thrashplay/wishem` (`workbench-archive`) | private   | patch | fixtures and the guide test                                                |

No package and no dependency between packages is added. `render.mjs --check` stays green with no change of the package view.

## Tests and fixtures

- The layout helper is `construct-manager/src/script-packages-support.ts` (`addPackage`, `makeLayout`), extended with a `LICENSE`, the slot link of a parent, a scoped name, and a `version` option. `product-build` imports it as `@thrashplay/wishem-construct-manager/script-packages-support`. The tests of `scripts` (Tasks 2 and 4) use their own small helper in `scripts` (`scripts` must not depend on `product-build`). A hand-made layout needs no pnpm.
- The tests through `checkProductScripts` start `construct-manager/dist/product-construct-process.js` (`launchers.ts` `PROCESS_FILE`), which loads `dist/` of `scripts`. Build `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` with `heavy.mjs` before such a test (the class of #1175).
- The guide test spawns the pinned pnpm of `workbench-archive` (`pnpmBin()` and the install arguments of `installPackages`) with `launcherEnv()`, `detached: true`, and its own limit, with `file:` fixtures, a store in a temporary folder, and a closed registry port. No test calls the npm registry, and no test installs the archive with npm. The test runs `command/dist/cli.js` of the checkout. It runs with `node --test tests/build-packages.guide.test.ts` in `workbench-archive` (the script `test:ui` runs `tests/*.guide.test.ts`; `test` runs only `src/**/*.test.ts`).
- New fixtures in `workbench-archive/tests/fixtures/packages/`: `leak`, `selfread`, `browser-only`, `native-lazy`, `throws-at-load`, each with `package.json` and `LICENSE`. The guide steps make `late` and `outside`. `noise` gets `step` with the text `noise-fixture-code`, and `png` the text `png-fixture-code`, and both get a `LICENSE`. No value that `packages.guide.test.ts` of #968 reads changes (a check of the files, not a run: that test installs the archive with npm).
- The run of a build uses each Node.js binary of `WISHEM_TEST_NODES` (separated by `path.delimiter`; default `process.execPath`). The apply runs with `/usr/local/share/nvm/versions/node/v24.16.0/bin/node` and `/home/sean/.nvm/versions/node/v26.13.1/bin/node`, and runs the vitest files of real processes with both.
- Margins: each limit is at least 3 times the expected time; each wait has its own limit, less than the test timeout. Hold points are events (a line, an IPC message, a test preload), not delays. Each test kills each process group that it started (pnpm, `run.mjs`, the load check), on a pass and on a failure.

## The test guide

The steps use an installed workbench. A person runs a build with `run.mjs`, not with `node construct.mjs --check` (that has no permission model). All results are the results after the change. `<work>` holds a copy of `nodejs/wishem/workbench-archive/tests/fixtures/packages` in `<work>/packages`. The automated test is `workbench-archive/tests/build-packages.guide.test.ts`, one `t.test` for each step. It replaces the start of the workbench with `installPackages` and the installed command with `command/dist/cli.js`. Limits (expected time in brackets): install 30 s (1 s), build 30 s (3 s), start of `run.mjs` 20 s (1 s), a tick 10 s (1 s), the stop 15 s (3 s). The `timeout` of each `t.test` is the sum of its waits plus 20 %.

1. `wishem new my-game`. Copy the definitions, `state.json`, the views `ClearColor` and `Count`, and the script `Count` of the sample product into `my-game/product/`. Change `Count.ts`: `import { step } from 'noise'`, and `count + step()` in place of `count + 1`. Add `noise`, `leak`, `selfread`, `browser-only`, `native-lazy`, and `throws-at-load` as `file:<work>/packages/<name>` to `dependencies` of `product/package.json`, and `png` to `workbench/package.json`. Make `<work>/outside` with a `package.json` (`name` `x`, `version` `1.0.0`). Run `wishem workbench --port 0 --hub-port 0`, wait for the address of the page, and press Ctrl+C. Result: `wishem: the packages are installed`; `product/node_modules/noise` exists.
2. `wishem build --product product/model --product-scripts product/scripts --product-views product/views/react --name my-game --out build/my-game`. Result: the six lines of "Examples", exit code 0. `construct.mjs` holds `noise-fixture-code` and not `png-fixture-code`. `THIRD-PARTY-NOTICES.txt` names `noise 1.0.0` and not `png`. The build holds no `node_modules` and no `.map` file.
3. Extract `build/my-game.tar.gz` in an empty folder outside the project. Run `node run.mjs --port 0` with Node.js 24, open the page, and press Ctrl+C. Do it again with Node.js 26. Result: each run prints the page and the link; the count goes up by 2 at each tick; exit code 0.
4. Add `import { leak } from 'leak'` to `Count.ts`, and build to `build/leak`. Result: the line of `leak` with `?raw`, exit code 1, no `build/leak` and no `build/leak.tar.gz`. Remove the import.
5. The same with `import { data } from 'selfread'` and `build/selfread`. Result: the line of `selfread` with `ENOENT` and `data.txt`, exit code 1, no output.
6. The same with `import x from 'browser-only'`. Result: the full line of `browser-only` of "Examples", then the full line of the check, exit code 1.
7. The same with `import nl from 'native-lazy'`. Result: the line of `native-lazy` with `PARSE_ERROR`, exit code 1.
8. The same with `import { ready } from 'throws-at-load'`. Result: the line of `throws-at-load` with `needs a browser window`, then the line of the check, exit code 1.
9. Add `"late": "file:<work>/packages/late"` to `product/package.json`, and build with no start of the workbench. Result: the line of `late` that is not installed, exit code 1, no output. Remove `late`.
10. Add `"x": "link:<work>/outside"` to `product/package.json`, start the workbench and stop it, and build. Result: the line of the link `product/node_modules/x`, exit code 1, no output. Remove `x`.

## Open work in the same files

- #876 (PR #1198, apply running) changes `workbench-app/src/start.ts`, `docs/architecture/render.mjs` (the containers, their count, and the long `description` text of the container diagram), `docs/architecture/README.md` and the SVG files, and `docs/glossary.md`, `docs/designer-guide.md`, `docs-check/src/architecture.test.ts` (the count of containers), and `nodejs/wishem/CLAUDE.md` (the lines of `agent` and `workbench-app`) (on the branch at b804b201). Files that both changes touch: `render.mjs` (the same `description` text: this change adds two sentences), `docs/architecture/README.md` (the alt text, the container table, the section of the product build), the SVG files, `docs/designer-guide.md`, and `nodejs/wishem/CLAUDE.md` (this change edits the line of `product-build`). This change does not touch `start.ts` or `glossary.md`, and adds no container. The second change to merge rebases, renders again, and runs `render.mjs --check`.
- #911 (PR #961, a plan) will change the script processes. This change does not change `script-process.ts`.

## Open work and issues

- #1199 can use `sidePackageFolders` for the read paths of each side.
- #969 (install while the workbench runs) and #971 (the agent tools) do not change the build.
- #962: a build with no Node.js.
- #1175: a test that starts a process of `dist/` needs a build first (Task 4).
- Bugs: #1174 (start limit of `run.mjs` in `main.usage.test.ts`): this change does not touch that test. #943 (a label in `render.mjs`): this change adds labels in the form of two lines and does not fix #943. #1137 and #1188: not touched.
