# Design

## Context

See `proposal.md` for the reason. #968 installs once, at the start (`workbench-archive/src/launcher/pnpm.ts`, `installPackages`, `INSTALL_ARGS`; `prepareProject` in `workbench.ts`). The code of a target is state: the part `code` (`core/src/code.ts`) and the code storage (`host-nodejs/src/code-storage.ts`), which sends a hand edit as `<id>/set-files`, writes each change of the part, and keeps a replaced hand edit in `.wishem/replaced/`. One undo of a wish is a `hub/rewind` (`agent/src/runner/undo.ts`). The link refuses the inputs of a storage (`refusedInputs` in `startConstruct`). The shell of the page is `workbench-app/src/Page.tsx`.

`design-record.md` holds the alternatives, the reconciliation, the probe facts, the whole container diagram, the sequence, and the UI sketch.

## Goals / Non-Goals

**Goals:** each item of the scope of #969 and the items of #967 that it names.

**Non-Goals:** the agent tools and their approval, and the size and script checks before an install (#971); read paths for each side only (#1199); a restart of a running script process (D6); Godot.

## Decisions

### D1: The part packages

`core/src/packages.ts` (no Node.js API) makes the model subsystem `packages`. The part has `files` (the three texts, `null` for no file), `install` (`pending`, `running`, `installed`, `needed`, or `failed` with at most 20 `lines`), and `installed` (the version of each package in `<side>/node_modules`); see Interfaces. The inputs (source `any`, or only `packages-files`):

- `packages/add { name, range, side }` (any): D2 checks; sets `dependencies[name]`, removes it from `devDependencies`; `pending`.
- `packages/remove { name, side }` (any): D2 checks; removes it from both fields; `pending`.
- `packages/install { force? }` (any): `pending` (with `force`); no file changes.
- `packages/set-files { files }`: sets each file; `needed` when a file changes.
- `packages/lock { lockfile, basis }`: sets the lockfile when `basis` holds the two `package.json` texts of the part.
- `packages/report { install, installed }`: replaces `install` and `installed`.

The edit parses the text with `JSON.parse`. A text that is not an object, or whose `dependencies` or `devDependencies` is not an object of texts, refuses the input with `<side>/package.json is not a JSON object. Correct the file.` The new text is `JSON.stringify(object, null, 2) + '\n'`, with the keys of `dependencies` sorted and the order of the other keys kept. An input that changes nothing keeps the same part, except the refusals of the spec. The limits are 262144 bytes for a `package.json` and 4194304 bytes for the lockfile (UTF-8 length, as in `code.ts`).

`packages/install` is a control input, as pause is (R20). The install itself is not an input (D4). `packages/lock` and `packages/report` hold the results, so a replay gives the same part (R3) and installs nothing.

### D2: The rules of a name, a range, and a side

`core` exports the rules (`packageNameProblem`, `rangeProblem`, `sideProblem`, `manifestProblems`); the page, the storage, and #971 use them.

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

The character set has no `:`, `/`, `\`, `@`, `#`, quote, or control character, so no range is a URL, a git source, a path, an alias, or a protocol. The grammar refuses a tag other than `latest`, a leading `.` or `-`, and an option. `manifestProblems(text, side)` applies the name and the range rules to each entry of `dependencies`, `devDependencies`, `optionalDependencies`, and `peerDependencies`.

### D3: The package storage

`attachPackageStorage` (`host-nodejs/src/package-storage.ts`) attaches the input port `packages-files` and the output port `packages-files-writer`. `startConstruct` with the option `packages` reads the three files (`readPackageFiles`), makes `createPackages`, attaches the storage before the hub starts, and adds `packages/set-files`, `packages/lock`, and `packages/report` to `refusedInputs`.

- **Watch:** `fs.watch` (not persistent, no recursion) of the root (`pnpm-lock.yaml`) and of `workbench/` and `product/` (`package.json`), with a quiet time of 50 ms. After the quiet time, the storage reads the three files. A text that differs from the last text on which the disk and the part agreed (`synced`) is a hand edit: it sends `packages/set-files` and keeps the hash of the text in `handTexts`. After an install, `synced` takes the lockfile text that pnpm wrote and the `basis` texts, so the lockfile of pnpm is never a hand edit. A read over the limit sends nothing and prints `wishem: <file> has <n> bytes, and the limit is <limit>. The workbench does not keep it.` once. During an install the storage reads nothing; it reads the three files after the install (D4). The storage gives each sync an event (`onSync`), so a test waits for the event and not for the quiet time.
- **Write:** when the part differs from `synced` and no install runs. For each changed file: when the disk text is in `handTexts`, copy it to `makeReplacedFolder(modelFolder)/packages/<file>` first; write a temporary file in the same folder and rename it over the file (`null`: remove the file). After a rewind, one line names the replaced files, the folder, and the `seq` before the rewind (the text of the code storage). The write touches only the three files and the replaced folder.

### D4: The install queue

The storage runs one job at a time. A job starts after an applied input when (a) the part files differ from `synced`, or (b) `install.status` is `pending`. A request (`packages/install` with its `force`, or a change) during a job goes into `queued`; one more job follows the job, with `force` when any request of `queued` had it. A job:

1. Writes the part files (D3). Sets `basis` to the two `package.json` texts.
2. Checks, in this order: (a) both texts with `manifestProblems`; (b) `<root>/package.json`, `<root>/package.json5`, and `<root>/package.yaml`; (c) `pnpm-workspace.yaml`. A problem reports `failed` (the part goes from `pending` to `failed`, with no `running`) and ends the job. No pnpm runs. The messages:
   - (a) `<side>/package.json has "<name>": "<range>". While the workbench runs, it installs only packages of the registry. Correct the file, or restart the workbench to install it.` (the first problem; a text that is not a JSON object gives the text of D1).
   - (b) `<name> at the root of the project is not part of a workbench project. Remove the file, or restart the workbench to install it.` where `<name>` is `package.json`, `package.json5`, or `package.yaml`. The first existing file fails the check.
   - (c) `pnpm-workspace.yaml has the line "<line>", which the workbench did not write. Restore the file, or restart the workbench to install it.` The first non-empty line that is no comment and no line of `ConstructPackages.workspaceText` fails the check.
3. Reports `running` (`force` when any request of the job had it), and calls `install({ force, signal })` (D6).
4. Reads the three files. When the two `package.json` texts of the part still equal `basis`: sends `packages/lock` when the lockfile differs from the part, sets `synced` (D3), and reports `installed` (with `restart`) or `failed`, and `installed` versions. Otherwise it sends nothing of this install, sets `synced.lockfile` to the text that pnpm wrote, and goes back to step 1. A `package.json` text on the disk that differs from `basis` is a hand edit during the install: it goes as `packages/set-files` after the report.

After the report, the job starts again when `queued` holds a request. After a rewind that changes no package file and starts no job, the storage reports its last state again when the part holds a different `install` or `installed`. A close aborts the signal; the job ends with no report.

### D5: The checks before pnpm, and the pnpm runner

`installPackages` (`workbench-archive/src/launcher/pnpm.ts`) gets `force?: boolean` (adds `--force` after `install`) and `phase?: 'start' | 'run'`. For `run`, the last sentence of the warning lines is `The workbench keeps the packages that node_modules holds.` Each result that is not ok gets `lines` (the kept tail, at most 20) and `installMessage(result)` gives the message of the spec. `INSTALL_ARGS` gets `--config.minimum-release-age-strict=true` (each install). Without it, pnpm 11.25.0 installs a version that is younger than 24 hours and writes `minimumReleaseAgeExclude` into `pnpm-workspace.yaml`. With it, the install fails with `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, and the file does not change. The arguments stay `install`, `INSTALL_ARGS`, and `--force`; no name or range is an argument, `--ignore-scripts`, `--ignore-pnpmfile`, `--config.hoist=false`, and the layout options stay. `WISHEM_TEST_PNPM` still names a file that runs in place of `bin/pnpm.mjs`.

### D6: The wiring

- `prepareProject` also gives the result of the start install. `runWorkbenchCommand` passes `packages: { root, workspaceText, first, install }` in `ProjectWorkbenchOptions`, where `install` calls `installPackages({ root, log, signal, force, phase: 'run' })`.
- `startWorkbench` with `packages` gives `startConstruct` the option `packages`. Its `install` wrapper: `installedVersions(root)`, the run, `ensurePackageFolders(root)`, `outsideLinks(root)`, `installedVersions(root)`. `restart` lists each side and name whose version is in both maps and differs. A link that the start walk did not find prints `linkWarning` and the stop line, and resolves `Workbench.fatal`; `runWorkbench` then closes the workbench and ends with the exit code 1.
- The first `install` state: `installed` after a start install that succeeded, else `failed` with `installMessage` and `lines`.
- No running process restarts after an install. A new package is readable at once: the read paths `<side>/node_modules` and `node_modules/.pnpm` exist from the start (#968 D6). A changed version stays loaded in a running process; the info callout of the panel tells the person to press Stop and Run (product names), or to restart the workbench (workbench names). It shows until the next install report.

### D7: Undo

`runner/undo.ts`: `isLaterType` adds `packages/add`, `packages/remove`, and `packages/set-files`. `itemsOf` gives `the packages of the <side>` for add and remove, and the file of each key of `files` for set-files. A package file item is a path item (it shows each time). The note ` A copy of each package file stays in .wishem/replaced/.` follows the note of the code files when an item is a package file. The two `the packages of …` items give no note. When #877 merged first, the notes are in `copyNotes` of `agent/src/wishes/undo-notes.ts`: the package items are not model items there.

### D8: The scripts that import a package

`packageImports(code)` in `scripts/src/imports.ts` (root entry, no Node.js API) gives the sorted package names of the static imports, the re-exports, `import '<x>'`, and `import('<literal>')`. It skips comments, strings that are not a specifier, relative specifiers, `node:` and other specifiers with `:`, and `#` imports. `packageNameOf` moves to `src/package-name.ts` of the root entry; `node.ts` exports it again.

### D9: The panel tool

`tools/PackagesTool.tsx` reads `usePart(port, 'packages')`, `'code'`, and `'product-code'`, and gives props to the pure `PackagesPanel`. Page state only: the form values, `sending`, the line `Not added.`/`Not removed.`/`Not sent.` with `outcomeText`, the open check `{ side, name }`, and `removing`. `Content` of `Page.tsx` renders `<PackagesTool>` after `<Below>` in the panel column (and in the main area with no run area), only when the part exists. It sends with `sendInput(input, …)`.

## Security

- **Before any command:** the hub refuses a name, range, or side that D2 refuses, so the text never reaches the files or pnpm. The storage checks each entry of both files again before each install (D4 step 2), so a hand edit with a `link:`, `file:`, git, URL, or path range starts no pnpm while the workbench runs. The same check refuses a root `package.json`, `package.json5`, or `package.yaml`, and a line of `pnpm-workspace.yaml` that the workbench did not write (`overrides`, `packageExtensions`, `patchedDependencies`).
- **No option injection:** the arguments are a fixed list (D5).
- **The rules of #968:** the pinned pnpm, `--ignore-scripts`, `--ignore-pnpmfile`, the layout options, `hoist=false`, no change of `pnpm-workspace.yaml` (the strict option, D5), the side rule, and `ensurePackageFolders` after each install.
- **A link out of the project** after an install stops the workbench (D6). **The link** refuses the three inputs of the storage from a client, and the model refuses them from any other source.

Tests of these rules:

- Hostile names, ranges, sides: Task 1 `packages.test.ts` (each value of the spec).
- Hand edit with a bad range: no pnpm: Task 2 storage test (the fake install is not called); Task 7 guide step 10.
- Root `package.json`, line of the workspace file: Task 2 storage test for each case; Task 7 guide step 11.
- Fixed arguments, `--force`: Task 3 `pnpm.test.ts`; Task 7 step 15 (recorded arguments of the real pnpm).
- No install script, workspace file unchanged: Task 7 step 13 (`with-script`).
- A version younger than 24 hours: Task 3 `pnpm.test.ts` (the option is in the arguments); Task 7.1 and step 12 (the behavior).
- Side rule after an add: Task 7 step 5.
- Link out of the project stops the workbench: Task 3 start test (a fake install makes the link).
- Link refuses the storage inputs: Task 2.4 test through a real link client.
- No file outside the project is written: Task 2 storage test (the storage writes only the three files and `<model>/.wishem/replaced/`).
- The error text cannot carry HTML: Task 5 `InstallStatus.test.tsx` (message and lines with `<img onerror>` and `<script>`).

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
// Lists the entries of <side>/node_modules and its @scope folders, skips each name that packageNameProblem refuses,
// and reads <side>/node_modules/<name>/package.json. No name comes from a package.json.
export const installedVersions: (root: string) => InstalledVersions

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
  /** The text of `pnpm-workspace.yaml` that the workbench writes (D4 step 2). */
  workspaceText: string
  first: { install: InstallState; installed: InstalledVersions }
  install: PackageInstall
  /** Tests: the job waits for it after `running` and before `install`. */
  holdInstall?: () => Promise<void>
  onJob?: (job: { force: boolean; installed: boolean; lockSent: boolean }) => void
  /** Tests: called after each read of the three files. */
  onSync?: () => void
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
  workspaceText: string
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
  disabled?: boolean
  form: { name: string; range: string; side: PackageSide }
  onFormChange(form: { name: string; range: string; side: PackageSide }): void
  sending?: boolean
  notice?: string // `Not added. <problem>`, `Not removed. <problem>`, or `Not sent.`
  check?: { side: PackageSide; name: string; scripts: readonly string[] }
  removing?: boolean
  onAdd(): void
  onOpenCheck(ref: PackageRef): void
  onCancelCheck(): void
  onRemove(): void
  onInstall(): void
  onReinstall(): void
}
```

## Data Model

The types are in Interfaces; the class diagram is in `design-record.md`.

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
  pending --> failed: bad range, root manifest, or workspace line (no pnpm)
  running --> installed: report ok
  running --> failed: report failed
  running --> pending: add, remove, install during the install
  note right of installed: a rewind restores any state, and the storage reports again
```

