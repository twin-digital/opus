# Design

## Context

Each process that loads the scripts of a project side runs with the Node.js permission model. Today `scriptProcessOptions` (`construct-manager/src/script-process.ts`) adds `packageReadPaths` (`scripts/src/packages.ts`): the real paths of `<side>/node_modules` and of the whole `node_modules/.pnpm`. So a script reads each package of both sides by its path (F-I3 of #968).

Node.js fixes the read paths at the start of a process. A slot folder that an install makes later is not in them. Probes on Node.js 26.13.1:

- A grant of each package folder is not sufficient: an import of a dependency reads `.pnpm/<slot>/node_modules/<dep>/package.json` through the link in the slot. A grant of each slot folder `.pnpm/<slot>/node_modules` works, and a package outside the closure stays `ERR_ACCESS_DENIED`.
- `<side>/node_modules` must stay granted: with no grant, the resolver gets `ERR_ACCESS_DENIED` on `<side>/node_modules/<name>/package.json`.
- An import of a package whose slot is not granted rejects with `code` `ERR_ACCESS_DENIED` and `resource` = the real path of the file in the slot, for example `.../node_modules/.pnpm/b@1.0.0/node_modules/b/i.js`.
- Under the slot grants, `realpathSync` of a link in `<side>/node_modules` works, but `realpathSync` and `lstatSync` of `node_modules/.pnpm` itself give `ERR_ACCESS_DENIED`.

The rulings on #1199 set the rule for each process. This change gives the slot read paths to the check, to the workbench script process, and to its task process. Issue #1616 gives them to `play`.

| Process                                              | Start           | Read paths and the rule after an install that adds a slot                                                        |
| ---------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Product construct process (`play`)                   | Run             | Read paths of today; no rule. The issue #1616 changes them.                                                      |
| Task process of `play`                               | first task      | Read paths of today; no rule. The issue #1616 changes them.                                                      |
| Check of the product scripts (`checkProductScripts`) | each check      | Slot read paths. New process each time. No rule.                                                                 |
| Workbench script process and its task process        | workbench start | Slot read paths. New processes at the first load of the scripts at which no task runs and no fault is held (D5). |

## Goals / Non-Goals

**Goals:** the slot read paths of the closure of the side for the check, the workbench script process, and its task process; a defined result for a long command line; the restart of the workbench script process with the same hub, record, and version of the scripts; the callout `New versions` after that restart.

**Non-Goals:** the slot read paths of `play` and of its task process, and a restart of `play` that keeps its state (issue #1616); a new UI component.

## Decisions

### D1. The read paths of a side are its slot folders

`packageReadPaths(packages, links?, options?)` gives a `SideReadPaths` (Interfaces). After the link check of today (`outsideLinks`, R2 of the first ruling), it takes `sidePackageFolders(root, side)` and maps each package folder to its slot folder: the parent of the package folder, or the parent of the `@scope` folder for a scoped package. The paths are the real path of `<side>/node_modules` and the sorted slot folders. With the option `all`, the paths are the real paths of `<side>/node_modules` and of `node_modules/.pnpm` (the read paths of today), `all` is `true`, and no warning is given. `leadsToModel` checks each path, as today.

`scriptProcessOptions` gets the context field `slots`. With `slots: true` it adds the slot paths, else the paths of the option `all`. It gives `readPaths` in its result, so that the script host knows its slots (D5). `checkProductScripts`, the script host (`host.ts`), and the task process of the script host set `slots: true` (`TaskProcessOptions.slots`). The launcher of `play`, the task process of `play`, and `product-build` set nothing. The walk of `sidePackageFolders` runs in the parent before the fork, and the start limits (`startMs` of the launchers, `startTimeoutMs` of the host) do not change.

Rejected: the closure from the lockfile (R2 of the first ruling: the links show what is installed). A grant of each package folder (probe: not sufficient).

### D2. The limit of the command line

When the flags `--allow-fs-read=<slot>` of a side are longer than `READ_PATHS_LIMIT` (24000 characters, with one space between flags), `packageReadPaths` gives the real path of `node_modules/.pnpm` in place of the slots, `all: true`, and `warning` (the text of the spec). Windows limits a command line to 32767 characters; the rest is for `node`, the entry file, and the other flags. The option `limit` of `packageReadPaths` is for tests. The script host gives the warning to its option `onWarning` at each start, not to `onLine`, which gets the output of the scripts. The workbench prints the line with no prefix. `checkProductScripts` does not print it. With `all: true`, a new package is readable, so no restart is necessary (D5 gives no missing package).

Rejected: a failure with a message (the designer cannot remove packages to start the scripts); a file of flags (Node.js has no such option for `--allow-fs-read`).

### D3. The message of a refused package

`readScriptSources` (`scripts/src/read-sources.ts`) already catches the error of the import of a code file. A new helper `deniedPackage(error)` gives the package name when the error (or its `cause`) has `code` `ERR_ACCESS_DENIED` and a `resource` below a `node_modules/.pnpm/<slot>/node_modules/` folder: the one or two segments after the last `node_modules`, as `packageFolderOf` finds them. The internal helper `deniedFolder(error)` (`denied-package.ts`, not exported from the package) gives `packageFolderOf(resource)` of the same error or `cause`.

The script process cannot use `sidePackageFolders` for this check: `isStorePackageFolder` reads the denied folder, and a process with the slot read paths gets `ERR_ACCESS_DENIED` there. So `readScriptSources` uses `linkedPackageFolders(root, side)` (`packages.ts`, not exported from the package). It walks as `sidePackageFolders` does: it reads the links of `<side>/node_modules` and of each slot folder that it reaches, and takes the real path of each link. It reads no target. A real path is a package folder when it is strictly below `readableStore(root)` and its second segment below the store is `node_modules`; there is no check of `package.json`. The walk goes on into the slot of each folder that it adds. When the process cannot read a slot folder, `readdirSync` fails and that slot gives no links. Under the slot grants, `realpathSync` of a link in a granted folder works also when its target is not granted (probe on Node.js 26.13.1). The walk adds no read path and reads no file of a denied folder.

When the scripts folder is `<root>/workbench/scripts` (the check of `failedPackage`), `deniedPackage(error)` gives a name, and `linkedPackageFolders(root, 'workbench')` holds `deniedFolder(error)`, the text of the `ScriptError` is `The package <name> was installed after the start of the workbench scripts. Restart the workbench to load <name>.` Else the text is `errorText(error)` as today. `deniedFolder` gives a folder only when the `permission` of the error is `FileSystemRead`, which Node.js gives only for a path that is not in the read paths, so a refused write gives `errorText(error)`. So a read of a package of the other side, or of the product copy of a package that the workbench has in another version, gives `ERR_ACCESS_DENIED: ...`. The walk runs only after a denied import. The watch logs it as today: `wishem: the scripts cannot be loaded again: AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.`

Rejected: `sidePackageFolders` in the script process (it reads the denied folder). A match on the name only (a product package of another version then gets the text of the spec).

### D4. `isStorePackageFolder` in a script process

`failedPackage` (read-sources.ts) runs `sidePackageFolders` inside the script process. Under the slot grants, `realpathSync(node_modules/.pnpm)` fails, so each folder is "not a package", and the product build loses the package line of a failed check. `isStorePackageFolder` therefore finds the real store also when `node_modules/.pnpm` cannot be read: it takes the real path of `<root>/product/node_modules` or of `<root>/workbench/node_modules` (the first that resolves), two folders up, and adds `node_modules/.pnpm`. This is correct because `outsideLinks` refuses a link at `<side>/node_modules`, at `<root>/node_modules`, and at `.pnpm`, and a process with such a link gets no package read path. A test in a child process with the slot grants shows that `failedPackage` gives the folder of a granted package that throws at load (fixture `throws-at-load`).

### D5. When the workbench script process starts again

`attachScriptHost` gets each scan of the host, as today. Before it submits a scan, it asks `host.missingPackages()`. That function runs `outsideLinks(root)` (a link gives `[]`), then `packageReadPaths` of the side, and gives the names of the packages whose slot is not in the slots of the start of the current process. A changed version is a new slot (`<name>@<new>`), so it is a missing package. With `all: true`, or with no project, it gives `[]`. The host starts again when the names are not empty, `host.tasks.running` is 0, and the part `update` of the hub holds no fault. A `waiting` script (`UpdatePart.waiting` of #1567) does not block a restart. Else the scan is submitted as today: its load failed in the old process with the message of D3, or it succeeded because the new code does not import the new package.

In the workbench script process, `watchProductScripts` has the option `reportUnchanged: true`. With it, a save that gives the digest of the last good load sends a scan with `changed: []`, no `version`, and no `error`. `attachScriptHost` asks `host.missingPackages()` for this scan also, and starts again by the same conditions. Else it submits nothing and writes no line. The product construct does not set the option. Rejected: a compare of `packagesStamp` in the script process (the slot read paths do not hold `node_modules/.pnpm/lock.yaml`).

The restart waits for a load, as the ruling says: the install alone does not start it. A fault blocks it, because the reload from a version of digests cannot rename the held events (D6).

After a restart, `attachScriptHost` calls its option `onRestart` (Interfaces). `start.ts` connects it to `packageStorage.loaded('workbench')`. When the part `packages` has the status `installed` with a `restart` entry of that side, `loaded` submits `packages/report` with the same `installed` and the `restart` with no entry of that side (no `restart` field when no entry stays). Else it submits nothing. The callout `New versions` then shows only the product line, or no callout.

### D6. The restart keeps the hub, the record, and the version

The hub keeps the subsystem `update` of the proxy (`host.update`). The restart changes only the process behind the proxy:

1. The host sends `versions` to the old process. The old process answers with the digests of each version of its library (`ScriptDigests`).
2. The host forks a new process with new `scriptProcessOptions`, and sends `start` with `earlier` (the digests). The new process loads the folder. Its library (`createRestartLibrary`) holds each earlier version by its digests, and the loaded set: at the earlier version with the same set digest, or else at `latest + 1`. It answers `ready` with `version`, `digest`, `digests` (of the set), and `changed` (from the digests of the version of the part, which `start` gives as `from`).
3. The host calls `proxy.switchAt(call)`. The next `update/reload` that the hub applies goes to the new process. When it gives a part, each later input goes to the new process. When it throws, the proxy keeps the old process, and the restart fails (step 5).
4. `attachScriptHost` submits `port.reloaded(version, digest, changed)`. After the apply, the host closes the old bridge, starts the watch of the new process at `version` (option `firstVersion` of `watchProductScripts`), prints the line of the spec, and calls `onRestart`. The old task process closes when its last task ends. `host.tasks` is a facade: a task that starts after the switch goes to the new task process.
5. A failure (the start limit, `start-failed`, a refused reload) closes the new process, prints `wishem: the workbench scripts did not start again: <message>. The earlier process runs.`, and submits the scan of the old process as today.

The scan of the old process that started the restart gets no `scanned` answer; the old process ends. After the switch, the proxy answers a replayed input with a lower sequence number than the reload of the restart from its kept answers (the answers of today, kept for each input), and refuses one with no kept answer with `The workbench script process started again. The input <seq> has no kept answer.` The hub then keeps its state, as for a rewind after a failure.

A rewind can leave the part `update` at a version that the new process holds only by digests. The observer of `attachScriptHost` sees the part after each applied input. When its version is such a version (`host.reloadFromDigests(version)` gives a value), and no restart runs, it submits `update/reload` of the set of the new process with `port.reloaded(version, digest, changed)`: the version and the digest of the set, and `changedScripts` between the digests of the part version and `digests` of the set. This needs no file change, so a rewind to a position whose code is the code on the disk is not refused with no end. When the code storage then writes restored code that differs, the watch reloads it as today.

Rejected: a restart right after the install (the ruling says at the next load); a start of the new library at version 1 (the part `update` of the hub has the version of the earlier process, so each input is refused); a new hub subsystem (the hub has no API to change a subsystem).

### D7. A reload from a version of digests

`ScriptLibrary` gets an optional `digestsOf(version): ScriptDigests | undefined`. In `applyInput` (`update/src/update.ts`), when `library.get(part.version)` is `undefined` and `digestsOf(part.version)` exists: an `update/reload` with no held fault runs `reload` with the changed names of `changedScripts` between the digests and the new set; the digest check of today applies; each other input, and a reload with a held fault, is refused with `notLoaded`. The names of the scripts of the earlier version are the keys of its `digests`.

`waiting` (#1567): the `apply` of the update subsystem computes `waiting` from the model and the set of the part version after each input. At a version of digests, an input is refused and the part does not change, so `apply` keeps `part.waiting` and does not call `library.get` for that version. After a reload from digests, `waiting` comes from the new set; a script that does not change keeps an equal entry, and `apply` keeps the earlier array (`isEqual`). This is the rule of `main` after the merge of PR #1581 (`7df174250`).

### D8. Play keeps the read paths of today

Read paths of today; no rule. The issue #1616 changes them. The launcher of `play` and the task process of `play` call `scriptProcessOptions` with no `slots`, so they read `product/node_modules` and the whole `node_modules/.pnpm`. A product script reads each package by its path in `play`, and `play` loads a package that an install adds after its start with no restart (the scenario "A product script imports the new package" of `wishem/workbench/package-state`).

## Interfaces

`@thrashplay/wishem-scripts` (`/node`):

```ts
export const READ_PATHS_LIMIT = 24_000
export interface SideReadPaths {
  /** Real paths for `--allow-fs-read`: `<side>/node_modules`, then each slot folder or `node_modules/.pnpm`. */
  readonly paths: readonly string[]
  /** The real slot folders `.pnpm/<slot>/node_modules` of the closure. Empty with `all`. */
  readonly slots: ReadonlySet<string>
  /** `true` when `paths` holds `node_modules/.pnpm`: the option `all`, or slot flags longer than the limit. */
  readonly all: boolean
  readonly warning?: string
}
export const packageReadPaths: (
  packages: ScriptPackages,
  links?: readonly PackageLink[],
  options?: { limit?: number; all?: boolean },
) => SideReadPaths
/** The names of the packages of the side whose slot folder `granted` does not hold. */
export const missingPackages: (packages: ScriptPackages, granted: SideReadPaths) => string[]
```

`@thrashplay/wishem-scripts`:

```ts
/** The package name of an `ERR_ACCESS_DENIED` error on a file below `node_modules/.pnpm/<slot>/node_modules/`. */
export const deniedPackage: (error: unknown) => string | undefined
```

`@thrashplay/wishem-update`:

```ts
export interface ScriptDigests {
  readonly digest: string
  readonly digests: Readonly<Record<string, string>>
}
export interface ScriptLibrary {
  // ...as today
  digestsOf?(version: number): ScriptDigests | undefined
}
/** Earlier versions by digests; `set` at the earlier version with its digest, else at the next version. */
export const createRestartLibrary: (earlier: ReadonlyMap<number, ScriptDigests>, set: ScriptSet) => ScriptLibrary
```

`@thrashplay/wishem-host-nodejs`:

```ts
export interface PackageStorage {
  // ...as today
  /** Removes the entries of `side` from `restart` of the install status (D5). */
  loaded(side: PackageSide): Promise<void>
}
```

`@thrashplay/wishem-construct-manager`:

```ts
export interface ScriptProcessContext {
  // ...as today
  /** `true`: the slot read paths. Else the read paths of today. */
  slots?: boolean
}
export interface ScriptProcessOptions {
  execArgv: string[]
  env: Record<string, string>
  /** The package read paths of the side, or `undefined` for a folder that is not in a project. */
  readPaths?: SideReadPaths
}
export interface TaskProcessOptions {
  // ...as today
  slots?: boolean
}
export interface TaskProcess {
  execute: TaskExecutor
  /** The number of tasks that run now. */
  readonly running: number
  close(): Promise<void>
  /** Closes when no task runs. */
  closeWhenIdle(): Promise<void>
}
export interface WatchProductScriptsOptions {
  // ...as today
  /** Sends a scan also when the digest equals the digest of the last good load. */
  reportUnchanged?: boolean
}
export interface ScriptHostOptions {
  // ...as today
  /** Gets each warning of the host, a complete line of the terminal. Default: `console.log`. */
  onWarning?: (line: string) => void
}
export interface ScriptHost {
  readonly pid: number // the current process
  /** The names of the packages of the side whose slot the current process does not read. */
  missingPackages(): string[]
  /** True when the scan `scan` comes from the current script process. */
  isCurrentScan(scan: number): boolean
  /** D6 steps 1 to 3; `from` is the version of the part. Resolves with the reload to submit, or rejects. */
  restart(
    from: number,
  ): Promise<{ version: number; digest: string; changed: readonly string[]; commit(): void; abort(): void }>
  /** The reload of the set of the current process from a version that it holds only by digests, else `undefined`. */
  reloadFromDigests(version: number): { version: number; digest: string; changed: readonly string[] } | undefined
  // ...as today
}
export interface AttachScriptHostOptions {
  // ...as today
  /** Called after each restart of the workbench script process. */
  onRestart?: () => void
}
// protocol.ts
type HostRequest =
  | /* today */ { type: 'versions'; id: number }
  | { type: 'start'; /* today */ earlier?: [number, ScriptDigests][]; from?: number }
  | { type: 'watch' } // starts the watch of a process that started with `earlier` (D6 step 4)
type HostReply =
  | /* today */ { type: 'versions'; id: number; versions: [number, ScriptDigests][] }
  | {
      type: 'ready'
      /* today */ version: number
      digest: string
      digests: Readonly<Record<string, string>>
      changed: readonly string[]
    }
```

## Sequence

```mermaid
sequenceDiagram
  participant W as workbench process (attach, host, proxy)
  participant O as old script process
  participant N as new script process
  participant H as hub
  O->>W: scan (load failed or new version)
  W->>W: missingPackages() not empty, running 0, no fault
  W->>O: versions
  O-->>W: digests of each version
  W->>N: fork, start { earlier, from }
  N-->>W: ready { version, digest, digests, changed }
  W->>W: proxy.switchAt(new call)
  W->>H: update/reload (version)
  H->>W: apply
  W->>N: apply (update/reload)
  N-->>W: part
  W->>O: close
  W->>W: print the line, watch of N from version, onRestart
  Note over W,N: start-failed, the limit, or a refused reload: close N, keep O, submit the scan of O
```

## Examples

The workbench terminal, a restart (process ids are examples):

```
wishem: workbench scripts run in the process 4101
wishem: the workbench scripts started again in the process 4377 to load png.
wishem: the scripts are loaded again (version 4): AppBar
```

A task runs at the load:

```
wishem: the scripts cannot be loaded again: AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.
```

A failed restart:

```
wishem: the workbench scripts did not start again: AppBar.ts: the code file cannot be loaded: Expected ';', got 'x'. The earlier process runs.
```

The callout `New versions` with `restart` `[{ side: 'product', name: 'noise' }, { side: 'workbench', name: 'png' }]`, before the restart of the workbench script process:

```
noise (product), png (workbench) changed.
Press Stop and Run to load it in the product.
Save a workbench script to load it in the workbench scripts.
```

After the restart, the callout has only `noise (product) changed.` and `Press Stop and Run to load it in the product.`

## UI

No new component and no token change. `RestartCallout` (`workbench-app/src/components/InstallStatus.tsx`) changes the text of the workbench line to `Save a workbench script to load <it|them> in the workbench scripts.` The specimen `Install status, restart` of `PackagesSpecimens.tsx` has a workbench entry, so the screenshots `components-packages-light.png` and `components-packages-dark.png` change. Update them with the screenshot command of the style guide (`docs/ui-style-guide.md`).

## Failure Modes

| Failure                                                                              | Result                                                                                                                     | Recovery                                                                          |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| The new process does not start in the start limit, or its load fails                 | D6 step 5: the old process runs, the line, the scan of the old process                                                     | The next load tries again                                                         |
| The reload of the restart is refused (a write through a reference that is not valid) | The proxy keeps the old process; the refused line of today and the line of D6 step 5                                       | The next load tries again                                                         |
| A task starts during the restart                                                     | It runs in the old task process to its end; the old task process then closes                                               | None                                                                              |
| The old process ends during the restart                                              | The proxy goes down as today; the restart is abandoned                                                                     | Restart the workbench                                                             |
| A rewind across the restart                                                          | Kept answers; `attachScriptHost` submits `update/reload` of the set of the new process (D6); an input before it is refused | None when the part `update` holds no fault: the reload follows the rewind at once |
| A rewind across the restart to a position where the part `update` holds a fault      | D7 refuses the reload of `attachScriptHost` with `notLoaded`; each input is refused                                        | Rewind to a position with no fault, or restart the workbench                      |
| An install adds a link out of the project                                            | The workbench stops as today, before a restart                                                                             | As today                                                                          |

The restart is not idempotent: each load with missing packages starts one restart. One restart runs at a time (a flag in `attachScriptHost`); a scan during a restart waits and then goes through the same check.

## Package Impact

| Package                                | Published | Bump  | Why                                                                                                                      |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-scripts`           | private   | minor | `packageReadPaths` gives `SideReadPaths`; `missingPackages`, `deniedPackage`; `isStorePackageFolder` in a script process |
| `@thrashplay/wishem-update`            | private   | minor | `ScriptDigests`, `digestsOf`, `createRestartLibrary`, the reload from digests                                            |
| `@thrashplay/wishem-construct-manager` | private   | minor | the slot read paths, the warning, the restart of the script host, `TaskProcess.running`, `onRestart`                     |
| `@thrashplay/wishem-host-nodejs`       | private   | minor | `PackageStorage.loaded`                                                                                                  |
| `@thrashplay/wishem-workbench-app`     | private   | patch | the restart in the workbench (through `attachScriptHost`), the workbench line of the callout `New versions`, README      |
| `@thrashplay/wishem`                   | private   | patch | the guide tests, the behavior of the bundled workbench                                                                   |
| `@thrashplay/wishem-product-build`     | private   | patch | the package line of a failed check keeps working under the slot grants (D4)                                              |
| `@thrashplay/wishem-agent`             | private   | patch | the check gets the slot read paths                                                                                       |
| dependents                             | private   | patch | one "dependents" changeset (below)                                                                                       |

The "dependents" changeset names each package that depends on a changed package, at `patch`. Runtime dependents: `@thrashplay/wishem-workbench`, `@thrashplay/wishem-bench`, `@thrashplay/wishem-command`, `@thrashplay/wishem-renderer-react`, `@thrashplay/wishem-three-renderers`. DevDependency users: `@thrashplay/wishem-pixi-page`, `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-renderer-godot`, `@thrashplay/wishem-sample-product`. A devDependency changes nothing that these packages ship, but `review-gate.mjs` counts each `workspace:` link of `devDependencies` as a dependent (`check-change.mjs` `linkPackages`), so the changeset names them too.

## Changes of the same files

PR #1581 (#1567) is merged on `main` (`7df174250`), and the branch of this change holds it (merge `f82b40569`). It changed these files of this plan: `construct-manager/README.md`, `construct-manager/src/node.ts`, `src/script-host/process.ts`, `src/script-host/attach.ts`, `src/script-host/attach.test.ts`, `src/script-host/proxy.test.ts`, `src/watch-product-scripts.test.ts`, `src/launchers.ts`, `src/product-construct.ts`, `update/src/update.ts`, `update/src/update.test.ts`, `update/src/index.ts`, `update/README.md`, `workbench-app/README.md`, `docs/designer-guide.md`, `docs/milestones/script-packages.md`, and `docs/architecture/README.md`. Before Tasks 3 to 5, read the change of #1567 in `update.ts` (the waiting state of a script, D7) and in `attach.ts`. Open `Bug` issues of the same files or behavior: none.

## Risks / Trade-offs

- [A script of `play` still reads each package of both sides by its path] → known limit until #1616; no read path leads to the model.
- [A rewind across a restart refuses an input until the reload of D6] → `attachScriptHost` submits that reload after the rewind, with no wait for a file change.
- [A restart while the designer works in the workbench] → it happens only at a load after an install, with no task and no fault.

## The test guide

The expected results are the results after the change, except step 1, whose result is the result of `main`. Use the setup of `docs/milestones/script-packages.md` ("What you need", "The package files and the registry", "The project"). Steps 1, 3, and 4 are also steps of `workbench-archive/tests/package-inputs.guide.test.ts` (Task 6), with the fixtures `noise` and `png`. Step 5 is also the test of Task 5.2.

1. Select **Run**. In the panel `Packages`, add `simplex-noise` `4.0.3` to the product. Change `game/product/scripts/Count.ts` to import `createNoise2D` of `simplex-noise` and to call it once in the handler.
   Result: the Run tool shows no alert, and the count still goes up. The process id of `play` (terminal 3: `pgrep -af node`, the line with `product-construct-process.js`) does not change.
2. In terminal 3: `pgrep -af node`. Note the line `wishem: workbench scripts run in the process <pid>` of terminal 2.
3. Do section 3 of the milestone guide: add `pngjs` `^7.0.0` to the workbench, send the wish of step 2, and select **Allow** for `@types/pngjs`.
   Result: terminal 2 shows `wishem: the workbench scripts started again in the process <new pid> to load <names>.`, where `<names>` holds `pngjs` (and `@types/pngjs` when its install ended before the load), and then `wishem: the scripts are loaded again (version <n>): PngProbe`. Before these lines, terminal 2 can show `wishem: the scripts cannot be loaded again: PngProbe.ts: the code file cannot be loaded: The package pngjs was installed after the start of the workbench scripts. Restart the workbench to load pngjs.` and `wishem: the script PngProbe set size of c_...`. `<new pid>` is in the output of `pgrep -af node`, and `<pid>` of step 2 is not. The field `size` of the entity with `PngProbe` holds the number of bytes of the PNG, for example `68`. The number depends on the code of the agent.
4. Add these two lines at the top of `game/workbench/scripts/PngProbe.ts`, after the imports, and save:
   `import { readFileSync } from 'node:fs'` and `readFileSync('/tmp/script-packages/game/node_modules/.pnpm/simplex-noise@4.0.3/node_modules/simplex-noise/package.json')`.
   Result: terminal 2 shows `wishem: the scripts cannot be loaded again: PngProbe.ts: the code file cannot be loaded: ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.` The process id does not change.
5. Select **Undo last wish**. The workbench says that the undo also removes later changes: select **Undo all**.
   Result: the turn shows `Undone`. The workbench has no component type `PngProbe` and no entity with the field `size` of `PngProbe`. `game/workbench/scripts/PngProbe.ts` does not exist. The panel `Packages` shows `pngjs` and no `@types/pngjs` for the workbench, and the badge `Installed`. Terminal 2 shows `wishem: the scripts are loaded again (version <m>): PngProbe` with `<m>` greater than `<n>`, and no line with `is not loaded in this process`.

Automated (Task 5, real processes, `construct-manager`): a workbench task that holds at a hold point of the test while the install adds `png` and the script changes; the reload error of the spec; after the release and a new save, the restart; a rewind to a position with the code of the disk. The automated tests keep the margin rule, the hold point, the restored values (each value of the rewind test differs from the current value), and the five runs.
