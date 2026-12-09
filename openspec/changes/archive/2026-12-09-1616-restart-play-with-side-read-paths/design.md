# Design

## Context

This change builds on the change `1199-side-read-paths` (#1199). That change gives the slot read paths to the check of the product scripts, to the workbench script process, and to its task process. It adds `SideReadPaths`, `packageReadPaths(..., { all })`, `missingPackages`, `deniedPackage`, `ScriptDigests`, `ScriptLibrary.digestsOf`, `createRestartLibrary`, the reload from a version of digests (its D7), `TaskProcess.running`, `ScriptProcessContext.slots`, `TaskProcessOptions.slots`, `ScriptProcessOptions.readPaths`, `watchProductScripts(..., { firstVersion })`, and `PackageStorage.loaded(side)`. Each name in this design that is not in `main` today comes from that change. The apply starts after that change merges and is archived.

After #1199, `play` and its task process read `product/node_modules` and the whole `node_modules/.pnpm`. So a product script reads each package of both sides by its path, and a package that an install adds while `play` runs loads with no restart. Node.js fixes the read paths at the start of a process. With the slot read paths, a new package needs a new process.

A reload of the scripts runs in the same product construct process, so today `play` keeps its store, its time, its byte entries, its tasks, the version of its scripts, its link and its clients, and its tick history. A new process from `startConstruct` of the construct manager gets none of these: it starts from the authored model at the time 0, on a new port. The ruling of #1199 (R1) selected option A1: an automatic restart that moves the state to the new process. Result step 1 of #967 stays: no manual step.

| Process                                   | Start      | Read paths after this change                       | After an install that adds a slot of its side |
| ----------------------------------------- | ---------- | -------------------------------------------------- | --------------------------------------------- |
| Product construct process (`play`)        | Run        | Slot read paths (D1)                               | Starts again with its state (D3 to D6)        |
| Task process of `play`                    | first task | Slot read paths (D1)                               | A new task process with the new `play`        |
| Play-test launch                          | each test  | Slot read paths (D1)                               | No rule: a new process for each test          |
| Check, workbench script process, its task | (#1199)    | Slot read paths (#1199)                            | As #1199                                      |
| Construct process of a product build      | `run.mjs`  | Read paths of today: no install while a build runs | No rule                                       |

## Goals / Non-Goals

**Goals:** the slot read paths for `play` and its task process; an automatic restart of `play` at a load that needs a new slot, which keeps the store, the time, the bytes, the tasks, the version of the scripts, and the link port; the restart only when no task runs and no fault is held; a renderer that connects again; the callout `New versions` after the restart.

**Non-Goals:** a step back across the restart (D7); the read paths of the construct process of a product build; a restart of `play` at an install with no load; a new UI component.

## Decomposition

The ruling asks for a plan with a decomposition. The outline has 7 tasks, in these parts:

| Part                     | Tasks | Seam                                           | Can merge alone                                 |
| ------------------------ | ----- | ---------------------------------------------- | ----------------------------------------------- |
| P1 read paths of `play`  | 2     | `scriptProcessOptions` with `slots`            | No: alone it removes the hot add of #967 step 1 |
| P2 start from a state    | 3     | the IPC messages of the process (D4)           | Yes, but it has no use alone                    |
| P3 restart in launcher   | 1, 4  | `LaunchedConstruct.restart`, `onRestartWanted` | No: needs P1 and P2                             |
| P4 swap in manager, wire | 5     | `ConstructManagerOptions.onRestart`            | No: needs P3                                    |
| P5 stage, docs, guide    | 6, 7  | the test guide                                 | No                                              |

Decision: one change. The outline has 7 tasks, not more than 9. The one part that can merge alone (P2) gives no behavior that a person sees, and a second change repeats a final review, a pull request, an archive, and a CI run (rule 3 of "The size of a plan"). P1 and P3 must merge together, so that `main` keeps the hot add at each merge.

## Decisions

### D1. The slot read paths of play and of its task process

`childProcessLauncher` calls `scriptProcessOptions(productScripts, { link: true, slots: true, links })`, and keeps `readPaths` (the `SideReadPaths` of the start of the process). `relayTasks` starts the task process with `slots: true`. A play-test launch uses the same options. With a `warning` in `readPaths`, the launcher gives the warning to `hooks.onLine` at each start of a process, so the manager prints `wishem: construct play: wishem: warning: ...`. `checkProductScripts` and the script host do not change (#1199). The product build does not change.

### D2. The message of a new package in play

`readScriptSources` (D3 of #1199) gives the text of a new package for the side `workbench`. This change adds the side `product`: when `deniedPackage(error)` gives a name and `linkedPackageFolders(root, 'product')` holds the folder of `deniedFolder(error)`, the text is `The package <name> was installed after the start of play. Play starts again to load <name> when no task runs and no fault is held.` The check of the product scripts starts a new process for each check, so it never gives this text. The load in the earlier process gives this text before each restart: the part `update` holds it as `reloadError` until the reload of the new process clears it (case (a) of step 4 of D4), or while the restart waits (D3) or after it fails (D6). In case (b) of step 4 of D4 the load in the earlier process succeeded, so the part holds no `reloadError`.

### D3. When play starts again

The product construct process sends `{ t: 'scanned' }` to the launcher after each scan of its watch that loaded the folder (a load that succeeded or failed; a scan that ends at step 1 of the watch sends nothing). At `scanned`, the launcher runs `outsideLinks(root)` (a link out of the project gives no restart: the workbench stops as today) and `packagesForNewProcess(scriptPackages(folder), readPaths, versions)`, where `versions` is `linkedVersions(scriptPackages(folder))` that the launcher records at each launch of a product construct process (also for N at a restart). The names become the pending names of the construct. An empty list clears them. A package that `product/node_modules` links with a version that differs from `versions` is a pending name also with `readPaths.all` or when play already reads its slot, because Node.js keeps the module of the earlier version (#1714).

The launcher calls `hooks.onRestartWanted(names)` when pending names exist and each condition is true:

- the task relay runs no task (`TaskRelay.running` is 0), and no entry of the part `tasks` of the reader is `working`;
- `update.fault` of the reader is `null`.

It checks again at `scanned`, at each `task-done` of the relay, and at each applied input of the reader that changes the part `tasks` or `update`. So a restart that waits for a task or a fault starts with no save of a file. It calls the hook at most one time for each set of pending names, until `restart()` ends. After `{ ok: false, message }`, the launcher clears the pending names, except names that a `scanned` set after the restart started. Then it checks again. After `{ ok: false, waiting: true }` the pending names stay. A play-test launch has no watch, so it never sends `scanned`.

The restart waits for a load, as the restart of the workbench script process of #1199: an install alone does not start it. A fault blocks it, because the reload from a version of digests (D7 of #1199) cannot rename the held events. `update/resume` or `time/set-running` with `running: true` clears the fault (spec of `update-subsystem`), and then the restart starts.

### D4. The protocol of a restart

`LaunchedConstruct.restart()` of `childProcessLauncher` does these steps. O is the earlier process, N the new process.

1. Fork N with new `scriptProcessOptions` (D1) and a new reaper. Send `start` with `restart: true` and the fields of today. N loads the folder (`loadScriptSet`) and answers `loaded { digest }`, or `failed`. N sends `starting` before the load. The limit `processStartMs` applies to N until `starting`. Then the limit `startMs` covers the rest of steps 1 to 4.
2. Check the conditions of D3 again. When one is false, close N and resolve `{ ok: false, waiting: true }`. The pending names stay.
3. Send `freeze` to O. O stops its clock and its watch. Then O checks its part `tasks` (no entry `working`) and `update.fault` (null). When one is false, O starts its clock and its watch again and answers `busy`. The watch scans the folder once at its start, as at `thaw` (step 5), and sends no `scanned`. The pending names stay, so the next check of D3 (a `task-done`, or an applied input that changes `tasks` or `update`) starts the restart with no save. At `busy`, the launcher closes N and resolves `{ ok: false, waiting: true }`. Else O closes its link server: the link server sends `stopping` to each client, closes each client and the listener, and does not stop the hub. The port is free. O keeps its hub and its IPC link, and answers `frozen { seq, state, versions }`: `hub.seq`, `hub.read()`, and the digests of each version of its library (`ScriptDigests`, as the message `versions` of #1199).
4. Send `resume { from: { seq, state }, earlier: versions }` to N. N makes its hub with `createProductHub({ from, library: createRestartLibrary(earlier, set) })` (D5), starts it, attaches the task runner, attaches the scripts with no `update/start`. Then one of two cases applies, where n is the version of the part `update`. (a) The digest of the set differs from the digest of the version of the part (the load of O failed, or a save came after it): N submits `port.reloaded(n + 1, digest, changed)`, with `changed` from `changedScripts` between the digests of version n and the digests of the set, and prints `the scripts are loaded again (version <n + 1>): <names>`. (b) The digests are equal: N submits no reload, the part `update` stays at version n, and N prints `the scripts are loaded again (version <n>)`. N answers `ready`. The launcher opens the IPC link, and sends `serve { port }` with the port of the link of O. N serves on that port, starts the clock, starts the watch with `firstVersion` = the version of the part after this step, and answers `serving`. The watch scans the folder once at its start. When the digest differs from the digest of the loaded set, it loads and reloads as for a save.
5. A failure in step 4 (`failed`, the start limit, `EADDRINUSE`): the launcher kills N and sends `thaw` to O. At `thaw`, O serves a new listener on the same port, starts the clock and the watch again with the set of its library, and answers `serving`. The watch scans the folder once at its start. When the digest differs from the digest of the loaded set, it loads and reloads as for a save. This first scan after `thaw` or `busy` sends no `scanned`, so a failed restart does not start the next one (D3). `restart()` resolves `{ ok: false, message }`. When O does not answer `serving` in `startMs`, the launcher kills O, and `ended` of O gives the message, as for each fault of today. Then `restart()` resolves `{ ok: false, message, ended: true }`, as when O has ended before the call or ends during the restart (D6).
6. Success: the launcher closes O (`close()` of today: `stop`, the task relay of O closes), and resolves `{ ok: true, construct, subscribe }` with the `LaunchedConstruct` of N (D6). Its `linkUrl` equals the `linkUrl` of O.

The clock of N reads `running` of the part `time`, so a paused time stays paused. Between step 3 and step 6, no tick runs and no client of the link is connected. The construct manager sends no input in that time (D6). A failure in step 1 or 2 does not touch O. After `busy`, O keeps its link.

Rejected: the port 0 for N and a new link address (the address of a client outside the workbench changes, and the stage key changes); a start of N after the freeze (the load of the scripts is the slow step, and the time would stop for it); a transfer of the record (D7).

### D5. A product hub from a checkpoint

`createProductHub` gets the option `from?: Checkpoint`. With it, the hub gets `record: { start: from, inputs: [] }` of `createHub`, so it starts with the joined state and the sequence number of O, with no replay. The subsystems are the same as for the start of O: `time`, `bytes` (when O had them), `update`, `store`, `tasks`. `validateRecord` of the hub refuses a state with other keys. The `model` option still makes the store, but the state of the record replaces its first part.

### D6. The construct manager and a restart

`attachConstructManager` gives each launch the hook `onRestartWanted(names)`. The hook adds a step to the chain of the manager, so the restart runs between two handled inputs, and the manager sends no input to the construct while it runs. The step checks that the entry is still live with the same `construct`, and calls `construct.restart()`.

- `{ ok: true, construct, subscribe }`: the `Live` item takes the new `construct` and `input`. The listener of the old reader goes away, and `subscribe` adds a new listener to the new reader. This listener first gets each event that N gave after the launcher opened its IPC link, so the manager gets each tick and each `time/set-running` of N. `ticks` and `changes` become empty, and `initial` becomes `applied`. `running` maps the ID to the new construct. The handler of `ended` of the old construct does nothing, because it checks the construct of the item. The manager prints `wishem: construct <id> started again in the process <pid> to load <names>.`, reports `running` (the `link` and `startSeq` do not change), and calls the option `onRestart(id)`.
- `{ ok: false, message }`: the manager prints `wishem: construct <id> did not start again: <message>. The earlier process runs.` (D3).
- `{ ok: false, message, ended: true }`: O ended before or during the restart. The manager prints `wishem: construct <id> did not start again: <message>. The earlier process ended.`; then `ended` of O gives `failed`.
- `{ ok: false, waiting: true }`: nothing.

`passProductLinks` and the bytes route of `start.ts` read `manager.running` at each request, so they reach N. `start.ts` connects `onRestart` to `packageStorage.loaded('product')` when the workbench has a project. `loaded` (#1199) removes the entries of that side from `restart` of the install status.

### D7. The step back after a restart

The record of N starts at the restart. A step back to a tick of O would replay the scripts of O, which can import a package version that N cannot read (the old slot of `noise` 1.0.0 is not in the read paths of N). So the manager keeps only the ticks of N (D6), and a step back goes back at most to the restart. A restart occurs only at a load after an install of a product package, so this limit is rare. It is the same limit as a Stop and Run, and the store, the time, and the link stay.

Rejected: the transfer of the record with the code of each version (`recordedLibrary`): the earlier versions can import packages that N cannot read, so the replay can differ or fail.

### D8. A renderer connects again

The stage uses `connectLink` with the key `link|startSeq`. A restart keeps both, so the stage keeps its client. At `stopping`, the client is down, the stage keeps the last picture and shows `The product is not reachable. The page tries again.`, and `connectLink` opens a new link after `firstDelayMs` (500 ms), and after that with a longer delay up to 5000 ms. A page or a renderer that uses `connectLink` on the address of `play` does the same. No code of the stage changes. A test shows it (Task 6).

## Interfaces

`@thrashplay/wishem-construct-manager` (entry `node`):

```ts
export interface LaunchHooks {
  // ...as today
  /** Called when a restart can load the pending names (D3). Not for a play-test launch. */
  onRestartWanted?: (names: readonly string[]) => void
}
export type RestartResult =
  | { ok: true; construct: LaunchedConstruct; subscribe: Port['subscribe'] }
  | { ok: false; waiting: true }
  | { ok: false; message: string; ended?: true }
export interface LaunchedConstruct {
  // ...as today
  /** D4. Only `childProcessLauncher` gives it. Never rejects. */
  restart?(): Promise<RestartResult>
}
export interface TaskRelay {
  close(): Promise<void>
  /** The number of tasks that run in the task process now. */
  readonly running: number
}
export interface ProductHubOptions {
  // ...as today
  /** The hub starts with this state and sequence number, and replays nothing (D5). */
  from?: Checkpoint
}
export interface ConstructManagerOptions {
  // ...as today
  /** Called after each restart of a product construct (D6). */
  onRestart?: (id: string) => void
}
```

The IPC messages of the product construct process (`product-construct-process.ts`, `launchers.ts`):

```ts
type ToChild =
  | { t: 'start'; /* today */ restart?: true; holdFreeze?: true }
  | { t: 'freeze' }
  | { t: 'thaw' }
  | { t: 'resume'; from: Checkpoint; earlier: [number, ScriptDigests][] }
  | { t: 'serve'; port?: number }
  | { t: 'freeze-release' } // test hold point `holdFreeze`
type FromChild =
  | { t: 'starting' } // before the load: `startMs` starts here
  | { t: 'loaded'; digest: string } // after `start` with `restart`
  | { t: 'frozen'; seq: number; state: JoinedState; versions: [number, ScriptDigests][] }
  | { t: 'busy' } // O does not freeze (D4 step 3)
  | { t: 'freeze-held' } // test hold point `holdFreeze`
  | { t: 'scanned'; loaded: boolean }
  | { t: 'ready' }
  | { t: 'serving'; linkUrl: string }
  | { t: 'failed'; message: string }
```

`@thrashplay/wishem-hub` (`serve-link.ts`) and `@thrashplay/wishem-host-nodejs` (`serve-hub.ts`):

```ts
export interface ServeLinkOptions {
  // ...as today
  /** At the abort, the link sends `stopping` and closes. The hub runs on. */
  end?: AbortSignal
}
export interface HubServer {
  // ...as today
  /** With `keepHub`, ends each link through `end`, releases the port, and does not stop the hub. */
  close(options?: { keepHub?: boolean }): Promise<void>
}
```

`@thrashplay/wishem-scripts`: no new export. `readScriptSources` gives the product text of D2.

## Sequence

```mermaid
sequenceDiagram
  participant M as construct manager
  participant L as launcher
  participant O as old process
  participant N as new process
  participant S as stage
  O->>L: scanned
  L->>L: packagesForNewProcess not empty, no task, no fault
  L->>M: onRestartWanted(names)
  M->>L: restart() (in the chain)
  L->>N: fork, start { restart }
  N-->>L: loaded
  L->>O: freeze
  alt busy
    O-->>L: busy
    L->>N: close
    L-->>M: { ok: false, waiting: true }
  else frozen
    O-->>S: stopping, close
    O-->>L: frozen { seq, state, versions }
    L->>N: resume { from, earlier }
    N->>N: hub from the state, update/reload when the digest differs
    N-->>L: ready
    L->>N: serve { port of O }
    N-->>L: serving
    L->>O: stop
    L-->>M: { ok: true, construct }
    M->>M: swap, print the line, onRestart
    S->>N: connect again (same address)
  end
  Note over L,O: failure after freeze: kill N, thaw O (same port), print "did not start again"
```

## Examples

The workbench terminal, a restart (process ids and the port are examples):

```
wishem: construct play runs in the process 5120
wishem: construct play runs, link at ws://127.0.0.1:41377/link
wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: The package simplex-noise was installed after the start of play. Play starts again to load simplex-noise when no task runs and no fault is held.
wishem: construct play: the scripts are loaded again (version 3): Count
wishem: construct play started again in the process 5388 to load simplex-noise.
```

The first `construct play:` line comes from the load in the earlier process. The second comes from case (a) of step 4 of D4 in the new process.

A task runs at the load:

```
wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: The package simplex-noise was installed after the start of play. Play starts again to load simplex-noise when no task runs and no fault is held.
```

A failed restart:

```
wishem: construct play did not start again: Count.ts: the code file cannot be loaded: Expected ';', got 'x'. The earlier process runs.
```

## UI

No component and no token changes. The stage keeps its states. The callout `New versions` keeps its texts. Only the data of `restart` changes after a restart of `play` (D6), so no screenshot changes.

## Failure Modes

| Failure                                                                    | Result                                                                                                                     | Recovery                           |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| N does not load the scripts (step 1)                                       | O runs; the line of D6                                                                                                     | The next save tries again          |
| A task starts during step 1                                                | Step 2 closes N; the pending names stay                                                                                    | The restart at the end of the task |
| A tick of O starts a task or sets a fault between the check and the freeze | O answers `busy`; N closed; O runs on                                                                                      | The restart waits as in D3         |
| N fails after the freeze (start limit, reload refused, port)               | N killed; O thaws on the same port; the line                                                                               | The next save tries again          |
| O does not thaw, or O ends before or during the restart                    | `... did not start again: <message>. The earlier process ended.`; then `ended` of O gives `failed`, as each fault of today | Stop and Run                       |
| The workbench stops during a restart                                       | `close()` of the manager waits for the chain, then closes the construct                                                    | None                               |
| A client sends an input to O between `freeze` and `stop`                   | No client is connected; the manager holds its chain                                                                        | None                               |
| A link out of the project after the install                                | The workbench stops as today, before a restart                                                                             | As today                           |

A restart is not idempotent: each one starts a new process. One restart runs at a time for each construct, because it runs in the chain of the manager, and the launcher calls the hook at most one time until `restart()` ends.

## Package Impact

| Package                                | Published | Bump  | Why                                                                              |
| -------------------------------------- | --------- | ----- | -------------------------------------------------------------------------------- |
| `@thrashplay/wishem-construct-manager` | private   | minor | slot read paths of `play`, the restart, `from`, `TaskRelay.running`, `onRestart` |
| `@thrashplay/wishem-scripts`           | private   | patch | the product text of a new package (D2)                                           |
| `@thrashplay/wishem-workbench-app`     | private   | patch | `onRestart` to `loaded('product')`, the stage test, README                       |
| `@thrashplay/wishem`                   | private   | patch | the guide test, the behavior of the bundled workbench                            |
| `@thrashplay/wishem-hub`               | private   | minor | `ServeLinkOptions.end`                                                           |
| `@thrashplay/wishem-host-nodejs`       | private   | minor | `HubServer.close({ keepHub })`                                                   |
| dependents                             | private   | patch | one "dependents" changeset (below)                                               |

The "dependents" changeset names each package that depends on a changed package, at `patch`, except the packages of the rows above. Runtime dependents: `@thrashplay/wishem-update`, `@thrashplay/wishem-workbench`, `@thrashplay/wishem-agent`, `@thrashplay/wishem-bench`, `@thrashplay/wishem-command`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-renderer-react`, `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem-clock`, `@thrashplay/wishem-core`, `@thrashplay/wishem-renderer-pixi`. DevDependency users: `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-pixi-page`, `@thrashplay/wishem-renderer-godot`, `@thrashplay/wishem-sample-product`. `review-gate.mjs` counts each `workspace:` link of `devDependencies` as a dependent, so the changeset names them too. Check the list again at the gate.

## Changes of the same files

The change of #1199 changes most files of this plan. It merges first. Open pull requests on 2026-12-08 with the same files: #1581 (#1567: `construct-manager/README.md`, `src/launchers.ts`, `src/product-construct.ts`, `docs/architecture/README.md`, `docs/designer-guide.md`, `docs/milestones/script-packages.md`, `workbench-app/README.md`; it merges before #1199), #1566 (#975: `construct-manager/README.md`, `src/task-process.ts`, `src/launchers.tasks.test.ts`, `docs/architecture/README.md`, `scripts/README.md`), #1601 (`workbench-app/README.md`), and #1564 (`docs/architecture/README.md`). Before Task 1, merge `origin/main`. Open `Bug` issues of the same files or behavior: none. #1567 changes the waiting state of a script in `update`; a `waiting` script does not block a restart (as D5 of #1199).

## Risks / Trade-offs

- [A step back cannot reach a tick before a restart] → the restart occurs only at a load after an install of a product package; D7.
- [A connected renderer sees a close for less than 1 second] → `connectLink` connects again; the stage keeps its picture.
- [The time stops for the freeze and the resume] → the load of the scripts runs before the freeze (step 1), so the stop is short. No tick is lost: the ticks go on from the tick of the freeze.
- [The size of the state in one IPC message] → the state is the parts of one construct, which the IPC link of the manager already sends at each `welcome`.

## The test guide

The expected results are the results after the change. Use the setup of `docs/milestones/script-packages.md` ("What you need", "The package files and the registry", "The project"). Steps 2, 3, and 5 are also steps of `workbench-archive/tests/package-inputs.guide.test.ts` (Task 7), with the fixture `noise`. Steps 4 and 6 are also tests of Task 5 and Task 2.

1. Select **Run**. Note the line `wishem: construct play runs in the process <pid>` and the port in `wishem: construct play runs, link at ws://127.0.0.1:<port>/link` of terminal 2.
   Result: the stage shows a count that goes up.
2. In the panel `Packages`, add `simplex-noise` `4.0.3` to the product. Wait for the badge `Installed`.
   Result: terminal 2 shows no line with `started again`. In terminal 3, `ps -o pid= -p <pid>` prints `<pid>`.
3. Select **Pause**. Note the tick of the controls and the count on the stage. Change `game/product/scripts/Count.ts` to import `createNoise2D` of `simplex-noise` and to call it once in the handler. Save.
   Result: terminal 2 shows `wishem: construct play started again in the process <new pid> to load simplex-noise.` In terminal 3, `ps -o pid= -p <pid>` prints nothing, and `ps -o pid= -p <new pid>` prints `<new pid>`. The controls show `Paused` and the same tick. The stage shows the same count. The page was not reloaded. Terminal 2 shows no new line `runs, link at`.
4. Select **Step back**.
   Result: the page shows `The construct has no tick to step back.` The tick does not change. A step back goes back at most to the restart.
5. Select **Resume**.
   Result: the tick and the count go up from their values of step 3.
6. Add these two lines at the top of `game/product/scripts/Count.ts`, after the imports, and save: `import { readFileSync } from 'node:fs'` and `readFileSync('/tmp/script-packages/game/node_modules/.pnpm/lock.yaml')`.
   Result: terminal 2 shows `wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.`, and no line with `started again`. Remove the two lines and save. Result: terminal 2 shows `wishem: construct play: the scripts are loaded again (version <n>)`, with no script name, and no line with `started again`.

Automated (real processes, `construct-manager`): the restart after an added package and after a changed version; the state (count, tick, bytes, version, link address) before and after, with values that differ from the authored values; a task that holds at a hold point of the test at the load, and the restart at its end with no save; a held fault and `update/resume`; a failed load in N; a port that a test holds between the freeze and the serve (the hold point is an option of the launcher that only the test sets); the step back after the restart. The automated tests keep the margin rule, the hold point, the restored values, and the five runs.
