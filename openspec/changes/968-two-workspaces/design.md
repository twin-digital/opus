# Design

## Context

See `proposal.md` for the reason. The facts that shape the approach (each one from a real run of pnpm 11.25.0 on Node.js 26.13.1, see `design-record.md` "Probes"):

- pnpm 11 ignores `onlyBuiltDependencies`. Its allowlist is the map `allowBuilds`. `strictDepBuilds` is `true` by default, so an install of a package with an install script fails (`ERR_PNPM_IGNORED_BUILDS`). With `strictDepBuilds: false`, pnpm writes the entry `<package>: set this to true or false` into `pnpm-workspace.yaml`. With `--ignore-scripts`, it runs no script and writes nothing.
- Each option of an install (spec "The options of an install") answers one probe of `design-record.md`: `packageManager`, `CI=true`, an unreachable registry, and a different store.
- `product/node_modules/<name>` is a link into `node_modules/.pnpm/<id>/node_modules/<name>`. Under `--permission`, a read path of `product/node_modules` alone gives `ERR_ACCESS_DENIED`, because Node.js loads the real path. With the slot folder also, the import works.

## Goals / Non-Goals

**Non-Goals:** the inputs `packages/add` and `packages/remove`, the Packages panel, and an install after a hand edit while the workbench runs (#969); the product build and its bundle (#970); the tools of the agent and the guide topic **packages** (#971); the packages of a view (a view keeps its list of `react`, `react-dom`, and the renderer).

## Decisions

### D1: The workspace files

`wishem new` writes these files. The start of an earlier project writes the same files (spec "The start makes an earlier project a workspace").

```yaml
# pnpm-workspace.yaml
packages:
  - workbench
  - product
allowBuilds: {}
strictDepBuilds: false
```

```json
{ "name": "product", "private": true, "type": "module", "dependencies": {}, "devDependencies": {} }
```

`workbench/package.json` is the same with the name `workbench`. Reasons for the names, for no root `package.json`, and for no `packageManager` field: `design-record.md`. The writes use the flag `wx`, so no file that exists is replaced.

### D2: The pinned pnpm and the start install

`workbench-archive` depends on `"pnpm": "11.25.0"` (the version of the repository). `pnpmBin()` finds `pnpm/package.json` with `import.meta.resolve('pnpm/package.json')`, gives `bin/pnpm.mjs` next to it, and the version of that file. `runWorkbenchCommand` does, in this order, after `projectPaths` and before `loadStart`: the upgrade (D1), the lockfile warnings, and `installPackages`. The arguments are `install` and the options of the spec "The options of an install". The process gets `spawn(process.execPath, [bin, ...args], { cwd: root, env: process.env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })`. `installPackages` keeps the last 20 lines that are not empty. It stops pnpm on the limit (300 seconds) or on a signal: `SIGTERM` to the process group, and `SIGKILL` after 5 seconds.

Test hooks, which only tests set: `WISHEM_TEST_PNPM` (a file that runs in place of `bin/pnpm.mjs`; the test file prints `test pnpm holds` and waits) and `WISHEM_TEST_INSTALL_LIMIT_MS`.

### D3: No install script

Two parts: `allowBuilds: {}` with `strictDepBuilds: false` in the file (so a person's own pnpm also runs no script and does not fail), and `--ignore-scripts` on each install of the workbench (so a hand-set `true` does not run a script, and pnpm writes no undecided entry). `--ignore-scripts` also stops the lifecycle scripts of `workbench/package.json` and `product/package.json`.

### D4: The store of pnpm (question 1 of #967)

Decision: the store of the user, the default of pnpm. Wishem sets no `storeDir`. The reasons and the rejected store in `.wishem/` are in `design-record.md`.

### D5: The network (question 2 of #967)

Decision: the workbench does not read `.npmrc`. pnpm reads the `.npmrc` of the user and of the project (the registry, the scopes, the tokens, the proxy), and the workbench gives pnpm its own environment, so `HTTPS_PROXY` and `pnpm_config_*` also work. With no network: `--prefer-offline` uses the metadata and the packages of the store; a package that is not in the store fails in about 2 seconds (`ERR_PNPM_META_FETCH_FAIL`); the workbench prints the warning and starts. `minimumReleaseAge`: see `design-record.md`.

### D6: The side of a scripts folder and the read paths

One rule in `@thrashplay/wishem-scripts/node` (`scriptPackages`): a scripts folder `<root>/<side>/scripts` is in a project when `<side>` is `product` or `workbench`, `<root>/pnpm-workspace.yaml` exists, and `<root>/<side>/package.json` exists. The rule needs the workspace file, so the folders `nodejs/wishem/workbench/scripts` of the checkout are not in a project. A `package.json` that is not valid JSON gives empty lists.

`scriptProcessOptions` adds `packageReadPaths(packages)`: the real paths of `<side>/node_modules` and `<root>/node_modules/.pnpm`. Node.js finds a bare import from the scripts folder in `<side>/node_modules`; it never looks in `.pnpm`. So a product script resolves only the packages of `product/` (#967 **Agreed**), and the read paths stay two flags for any number of packages. The cost and the rejected walk of each link are in `design-record.md`. This covers the product construct process, the check process, and the workbench script process, because each one calls `scriptProcessOptions` with its scripts folder.

### D7: The check against the side

`checkRules` gets `packages?: ScriptPackages` for a script. For a bare specifier, the package name is the first segment (two for `@scope/name`). The order: the permitted Wishem types; a package of the own `dependencies` (permitted); of the own `devDependencies` (a type import only); of the other side; else the module problem. The texts are in the spec `wishem/agent/code-check`. `createCheckHost` resolves a permitted own package with `resolvePackage(name, <side>/scripts/__resolve__.ts)`, so TypeScript walks `<side>/node_modules` and `@types`. `registerPackage` adds the real package folder, as for `@thrashplay/wishem-scripts`. A missing package stays `TS2307` of TypeScript (it is not in a dropped span).

The check session keeps reads and resolutions for the life of the check process. `startCheck` computes `packagesStamp` (`mtimeMs` and size of `<root>/node_modules/.pnpm/lock.yaml`, which pnpm writes at each install). When the stamp differs from the last one, the session makes a new `HostSession` and drops the old programs.

## Interfaces

`@thrashplay/wishem-scripts`, entry `node` (new `src/packages.ts`):

```ts
export type ScriptSide = 'product' | 'workbench'
export interface ScriptPackages {
  /** The root of the workspace. */
  root: string
  side: ScriptSide
  /** `<root>/<side>`. */
  folder: string
  dependencies: readonly string[]
  devDependencies: readonly string[]
  otherSide: ScriptSide
  /** The names of `dependencies` and `devDependencies` of the other side. */
  other: readonly string[]
}
export const scriptPackages: (scriptsFolder: string) => ScriptPackages | undefined
export const packageReadPaths: (packages: ScriptPackages) => string[]
export const packagesStamp: (packages: ScriptPackages) => string | undefined
export const packageNameOf: (specifier: string) => string
```

`@thrashplay/wishem` (`workbench-archive`), `src/launcher/workspace.ts` and `src/launcher/pnpm.ts`:

```ts
export const WORKSPACE_FILES: Readonly<
  Record<'pnpm-workspace.yaml' | 'workbench/package.json' | 'product/package.json', string>
>
export const writeWorkspace: (folder: string) => Promise<void>
/** The written or changed paths below the root. Empty when the root has `pnpm-workspace.yaml`. */
export const upgradeProject: (root: string) => Promise<string[]>
export const foreignLockfiles: (root: string) => string[]
export const INSTALL_ARGS: readonly string[]
export const pnpmBin: () => { file: string; version: string }
export interface InstallOptions {
  root: string
  log: (line: string) => void
  signal?: AbortSignal
  limitMs?: number
}
export type InstallResult =
  | { ok: true }
  | { ok: false; reason: 'exit'; code: number | null }
  | { ok: false; reason: 'limit' | 'signal' }
  | { ok: false; reason: 'spawn'; message: string }
/** Prints the lines of the spec. Never rejects. */
export const installPackages: (options: InstallOptions) => Promise<InstallResult>
```

`@thrashplay/wishem-agent`: `RulesInput` and `HostInput` get `packages?: ScriptPackages`. `CodeRequest` does not change.

```mermaid
classDiagram
  class ScriptPackages { root; side; folder; dependencies; devDependencies; otherSide; other }
  class ScriptProcessOptions { execArgv; env }
  class RulesInput { kind; fileName; packages? }
  ScriptPackages <.. ScriptProcessOptions : packageReadPaths
  ScriptPackages <.. RulesInput : side rules
```

## Sequence

```mermaid
sequenceDiagram
  participant D as Designer
  participant L as wishem workbench (workbench process)
  participant P as pnpm process
  participant R as npm registry
  participant S as runWorkbench
  D->>L: wishem workbench
  L->>L: upgradeProject, foreignLockfiles (print lines)
  L->>P: spawn node pnpm.mjs install --ignore-scripts ...
  P->>R: metadata and tarballs not in the store (HTTPS)
  alt exit 0
    P-->>L: exit 0 -> "the packages are installed"
  else exit 1 (no network)
    P-->>L: ERR_PNPM_META_FETCH_FAIL -> pnpm lines + warning
  else 300 s or SIGTERM
    L->>P: SIGTERM to the group, SIGKILL after 5 s
  end
  L->>S: runWorkbench (script processes read <side>/node_modules and .pnpm)
```

## Container diagram

The whole level after the change. New: "pnpm process", "Project packages", and each relationship marked `new`. The others stay as `render.mjs` has them.

```mermaid
flowchart LR
  designer([Designer])
  registry[(npm registry - external)]
  subgraph wishem [Wishem]
    page[Page]; wp[Workbench process]; pcp[Product construct process]; reaper[Reaper]; check[Check process]
    wsp[Workbench script process]; ccp[Code check process]; pnpm[pnpm process - new]
    mf[(Model folder)]; pmf[(Product model folder)]; blobs[(Hidden byte stores)]; psf[(Product scripts folder)]
    wsf[(Workbench scripts folder)]; views[(Views folders)]; pkgs[(Project packages - new)]
    cmd[Wishem command process]; pixi[PixiJS page]; rps[React page server]; rp[React page]; pp[PixiJS process]
    scp[Sample construct process]; gr[Godot runner]; ga[Godot application]; ge[Godot export]
    pb[(Product build)]; ppage[Product page]; cproc[Construct process]; rb[Reaper of a build]; prod[Product process]
    gab[Godot app of a build]; aw[Archive writer]; arch[(Workbench archive)]
  end
  designer -->|Edits files| psf
  page -->|link WebSocket| wp
  wp -->|Starts at the start - child process - new| pnpm
  pnpm -->|Installs - file system - new| pkgs
  pnpm -->|Gets the packages - HTTPS - new| registry
  wsp -->|Imports the packages of its side - new| pkgs
  pcp -->|Imports the packages of its side - new| pkgs
  check -->|Imports the packages of its side - new| pkgs
  ccp -->|Reads the types - new| pkgs
  wp --> pcp & wsp & check & ccp
```

## Failure Modes

| Failure                              | Result                                                                                                        | Recovery      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ------------- |
| No network, package not in the store | Exit 1 in about 2 s; warning; start                                                                           | Next start    |
| Registry hangs                       | 300 s limit; pnpm stopped; warning; start                                                                     | Next start    |
| Two workbenches on one project       | The second install can fail; warning; start                                                                   | Restart       |
| Stop during the upgrade              | `pnpm-workspace.yaml` is written last, so the next start upgrades again and skips the files that exist (`wx`) | Next start    |
| Invalid `package.json`               | pnpm fails (warning); `scriptPackages` gives empty lists                                                      | Fix the file  |
| `pnpm` package missing               | `pnpm did not start` warning                                                                                  | Install again |

The install and the upgrade are idempotent. The upgrade writes the two `package.json` files, `.gitignore`, and then `pnpm-workspace.yaml`; the printed order is the order of the spec.

## Examples

```console
$ wishem workbench
wishem: the project is a pnpm workspace now: wrote pnpm-workspace.yaml, workbench/package.json, product/package.json, .gitignore
wishem: warning: the project has product/package-lock.json. Wishem installs the packages with pnpm and does not read this file.
wishem: install the packages with pnpm 11.25.0
wishem: pnpm: [ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:9/is-odd: fetch failed
wishem: pnpm: This error happened while installing a direct dependency of /home/ana/my-game/product
wishem: warning: the install of the packages failed (exit code 1). The workbench starts with the packages that node_modules holds.
wishem: model /home/ana/my-game/workbench/model
...
wishem: workbench at http://localhost:5173/
```

`checkScript` of a product script with `import { bonus } from 'png'` gives the problem `The package "png" belongs to the workbench. A product script imports only the packages of product/package.json.` (line 1, column 23).

## Package Impact

| Package                                    | Published | Bump  | Why                                                                                 |
| ------------------------------------------ | --------- | ----- | ----------------------------------------------------------------------------------- |
| `@thrashplay/wishem` (`workbench-archive`) | private   | minor | `pnpm` dependency, workspace files, upgrade, warning, start install                 |
| `@thrashplay/wishem-scripts`               | private   | minor | `scriptPackages` and its helpers in the entry `node`                                |
| `@thrashplay/wishem-construct-manager`     | private   | minor | read paths of the side                                                              |
| `@thrashplay/wishem-agent`                 | private   | minor | check against the side; `guide/script-api.md`                                       |
| `@thrashplay/wishem-workbench-app`         | private   | patch | its script processes read the side (no code change)                                 |
| `@thrashplay/wishem-command`               | private   | patch | same, for `wishem start --product-scripts`                                          |
| `@thrashplay/wishem-product-build`         | private   | patch | `checkProductScripts` of a build loads a script with a package (the bundle is #970) |

No package and no dependency between Wishem packages is added; `render.mjs --check` stays green with no package view change.

## Tests and the network

No test installs from the npm registry. The fixtures are folders in `workbench-archive/tests/fixtures/packages/` (`noise`, `png`, `with-script`), copied to the temporary folder and named with `file:<absolute path>`. Each test that runs the workbench sets `pnpm_config_store_dir` to a temporary folder and `pnpm_config_registry` to `http://127.0.0.1:<port>/`, where `<port>` is a port that the test opened and closed, so a registry call fails at once on loopback. `launcherEnv()` adds both variables. The one network call is the `npm install --global` of the archive that the guide tests have today; it gets one more package (`pnpm`). Tests with real processes run with Node.js 26 (CI uses `.nvmrc`); locally, put Node.js 26 first in `PATH`. The product build minimum stays Node.js 24: pnpm runs only in the workbench.

## The test guide

Each step runs in the installed workbench (`installWorkbench` of `tests/support.ts`), in `tests/packages.guide.test.ts` of `workbench-archive`, one `t.test` for each step. Expected times: an install 0.5 to 1 s (limit 30 s), a failed offline install 1.6 s (limit 30 s), the start as `START_MS` of `project.guide.test.ts`. Each process group is killed in `cleanup`, on a pass and on a failure. All results are the results after the change.

1. `wishem new my-game`. Result: the two lines of today; `pnpm-workspace.yaml` and the two `package.json` files hold D1; `.gitignore` holds `node_modules/`; no `node_modules/`.
2. Copy the sample product (definitions, `state.json`, `Count`) into the project. Change `Count.ts` to add `step()` of `noise` (the fixture gives 2). Add `"noise": "file:<work>/packages/noise"` to `product/package.json`. Change `AppBar.ts` to add `bonus` of `png` (the fixture gives 5) in place of 1 to `renames`, and add `png` to `workbench/package.json`. Start `wishem workbench --port 0 --hub-port 0`. Result: `wishem: install the packages with pnpm 11.25.0`, `wishem: the packages are installed`, then the lines of today; `product/node_modules/noise` and `workbench/node_modules/png` exist.
3. Start `play` through the link. Result: the count of `play` goes up by 2 at each tick.
4. Set the title of the app bar through the link. Result: `renames` is 5.
5. Stop. Add `Cross.ts` and its sidecar to `product/scripts/` with `import { bonus } from 'png'`. Start. Result: `wishem: the product scripts are not correct: Cross.ts: the code file cannot be loaded: ... Cannot find package 'png' ...`, exit code 1. Then check `Cross` with the installed agent package (as step 11 of `project.guide.test.ts`). Result: the problem "belongs to the workbench". Remove `Cross`.
6. Add `product/package-lock.json` and start. Result: the warning line, and the workbench starts. Stop.
7. Remove `pnpm-workspace.yaml`, `workbench/package.json`, and the line `node_modules/` of `.gitignore`; start. Result: the line of the upgrade that names `pnpm-workspace.yaml`, `workbench/package.json`, and `.gitignore` (not `product/package.json`). A second start has no such line.
8. Add `"is-odd": "^3.0.1"` to `product/package.json` and start. Result: `wishem: pnpm: [ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:<port>/is-odd: fetch failed`, the warning with `(exit code 1)`, and the address of the page within 30 s. Remove `is-odd`.
9. Add `with-script` (its `postinstall` writes `ran.txt` into `INIT_CWD`) and `allowBuilds: { with-script: true }`; start. Result: `the packages are installed`, no `ran.txt`, and `pnpm-workspace.yaml` did not change.
10. Start with `WISHEM_TEST_PNPM` (the test pnpm holds); wait for `test pnpm holds`; send `SIGTERM`. Result: exit code 0, and no process of the group stays. Start again with `WISHEM_TEST_INSTALL_LIMIT_MS=2000`. Result: the warning of the limit with `2 seconds`, and the workbench starts.

## Open work and issues

- #1015 (`1015-write-tools`, apply running) changes `agent/src/tools/check-code.ts`, `agent/src/mcp.ts`, `agent/guide/script-api.md`, `workbench-app/scripts/start.ts`, `designer-guide.md`, `glossary.md`, `docs/architecture/README.md`, `render.mjs`, and `nodejs/wishem/CLAUDE.md`. This change does not touch `check-code.ts`, `mcp.ts`, or `start.ts`. Start Task 3 and Task 4 on a `main` that holds #1015, or merge `main` before them; the conflicts are text. Its delta of `wishem/agent/code-check` changes a different requirement.
- #911 (deferred, draft #961) plans a script process that reads only a bundle and its scripts folder, and says that a value import of a package fails. That contradicts #967 (**Agreed**). When #911 resumes, it must add `packageReadPaths` to the read paths of each script process and drop that item.
- Bugs: #1137 (the relative path rules of `agent/src/check/`; Task 3 does not touch them and does not fix it). #943 (a label crosses a group boundary in the container diagram; Tasks 1 and 2 add no such label and do not fix it). #1188 (a SIGTERM test of the workbench scripts; Task 1 adds a signal test with its own hold point and does not change that test).
