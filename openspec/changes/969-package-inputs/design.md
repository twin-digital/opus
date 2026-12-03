# Design

## Context

See `proposal.md` for the reason. #968 made a project a pnpm workspace and installs once, at the start (`workbench-archive/src/launcher/pnpm.ts`, `installPackages` with `INSTALL_ARGS`; `prepareProject` in `workbench.ts`). #970 bundles the product packages. The code of a target is state: the part `code` (`core/src/code.ts`) and the code storage (`host-nodejs/src/code-storage.ts`), which sends a hand edit as `<id>/set-files`, writes each change of the part, and keeps a replaced hand edit in `.wishem/replaced/`. One undo of a wish is a `hub/rewind` (`agent/src/runner/undo.ts`, `planUndo`). The link refuses the inputs of a storage (`refusedInputs` in `startConstruct`). The page has no settings panel; its shell (`workbench-app/src/Page.tsx`) is the app bar views, the fault line of the workbench scripts, and the main area (product panel, run area). #877 adds the wish dock at the bottom of the page.

`design-record.md` holds the alternatives, the reconciliation with #967 and #968, and what was not checked.

## Goals / Non-Goals

**Goals:** each item of the scope of #969, and the items of #967 that it names: the inputs, the package files as state, undo, the install that is not an input, the panel with **Add package**, **Remove** (scripts first), **Reinstall all**, "needs install" with **Install**, the error of a failed install, no approval, the style guide.

