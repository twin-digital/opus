# Design

## Context

See `proposal.md` for the reason. Each fact below comes from a real run of pnpm 11.25.0 on Node.js 26.13.1 (`design-record.md` "Probes"):

- pnpm 11 reads `allowBuilds`, not `onlyBuiltDependencies`. With `--ignore-scripts`, an install runs no script.
- `product/node_modules/<name>` is a link into `node_modules/.pnpm/<id>/node_modules/<name>`. Under `--permission`, Node.js loads the real path, so the import needs the read paths of `<side>/node_modules` and `node_modules/.pnpm`.
- A link in a read path gives read access to its target, so the layout is pinned (D2), workspace packages are not linked into `.pnpm` (D1), pnpm makes no hidden hoist folder (D2), and each link is checked (D6).

## Goals / Non-Goals

**Non-Goals:** the inputs `packages/add` and `packages/remove`, the Packages panel, and an install while the workbench runs (#969); the bundle of a build (#970); the agent tools and the guide topic **packages** (#971); the packages of a view.

## Decisions

### D1: The workspace files

`wishem new` and the start of an earlier project (spec "The start makes an earlier project a workspace") write these files.

```yaml
# pnpm-workspace.yaml
packages:
  - workbench
  - product
allowBuilds: {}
strictDepBuilds: false
hoistWorkspacePackages: false
```

```json
{ "name": "product", "private": true, "type": "module", "dependencies": {}, "devDependencies": {} }
```

`workbench/package.json` is the same with the name `workbench`. `hoistWorkspacePackages: false` stops pnpm from linking `product/` and `workbench/` into `.pnpm/node_modules` (a script could read the project through it). Writes use the flag `wx`. The upgrade adds `node_modules/` to `.gitignore`: it starts with a newline when the file does not end with one, and it adds nothing when a line is `node_modules`, `node_modules/`, `/node_modules`, or `/node_modules/`.

### D2: The pinned pnpm and the start install

`workbench-archive` depends on `"pnpm": "11.25.0"`. The package exports only `.`, so `pnpmBin()` uses `findPackageJSON('pnpm', import.meta.url)` of `node:module` (as `construct-manager/src/script-process.ts` does), `bin/pnpm.mjs` next to it, and `version` of that file. An `undefined` result gives the warning `pnpm did not start`.

`INSTALL_ARGS` has the options of the spec "The options of an install". The layout options pin where pnpm links packages, so no user setting (`.npmrc`, global config, `pnpm_config_*`) moves a package out of the read paths of D6. `--config.hoist=false` stops the hidden hoist `node_modules/.pnpm/node_modules`: a package imports only the packages that it declares, so a product package cannot reach a workbench package. `--ignore-pnpmfile` stops the code of a `.pnpmfile` of the project.

`runWorkbenchCommand` does, after `projectPaths` and before `loadStart`: the upgrade, the lockfile warnings, `installPackages`, then `ensurePackageFolders` and the link warnings (D6). pnpm starts with `spawn(process.execPath, [bin, ...args], { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })`, not detached: it starts no child, and it stays in the group of the workbench, which the tests end. `installPackages` keeps the last 20 lines that are not empty. On the limit (300 seconds) or a signal, it sends `SIGTERM` to pnpm and `SIGKILL` after 5 seconds.

Test hooks (only tests set them): `WISHEM_TEST_PNPM` (a file that runs in place of `bin/pnpm.mjs`) and `WISHEM_TEST_INSTALL_LIMIT_MS`. `test-pnpm.mjs` prints `test pnpm holds` and waits; it ends when `process.ppid` changes (checked each 500 ms) and after 60 seconds.

### D3: No install script

`--ignore-scripts` on each install stops each install script and each lifecycle script of the two `package.json` files. `allowBuilds: {}` with `strictDepBuilds: false` keeps a person's own pnpm from failing. With `--ignore-scripts`, pnpm writes no undecided entry for a registry package (the key is the name). For a `file:` package the key is `name@file:<path>`, and pnpm writes an undecided entry at the second install; a test sets that key.

### D4: The store of pnpm (question 1 of #967)

The store of the user. Wishem sets no `storeDir` (`design-record.md`).

### D5: The network (question 2 of #967)

The workbench does not read `.npmrc`. pnpm reads it and gets the environment of the workbench. With no network, `--prefer-offline` uses the store, and a missing package fails in about 2 seconds; the workbench prints the warning and starts.

### D6: The side of a scripts folder and the read paths

`scriptPackages` (in `@thrashplay/wishem-scripts/node`): a scripts folder `<root>/<side>/scripts` is in a project when `<side>` is `product` or `workbench`, `<root>/pnpm-workspace.yaml` exists, and `<root>/<side>/package.json` exists. A `package.json` that is not valid JSON gives empty lists.

`scriptProcessOptions` adds `packageReadPaths(packages)`: the real paths of `<side>/node_modules` and `<root>/node_modules/.pnpm`, two flags for any number of packages. Node.js finds a bare import in `<side>/node_modules` only, so a product script resolves only the packages of `product/`. This covers the product construct process, the check process, and the workbench script process.

The link check: `outsideLinks(root)` lists a link at `<root>/node_modules` (for both sides, no walk below it), and each link in `<side>/node_modules` (and `@scope` folders), in `.pnpm/node_modules`, and in `.pnpm/*/node_modules` whose real path is not below the real path of `<root>/node_modules/.pnpm`. `packageReadPaths` gives no path for a side with a link of its own or a link in `.pnpm`. `linkWarning` makes the line of the spec for the launcher, which prints each one after the install.

A read path that does not exist at the start of a script process stays refused. pnpm makes neither `.pnpm` nor `<side>/node_modules` for a project with no package, so after the install `ensurePackageFolders(root)` makes the missing folders. It makes no folder through a link, and no `.pnpm` below a link at `<root>/node_modules`. A package that a later install adds is then readable with no restart (#969 restarts for an install while the workbench runs).

### D7: The check against the side

`checkRules` gets `packages?: ScriptPackages`. For a bare specifier, the package name is the first segment (two for `@scope/name`). The order: the permitted Wishem types; a specifier that `isBuiltin()` of `node:module` accepts (the module problem, so `fs` in `dependencies` gives no pass); a subpath that leaves its package (the module problem); a package of the own `dependencies`; of the own `devDependencies` (type import only); of the other side; else the module problem. `createCheckHost` resolves an own package with `resolvePackage(name, <side>/scripts/__resolve__.ts)`, and `registerPackage` adds its real folder. The rules refuse a bare specifier whose subpath has an empty, `.`, `..`, or drive-letter segment, or a backslash (module problem, statement dropped). The host resolves an own package only when its real path is inside the real folder of that package in `<side>/node_modules`. For a containing file below `<root>/node_modules/.pnpm`, the host resolves a bare import only through the `node_modules` folder of the slot of that file, and only to a real path below `.pnpm` and below the project. Else the import has no resolution. A missing package stays `TS2307`; a package with no types stays `TS7016`.

`startCheck` computes `packagesStamp` (`mtimeMs` and size of `<root>/node_modules/.pnpm/lock.yaml`). When it differs from the last one, the session makes a new `HostSession`.

## Interfaces

`@thrashplay/wishem-scripts`, entry `node` (new `src/packages.ts`):

```ts
export type ScriptSide = 'product' | 'workbench'
export interface ScriptPackages {
  root: string
  side: ScriptSide
  folder: string
  dependencies: readonly string[]
  devDependencies: readonly string[]
  otherSide: ScriptSide
  other: readonly string[]
}
export interface PackageLink {
  path: string
  target: string
  side: ScriptSide | undefined
}
export const scriptPackages: (scriptsFolder: string) => ScriptPackages | undefined
export const outsideLinks: (root: string) => PackageLink[]
export const linkWarning: (link: PackageLink) => string
export const packageReadPaths: (packages: ScriptPackages) => string[]
export const ensurePackageFolders: (root: string) => void
export const packagesStamp: (packages: ScriptPackages) => string | undefined
export const packageNameOf: (specifier: string) => string
```

`@thrashplay/wishem` (`workbench-archive`), `src/launcher/workspace.ts` and `pnpm.ts`:

```ts
export const WORKSPACE_FILES: Readonly<
  Record<'pnpm-workspace.yaml' | 'workbench/package.json' | 'product/package.json', string>
>
export const writeWorkspace: (folder: string) => Promise<void>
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
export const installPackages: (options: InstallOptions) => Promise<InstallResult>
```

`@thrashplay/wishem-agent`: `RulesInput` and `HostInput` get `packages?: ScriptPackages`.

## Sequence

```mermaid
sequenceDiagram
  participant D as Designer
  participant L as wishem workbench
  participant P as pnpm process
  participant R as npm registry
  D->>L: wishem workbench
  L->>L: upgradeProject, foreignLockfiles
  L->>P: spawn node pnpm.mjs install --ignore-scripts ...
  P->>R: metadata and tarballs not in the store (HTTPS)
  P-->>L: exit 0 (installed), exit 1 (pnpm lines and warning)
  L->>P: SIGTERM on 300 s or a signal, SIGKILL after 5 s
  L->>L: ensurePackageFolders, link warnings
  L->>L: runWorkbench (script processes read the packages of their side)
```

## Context diagram

The whole level. New: the relationship of Wishem to the npm registry.

```mermaid
flowchart LR
  designer([Designer])
  enduser([End user])
  wishem[Wishem]
  github[GitHub releases - external]
  registry[npm registry - external]
  designer -->|Starts the workbench - terminal| wishem
  designer -->|Edits the model files - text editor, image editor| wishem
  designer -->|Looks at the page - web browser| wishem
  enduser -->|Runs a product build - terminal, web browser, Godot| wishem
  designer -->|Downloads the workbench archive - npm, HTTPS| github
  designer -->|Gets the third-party packages - npm, HTTPS| registry
  wishem -->|Gets the packages of a project - pnpm, HTTPS - new| registry
```

## Container diagram

The whole level. New: "pnpm process", "Project packages", and each relationship marked `new`.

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

| Failure                              | Result                                                                                  | Recovery      |
| ------------------------------------ | --------------------------------------------------------------------------------------- | ------------- |
| No network, package not in the store | Exit 1 in about 2 s; warning; start                                                     | Next start    |
| Registry hangs                       | 300 s limit; pnpm stopped; warning; start                                               | Next start    |
| Stop during the upgrade              | `pnpm-workspace.yaml` is written last; the next start upgrades again (`wx` skips files) | Next start    |
| Invalid `package.json`               | pnpm fails (warning); empty lists                                                       | Fix the file  |
| `pnpm` package missing               | `pnpm did not start` warning                                                            | Install again |
| A link leaves the project            | Link warning; no package read path for the side; the import fails                       | Remove it     |

The install and the upgrade are idempotent. The upgrade writes the two `package.json` files, `.gitignore`, and then `pnpm-workspace.yaml`.

## Examples

```console
$ wishem workbench
wishem: the project is a pnpm workspace now: wrote pnpm-workspace.yaml, workbench/package.json, product/package.json, .gitignore
wishem: warning: the project has product/package-lock.json. Wishem installs the packages with pnpm and does not read this file.
wishem: install the packages with pnpm 11.25.0
wishem: pnpm: Scope: all 2 workspace projects
wishem: pnpm: [WARN] GET http://127.0.0.1:9/is-odd error (unknown). Will retry in 1 second. 1 retries left.
wishem: pnpm: [ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:9/is-odd: fetch failed
wishem: pnpm: This error happened while installing a direct dependency of /home/ana/my-game/product
wishem: warning: the install of the packages failed (exit code 1). The workbench starts with the packages that node_modules holds.
wishem: model /home/ana/my-game/workbench/model
...
wishem: workbench at http://localhost:5173/
```

`checkScript` of a product script with `import { bonus } from 'png'` gives the problem `The package "png" belongs to the workbench. A product script imports only the packages of product/package.json.` (line 1, column 23). `wishem build --product-scripts product/scripts` with `dependencies` in `product/package.json` prints the error of the spec "A build of a product with packages stops".

## Package Impact

| Package                                    | Published | Bump  | Why                                                           |
| ------------------------------------------ | --------- | ----- | ------------------------------------------------------------- |
| `@thrashplay/wishem` (`workbench-archive`) | private   | minor | `pnpm` dependency, workspace files, upgrade, start install    |
| `@thrashplay/wishem-scripts`               | private   | minor | `scriptPackages`, the link check, helpers in the entry `node` |
| `@thrashplay/wishem-construct-manager`     | private   | minor | read paths of the side                                        |
| `@thrashplay/wishem-agent`                 | private   | minor | check against the side; `guide/script-api.md`                 |
| `@thrashplay/wishem-workbench-app`         | private   | patch | its script processes read the side (no code change)           |
| `@thrashplay/wishem-command`               | private   | patch | same, for `wishem start --product-scripts`                    |
| `@thrashplay/wishem-product-build`         | private   | patch | `buildProduct` refuses a product with packages until #970     |

No package and no dependency between Wishem packages is added; `render.mjs --check` stays green with no package view change.

## Tests and the network

No test installs from the npm registry. The fixtures are folders in `workbench-archive/tests/fixtures/packages/` (`noise`, `png`, `with-script`), named with `file:<absolute path>`. Each test that runs the workbench sets `pnpm_config_store_dir` to a temporary folder and `pnpm_config_registry` to a closed loopback port (`launcherEnv()`). The one network call is the `npm install --global` of the guide tests, with one more package (`pnpm`). Real-process tests run with Node.js 26 and end each process on a pass and on a failure (`afterEach` kills the group; `test-pnpm.mjs` ends alone).

## The test guide

Each step runs in the installed workbench (`installWorkbench` of `tests/support.ts`), in `tests/packages.guide.test.ts` of `workbench-archive`, one `t.test` for each step. Limits (expected time in brackets, at least 3 times): `new` 15 s (2 s); install 30 s (1 s); `START_MS` 30 s; hold line 15 s (2 s); exit after `SIGTERM` 15 s (3 s); a tick 10 s (1 s); a check 30 s. The `timeout` of each `t.test` is the sum of its waits plus 20 %: steps 1 to 9: 45, 75, 230, 150, 75, 145, 75, 145, 145 seconds. All results are the results after the change.

1. `wishem new my-game`. Result: the two lines of today; the three workspace files hold D1; `.gitignore` holds `node_modules/`; no `node_modules/`.
2. Copy the sample product into the project. Change `Count.ts` to add `step()` of `noise` (2). Add `"noise": "file:<work>/packages/noise"` to `product/package.json`. Change `AppBar.ts` to add `bonus` of `png` (5) in place of 1 to `renames`, and add `png` to `workbench/package.json`. Start `wishem workbench --port 0 --hub-port 0`. Result: `wishem: install the packages with pnpm 11.25.0`, `wishem: the packages are installed`, then the lines of today; `product/node_modules/noise` and `workbench/node_modules/png` exist, and `.pnpm/node_modules` does not exist.
3. Start `play` through the link, and set the title of the app bar. Result: the count goes up by 2 at each tick, and `renames` is 5.
4. Stop. Add `Cross.ts` and its sidecar to `product/scripts/` with `import { bonus } from 'png'`. Start. Result: `wishem: the product scripts are not correct: Cross.ts: the code file cannot be loaded: ... Cannot find package 'png' ...`, exit code 1. Check `Cross` with the installed agent package. Result: the problem "belongs to the workbench". Remove `Cross`.
5. Add `product/package-lock.json` and start. Result: the warning line, and the workbench starts. Stop.
6. Restore `AppBar.ts` of the sample (no `png`). Remove `pnpm-workspace.yaml`, `workbench/package.json`, and the line `node_modules/` of `.gitignore`; start. Result: the upgrade line that names `pnpm-workspace.yaml`, `workbench/package.json`, and `.gitignore` (not `product/package.json`), and the address of the page. A second start has no upgrade line. Stop.
7. Add `"is-odd": "^3.0.1"` to `product/package.json` and start. Result: `wishem: pnpm: [ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:<port>/is-odd: fetch failed`, the warning with `(exit code 1)`, and the address of the page. Remove `is-odd`. Stop.
8. Add `with-script` (its `postinstall` writes `ran.txt` to `WISHEM_RAN_FILE`) and `allowBuilds: { 'with-script@file:<path of the fixture relative to the root>': true }`; start twice. Result: each start gives `the packages are installed`, no `ran.txt`, and `pnpm-workspace.yaml` does not change.
9. Start with `WISHEM_TEST_PNPM`; wait for `test pnpm holds`; send `SIGTERM`. Result: exit code 0, and no process of the group stays. Start with `WISHEM_TEST_INSTALL_LIMIT_MS=2000`. Result: the warning of the limit with `2 seconds`, and the workbench starts. Stop.

## Open work and issues

- #1015 (`1015-write-tools`) changes `check-code.ts`, `mcp.ts`, `guide/script-api.md`, `start.ts`, `designer-guide.md`, `glossary.md`, `render.mjs`, and `docs/architecture/README.md`. Start Task 3 and Task 4 on a `main` that holds #1015, or merge `main` first. Its delta of `wishem/agent/code-check` changes a different requirement. Its delta of `wishem/agent/guide` and the delta of this change both modify "The guide and the system prompt give the check": the second of the two changes to merge rebases the delta.
- #911 (deferred) plans a script process that reads only a bundle and its scripts folder, and says that a value import of a package fails. That contradicts #967 (**Agreed**). When #911 resumes, it must add `packageReadPaths` to the read paths of each script process, keep the link check (`outsideLinks`), and drop that item. It scans only the scripts folder today.
- #969: an install while the workbench runs must restart the script processes. #969 and #971 refuse a range that starts with `link:`, `file:`, or `workspace:`.
- #970: until it lands, `buildProduct` refuses a product with `dependencies` (spec "A build of a product with packages stops").
- Bugs #1137, #943, and #1188: this change does not fix them (`design-record.md`).