## Failure Modes

- Registry has no such package or version, no network, or a hang (300 s limit): `failed` with the message and the pnpm lines; the files keep the change. Recovery: change the range, remove the package, or install again.
- A version younger than 24 hours: `--config.minimum-release-age-strict=true`: `ERR_PNPM_NO_MATURE_MATCHING_VERSION`; `failed` with its lines; no change of `pnpm-workspace.yaml`. Recovery: an older range.
- Change, rewind, or hand edit during an install: see D4 and the spec; the result is automatic.
- Bad range by hand: `failed` with the message; no pnpm. Recovery: Correct the file, or restart.
- Root `package.json`, workspace line: `failed` with the message that names the file; no pnpm. Recovery: Remove it, or restart.
- A link out of the project after install: Link warning, stop line, exit 1. Recovery: Remove the package, start.
- A write fails (disk full): Log line, `failed` with the message; `synced` unchanged. Recovery: Next change retries.

An install is idempotent. A write is a rename of a whole file, so a crash leaves the earlier or the later text.

## Examples

An input and its outcomes through the link:

```json
{ "type": "packages/add", "payload": { "name": "simplex-noise", "range": "^4.0.0", "side": "product" } }
```

The outcome is `{ ok: true, seq: 42 }`. With the name `--registry=http://evil` it is `{ ok: false, reason: 'invalid', problems: [{ message: 'The name "--registry=http://evil" is not the name of an npm package.', path: ['payload', 'name'] }] }`. `packages/report` from a client gives `{ ok: false, reason: 'not-permitted' }`.