**Non-Goals:** the tools `addPackage` and `removePackage` and the approval of a package that the agent adds (#971); the size and the install scripts before the install (#971); read paths for each side only (#1199); a restart of a running script process after an install (D6); Godot.

## Decisions

### D1: The part packages

`core/src/packages.ts` (no Node.js API) makes the model subsystem `packages`. The part:

- `files`: the texts of `workbench/package.json`, `product/package.json`, and `pnpm-lock.yaml` (`null`: no file).
- `install`: `pending` (with `force`), `running` (with `force`), `installed` (with `restart`), `needed`, or `failed` (`message`, at most 20 `lines`).
- `installed`: for each side, the version of each package in `<side>/node_modules`.

| Input                | Payload                  | Source           | Effect                                                                             |
| -------------------- | ------------------------ | ---------------- | ---------------------------------------------------------------------------------- |
| `packages/add`       | `{ name, range, side }`  | any              | D2 checks; sets `dependencies[name]`, removes it from `devDependencies`; `pending` |
| `packages/remove`    | `{ name, side }`         | any              | D2 checks; removes it from both fields; `pending`                                  |
| `packages/install`   | `{ force?: true }`       | any              | `pending` (with `force`); no file changes                                          |
| `packages/set-files` | `{ files }`              | `packages-files` | sets each file; `needed` when a file changes                                       |
| `packages/lock`      | `{ lockfile, basis }`    | `packages-files` | sets the lockfile when `basis` holds the two `package.json` texts of the part      |
| `packages/report`    | `{ install, installed }` | `packages-files` | replaces `install` and `installed`                                                 |

The edit parses the text with `JSON.parse`. A text that is not an object, or whose `dependencies` or `devDependencies` is not an object of texts, refuses the input with `<side>/package.json is not a JSON object. Correct the file.` The new text is `JSON.stringify(object, null, 2) + '\n'`, with the keys of `dependencies` sorted and the order of the other keys kept. An input that changes nothing keeps the same part, except the refusals of the spec. The limits are 262144 bytes for a `package.json` and 4194304 bytes for the lockfile (UTF-8 length, as in `code.ts`).

`packages/install` is a control input, as pause is (R20): it asks for an install. The install itself is not an input (D4). `packages/lock` and `packages/report` hold the results of an install, so a replay gives the same part (R3) and no replay installs.

### D2: The rules of a name, a range, and a side

The rules are exported functions of `core` (`packageNameProblem`, `rangeProblem`, `sideProblem`, `manifestProblems`), so the page, the storage, and #971 use the same rules.

- Name: `^(@[a-z0-9][a-z0-9._~-]*/)?[a-z0-9][a-z0-9._~-]*$`, at most 214 characters, not `node_modules`, `favicon.ico`, `workbench`, or `product`.
- Side: `workbench` or `product`.
- Range: `latest`, or at most 64 characters of `[0-9A-Za-z.+\-^~<>=|* ]` that match this grammar (spaces around `||` and `-` as written; one or more spaces between comparators):

```text
range   ::= set ( "||" set )*
set     ::= partial " - " partial | simple ( " " simple )*
simple  ::= ( "^" | "~" | "<" | "<=" | ">" | ">=" | "=" )? partial
partial ::= "v"? xr ( "." xr ( "." xr pre? build? )? )?
xr      ::= "x" | "X" | "*" | [0-9]+
pre     ::= "-" id ( "." id )*      build ::= "+" id ( "." id )*      id ::= [0-9A-Za-z-]+
```

The character set has no `:`, `/`, `\`, `@`, `#`, quote, or control character, so no range is a URL, a git source, a path, an alias, or a protocol (`file:`, `link:`, `workspace:`, `npm:`). The grammar refuses a tag other than `latest`, a leading `.` or `-`, and an option. `manifestProblems(text, side)` applies the name and the range rules to each entry of `dependencies`, `devDependencies`, `optionalDependencies`, and `peerDependencies`.

### D3: The package storage

`attachPackageStorage` (`host-nodejs/src/package-storage.ts`) attaches the input port `packages-files` and the output port `packages-files-writer`. `startConstruct` with the option `packages` reads the three files (`readPackageFiles`), makes `createPackages`, attaches the storage before the hub starts, and adds `packages/set-files`, `packages/lock`, and `packages/report` to `refusedInputs`.

- **Watch:** `fs.watch` (not persistent, no recursion) of the root (`pnpm-lock.yaml`) and of `workbench/` and `product/` (`package.json`), with a quiet time of 50 ms. After the quiet time, the storage reads the three files. A text that differs from the last text on which the disk and the part agreed (`synced`) is a hand edit: it sends `packages/set-files` and keeps the hash of the text in `handTexts`. A read of more than the limit sends nothing and prints `wishem: <file> has <n> bytes, and the limit is <limit>. The workbench does not keep it.` once. During an install the storage reads nothing; it reads the three files after the install (D4).
- **Write:** when the part differs from `synced` and no install runs. For each changed file: when the disk text is in `handTexts` or differs from `synced`, copy it to `makeReplacedFolder(modelFolder)/packages/<file>` first; write a temporary file in the same folder and rename it over the file (`null`: remove the file). After a rewind, one line names the replaced files, the folder, and the `seq` before the rewind (the text of the code storage). The write never touches `pnpm-workspace.yaml` or `node_modules`.

### D4: The install queue

The storage runs one job at a time. A job starts after an applied input when (a) the part files differ from `synced`, or (b) `install.status` is `pending`. A job:

1. Writes the part files (D3). Sets `basis` to the two `package.json` texts.
2. Checks both texts with `manifestProblems`. A problem: reports `failed` with the message `<side>/package.json has "<name>": "<range>". While the workbench runs, it installs only packages of the registry. Correct the file, or restart the workbench to install it.` (for the first problem; a text that is not a JSON object gives the text of D1), and ends the job. No pnpm runs.
3. Reports `running` (`force` when any request of the job had it), and calls `install({ force, signal })` (D6).
4. Reads the three files. When the two `package.json` texts of the part still equal `basis`: sends `packages/lock` when the lockfile differs from the part, sets `synced`, and reports `installed` (with `restart`) or `failed`, and `installed` versions. Otherwise it sends nothing of this install and goes back to step 1 (one more install for any number of changes). A `package.json` text on the disk that differs from `basis` is a hand edit during the install: it goes as `packages/set-files` after the report.

After a rewind that changes no package file and starts no job, the storage reports its last state again when the part holds a different `install` or `installed`. A close aborts the signal; the job ends with no report.

### D5: The checks before pnpm, and the pnpm runner

`installPackages` (`workbench-archive/src/launcher/pnpm.ts`) gets `force?: boolean` (adds `--force` after `install`) and `phase?: 'start' | 'run'`. For `run`, the last sentence of the warning lines is `The workbench keeps the packages that node_modules holds.` Each result that is not ok gets `lines` (the kept tail, at most 20) and `installMessage(result)` gives the message of the spec. The arguments stay `install`, `INSTALL_ARGS`, and `--force`; no name or range is an argument, `--ignore-scripts`, `--ignore-pnpmfile`, `--config.hoist=false`, and the layout options stay. `WISHEM_TEST_PNPM` still names a file that runs in place of `bin/pnpm.mjs`.

### D6: The wiring

- `prepareProject` also gives the result of the start install. `runWorkbenchCommand` passes `packages: { root, first, install }` in `ProjectWorkbenchOptions`, where `install` calls `installPackages({ root, log, signal, force, phase: 'run' })`.
- `startWorkbench` with `packages` gives `startConstruct` the option `packages`. Its `install` wrapper: `installedVersions(root)` before; the run; `ensurePackageFolders(root)`; `outsideLinks(root)`; `installedVersions(root)` after. `restart` lists each side and name whose version is in both maps and differs. A link that the start walk did not find prints `linkWarning` and the stop line, and resolves `Workbench.fatal`; `runWorkbench` then closes the workbench and ends with the exit code 1.
- The first `install` state: `installed` after a start install that succeeded, else `failed` with `installMessage` and `lines`.
- No running process restarts after an install. A new package is readable at once: the read paths `<side>/node_modules` and `node_modules/.pnpm` exist from the start (#968 D6). A changed version stays loaded in a running process; the info callout of the panel tells the person to press Stop and Run, or to restart the workbench.

### D7: Undo

`runner/undo.ts`: `isLaterType` adds `packages/add`, `packages/remove`, and `packages/set-files`. `itemsOf` gives `the packages of the <side>` for add and remove, and the file of each key of `files` for set-files. A package file item is a path item (it shows each time). The note ` A copy of each package file stays in .wishem/replaced/.` follows the note of the code files when an item is a package file. The two `the packages of …` items give no note. When #877 merged first, the notes are in `copyNotes` of `agent/src/wishes/undo-notes.ts`: the package items are not model items there.

### D8: The scripts that import a package

`packageImports(code)` in `scripts/src/imports.ts` (root entry, no Node.js API) gives the sorted package names of the static imports, the re-exports, `import '<x>'`, and `import('<literal>')`. It skips comments, strings that are not a specifier, relative specifiers, `node:` and other specifiers with `:`, and `#` imports. `packageNameOf` moves to `src/package-name.ts` of the root entry; `node.ts` exports it again. A miss changes only the list of the check, because the remove itself needs no list.

### D9: The panel tool

`tools/PackagesTool.tsx` reads `usePart(port, 'packages')`, `'code'`, and `'product-code'`, and gives props to the pure `PackagesPanel`. Page state only: the form values, `sending`, the line `Not added.`/`Not removed.`/`Not sent.` with `outcomeText`, the open check `{ side, name }`, and `removing`. `Content` of `Page.tsx` renders `<PackagesTool>` after `<Below>` in the panel column (and in the main area with no run area), only when the part exists. It sends with `sendInput(input, …)`.

## Security

- **Before any command:** the hub refuses `packages/add` and `packages/remove` with a name, range, or side that D2 refuses, so the text never reaches the files or pnpm. The storage checks each entry of both files again before each install (D4 step 2), so a hand edit with a `link:`, `file:`, git, URL, or path range starts no pnpm while the workbench runs.
- **No option injection:** the arguments are a fixed list (D5). pnpm reads the names and the ranges from the files.
- **The rules of #968:** the pinned pnpm (`pnpmBin`), `--ignore-scripts` and `--ignore-pnpmfile`, the layout options and `hoist=false`, no change of `pnpm-workspace.yaml`, the side rule (an add writes only `<side>/package.json`; the check of #968 stays), `ensurePackageFolders` after each install.
- **A link out of the project** after an install stops the workbench (D6), because the running script processes read `<side>/node_modules`.
- **The link:** a client cannot send the three inputs of the storage, and the model refuses them from any other source.

| Rule                                        | Test                                                                        |
| ------------------------------------------- | --------------------------------------------------------------------------- |
| Hostile names, ranges, sides                | Task 1 `packages.test.ts` (each value of the spec)                          |
| Hand edit with a bad range: no pnpm         | Task 2 storage test (the fake install is not called); Task 7 guide step 10  |
| Fixed arguments, `--force`                  | Task 3 `pnpm.test.ts`; Task 7 step 13 (recorded arguments of the real pnpm) |
| No install script, workspace file unchanged | Task 7 step 11 (`with-script`)                                              |
| Side rule after an add                      | Task 7 step 5                                                               |
| Link out of the project stops the workbench | Task 3 start test (a fake install makes the link)                           |
| Link refuses the storage inputs             | Task 3 start test through the link                                          |

## Interfaces

```ts
// @thrashplay/wishem-core: src/packages.ts
export const PACKAGES_ID = 'packages'
export const PACKAGES_FILES_ID = 'packages-files'
export type PackageSide = 'workbench' | 'product'
export type PackageFile = 'workbench/package.json' | 'product/package.json' | 'pnpm-lock.yaml'
export type PackageFiles = Readonly<Record<PackageFile, string | null>>
export type InstalledVersions = Readonly<Record<PackageSide, Readonly<Record<string, string>>>>
export interface PackageRef {
  readonly side: PackageSide
  readonly name: string
}
export type InstallState =
  | { readonly status: 'pending' | 'running'; readonly force?: true }
  | { readonly status: 'installed'; readonly restart?: readonly PackageRef[] }
  | { readonly status: 'needed' }
  | { readonly status: 'failed'; readonly message: string; readonly lines: readonly string[] }
export interface PackagesPart {
  readonly files: PackageFiles
  readonly install: InstallState
  readonly installed: InstalledVersions
}
export const PACKAGE_LIMITS: { readonly manifestBytes: 262144; readonly lockfileBytes: 4194304 }
export const createPackages: (options: {
  files: PackageFiles
  install?: InstallState
  installed?: InstalledVersions
}) => ModelSubsystem<PackagesPart>
export const packagesInputs: {
  add(payload: { name: string; range: string; side: PackageSide }): Input
  remove(payload: { name: string; side: PackageSide }): Input
  install(payload?: { force?: true }): Input
  setFiles(files: Partial<Record<PackageFile, string | null>>): Input
  lock(payload: { lockfile: string | null; basis: Record<PackageSide, string | null> }): Input
  report(payload: { install: InstallState; installed: InstalledVersions }): Input
}
export const packageNameProblem: (name: unknown) => string | undefined
export const rangeProblem: (range: unknown) => string | undefined
export const sideProblem: (side: unknown) => string | undefined
export interface ManifestEntry {
  name: string
  range: string
  field: 'dependencies' | 'devDependencies' | 'optionalDependencies' | 'peerDependencies'
}
export const manifestEntries: (text: string | null) => ManifestEntry[] | undefined // undefined: not a JSON object
export const manifestProblems: (text: string | null, side: PackageSide) => string[]

// @thrashplay/wishem-scripts (root): src/imports.ts, src/package-name.ts
export const packageImports: (code: string) => string[]
export const packageNameOf: (specifier: string) => string
// @thrashplay/wishem-scripts/node: src/packages.ts
export const installedVersions: (root: string) => InstalledVersions // reads <side>/node_modules/<name>/package.json

// @thrashplay/wishem-host-nodejs: src/package-storage.ts
export type PnpmRun =
  { ok: true } | { ok: false; message: string; lines: readonly string[] } | { ok: false; stopped: true }
export interface InstallOutcome {
  run: PnpmRun
  installed: InstalledVersions
  restart: readonly PackageRef[]
}
export type PackageInstall = (request: { force: boolean; signal: AbortSignal }) => Promise<InstallOutcome>
export interface ConstructPackages {
  root: string
  first: { install: InstallState; installed: InstalledVersions }
  install: PackageInstall
  /** Tests: the job waits for it after `running` and before `install`. */
  holdInstall?: () => Promise<void>
  onJob?: (job: { force: boolean; installed: boolean; lockSent: boolean }) => void
}
// ConstructOptions gets `packages?: ConstructPackages`.

// @thrashplay/wishem (workbench-archive): src/launcher/pnpm.ts
export interface InstallOptions {
  root: string
  log: (line: string) => void
  signal?: AbortSignal
  limitMs?: number
  force?: boolean
  phase?: 'start' | 'run'
}
export type InstallResult =
  | { ok: true }
  | { ok: false; reason: 'exit'; code: number | null; lines: string[] }
  | { ok: false; reason: 'limit' | 'signal'; lines: string[] }
  | { ok: false; reason: 'spawn'; message: string; lines: string[] }
export const installMessage: (result: Extract<InstallResult, { ok: false }>, limitMs?: number) => string
// ProjectWorkbenchOptions (launcher) and WorkbenchOptions (workbench-app) get:
export interface ProjectPackages {
  root: string
  first: PnpmRun
  install: (options: { force: boolean; signal: AbortSignal }) => Promise<PnpmRun>
}
// workbench-app: Workbench gets `fatal: Promise<string>`.

// workbench-app: src/components/
export interface PackageRow {
  name: string
  range: string
  version?: string
  dev: boolean
}
export interface PackageListProps {
  side: PackageSide
  rows: readonly PackageRow[] | 'not-valid'
  disabled?: boolean
  onRemove(name: string): void
  check?: ReactNode
  checkFor?: string
}
export interface AddPackageFormProps {
  values: { name: string; range: string; side: PackageSide }
  problems?: { name?: string; range?: string }
  sending?: boolean
  disabled?: boolean
  notice?: string
  onChange(values): void
  onSubmit(): void
}
export interface RemovePackageCheckProps {
  name: string
  side: PackageSide
  scripts: readonly string[]
  removing?: boolean
  onCancel(): void
  onRemove(): void
}
export interface InstallStatusProps {
  install: InstallState
  disabled?: boolean
  onInstall(): void
}
export interface PackagesPanelProps {
  part: PackagesPart
  scripts: Record<PackageSide, Record<string, string>>
  disabled?: boolean /* the page state of D9 */
}
```

## Data Model

New: `PackagesPart`, `InstallState`, `PackageRef`. Neighbours: the code parts (read by the panel).

```mermaid
classDiagram
  class PackagesPart { files: PackageFiles; install: InstallState; installed: InstalledVersions }
  class InstallState { status; force?; restart?; message?; lines? }
  class PackageRef { side; name }
  class CodePart { path -> text }
  PackagesPart *-- InstallState
  InstallState o-- "0..*" PackageRef : restart
  PackagesPart ..> CodePart : panel finds importing scripts
```

```mermaid
stateDiagram-v2
  [*] --> installed: start install ok
  [*] --> failed: start install failed
  installed --> pending: add, remove, install
  failed --> pending: add, remove, install
  needed --> pending: add, remove, install
  installed --> needed: set-files
  failed --> needed: set-files
  pending --> running: report (storage)
  running --> installed: report ok
  running --> failed: report failed or bad range
  running --> running: change during the install
  note right of installed: a rewind restores any state, and the storage reports again
```

## Sequence

```mermaid
sequenceDiagram
  participant P as Page (panel)
  participant H as Hub (part packages)
  participant S as Package storage
  participant N as pnpm process
  P->>H: packages/add {noise, ^1.0.0, product}
  H-->>S: applied (files differ from synced)
  S->>S: write product/package.json; manifestProblems
  S->>H: packages/report running
  S->>N: node pnpm.mjs install INSTALL_ARGS
  P->>H: packages/add {png, latest, product} (during the install)
  N-->>S: exit 0
  S->>S: part differs from basis: no lock
  S->>S: write; install again
  N-->>S: exit 0
  S->>H: packages/lock {lockfile, basis}; packages/report installed
  Note over S,N: exit 1 or 300 s: report failed with lines
  P->>H: hub/rewind (undo)
  H-->>S: applied (files differ)
  S->>S: copy hand edits to .wishem/replaced/, write, install
```

## Container diagram

The whole level, abridged as in #968: only the changed relationships are written out; each other container and relationship stays.

```mermaid
flowchart LR
  designer([Designer]); registry[(npm registry - external)]
  subgraph wishem [Wishem]
    page[Page]; wp[Workbench process]; pnpm[pnpm process]; pkgs[(Project packages)]
    wsp[Workbench script process]; pcp[Product construct process]; check[Check process]; ccp[Code check process]
  end
  designer -->|Edits package.json| pkgs
  page -->|link WebSocket: packages/add, remove, install| wp
  wp -->|Starts at the start and after a change of the packages - child process - changed| pnpm
  wp -->|Reads, watches, and writes the package files - file system - new| pkgs
  pnpm -->|Installs - file system| pkgs
  pnpm -->|Gets the packages - HTTPS| registry
  wsp & pcp & check -->|Imports the packages of its side| pkgs
  ccp -->|Reads the types| pkgs
```

## Failure Modes

| Failure                                 | Result                                                                          | Recovery                     |
| --------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------- |
| Registry has no such package or version | `failed`, exit code message, pnpm lines; files keep the change                  | Remove, or a new range       |
| A version younger than 24 hours         | pnpm 11 refuses it (`minimumReleaseAge`); `failed` with its lines               | An older range               |
| No network                              | `--prefer-offline` uses the store; else `failed` in about 2 s                   | Install again                |
| Registry hangs                          | 300 s limit, `SIGTERM`, `SIGKILL` after 5 s; `failed`                           | Install again                |
| Change during an install                | Part changes at once; the lockfile of the install is not sent; one more install | Automatic                    |
| Rewind during an install                | Waits; then writes and installs                                                 | Automatic                    |
| Hand edit during an install             | `set-files` after the report; `needed`                                          | Install                      |
| Bad range by hand                       | `failed` with the message; no pnpm                                              | Correct the file, or restart |
| Stop during an install                  | pnpm gets `SIGTERM`; no report                                                  | Next start installs          |
| Crash between the write and the install | Files are written, `node_modules` is old                                        | The start install            |
| A link out of the project after install | Link warning, stop line, exit 1                                                 | Remove the package, start    |
| A write fails (disk full)               | Log line, `failed` with the message; `synced` unchanged                         | Next change retries          |

An install is idempotent: it makes `node_modules` agree with the files. A write is a rename of a whole file, so a crash leaves the earlier or the later text. Inputs are not idempotent, but each one is checked against the part (the same add is refused; a stale lockfile is refused).

## Examples

```console
$ wishem workbench
wishem: install the packages with pnpm 11.25.0
wishem: the packages are installed
...
wishem: workbench at http://localhost:5173/
  (the designer adds simplex-noise ^4.0.0 to the product in the panel)
wishem: install the packages with pnpm 11.25.0
wishem: the packages are installed
  (the designer adds missing ^1.0.0)
wishem: install the packages with pnpm 11.25.0
wishem: pnpm: [ERR_PNPM_FETCH_404] GET https://registry.npmjs.org/missing: Not Found - 404
wishem: warning: the install of the packages failed (exit code 1). The workbench keeps the packages that node_modules holds.
```

An input and its outcomes through the link:

```json
{ "type": "packages/add", "payload": { "name": "simplex-noise", "range": "^4.0.0", "side": "product" } }
```

The outcome is `{ ok: true, seq: 42 }`. With the name `--registry=http://evil` the outcome is `{ ok: false, reason: 'invalid', problems: [{ message: 'The name "--registry=http://evil" is not the name of an npm package.', path: ['payload', 'name'] }] }`. A client that sends `packages/report` gets `{ ok: false, reason: 'not-permitted' }`.

## UI

Option chosen: **a panel in the main area, after the product panel.** Reasons in `design-record.md`. It is in the scrolling column, so it does not meet the wish dock of #877, which is after `<main>`.

```text
┌ main: panel column ───────────────────────────────┬ Run ─────────┐
│ Product panel …                                   │ …            │
│ ┌ Packages ─────────────── [INSTALLED] [Reinstall all] ┐          │
│ │ WORKBENCH                                          │          │
│ │ png        latest   1.0.0                 [Remove] │          │
│ │ PRODUCT                                            │          │
│ │ noise      ^2.0.0   2.0.0                 [Remove] │          │
│ │ ┌ Remove noise from the product? ──────────────┐   │          │
│ │ │ These scripts import noise. They fail to load │   │          │
│ │ │ after the remove.   scripts/Count.ts          │   │          │
│ │ │                          [Cancel] [Remove]    │   │          │
│ │ └───────────────────────────────────────────────┘   │          │
│ │ Name [          ] Range [latest  ] Side [Product▾]  │          │
│ │                                     [Add package]  │          │
│ │ Not added. <problem>                               │          │
│ └────────────────────────────────────────────────────┘          │
└───────────────────────────────────────────────────────────────────┘
```

Components (new, each in the style guide in each state of the spec of the catalog; no new token):

- `PackageList`: an `h3` with the side (`font-mono text-label uppercase text-fg-muted`, `tabIndex={-1}` for the focus after a remove), a `<ul>`; a row is name (`font-mono text-ui text-fg`), range (`font-mono text-small text-fg-muted`), `Badge neutral` with the version or `Badge warning` `Not installed`, `Badge neutral` `dev`, and `Button quiet` `Remove` (`accessibleName` `Remove <name>`). Empty: `No packages.` (`text-small text-fg-muted`). Not valid: `Callout danger` with the text of the spec. The check of the row renders below it.
- `AddPackageForm`: a `<form>` with `Field` + `TextInput` (`Name`, `Range`), `Field` + `Select` (`Side`), `Button maker` `Add package` (`loading` while `sending`); the notice in `text-small text-danger-text`.
- `RemovePackageCheck`: `Callout warning` titled `Remove <name> from the <side>?`, the text and a `<ul>` of paths in mono (or `No script imports <name>.`), `Button neutral` `Cancel`, `Button danger` `Remove` (`loading` while `removing`).
- `InstallStatus`: the badge (`success` `Installed`, `info` `Installing` with `Spinner`, `warning` `Needs install`, `danger` `Install failed`) for the header; the body part: the `needed` line with `Button neutral` `Install`, the `failed` `Callout danger` with a `<pre>` (`font-mono text-small`, `max-h-48 overflow-auto`, `tabIndex={0}`), and the `restart` `Callout info` titled `New versions`: `<name> (<side>), … changed. Press Stop and Run to load it in the product. Restart the workbench to load it in the workbench scripts.`
- `PackagesPanel`: `Panel` titled `Packages`, `headerEnd` the badge and `Button neutral` `Reinstall all` (disabled for `pending` and `running`); body: `InstallStatus`, the two lists, the form.

States: each specimen of the catalog spec, light and dark. Loading: `Add package`, `Remove` of the check, `Installing`. Empty: `Package list, empty`. Error: `not valid`, `Add package, problems`, `not added`, `Install status, failed`. Disabled (no link): each button and field disabled with `Not connected` as the reason of the form.

Narrow viewport (below 1200 px): the panel is after the product panel; a row wraps: the name on the first line, then range, badges, and `Remove`; the form fields stack. The specimen "Packages panel, narrow" is 320 px wide.

Keyboard and focus: the order of the spec. The form submits on Enter. The focus moves only on the open and the close of a check (D9 state change), as `WishDock` does: to `Cancel` at the open; at the close to `Remove` of the row, or to the `h3` of the list when the row is gone. The `<pre>` of the lines has `tabIndex={0}`, so a keyboard can scroll it.

## Package Impact

| Package                                    | Published | Bump  | Why                                                                                                       |
| ------------------------------------------ | --------- | ----- | --------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`                  | private   | minor | the part `packages`, its inputs and rules                                                                 |
| `@thrashplay/wishem-scripts`               | private   | minor | `packageImports`, `packageNameOf` in the root entry, `installedVersions`                                  |
| `@thrashplay/wishem-host-nodejs`           | private   | minor | the package storage, `startConstruct` option `packages`                                                   |
| `@thrashplay/wishem-agent`                 | private   | minor | later changes and notes of the package inputs                                                             |
| `@thrashplay/wishem-workbench-app`         | private   | minor | the panel, the wiring of `start.ts`, `fatal`                                                              |
| `@thrashplay/wishem` (`workbench-archive`) | private   | minor | `force`, `phase`, `lines`, `installMessage`, the option `packages`, the local registry and the guide test |

No package and no dependency between packages is added: host-nodejs gets the install function from its caller. `render.mjs --check` needs the relationship labels (Task 3).

## Tests and fixtures

- Real-process tests run with `/usr/local/share/nvm/versions/node/v24.16.0/bin/node` and `/home/sean/.nvm/versions/node/v26.13.1/bin/node`. The launcher guide test runs with Node.js 26 only: the launcher refuses an earlier Node.js (`nodeVersionProblem`).
- No test calls the npm registry. `workbench-archive/tests/local-registry.ts` (Task 7) serves packed fixtures on `127.0.0.1`: it writes each tarball with `node:zlib` and a small ustar writer (no process, no lifecycle script), answers `GET /<name>` (also `@scope%2fname`) with the full document (`versions`, `dist-tags.latest`, `dist.tarball`, `dist.integrity` sha512, `dist.shasum`, and `time` of each version `2020-01-01T00:00:00.000Z`, because pnpm 11 refuses a version younger than 24 hours), answers 404 for each other name, and keeps the list of request paths. It also runs as a command for a person (`node tests/local-registry.ts <folder>...` prints `registry at <url>`). Fixtures: `noise` (1.0.0), a new `noise-2` (name `noise`, 2.0.0, `step` gives 3), `png`, `with-script`. The fixtures of #968 and #970 do not change.
- `tests/fixtures/record-pnpm.mjs` (new): appends its arguments as one JSON line to `WISHEM_TEST_PNPM_ARGS`, then imports the real `bin/pnpm.mjs` with the same `process.argv`.
- The tests of the storage and of `start.ts` use a fake `install` that makes a hand-made layout (`@thrashplay/wishem-construct-manager/script-packages-support`) and a lockfile text, and an event hold point (`holdInstall`). The e2e mode `--packages` (port 4198) of `scripts/e2e-server.ts` uses the same fake, holds an install while `/__packages-hold` is set, and releases it at `/__packages-release`.
- Margins: each limit is at least 3 times the expected time; each wait has its own limit, less than the test timeout; hold points are events (a promise, a line, an HTTP call), not delays; each test kills each process group that it starts, on a pass and on a failure. A test of a restore uses a history in which each restored value differs from the current one.
- Known flaky (not changed by this change): #1201, #1205, `cli.build.test.ts`.

## The test guide

All results are the results after the change. `<work>` is a temporary folder. The automated test is `workbench-archive/tests/package-inputs.guide.test.ts` (one `t.test` for each step, Node.js 26, `bin/wishem.js` of the checkout after a build, `launcherEnv()` with `pnpm_config_registry` of the local registry, a link client as in `packages.guide.test.ts`). Steps 1, 2, 6, 7, and the badges are also in the Playwright spec `workbench-app/tests/packages.guide.spec.ts` with the fake install. Limits (expected time in brackets): `new` 15 s (2 s); start 30 s (5 s); an install 30 s (2 s); a tick 10 s (1 s); a check 30 s (5 s); a stop 15 s (3 s). The `timeout` of each `t.test` is the sum of its waits plus 20 %.

1. Start the local registry with `noise`, `png`, and `with-script`. `wishem new my-game`; copy the model, `Count.ts`, and its views of the sample product into `my-game/product/`. Start `wishem workbench --port 0 --hub-port 0` with the registry. Open the page. Result: the panel `Packages` after the product panel, `Installed`, and `No packages.` for each side.
2. Add `noise` `^1.0.0` to `Product`. Result: `Installing`, then `Installed`; the row `noise ^1.0.0 1.0.0`; `product/package.json` and `pnpm-lock.yaml` name `noise`; the two install lines in the terminal.
3. Press Run. Change `Count.ts` to `count + step()` with `import { step } from 'noise'`. Result: the count goes up by 2 at each tick, and `play` did not restart.
4. Add `png` `latest` to `Workbench`. Change `AppBar.ts` to add `bonus()` of `png` to `renames`, and rename the title. Result: `renames` goes up by 5.
5. Check a product script with `import { bonus } from 'png'` (`checkScript`). Result: the problem that `png` belongs to the workbench.
6. Restart the registry with `noise-2` also. Change `^1.0.0` of `noise` to `^2.0.0` in `product/package.json` with a text editor. Result: `Needs install`, `A package file changed on the disk.`, and no install line. Press `Install`. Result: `Installed`, version `2.0.0`, and the info callout that names `noise`. Press Stop and Run. Result: the count goes up by 3 at each tick.
7. Press `Remove` on `noise`. Result: the check names `scripts/Count.ts`, the focus is on `Cancel`. Press `Cancel`. Result: no input is sent; the focus is on `Remove` of `noise`.
8. Stop the registry. A client of the link rewinds to the position before the add of step 2. Result: `product/package.json` and `pnpm-lock.yaml` have their texts of step 1; an install runs; `product/node_modules/noise` does not exist; `Installed`; `.wishem/replaced/<time>/packages/product/package.json` holds the edit of step 6, and the terminal line names it. A rewind to the position after step 6. Result: `noise` `^2.0.0` again, installed `2.0.0` with no registry.
9. Start the registry. Add `missing` `^1.0.0` to `Product`. Result: `Install failed`, the message `pnpm ended with the exit code 1.`, and a line that names `missing`; the page still answers. Remove `missing`. Result: `Installed`.
10. Add `"x": "link:../outside"` to `product/package.json` by hand, and press `Install`. Result: `Install failed` with the message that names `x` and `link:../outside`; no install line. Remove the line by hand and press `Install`. Result: `Installed`.
11. Add `with-script` `^1.0.0` to `Product`. Result: `Installed`; no `ran.txt`; `pnpm-workspace.yaml` did not change.
12. Add `png` and then `noise` to `Product` before the first install ends (the test holds the first install at `holdInstall` of the fake in the Playwright spec, and the record of `onJob` in the storage test). Result: one more install; both names in the lockfile; one `Installed` at the end.
13. Press `Reinstall all` (with `WISHEM_TEST_PNPM` set to `record-pnpm.mjs`). Result: `Installed`; the recorded arguments are `install`, the options of an install, and `--force`.
14. Press Ctrl+C during an install (`WISHEM_TEST_PNPM` set to `test-pnpm.mjs`, at the line `test pnpm holds`). Result: exit code 0; no process of the group stays.
15. Start the workbench again. Result: the panel lists `png` (workbench), `noise` and `with-script` (product), `Installed`.

## Open work in the same files

#877 (`877-wish-box`, apply running) touches these files of this change: `workbench-app/src/Page.tsx` (#877 adds `<WishTool>` after `Content` in `Page`; this change adds `<PackagesTool>` inside `Content`), `src/style-guide/sections/Components.tsx` (one import and one line each), the screenshots `tests/__screenshots__/components-{light,dark}.png` (the second change to merge updates the baselines again), `scripts/e2e-server.ts` (a mode each), `workbench-app/README.md`, `agent/src/runner/undo.ts` (#877 moves the notes to `agent/src/wishes/undo-notes.ts`; D7 says where the package notes go), `nodejs/wishem/CLAUDE.md` (the lines of `agent`, `workbench-app`, `core`, `host-nodejs`), `docs/designer-guide.md`, and `docs/glossary.md`. #877 also changes `styles/tokens.css`, `tokens.ts`, and `sections/Tokens.tsx`; this change does not. The second change to merge rebases and runs the style guide tests and `render.mjs --check`.

## Open work and issues

- #971: the tools send `packages/add` and `packages/remove` with the wish as source; they use the rules of D2 and the state of D1.
- #1199: the read paths of each side; the link stop of D6 stays until it lands.
- #1202, #1203: not touched.
- Bugs that touch the same files or behavior: #1201 and #1205 (flaky tests; not changed). #1196 (a rewind keeps a code file that was not state): the three package files are always state (a text or `null`), so a rewind to `null` removes the file, with a copy of a hand edit. #1065 (the model storage writes over a hand edit): the package storage compares and copies (D3). #1063 and #1039 (a cut browser run leaves the e2e server): the mode `--packages` uses the same server code and does not fix them. #1188, #1137, #943: not touched; the new labels keep inside their groups.
