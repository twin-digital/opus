# Design

## Context

Each process that loads the scripts of a project side runs with the Node.js permission model. Today `scriptProcessOptions` (`construct-manager/src/script-process.ts`) adds `packageReadPaths` (`scripts/src/packages.ts`): the real paths of `<side>/node_modules` and of the whole `node_modules/.pnpm`. So a script reads each package of both sides by its path (F-I3 of #968).

Node.js fixes the read paths at the start of a process. A slot folder that an install makes later is not in them. Probes on Node.js 26.13.1:

- A grant of each package folder is not sufficient: an import of a dependency reads `.pnpm/<slot>/node_modules/<dep>/package.json` through the link in the slot. A grant of each slot folder `.pnpm/<slot>/node_modules` works, and a package outside the closure stays `ERR_ACCESS_DENIED`.
- `<side>/node_modules` must stay granted: with no grant, the resolver gets `ERR_ACCESS_DENIED` on `<side>/node_modules/<name>/package.json`.
- An import of a package whose slot is not granted rejects with `code` `ERR_ACCESS_DENIED` and `resource` = the real path of the file in the slot, for example `.../node_modules/.pnpm/b@1.0.0/node_modules/b/i.js`.
- Under the slot grants, `realpathSync` of a link in `<side>/node_modules` works, but `realpathSync` and `lstatSync` of `node_modules/.pnpm` itself give `ERR_ACCESS_DENIED`.

The ruling (option B, #1199 comment) sets the rule for each process:

| Process                                              | Start           | Rule after an install that adds a slot                                                                                            |
| ---------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Product construct process (`play`)                   | Run             | No restart. A load that needs the new slot fails with the message of D3. Stop and Run gives a new process.                        |
| Task process of `play`                               | first task      | Starts with the read paths of its start. A product script that needs the new slot does not load in `play`, so no task of it runs. |
| Check of the product scripts (`checkProductScripts`) | each check      | New process each time. No rule.                                                                                                   |
| Workbench script process and its task process        | workbench start | New processes at the first load of the scripts at which no task runs and the part `update` holds no fault (D5).                   |

## Goals / Non-Goals

**Goals:** the read paths of the closure of each side; a defined result for a long command line; the message in `play`; the restart of the workbench script process with the same hub, record, and version of the scripts.

**Non-Goals:** a restart of `play` with a transfer of its state (option A1 of the ruling, the later upgrade path: it adds a state transfer at the same restart point, with no change of the read paths); a new UI component; a change of the callout `New versions`.

## Decisions

### D1. The read paths of a side are its slot folders

`packageReadPaths(packages, links?)` gives a `SideReadPaths` (Interfaces). After the link check of today (`outsideLinks`, R2 of the first ruling), it takes `sidePackageFolders(root, side)` and maps each package folder to its slot folder: the parent of the package folder, or the parent of the `@scope` folder for a scoped package. The paths are the real path of `<side>/node_modules` and the sorted slot folders. `leadsToModel` checks each path, as today. `scriptProcessOptions` adds the paths, and gives `readPaths` in its result so that the script host knows its slots (D5).

Rejected: the closure from the lockfile (R2 of the first ruling: the links show what is installed). A grant of each package folder (probe: not sufficient).

### D2. The limit of the command line

When the flags `--allow-fs-read=<slot>` of a side are longer than `READ_PATHS_LIMIT` (24000 characters, with one space between flags), `packageReadPaths` gives the real path of `node_modules/.pnpm` in place of the slots, `all: true`, and `warning` (the text of the spec). Windows limits a command line to 32767 characters; the rest is for `node`, the entry file, and the other flags. The option `limit` of `packageReadPaths` is for tests. The product construct launcher and the script host print the warning through their line output at each start. `checkProductScripts` does not print it. With `all: true`, a new package is readable, so no restart is necessary (D5 gives no missing package).

Rejected: a failure with a message (the designer cannot remove packages to start the scripts); a file of flags (Node.js has no such option for `--allow-fs-read`).

### D3. The message of a refused package

`readScriptSources` (`scripts/src/read-sources.ts`) already catches the error of the import of a code file. A new helper `deniedPackage(error)` gives the package name when the error (or its `cause`) has `code` `ERR_ACCESS_DENIED` and a `resource` below a `node_modules/.pnpm/<slot>/node_modules/` folder: the one or two segments after the last `node_modules`, as `packageFolderOf` finds them. With a name, the text of the `ScriptError` is the text of the spec for the side of the folder (`product` or `workbench`, from the name of the parent of the scripts folder). With no name, the text is `errorText(error)` as today. The watch sends it with `update/reload-failed` as today, so `play` shows it in the alert of the Run tool (`reloadErrorLine`): `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: The package noise was installed after the start of the product. Press Stop and Run to load noise. The construct runs the earlier code.`

### D4. `isStorePackageFolder` in a script process

`failedPackage` (read-sources.ts) runs `sidePackageFolders` inside the script process. Under the slot grants, `realpathSync(node_modules/.pnpm)` fails, so each folder is "not a package", and the product build loses the package line of a failed check. `isStorePackageFolder` therefore finds the real store also when `node_modules/.pnpm` cannot be read: it takes the real path of `<root>/product/node_modules` or of `<root>/workbench/node_modules` (the first that resolves), two folders up, and adds `node_modules/.pnpm`. This is correct because `outsideLinks` refuses a link at `<side>/node_modules`, at `<root>/node_modules`, and at `.pnpm`, and a process with such a link gets no package read path. A test in a child process with the slot grants shows that `failedPackage` gives the folder of a granted package that throws at load (fixture `throws-at-load`).

### D5. When the workbench script process starts again

`attachScriptHost` gets each scan of the host, as today. Before it submits a scan, it asks `host.missingPackages()`. That function runs `outsideLinks(root)` (a link gives `[]`), then `packageReadPaths` of the side, and gives the names of the packages whose slot is not in the slots of the start of the current process. With `all: true`, or with no project, it gives `[]`. The host starts again when the names are not empty, `host.tasks.running` is 0, and the part `update` of the hub holds no fault. Else the scan is submitted as today: its load failed in the old process with the message of D3 (`Restart the workbench to load <name>.`), or it succeeded because the new code does not import the new package.

The restart waits for a load, as the ruling says: the install alone does not start it. A fault blocks it, because the reload from a version of digests cannot rename the held events (D6).

### D6. The restart keeps the hub, the record, and the version

The hub keeps the subsystem `update` of the proxy (`host.update`). The restart changes only the process behind the proxy:

1. The host sends `versions` to the old process. The old process answers with the digests of each version of its library (`ScriptDigests`).
2. The host forks a new process with new `scriptProcessOptions`, and sends `start` with `earlier` (the digests). The new process loads the folder. Its library (`createRestartLibrary`) holds each earlier version by its digests, and the loaded set: at the earlier version with the same set digest, or else at `latest + 1`. It answers `ready` with `version`, `digest`, and `changed` (from the digests of the version of the part, which `start` gives as `from`).
3. The host calls `proxy.switchAt(call)`. The next `update/reload` that the hub applies goes to the new process. When it gives a part, each later input goes to the new process. When it throws, the proxy keeps the old process, and the restart fails (step 5).
4. `attachScriptHost` submits `port.reloaded(version, digest, changed)`. After the apply, the host closes the old bridge, starts the watch of the new process at `version` (option `firstVersion` of `watchProductScripts`), and prints the line of the spec. The old task process closes when its last task ends. `host.tasks` is a facade: a task that starts after the switch goes to the new task process.
5. A failure (the start limit, `start-failed`, a refused reload) closes the new process, prints `wishem: the workbench scripts did not start again: <message>. The earlier process runs.`, and submits the scan of the old process as today.

The scan of the old process that started the restart gets no `scanned` answer; the old process ends. After the switch, the proxy answers a replayed input with a lower sequence number than the reload of the restart from its kept answers (the answers of today, kept for each input), and refuses one with no kept answer with `The workbench script process started again. The input <seq> has no kept answer.` The hub then keeps its state, as for a rewind after a failure.

Rejected: a restart right after the install (the ruling says at the next load); a start of the new library at version 1 (the part `update` of the hub has the version of the earlier process, so each input is refused); a new hub subsystem (the hub has no API to change a subsystem).

### D7. A reload from a version of digests

`ScriptLibrary` gets an optional `digestsOf(version): ScriptDigests | undefined`. In `applyInput` (`update/src/update.ts`), when `library.get(part.version)` is `undefined` and `digestsOf(part.version)` exists: an `update/reload` with no held fault runs `reload` with the changed names of `changedScripts` between the digests and the new set; the digest check of today applies; each other input, and a reload with a held fault, is refused with `notLoaded`. The names of the scripts of the earlier version are the keys of its `digests`.

### D8. Play does not change

`childProcessLauncher` and the task process of `play` call `scriptProcessOptions` at each start, so a new `play` has the new slots. No restart code is in the product construct. The requirement "A running product construct loads a changed script again" stays: the load fails with the message of D3.

## Interfaces

`@thrashplay/wishem-scripts` (`/node`):

```ts
export const READ_PATHS_LIMIT = 24_000
export interface SideReadPaths {
  /** Real paths for `--allow-fs-read`: `<side>/node_modules`, then each slot folder or `node_modules/.pnpm`. */
  readonly paths: readonly string[]
  /** The real slot folders `.pnpm/<slot>/node_modules` of the closure. Empty with `all`. */
  readonly slots: ReadonlySet<string>
  /** `true` when the slot flags are longer than the limit, and `paths` holds `node_modules/.pnpm`. */
  readonly all: boolean
  readonly warning?: string
}
export const packageReadPaths: (
  packages: ScriptPackages,
  links?: readonly PackageLink[],
  options?: { limit?: number },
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

`@thrashplay/wishem-construct-manager`:

```ts
export interface ScriptProcessOptions {
  execArgv: string[]
  env: Record<string, string>
  /** The package read paths of the side, or `undefined` for a folder that is not in a project. */
  readPaths?: SideReadPaths
}
export interface TaskProcess {
  execute: TaskExecutor
  /** The number of tasks that run now. */
  readonly running: number
  close(): Promise<void>
  /** Closes when no task runs. */
  closeWhenIdle(): Promise<void>
}
export interface ScriptHost {
  readonly pid: number // the current process
  /** The names of the packages of the side whose slot the current process does not read. */
  missingPackages(): string[]
  /** D6 steps 1 to 3. Resolves with the reload to submit, or rejects with the message of the failure. */
  restart(): Promise<{ version: number; digest: string; changed: readonly string[]; commit(): void; abort(): void }>
  // ...as today
}
// protocol.ts
type HostRequest =
  | /* today */ { type: 'versions'; id: number }
  | { type: 'start'; /* today */ earlier?: [number, ScriptDigests][]; from?: number }
type HostReply =
  | /* today */ { type: 'versions'; id: number; versions: [number, ScriptDigests][] }
  | { type: 'ready'; /* today */ version: number; digest: string; changed: readonly string[] }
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
  N-->>W: ready { version, digest, changed }
  W->>W: proxy.switchAt(new call)
  W->>H: update/reload (version)
  H->>W: apply
  W->>N: apply (update/reload)
  N-->>W: part
  W->>O: close
  W->>W: print the line, watch of N from version
  Note over W,N: start-failed, the limit, or a refused reload: close N, keep O, submit the scan of O
```

## Examples

The workbench terminal, a restart (process ids are examples):

```
wishem: workbench scripts run in the process 4101
wishem: installed the packages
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

The Run tool of `play` after the import of `noise`:

```
The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: The package noise was installed after the start of the product. Press Stop and Run to load noise. The construct runs the earlier code.
```

## UI

No component, token, or style-guide change. The ruling fixed the text, and the alert of the Run tool shows `reloadError` as today. The screenshots of the style guide do not change.

## Failure Modes

| Failure                                                                              | Result                                                                                | Recovery                                           |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------- |
| The new process does not start in the start limit, or its load fails                 | D6 step 5: the old process runs, the line, the scan of the old process                | The next load tries again                          |
| The reload of the restart is refused (a write through a reference that is not valid) | The proxy keeps the old process; the refused line of today and the line of D6 step 5  | The next load tries again                          |
| A task starts during the restart                                                     | It runs in the old task process to its end; the old task process then closes          | None                                               |
| The old process ends during the restart                                              | The proxy goes down as today; the restart is abandoned                                | Restart the workbench                              |
| A rewind across the restart                                                          | Kept answers; then the inputs before the reload of the restored code are refused (D7) | The watch reloads the restored code in about 50 ms |
| An install adds a link out of the project                                            | The workbench stops as today, before a restart                                        | As today                                           |

The restart is not idempotent: each load with missing packages starts one restart. One restart runs at a time (a flag in `attachScriptHost`); a scan during a restart waits and then goes through the same check.

## Package Impact

| Package                                | Published | Bump  | Why                                                                                                                      |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-scripts`           | private   | minor | `packageReadPaths` gives `SideReadPaths`; `missingPackages`, `deniedPackage`; `isStorePackageFolder` in a script process |
| `@thrashplay/wishem-update`            | private   | minor | `ScriptDigests`, `digestsOf`, `createRestartLibrary`, the reload from digests                                            |
| `@thrashplay/wishem-construct-manager` | private   | minor | the slot read paths, the warning, the restart of the script host, `TaskProcess.running`                                  |
| `@thrashplay/wishem-workbench-app`     | private   | patch | the restart in the workbench (through `attachScriptHost`), README                                                        |
| `@thrashplay/wishem`                   | private   | patch | the guide tests, the behavior of the bundled workbench                                                                   |
| `@thrashplay/wishem-product-build`     | private   | patch | the package line of a failed check keeps working under the slot grants (D4)                                              |
| `@thrashplay/wishem-agent`             | private   | patch | the check gets the slot read paths                                                                                       |

## Changes of the same files

Draft PR #1581 (#1567) merges before the apply. It changes these files of this plan: `construct-manager/README.md`, `construct-manager/src/script-host/process.ts`, `src/script-host/attach.ts`, `src/launchers.ts`, `src/product-construct.ts`, `update/src/update.ts`, `update/src/index.ts`, `update/README.md`, `workbench-app/README.md`, `docs/milestones/script-packages.md`, and `docs/architecture/README.md`. Before Task 1, merge `origin/main` and read the change of #1567 in `update.ts` (the waiting state of a script) and in `attach.ts`. Open `Bug` issues of the same files or behavior: none (#1567 is the PR above).

## Risks / Trade-offs

- [A new package during `play` needs Stop and Run, also in the first feature of the milestone (the agent adds a package while `play` runs)] → the message names the package and the action; the milestone guide shows it (Task 6).
- [A rewind across a restart refuses inputs until the restored code reloads] → short window; the message names the version.
- [A restart while the designer works in the workbench] → it happens only at a load after an install, with no task and no fault.

## The test guide

The expected results are the results after the change. Use the setup of `docs/milestones/script-packages.md` ("What you need", "The package files and the registry", "The project"). Each step is also a step of `workbench-archive/tests/package-inputs.guide.test.ts` (Task 6), with the fixtures `noise` and `png`.

1. Select **Run**. In the panel `Packages`, add `simplex-noise` `4.0.3` to the product. Change `game/product/scripts/Count.ts` to import `createNoise2D` of `simplex-noise` and to call it once in the handler.
   Result: the Run tool shows `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: The package simplex-noise was installed after the start of the product. Press Stop and Run to load simplex-noise. The construct runs the earlier code.` The count still goes up.
2. Select **Stop**, then **Run**.
   Result: the alert is gone, and the count goes up. Terminal 2 shows no `cannot be loaded` line for this start.
3. In terminal 3: `ps -o pid= -C node` before and after step 4, and note the line `wishem: workbench scripts run in the process <pid>` of terminal 2.
4. Add `pngjs` `^7.0.0` to the workbench. Then add a workbench script that imports `pngjs` (section 3 of the milestone guide), or change an existing workbench script to import it.
   Result: terminal 2 shows `wishem: the workbench scripts started again in the process <new pid> to load pngjs.`, and then `wishem: the scripts are loaded again (version <n>)`. The script writes its field.
5. Select **Undo last wish** (or rewind to the position before step 4).
   Result: the workbench shows the earlier values. Terminal 2 shows a reload of the earlier code. The next change in the panel works.
6. Make a product script that reads `node_modules/.pnpm/lock.yaml` in a handler with `readFileSync`, and select **Run**.
   Result: the part `update` of `play` holds a fault whose message holds `ERR_ACCESS_DENIED`.

Automated (Task 5, real processes, `construct-manager`): a workbench task that holds at a hold point of the test while the install adds `png` and the script changes; the reload error of the spec; after the release and a new save, the restart. The automated tests keep the margin rule, the hold point, the restored values (each value of the rewind test differs from the current value), and the five runs.