## UI

Option chosen: **a panel in the main area, after the product panel** (reasons and sketch: `design-record.md`). It is in the scrolling column, so it does not meet the wish dock of #877.

Components (new, each in the style guide in each state of the spec of the catalog; no new token):

- `PackageList`: an `h3` with the side (`font-mono text-label uppercase text-fg-muted`, `tabIndex={-1}` for the focus after a remove), a `<ul>`; a row is name (`font-mono text-ui text-fg`), range (`font-mono text-small text-fg-muted`), `Badge neutral` with the version or `Badge warning` `Not installed`, `Badge neutral` `dev`, and `Button quiet` `Remove` (`accessibleName` `Remove <name>`). Empty: `No packages.` (`text-small text-fg-muted`). Not valid: `Callout danger` with the text of the spec. The check of the row renders below it.
- `AddPackageForm`: a `<form>` with `Field` + `TextInput` (`Name`, `Range`), `Field` + `Select` (`Side`), `Button maker` `Add package` (`loading` while `sending`); the notice in `text-small text-danger-text`.
- `RemovePackageCheck`: `Callout warning` titled `Remove <name> from the <side>?`, the text `These scripts import <name>. They fail to load after Stop and Run, or after a restart of the workbench.` and a `<ul>` of paths in mono (or `No script imports <name>.`), `Button neutral` `Cancel`, `Button danger` `Remove` (`loading` while `removing`).
- `InstallStatus`: the badge (`success` `Installed`, `info` `Installing` with `Spinner`, `warning` `Needs install`, `danger` `Install failed`) for the header; the body part: the `needed` line with `Button neutral` `Install`, the `failed` `Callout danger` with a `<pre>` (`font-mono text-small`, `max-h-48 overflow-auto`, `tabIndex={0}`), and the `restart` `Callout info` titled `New versions`: `<name> (<side>), … changed.` followed by `Press Stop and Run to load them in the product.` only when a product name is in the list, and by `Restart the workbench to load them in the workbench scripts.` only when a workbench name is in the list (`it` for one name, `them` for more). It stays until the next install report.
- `PackagesPanel`: `Panel` titled `Packages`, `headerEnd` the badge and `Button neutral` `Reinstall all` (disabled for `pending` and `running`); body: `InstallStatus`, the two lists, the form.

