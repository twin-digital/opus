# Design

## Context

See `proposal.md` (Why) for the motivation, the rule R21, and the decisions of #545.

- The workbench starts from a checkout with `pnpm --filter @thrashplay/wishem-workbench-app start`. The script `scripts/start.ts` is TypeScript, and Node.js 24 runs it with type stripping. Node.js does not strip the types of a file in a `node_modules` folder.
- The `start` script makes a Vite development server with `root` at the package folder of `workbench-app`. Vite loads `vite.config.ts` (`@twin-digital/vite-config` and `vite.config.d/50-react.js` with the React plugin and Tailwind). The Vite configuration resolves each Wishem package to its `src/` (the `source` condition). Vite writes its cache in `node_modules/.vite` of the root. The start script also writes the generated types of the views in `src/views/` of `workbench-app`.
- `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss`, the font packages, and `@twin-digital/vite-config` are in `devDependencies` of `workbench-app`, but the start script loads them at run time.
- The other run-time code of the workbench is JavaScript in `dist/`: `command/bin/wishem.js` imports `dist/cli.js`, and the launcher of `construct-manager` forks `dist/product-construct-process.js`.
- The builder of #543 (`product-build`) reads `src/run/main.ts`, `src/page/`, and `src/build/readme.txt` of its own package at run time, and its two bundles resolve each Wishem package with the `source` condition. So a product build needs `src/` of each Wishem package that a bundle holds.
- `writeNotices` of `product-build` takes each module in a `node_modules` folder as a module of a third-party package. In a checkout, a Wishem module is in `nodejs/wishem/`. In an installed workbench, each Wishem package is in a `node_modules` folder and has no licence file, so `wishem build` would stop with `the package ... has no licence file`.
- Vite 8 uses Rolldown, Tailwind 4 uses its Oxide scanner, and Vite uses Lightning CSS. Each of these has a native binary for each kind of computer. npm selects the binary of the computer at the install. (**Unverified**: the names of the native packages.)
- Owner rules for this work (`autonomous-flow.md`): each new package is private; no publish to npm; a release is a GitHub prerelease that the lead agent makes by hand; each archive has the notice "All rights reserved"; Godot runs in Docker.

## Goals / Non-Goals

**Goals:**

- A designer with Node.js 24 and npm installs the workbench with one command, with no checkout and no pnpm.
- `wishem new` makes a new project with an empty product. `wishem workbench` starts the workbench for a project.
- The designer builds a product of the project with `wishem build` of the installed workbench. The product build is the same as a build from a checkout.
- The installed workbench writes no file in its own install folder.
- A guide tells the designer how to install, start, and remove the workbench, and how to build a product.
- Each step of the test guide that a program can do is an automated test with real processes: the archive writer, `npm install`, `wishem new`, `wishem workbench`, and `wishem build`.

**Non-Goals:**

- A publish to npm, or a public npm package.
- An installer, a single executable, or a signed application (see D1).
- A CI workflow that makes a release (#550, a plan only).
- An update command. A designer installs a new version with the same `npm install --global` command.
- Changes of the workbench page. The page is the same in a checkout and in an installed workbench, so no style guide entry and no design token changes.
- Generated prop types for the views of a project (#733).
- A project format version or a project file. The layout of the folders is the project (rule R7).

## Decisions

Each decision in this section is a decision of the lead agent. The owner did not confirm it. The owner did not answer in the planning run, and each decision fails the test of "When to ask the owner" at condition 3: the next prerelease can change it, and no designer depends on it yet.

### D1. The form of the archive and the install: an npm package file with the Wishem packages in it

The archive is an npm package file (`.tgz`) with the name `@thrashplay/wishem`, `"private": true`, and the bin `wishem`. The Wishem packages are in its `node_modules/` folder and named in `bundleDependencies`. Its `dependencies` give the third-party packages with exact versions. The designer installs it with one command:

```bash
npm install --global https://github.com/twin-digital/opus/releases/download/wishem-workbench-v0.1.0/wishem-workbench-0.1.0.tgz
```

npm extracts the file, keeps the Wishem packages, and gets the third-party packages from the npm registry, with the native binaries of the computer of the designer. No package of Wishem goes to the npm registry. npm is part of Node.js, which the designer needs for the workbench and for a product build.

Alternatives:

- A `.tar.gz` folder with each third-party package in it, and an install script (`curl … | sh`). Rejected: Rolldown, Tailwind, and Lightning CSS have native binaries, so the archive needs one file for each kind of computer. An install script is a second program to keep correct on Linux, macOS, and Windows.
- A publish to npm. Rejected: the owner does not permit it (#545).
- One bundle file of the workbench, as `run.mjs` is for a product. Rejected: the workbench runs a Vite development server, which needs Vite, its plugins, and the native binaries as packages.
- `npx <URL> …` with no install. Rejected: the issue asks for an install, and each run with a new cache downloads the packages again.
- A container image. Rejected: the designer edits files and opens the page on the computer, and the product constructs and Godot need the computer.

(**Unverified**) npm keeps the folders of `bundleDependencies` from a package file and installs only the `dependencies` that are not bundled. Task 1 proves it first with the real archive. If npm does not keep them, Task 1 stops and the lead agent revises this decision.

### D2. What each Wishem package of the archive holds

The top folder of the archive is the copy of `workbench-archive`, with the name `@thrashplay/wishem` (D7). The archive writer copies each other Wishem package that the launcher uses at run time into `node_modules/` of the archive (the closure of `dependencies` from `workbench-archive`), and `@twin-digital/vite-config`, which `vite.config.ts` of `workbench-app` loads. For each package it writes:

- `package.json`: `name`, `version`, `type`, `exports`, `bin`, and `engines` of the package. It removes `dependencies`, `devDependencies`, `peerDependencies`, and `scripts`, so npm does not read a `workspace:` or `catalog:` value. The `exports` keep the `source` condition.
- `dist/`, and `src/` with no `*.test.*` file. `src/` is necessary: the page server and the builder resolve each Wishem package to `src/`.
- The other files that the package reads at run time, from a table in the writer: `model/` of `workbench`; `godot/` (no `tests/`) and `docker/` of `renderer-godot`; `index.html`, `vite.config.ts`, and `vite.config.d/` of `workbench-app`.
- No `tsconfig*.json` file. Each `tsconfig.json` extends `@twin-digital/tsconfig`, which the archive does not hold.

The writer refuses a package with no `dist/` (`wishem: <package> is not built. Run pnpm build first.`).

The `dependencies` of the archive are the third-party packages in `dependencies` of each copied package. The version of each one is the exact version in the checkout, which the writer reads from `package.json` of the package that the checkout resolves. Two copied packages that need two versions of one package stop the writer with a line that names both.

Alternative: the `dist/` folder only, with the `source` condition removed. Rejected: the page server of the workbench and the builder of a product build read `src/`, and the code paths would then differ from the code paths that the tests of a checkout run.

### D3. The packages that the start script loads at run time move to `dependencies`

`vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss`, `@fontsource-variable/bricolage-grotesque`, `@fontsource-variable/inter`, `@fontsource/jetbrains-mono`, and `@twin-digital/vite-config` move from `devDependencies` to `dependencies` of `workbench-app`. The start script and its Vite configuration load them at run time, so they are run-time dependencies. The archive writer then needs no list of its own. If `pnpm sync` moves a package back, the implementer adds a rule for `workbench-app` in `.repo-kit.yml` (a Wishem entry, which the flow permits).

Alternative: a list of such packages in the archive writer. Rejected: two places would give the run-time dependencies of one package.

### D4. The start script of the installed workbench is JavaScript

Node.js does not run a TypeScript file in a `node_modules` folder. The archive writer makes `scripts/start.js` of `workbench-app` in the copy of the package: a Vite SSR build of `scripts/start.ts` with each relative import in the file and each package import external, target Node.js 24, no minification. The file is in the same folder as `start.ts`, so `packageRoot` of the script is the same.

`start.ts` gets the export `runWorkbench(options)`: the part of `main` after the read of the arguments (the signal handlers before the start, the start, the stop, and the exit code). `main` reads the arguments and calls `runWorkbench`. The launcher imports `@thrashplay/wishem-workbench-app/scripts/start.js` (the package has no `exports` field, so each file can be imported) and calls `runWorkbench`. In a checkout, `start.js` does not exist, and the launcher imports `scripts/start.ts`. Node.js runs it there, because the real path of a workspace package is not in a `node_modules` folder.

Alternatives:

- `module.stripTypeScriptTypes` on each script file. Rejected: it keeps the `.ts` names of the relative imports, so the writer would have to change the text of the imports.
- The launcher starts `node start.js` as a child process. Rejected: one more process and one more relay of signals and of the exit code.

### D5. The project and the empty product

`wishem new <folder>` writes this layout. The files are text in the code of `workbench-archive` and a copy of the model folder of `workbench`. The layout is the project (rule R7: no project file and no format version).

```
my-game/
  README.txt                  the next commands, with the paths of this project
  .gitignore                  .wishem/ and build/
  workbench/model/            a copy of the model folder of the base workbench
  product/model/definitions/  empty
  product/model/state.json    { "entities": [] }
  product/views/react/        empty
  product/behaviors.mjs       export const behaviors = []
```

- The project holds its own copy of the model of the workbench. The storage subsystem of the workbench writes `state.json` of the model folder. A write into the installed workbench would change the workbench of each project, and an update of the workbench would remove it.
- The product code is `.mjs`, so Node.js loads it as an ECMAScript module with no `package.json` in the project.
- The project needs no `npm install`. A React view of the project imports `react`, and the page server and the page build resolve `react` and `react-dom` from the installed workbench (`resolve.dedupe`, which `start.ts` and `pageConfig` already set).
- `wishem new` writes the project into a new folder `<folder>.new-<hex>` beside the target, and renames it to `<folder>` at the end. A stop during the write leaves no part of a project at `<folder>`. An empty `<folder>` that exists is removed first and then replaced. A folder that exists and is not empty stops the command.

Alternatives:

- A `package.json` in the project with `react` and a step `npm install`. Rejected: a second command, and two copies of React that must agree.
- A project file `wishem.json` with the paths. Rejected for now: no designer needs other paths yet (R7). A later change can add it.
- Product code in TypeScript. Rejected for now: a `.ts` file needs its imports to name `.ts` files, and an empty list needs no types.

### D6. `wishem workbench` and the paths of the project

`wishem workbench [<folder>]` calls `runWorkbench` with:

| Option         | Value                                                                        |
| -------------- | ---------------------------------------------------------------------------- |
| `model`        | `<project>/workbench/model`                                                  |
| `product`      | `<project>/product/model`                                                    |
| `productCode`  | the absolute path of `<project>/product/behaviors.mjs`, when the file exists |
| `productViews` | `<project>/product/views/react`                                              |
| `port`         | `--port`, default 5173                                                       |
| `hubPort`      | `--hub-port`, default 4747                                                   |
| `viewTypes`    | `false`                                                                      |
| `cacheDir`     | `<project>/.wishem/vite`                                                     |
| `serveFolders` | the folder of the installed workbench, and `<project>`                       |

- `viewTypes: false`: the generated types are for the views of the workbench, which a designer does not edit. A write of them would change the installed workbench.
- `cacheDir`: Vite writes its cache in the project, not in the install folder. The install folder can be read-only.
- `serveFolders`: the page server serves the files of the Wishem packages and of the project. With no workspace file above the install folder, the default of Vite gives only the folder of `workbench-app`.
- A folder with no `workbench/model/` or no `product/model/` stops the command with the line of the spec, before a process starts.

`wishem build` keeps its options. `README.txt` of a new project and the guide give the full command with the paths of the project. Alternative: defaults from the project for `wishem build`. Rejected for now: it changes the command of #543, and the full command is one line in `README.txt`.

### D7. The launcher

The bin `wishem` of the archive is `bin/wishem.js` of `workbench-archive`, which imports `dist/cli.js`. The launcher:

1. Checks the major version of Node.js (24). Else it prints the line of the spec and ends with exit code 1.
2. Runs `new` and `workbench` itself.
3. For `start` and `build`, imports `@thrashplay/wishem-command/cli` (`dist/cli.js`), which reads `process.argv` and runs as in a checkout.
4. For each other case, prints the four usage lines and ends with exit code 2.

```
usage: wishem new <folder>
       wishem workbench [<folder>] [--port <number>] [--hub-port <number>]
       wishem start <folder> [--product <folder>] [--product-code <module>] [--port <number>]
       wishem build --product <folder> --out <folder> [--product-code <module>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>]
```

The package `workbench-archive` has no `bin` field in the checkout, so pnpm does not link a second `wishem` next to the `wishem` of `command`. The writer adds `"bin": { "wishem": "bin/wishem.js" }` to `package.json` of the archive. In the checkout, the tests run `node nodejs/wishem/workbench-archive/bin/wishem.js`.

Alternative: `new` and `workbench` in `@thrashplay/wishem-command`. Rejected: `command` would depend on `workbench-app`, which depends on `workbench`, which depends on `command`, and the package dependency view refuses a cycle.

### D8. The notices: the text of the notice, and no Wishem package as a third party

`writeNotices(out, moduleIds, options?)` of `product-build` gets the option `notice`, the text of `NOTICE.txt`. The default is the notice of a product build. It skips each package whose name starts with `@thrashplay/wishem-`, also in a `node_modules` folder. The archive writer calls `writeNotices` with the notice of the workbench and no module, so `THIRD-PARTY-NOTICES.txt` of the archive says that it holds no third-party package. The notice of the archive:

```
Wishem.
All rights reserved.

npm installs the other packages that the workbench uses from the npm registry. Each of them has its own licence.
```

`writeArchive` of `product-build` writes the archive. npm removes the first folder of each path in a package file, so the folder name `wishem-workbench-<version>` in the archive is correct. (**Unverified**: npm removes the first folder for any name. Task 1 checks it with the install.)

Alternative: the archive writer writes its own `NOTICE.txt`. Rejected: #543 gives `writeNotices` for this use, and one function keeps one rule for each archive.

### D9. The version and the release

The writer takes `--version`, and the default is the version of `workbench-archive` (0.0.0 now). The version is in `package.json` of the archive and in the file name. The Wishem packages in the archive keep their own versions. The first release is `0.1.0`, with the tag `wishem-workbench-v0.1.0`. The Version Packages pull request of changesets is not merged often, so the release does not wait for it. #550 can take the version from changesets.

The release steps (in the README of `workbench-archive`, so that #550 can automate them), after the merge, by the lead agent:

1. Check out `main`. Run `pnpm install` and `pnpm build --filter "@thrashplay/wishem-workbench-archive..."`.
2. Write the archive: `node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version 0.1.0 --out /tmp/w`.
3. Do steps 3 to 7 of the test guide with `/tmp/w/wishem-workbench-0.1.0.tgz`, outside the repository.
4. Make the prerelease: `gh release create wishem-workbench-v0.1.0 --prerelease --title "Wishem workbench 0.1.0" --notes-file <notes> /tmp/w/wishem-workbench-0.1.0.tgz`. The notes give the install command and a link to `nodejs/wishem/docs/designer-guide.md` on `main`.
5. Install from the URL of the release into a new prefix, and run `wishem new` and `wishem workbench --port 0`. This proves the download from GitHub.

No file in `.github/workflows/` changes.

### D10. The guide for the designer

`nodejs/wishem/docs/designer-guide.md` is the document of the issue. It gives: what the designer needs (Node.js 24 with npm; Docker only for a Godot build), the install command, `wishem new`, `wishem workbench`, what the designer sees, where each part of the product goes in the project, `wishem build` and the run of a build, a new version, and the removal. The archive holds a copy as `GUIDE.md`. `docs/README.md` names it. Steps that need the global folder of npm to be writable say so: a Node.js from a version manager or from the installer of Node.js for Windows and macOS needs no `sudo`.

### D11. The hub stays in a Node.js process

The installed workbench changes no process. The workbench process holds the workbench hub, each product construct is in a product construct process, and the page and the stage reach the hubs through links. A product build keeps the product process of #543. This agrees with the MVP rule of the owner and R21.

### D12. Where the code lives

- New private package `@thrashplay/wishem-workbench-archive` (`nodejs/wishem/workbench-archive`): `src/launcher/` (the CLI, `newProject`, `projectPaths`, the start of the workbench), `src/archive/` (`writeWorkbenchArchive`, the copy rules, the build of `start.js`), `scripts/write-archive.ts`, `bin/wishem.js`, `tests/`. Its `dependencies`: `command`, `workbench-app`, `workbench`, `product-build`, and `vite` (the build of `start.js`). The package dependency view puts it in layer 6 with `docs-check`.
- `workbench-app`: `runWorkbench`, the options `cacheDir` and `serveFolders`, and D3.
- `product-build`: D8.

## C4 system context diagram after the change

New: the external systems "GitHub releases" and "npm registry", and the two relationships from the designer. The other elements do not change.

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  wishem[Wishem<br/>Software System]
  gh[GitHub releases<br/>External system]
  npm[npm registry<br/>External system]
  designer -->|Starts it, edits files, and looks at the page<br/>terminal, text editor, web browser| wishem
  enduser -->|Runs a product build and looks at it<br/>terminal, web browser, Godot| wishem
  designer -->|Downloads the workbench archive<br/>npm, HTTPS| gh
  designer -->|Gets the third-party packages<br/>npm, HTTPS| npm
```

## C4 container diagram after the change

New: the archive writer (Node.js) and the workbench archive (store of files), with the relationships "Writes [file system]" and "Installs [npm]". Changed: the designer starts the workbench process also with `wishem workbench`, and the Wishem command process also writes a new project with `wishem new` (the relationship "Reads, watches, and writes" to the two model folders covers it). The other containers and relationships do not change, and the diagram shows them in short form.

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  subgraph wishem[Wishem]
    writer[Archive writer<br/>Node.js]
    archive[(Workbench archive<br/>files)]
    page[Page<br/>React, web browser]
    wb[Workbench process<br/>Node.js]
    cmd[Wishem command process<br/>Node.js]
    pcp[Product construct process<br/>Node.js]
    mf[(Model folder<br/>JSON files)]
    pmf[(Product model folder<br/>JSON files)]
    sample[Sample construct process<br/>Node.js]
    rps[React page server<br/>Node.js]
    rp[React page<br/>web browser]
    pixp[PixiJS process<br/>Node.js]
    pix[PixiJS page<br/>web browser]
    gr[Godot runner<br/>Node.js]
    ga[Godot application<br/>GDScript, Docker]
    gx[Godot export<br/>Godot, Docker]
    build[(Product build<br/>files)]
    pp[Product process<br/>Node.js]
    ppage[Product page<br/>React, web browser]
    pga[Godot app of a build<br/>GDScript, Godot]
  end
  writer -->|Writes, file system| archive
  designer -->|Installs, npm| archive
  designer -->|Starts: start script or wishem workbench| wb
  designer -->|Starts: wishem new, start, build| cmd
  designer -->|Looks at| page
  wb & cmd -->|Starts, stops, and reaches the hub<br/>child process, link over IPC| pcp
  wb & cmd -->|Reads, watches, and writes| mf & pmf
  page -->|Gets page code, connects to the hub| wb
  rp --> rps --> sample
  pix --> pixp --> sample
  gr --> ga
  gr -->|Carries the link, TCP| sample
  sample -->|Reads| pmf
  cmd -->|Writes, file system| build
  cmd -->|Exports the Godot pack, Docker| gx
  enduser -->|Runs node run.mjs| pp
  enduser -->|Looks at| ppage & pga
  pp -->|Reads, file system| build
  ppage -->|Gets page code, connects to the hub| pp
  pp -->|Starts, child process| pga
  pga -->|Connects to the hub, WebSocket link| pp
```

The table of the containers gets two rows:

| Element           | Type               | Responsibility                                                                                                                                                                      | Packages                                                                                                                 |
| ----------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Archive writer    | Container: Node.js | Copies the run-time Wishem packages of the checkout, builds `start.js` of `workbench-app`, and writes the workbench archive with its notices. The lead agent runs it for a release. | `workbench-archive` (`scripts/write-archive.ts`, `src/archive/`), `product-build` (`writeArchive`, `writeNotices`), Vite |
| Workbench archive | Container: files   | `wishem-workbench-<version>.tgz`: the npm package `@thrashplay/wishem` with the Wishem packages, `NOTICE.txt`, and `GUIDE.md`. The designer installs it with npm.                   | `workbench-archive` (the files of the archive)                                                                           |

The rows of the workbench process and of the Wishem command process add `workbench-archive` (`wishem workbench`, and `wishem new`, `start`, `build` of the launcher).

## Main flow

```mermaid
sequenceDiagram
  actor L as Lead agent
  participant W as Archive writer
  participant R as GitHub release
  actor D as Designer
  participant N as npm
  participant Reg as npm registry
  participant C as wishem (launcher)
  participant P as Workbench process
  participant B as Page
  L->>W: write-archive.ts --version 0.1.0
  W->>W: copy the packages, build start.js, notices
  W-->>L: wishem-workbench-0.1.0.tgz
  L->>R: gh release create --prerelease
  D->>N: npm install --global <URL>
  N->>R: GET the archive
  N->>Reg: GET each third-party package
  N-->>D: wishem on the path
  D->>C: wishem new my-game
  C->>C: write my-game.new-<hex>, rename to my-game
  D->>C: wishem workbench (in my-game)
  C->>P: runWorkbench(paths of the project)
  P-->>D: the address of the page
  D->>B: open the page
  B->>P: page code, /link, /constructs/play/link
  D->>C: wishem build --product product/model ...
  C-->>D: build and archive in build/
```

Error paths: a package with no `dist/` or an archive that exists stops the writer before the archive; an old Node.js stops the launcher before it reads the arguments; a folder that is not empty stops `wishem new` with no write; a folder that is not a project stops `wishem workbench` before a process starts; a failed download stops npm, and npm installs nothing.

## Interfaces

`workbench-app` (`scripts/start.ts`):

```ts
export interface WorkbenchOptions {
  // …the current options…
  /** The cache folder of the page server. Default: the default of Vite. */
  cacheDir?: string
  /** More folders that the page server can serve. Default: none. */
  serveFolders?: readonly string[]
}

/**
 * Starts the workbench and keeps it until SIGINT or SIGTERM. The signal handlers are in place before the start.
 * Ends the process: exit code 0 after a stop, 1 after a start that failed.
 */
export const runWorkbench: (options: WorkbenchOptions) => Promise<void>
```

`product-build` (root entry):

```ts
export interface NoticeOptions {
  /** The text of NOTICE.txt. Default: the notice of a product build. */
  notice?: string
}

/** Writes NOTICE.txt and THIRD-PARTY-NOTICES.txt. A package whose name starts with `@thrashplay/wishem-` is not a third party. */
export const writeNotices: (out: string, moduleIds: readonly string[], options?: NoticeOptions) => Promise<void>
```

`workbench-archive` (root entry):

```ts
export interface WorkbenchArchiveOptions {
  /** A version such as `0.1.0`. */
  version: string
  /** The folder of the archive. The writer makes it when it does not exist. */
  out: string
  log?: (line: string) => void
}

export interface WorkbenchArchive {
  /** `<out>/wishem-workbench-<version>.tgz` */
  archive: string
  /** The names of the Wishem packages in the archive. */
  packages: readonly string[]
  /** The third-party packages with their exact versions. */
  dependencies: Readonly<Record<string, string>>
}

export type WorkbenchArchiveErrorReason = 'version' | 'not-built' | 'exists' | 'version-conflict'

export class WorkbenchArchiveError extends Error {
  readonly reason: WorkbenchArchiveErrorReason
}

export const writeWorkbenchArchive: (options: WorkbenchArchiveOptions) => Promise<WorkbenchArchive>

export interface ProjectPaths {
  root: string
  workbenchModel: string
  productModel: string
  productViews: string
  /** Absent when `product/behaviors.mjs` does not exist. */
  productCode?: string
}

export type ProjectErrorReason = 'exists' | 'not-a-project'

export class ProjectError extends Error {
  readonly reason: ProjectErrorReason
}

/** Writes a new project with an empty product. Rejects with `exists` for a folder that is not empty. */
export const newProject: (folder: string) => Promise<ProjectPaths>

/** Gives the paths of the project in a folder. Throws `not-a-project` when a model folder is missing. */
export const projectPaths: (folder: string) => ProjectPaths
```

`package.json` of the archive (written by the writer):

```json
{
  "name": "@thrashplay/wishem",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "bin": { "wishem": "bin/wishem.js" },
  "engines": { "node": "24.x" },
  "dependencies": { "react": "19.2.0", "vite": "8.0.3", "@thrashplay/wishem-core": "0.0.0", "…": "…" },
  "bundleDependencies": ["@thrashplay/wishem-core", "…"]
}
```

The versions in the example are examples. The writer reads the real versions. Each bundled package is also in `dependencies`, with its own version, so that npm does not remove it as extraneous.

## Examples

```
$ node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version 0.1.0 --out /tmp/w
wishem: 14 Wishem packages, 23 third-party packages
wishem: archive at /tmp/w/wishem-workbench-0.1.0.tgz

$ node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version 0.1.0 --out /tmp/w
wishem: /tmp/w/wishem-workbench-0.1.0.tgz exists
$ echo $?
1

$ npm install --global https://github.com/twin-digital/opus/releases/download/wishem-workbench-v0.1.0/wishem-workbench-0.1.0.tgz
added 187 packages in 21s

$ wishem
usage: wishem new <folder>
       wishem workbench [<folder>] [--port <number>] [--hub-port <number>]
       wishem start <folder> [--product <folder>] [--product-code <module>] [--port <number>]
       wishem build --product <folder> --out <folder> [--product-code <module>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>]
$ echo $?
2

$ cd ~/games && wishem new my-game
wishem: project at /home/ana/games/my-game
wishem: start the workbench with: cd my-game && wishem workbench

$ wishem new my-game
wishem: /home/ana/games/my-game exists and is not empty
$ echo $?
1

$ cd my-game && wishem workbench
wishem: model /home/ana/games/my-game/workbench/model
wishem: product /home/ana/games/my-game/product/model
wishem: product code /home/ana/games/my-game/product/behaviors.mjs
wishem: product views /home/ana/games/my-game/product/views/react
wishem: 1 component type, 1 entity
wishem: product: 0 component types, 0 entities
wishem: link at ws://127.0.0.1:4747/link
wishem: page at http://127.0.0.1:5173/
^C
$ echo $?
0

$ cd ~/games && wishem workbench
wishem: /home/ana/games is not a Wishem project: workbench/model does not exist. Make one with: wishem new <folder>
$ echo $?
1

$ cd my-game && wishem build --product product/model --product-code ./product/behaviors.mjs \
    --product-views product/views/react --name my-game --out build/my-game
wishem: product /home/ana/games/my-game/product/model
wishem: product code ./product/behaviors.mjs
wishem: views /home/ana/games/my-game/product/views/react
wishem: the folder /home/ana/games/my-game/product/views/react holds no React view
$ echo $?
1
```

The lines of `wishem workbench` after the product views are the lines of the `start` script of `workbench-app` now. The implementer copies the real lines into the guide.

## UI

The change adds and changes no screen and no component of the workbench page. The page of an installed workbench is the page of a checkout. So the change has no style guide entry and no design token change. The test of D2 and D4 checks that each module of the page and its CSS load from an installed workbench.

## Failure Modes

| Failure                                                   | Result                                                                                                                      | Recovery                                                        |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| A Wishem package is not built                             | The writer names it, writes no archive, exit code 1                                                                         | `pnpm build --filter "@thrashplay/wishem-workbench-archive..."` |
| Two packages need two versions of one third-party package | The writer names both, writes no archive, exit code 1                                                                       | Align the versions in the catalog                               |
| The archive file exists                                   | No change, exit code 1                                                                                                      | Give a new `--out` or `--version`                               |
| The writer is stopped during the copy                     | No archive. The writer removes its staging folder in a `finally` block; a kill can leave it in the system temporary folder. | None needed                                                     |
| No network, or the registry fails, during `npm install`   | npm stops and installs nothing                                                                                              | Run the same command again                                      |
| The global folder of npm is not writable                  | npm stops with `EACCES`                                                                                                     | The guide: a Node.js from a version manager, or `--prefix`      |
| Node.js is not version 24                                 | The launcher prints the version line, exit code 1                                                                           | Install Node.js 24                                              |
| `wishem new` into a folder that is not empty              | No change, exit code 1                                                                                                      | Give a new folder                                               |
| `wishem new` is stopped during the write                  | `<folder>.new-<hex>` can stay; `<folder>` does not exist                                                                    | Remove the `.new-` folder by hand                               |
| `wishem workbench` in a folder that is not a project      | The line of the missing folder, no process, exit code 1                                                                     | `cd` into the project, or give its folder                       |
| A port is in use                                          | The line of the `start` script, exit code 1                                                                                 | `--port`, `--hub-port`                                          |
| `product/behaviors.mjs` cannot be loaded                  | The line of the check of the product code, exit code 1                                                                      | Correct the file                                                |
| `wishem build` of a product with no React view            | `holds no React view`, no file, exit code 1                                                                                 | Add a view                                                      |

The writer is not idempotent on purpose: it refuses an archive that exists, so it never replaces a released file. `wishem new` refuses a folder that is not empty, so it never deletes files of the designer. No step removes a folder by a path in a variable outside a temporary folder that the same run made.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                                                                    |
| -------------------------------------- | -------------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-workbench-archive` | private              | minor | New package: the archive writer, the launcher, `wishem new`, and `wishem workbench`                    |
| `@thrashplay/wishem-workbench-app`     | private              | minor | `runWorkbench`, the options `cacheDir` and `serveFolders`, and run-time dependencies in `dependencies` |
| `@thrashplay/wishem-product-build`     | private              | minor | `writeNotices` takes the notice, and a Wishem package is never a third party                           |
| `@thrashplay/wishem-docs-check`        | private              | patch | `workbench-archive` in `devDependencies`, for the check of the architecture document                   |

No package is published. No change is breaking: each new option is optional, and the default notice does not change.

The changesets, one for each distinct change:

1. `workbench-archive` minor: "New package: the archive of the workbench that a designer installs with npm."
2. `workbench-archive` minor: "`wishem new` makes a new project with an empty product."
3. `workbench-archive` minor: "`wishem workbench` starts the workbench for a project."
4. `workbench-app` minor: "`runWorkbench` starts the workbench from a program, with a cache folder and the folders that the page server can serve."
5. `workbench-app` patch: "The packages that the start script loads at run time are dependencies."
6. `product-build` minor: "`writeNotices` takes the text of the notice."
7. `product-build` patch: "A build from an installed workbench lists no Wishem package as a third-party package."
8. `docs-check` patch: "The check of the architecture document covers `workbench-archive`."

## Open bugs and issues of the same files or behavior

The search of the open issues with the label `app:wishem` on 2026-11-28 found no open issue of the type `Bug`. These open issues of other types touch the same files or behavior:

- **#834** (Task, R1 Tech Debt): the stage folder of a stopped Godot export and the Minors of the product build. This change touches `notices.ts` (D8), and one Minor of #834 is "the notices use the first licence file of a package only". This change does not fix it; it keeps the rule of one licence file. The Minor "the `OPTIONS` of the `wishem` command accept the options of the other subcommand" is in `command`, which this change does not change.
- **#802** (Task): small findings of the `wishem` command. The launcher passes `start` and `build` to `command` with no change, so the findings stay as they are.
- **#733** (Task): the prop types of the views are generated only in `workbench-app`. A project of a designer gets no generated types (a Non-Goal). The guide says that a view of a project has no generated types.
- **#734** (Task): copies of the browser server code. This change adds no copy: its tests use no browser (see the test guide).
- **#829** (Task): the browser tests of the workbench cannot give the page views of their own. Not touched.
- **#831** (Task): the Godot view `ClearColor` is in `renderer-godot/godot/views/`. The Godot step of the test guide copies the views from that folder; the step changes when #831 moves them.
- **#550** (Task): the plan of the CI release. See Overlaps.

## Overlaps

- **#550 (a CI release workflow, a plan only).** This change gives it the command of the archive writer, the file name `wishem-workbench-<version>.tgz`, the tag form `wishem-workbench-v<version>`, the release steps of D9, and the check that installs the archive outside the repository.
- **#543 (merged).** This change uses `writeArchive`, `writeNotices`, the notice rule, and the builder. It changes `writeNotices` (D8) so that a build from an installed workbench works.

## The test guide

The results are the results after the change. No step exists on `main` now. Run each step from the root of the worktree after `pnpm install`, except where a step says `cd`. Steps 3 to 13 run outside the repository. Step 3 needs the network for the npm registry. Step 12 needs Docker.

1. Build the packages of the workbench:

   ```bash
   pnpm build --filter "@thrashplay/wishem-workbench-archive..."
   REPO=$PWD
   ```

   Result: exit code 0.

2. Write the archive:

   ```bash
   OUT=$(mktemp -d)
   node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version 0.1.0-test --out "$OUT"
   tar -tzf "$OUT/wishem-workbench-0.1.0-test.tgz" | grep -c '\.test\.tsx\?$'
   git status --short
   ```

   Result: the two lines of "Examples" with the real counts, then `0` from `grep`, and no line from `git status`. Run the writer again: `wishem: <OUT>/wishem-workbench-0.1.0-test.tgz exists`, exit code 1.

3. Install the archive into a new folder:

   ```bash
   PREFIX=$(mktemp -d)
   npm install --global --prefix "$PREFIX" "$OUT/wishem-workbench-0.1.0-test.tgz"
   export PATH="$PREFIX/bin:$PATH"
   touch "$OUT/installed"
   wishem; echo $?
   ```

   Result: npm ends with `added <n> packages`; `wishem` prints the four usage lines, then `2`. `cat "$PREFIX/lib/node_modules/@thrashplay/wishem/NOTICE.txt"` shows `All rights reserved.`

4. Make a new project:

   ```bash
   cd "$(mktemp -d)" && wishem new my-game && find my-game | sort
   wishem new my-game; echo $?
   ```

   Result: `wishem: project at <path>/my-game`, then the files of D5. The second command prints `exists and is not empty`, then `1`.

5. Start the workbench of the project: `cd my-game && wishem workbench --port 0 --hub-port 0`. Result: the lines of "Examples", with `wishem: product: 0 component types, 0 entities` and the address of the page.

6. Open the address of the page in a web browser. Result: the app bar shows `Wishem` with the fonts and the colors of the style guide; the product panel shows no entity; the run area shows the run controls. Press Run. Result: the status of `play` is running, and the stage shows its zero state (the product has no view).

7. Change the title of the app bar to `My game` (see "Change the title in the page" in the README of `workbench-app`). Result: `grep -c 'My game' workbench/model/state.json` prints `1`. Press Ctrl+C. Result: exit code 0, and `pgrep -f product-construct-process` prints nothing. Start the workbench again with the same command and open the new address. Result: the app bar shows `My game`, not `Wishem`.

8. While the workbench runs, in a second terminal in `my-game`, add the sample product:

   ```bash
   cp "$REPO"/nodejs/wishem/sample-product/model/definitions/*.json product/model/definitions/
   cp "$REPO"/nodejs/wishem/sample-product/model/state.json product/model/state.json
   cp "$REPO"/nodejs/wishem/sample-product/views/react/{ClearColor,Count}.{tsx,view.json} product/views/react/
   cat > product/behaviors.mjs <<'EOF'
   const COUNTER_TYPE = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
   const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
   export const behaviors = [
     {
       id: 'my-game/count',
       componentType: COUNTER_TYPE,
       update: (fields) => ({ ...fields, [COUNT_FIELD]: fields[COUNT_FIELD] + 1 }),
     },
   ]
   EOF
   ```

   Result: with no restart, the product panel shows the sample entity, and the page loads again with the views. Press Stop and then Run. Result: the stage shows the color box and `Count …`, and the count goes up at each tick. The color does not change (the product code has no color behavior).

9. Stop the workbench (Ctrl+C). Result: exit code 0. `find "$PREFIX/lib/node_modules/@thrashplay/wishem" -newer "$OUT/installed"` prints nothing: the workbench wrote no file in the install folder. `ls .wishem` shows `vite`.

10. Build the product of the project:

    ```bash
    wishem build --product product/model --product-code ./product/behaviors.mjs \
      --product-views product/views/react --name my-game --out build/my-game
    grep -c '@thrashplay/wishem-' build/my-game/THIRD-PARTY-NOTICES.txt
    ```

    Result: `wishem: build at <project>/build/my-game` and `wishem: archive at <project>/build/my-game.tar.gz`, exit code 0; then `0`. `THIRD-PARTY-NOTICES.txt` names `react`, `react-dom`, and `ws`.

11. Run the build outside the project:

    ```bash
    RUN=$(mktemp -d); tar -xzf build/my-game.tar.gz -C "$RUN"
    (cd "$RUN/my-game" && node run.mjs --port 0)
    ```

    Result: the four lines of the product process. The page at its address shows the color box and a count that goes up at each tick. Ctrl+C: exit code 0.

12. Build with Godot (Docker is necessary):

    ```bash
    mkdir -p product/views/godot && cp -r "$REPO"/nodejs/wishem/renderer-godot/godot/views/. product/views/godot/
    wishem build --product product/model --product-code ./product/behaviors.mjs \
      --godot-views product/views/godot --name my-game-godot --out build/my-game-godot
    ```

    Result: `wishem: Godot pack at <project>/build/my-game-godot/godot/product.pck`, then the lines of the build and of the archive, exit code 0.

13. Signal during the start: `WISHEM_TEST_HOLD_START=1 wishem workbench --port 0 --hub-port 0`. Result: the line of the hold of the `start` script. Press Ctrl+C. Result: exit code 0, and no process of the workbench stays (`pgrep -f wishem` prints nothing).

14. A folder that is not a project: `cd .. && wishem workbench`. Result: the line that names `workbench/model`, exit code 1.

15. Remove the workbench: `npm uninstall --global --prefix "$PREFIX" @thrashplay/wishem && ls "$PREFIX/bin"`. Result: `wishem` is not in the list.

Automated tests of these steps (Task 4 and Task 5), in `workbench-archive/tests/`:

- `install.guide.test.ts` (`node --test`, real processes): steps 2, 3, 4, 5, 7, 8, 9, 10, 11, 13, 14, and 15. A link client of the test takes the place of the eyes and of the hands: it reads the parts `store`, `product`, and `constructs`, sends the input of the title, sends `constructs/start` and `constructs/stop`, and reads the count of `play` through `/constructs/play/link`. Step 6 is done by a crawl of the page: the test gets `/`, then each module that a module imports, through the page server, and expects status 200 for each one, and a class of the app bar in the CSS. Step 7 checks the restored value: the title after the restart (`My game`) is different from the title of a new project (`Wishem`).
- `godot.ui.test.ts` (`node --test`, Docker): step 12.

The step of the human eyes in steps 6, 8, and 11 is for the final reviewer.

### Rules for the automated tests

- **Margin.** Each time limit is at least 3 times the expected time that the implementer measures. Each wait has its own limit, less than the timeout of the test. The install of step 3 has its own limit. Each test leaves no process behind on a pass or on a failure: it starts each `wishem` process in its own process group and kills the group in an `after` hook.
- **Hold point.** Step 13 uses `WISHEM_TEST_HOLD_START=1`, the hold point that the `start` script already has, and sends `SIGTERM` after the line of the hold. A delay or a poll is not a hold point.
- **Restored values.** Step 7 restarts the workbench and expects `My game`, which differs from the value of a new project.
- **Ports.** Each server of the tests uses port 0 (`--port 0 --hub-port 0`, `node run.mjs --port 0`). The change adds no fixed port, so the port table of `autonomous-flow.md` does not change.
- **Folders.** Each test makes its archive, its npm prefix, and its project in a new temporary folder outside the repository, and removes it in an `after` hook. The npm cache is the default cache of the user, so a second run downloads less.
- **Length.** Under `heavy.mjs`, a command of an agent ends after 140 seconds. If one test file takes longer, the implementer divides it into files that each write and install their own archive.
- **Break the code.** For each test with real processes, the implementer breaks the code on purpose (for example, the writer copies no `src/`), shows that the test fails, and restores the code. The report gives the failing run.

## Risks / Trade-offs

- [npm does not keep `bundleDependencies` of a package file, or removes them as extraneous] → Task 1 installs the real archive first. Each bundled package is also in `dependencies`. If npm still fails, Task 1 stops and the lead agent revises D1.
- [Tailwind does not scan the source files of `workbench-app` in a `node_modules` folder, so the page has no utility classes] → the crawl of the page checks a class of the app bar in the CSS. If it fails, the implementer adds an `@source` line for `src/` to the CSS of `workbench-app`.
- [Vite refuses to serve a file outside `serveFolders`, or writes a file in the install folder] → step 9 and its test check that the install folder does not change after the start.
- [The third-party packages that npm installs are newer in their own dependencies than the packages of the checkout] → the direct dependencies have exact versions. The archive has no lockfile of npm. A later change can add `npm-shrinkwrap.json`.
- [The install takes long, or the registry is slow, in CI] → the test has its own limit for the install, at least 3 times the measured time.
- [A designer has a global npm folder that needs `sudo`] → the guide says how to use a Node.js from a version manager, or `--prefix`.
- [`@twin-digital/vite-config` is a package outside `nodejs/wishem/`] → the writer copies it into the archive and does not change it. The change does not edit the package.
- [A project of a designer has no types for `react` or for the view tools in an editor] → the views run, because Vite removes the types. The guide says it. #733 is the later work.

## Migration Plan

No data and no consumer changes. The new options are optional. After the merge, the lead agent does the release steps of D9.

## Follow-up

- An issue (`[WSH] Later`): an `npm-shrinkwrap.json` in the workbench archive, so that the install gets the same versions of each third-party package as the checkout.
- An issue (`[WSH] Later`): defaults of the project for `wishem build` (`wishem build` in a project with no options).
- A comment on #550 with the parts of "Overlaps".
- A comment on #733: the views of a project of a designer also need generated types.