States: each specimen of the catalog spec, light and dark. The panel while installing has `Reinstall all` disabled. With no link, each button and field is disabled, the form gives `Not connected` as the reason, and `Install status, needs install` has `Install` disabled.

Narrow viewport: a row wraps; the form fields stack. "Packages panel, narrow" is 320 px wide. Focus: the order of the spec; it moves only on the open and the close of a check (D9), as `WishDock` does.

## Tests and fixtures

- Real-process tests run with Node.js 24 (`/usr/local/share/nvm/versions/node/v24.16.0/bin/node`) and 26 (`/home/sean/.nvm/versions/node/v26.13.1/bin/node`). The launcher guide test runs with 26 only (`nodeVersionProblem`).
- No test calls the npm registry. `workbench-archive/tests/local-registry.ts` (Task 7) serves packed fixtures on `127.0.0.1`: it writes each tarball with `node:zlib` and a small ustar writer (no process, no lifecycle script), answers `GET /<name>` (also `@scope%2fname`) with the full document (`versions`, `dist-tags.latest`, `dist.tarball`, `dist.integrity` sha512, `dist.shasum`, and `time` of each version: `2020-01-01T00:00:00.000Z`, or the time of the call for a fixture with `fresh: true`), answers 404 for each other name, and keeps the list of request paths. It takes an optional fixed `port`, and `pause()` and `resume()` keep that port, so a workbench that got `pnpm_config_registry` once finds the registry again. It also runs as a command (`node tests/local-registry.ts <folder>...` prints `registry at <url>`). Fixtures: `noise` (1.0.0), a new `noise-2` (name `noise`, 2.0.0, `step` gives 3), `png` (`bonus = 1`, a number), `with-script`, and a new `fresh` (1.0.0, `fresh: true`). The fixtures of #968 and #970 do not change.
- `tests/fixtures/record-pnpm.mjs` (new): appends its arguments as one JSON line to `WISHEM_TEST_PNPM_ARGS`, then imports the real `bin/pnpm.mjs` with the same `process.argv`. `tests/fixtures/hold-force-pnpm.mjs` (new) holds like `test-pnpm.mjs` only when `--force` is in its arguments, so the start install ends at once and the hold belongs to the install of `Reinstall all`. `test-pnpm.mjs` does not change.
- The tests of the storage and of the start in `host-nodejs` use a fake `install` that gives `installed` and a lockfile text directly (no layout). The tests of `start.ts` in `workbench-app` use the fake with a hand-made layout (`@thrashplay/wishem-construct-manager/script-packages-support`; no dependency between packages is added). Both have an event hold point (`holdInstall`). The e2e mode `--packages` (port 4199) of `scripts/e2e-server.ts` uses the same fake, holds an install while `/__packages-hold` is set, and releases it at `/__packages-release`. Port 4199 is free on `main` and on `877-wish-box` (that change uses 4198); the second change to merge checks the port again.
- Margins: each limit is at least 3 times the expected time; each wait has its own limit; hold points are events (a promise, a line, an HTTP call, `onSync`); each test kills each process group that it starts. The watch tests (Task 2) wait for `onSync`, not for the 50 ms quiet time, and have an own limit of at least 3 times the expected time (the same `fs.watch` pattern is in the open bug #1183). A test of a restore uses a history in which each restored value differs from the current one.
- Known flaky (not changed by this change): #1183, #1201, #1205, `cli.build.test.ts`.

## The test guide

All results are the results after the change. The automated test is `workbench-archive/tests/package-inputs.guide.test.ts` (one `t.test` for each step, Node.js 26, `bin/wishem.js` of the checkout after a build, `launcherEnv()` with `pnpm_config_registry` of the local registry, a link client as in `packages.guide.test.ts`). Steps 1, 2, 6, 7, and the badges are also in `workbench-app/tests/packages.guide.spec.ts` with the fake install. Limits (expected time in brackets): `new` 15 s (2 s); start 30 s (5 s); an install 30 s (2 s); a tick 10 s (1 s); a check 30 s (5 s); a stop 15 s (3 s). The `timeout` of each `t.test` is the sum of its waits plus 20 %.

1. Start the local registry (a fixed port) with `noise`, `png`, `with-script`, and `fresh`. `wishem new my-game`; copy the model, `Count.ts`, and its views of the sample product into `product/`. Start `wishem workbench --port 0 --hub-port 0` with the registry. Open the page. Press Run, so `play` runs from now on (its pid is `P`). Result: the panel `Packages` after the product panel, `Installed`, and `No packages.` for each side.
2. Add `noise` `^1.0.0` to `Product`. Result: `Installing`, then `Installed`; the row `noise ^1.0.0 1.0.0`; `product/package.json` and `pnpm-lock.yaml` name `noise`; the two install lines in the terminal.
3. With `play` still running, change `Count.ts` to `count + step()` with `import { step } from 'noise'`. Result: the count goes up by 2 at each tick, and the pid of `play` is `P` (no Run and no restart after the add).
4. Add `png` `latest` to `Workbench`. Change `AppBar.ts` to add `bonus` of `png` (a number, 1) to `renames`, and rename the title. Result: `renames` goes up by 1.
5. Check a product script with `import { bonus } from 'png'` (`checkScript`). Result: the problem that `png` belongs to the workbench.
6. Pause the registry, resume it on the same port, and add `noise-2` to its folders. Change `^1.0.0` of `noise` to `^2.0.0` in `product/package.json` with a text editor. Result: `Needs install`, `A package file changed on the disk.`, and no install line. Press `Install`. Result: `Installed`, version `2.0.0`, and the info callout that names `noise`. Press Stop and Run. Result: the count goes up by 3 at each tick.
7. Press `Remove` on `noise`. Result: the check names `scripts/Count.ts`, the focus is on `Cancel`. Press `Cancel`. Result: no input is sent; the focus is on `Remove` of `noise`.
8. Pause the registry. A client of the link rewinds to the position before the add of step 2. Result: `product/package.json` and `pnpm-lock.yaml` have their texts of step 1; an install runs; `product/node_modules/noise` does not exist; `Installed`; `.wishem/replaced/<time>/packages/product/package.json` holds the edit of step 6, and the terminal line names it. A rewind to the position after step 6. Result: `noise` `^2.0.0` again, installed `2.0.0` with no registry.
9. Resume the registry. Add `missing` `^1.0.0` to `Product`. Result: `Install failed`, the message `pnpm ended with the exit code 1.`, and a line that names `missing`; the terminal shows the warning with `The workbench keeps the packages that node_modules holds.`; the page still answers. Remove `missing`. Result: `Installed`.
10. Add `"x": "link:../outside"` to `product/package.json` by hand, and press `Install`. Result: `Install failed` with the message that names `x` and `link:../outside`; no install line. Remove the line by hand and press `Install`. Result: `Installed`.
11. Add `overrides:` with `noise: file:../outside` to `pnpm-workspace.yaml` by hand, and press `Install`. Result: `Install failed` with the message that names `pnpm-workspace.yaml`; no install line. Restore the file and press `Install`. Result: `Installed`. Write `package.json` in the root, and press `Install`. Result: `Install failed` with the message that names `package.json` of the root. Remove it and press `Install`. Result: `Installed`.
12. Add `fresh` `^1.0.0` to `Product`. Result: `Install failed`, a line with `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, and `pnpm-workspace.yaml` did not change. Remove `fresh`. Result: `Installed`.
13. Add `with-script` `^1.0.0` to `Product`. Result: `Installed`; no `ran.txt`; `pnpm-workspace.yaml` did not change.
14. Add `png` and then `noise` to `Product` before the first install ends (held at `holdInstall` of the fake; the storage test records `onJob`). Result: one more install; both names in the lockfile; one `Installed` at the end; no `.wishem/replaced/` folder.
15. Start a new workbench with `WISHEM_TEST_PNPM` set to `record-pnpm.mjs`. Press `Reinstall all`. Result: `Installed`; the last recorded line (the start install is recorded too) has `install`, the options of an install, and `--force`.
16. Start a new workbench with `WISHEM_TEST_PNPM` set to `hold-force-pnpm.mjs` (the start install ends at once). Press `Reinstall all`, and press Ctrl+C at the line `test pnpm holds`. Result: exit code 0; no process of the group stays.
17. Start the workbench again. Result: the panel lists `png` (workbench), `noise` and `with-script` (product), `Installed`.

## Open work in the same files

#877 (`877-wish-box`, apply running) touches these files of this change: `workbench-app/src/Page.tsx` (#877 adds `<WishTool>` after `Content` in `Page`; this change adds `<PackagesTool>` inside `Content`), `src/style-guide/sections/Components.tsx` (one import and one line each), the screenshots `tests/__screenshots__/components-{light,dark}.png` (the second change to merge updates the baselines again), `scripts/e2e-server.ts` (a mode each), `playwright.config.ts` (a constant, a server, and a project each), `workbench-app/.gitignore` and `src/e2e-server.modes.test.ts` (the folders and the name of each mode), `workbench-app/README.md`, `agent/README.md`, `agent/src/runner/undo.ts` (#877 moves the notes to `agent/src/wishes/undo-notes.ts`; D7 says where the package notes go), `agent/src/runner/undo.test.ts`, the main spec `wishem/agent/agent-subsystem` (#877 changes it; this change MODIFIES two of its requirements, so the second change to merge reads it again), `nodejs/wishem/CLAUDE.md` (the lines of `agent`, `workbench-app`, `core`, `host-nodejs`), `docs/designer-guide.md`, and `docs/glossary.md`. The second change to merge rebases, checks the port of its e2e mode, and runs the style guide tests and `render.mjs --check`.

Open issues and bugs: `design-record.md`, "Open work and issues".
