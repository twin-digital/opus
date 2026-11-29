# Design

## Context

See `proposal.md` for the reason. The marker issue #839 gives the decisions of the owner (**Agreed**). The issue #844 gives the scope.

This change builds on the design of #843 (the branch `worktree-843-scripts-product-construct`, pull request #884, in apply, not merged). Each name of #843 in this file comes from `openspec/changes/843-scripts-product-construct/design.md` of that branch. These facts shape the design:

- #843 loads the scripts of a folder one time in each product construct process (`loadScripts`, D12, D13 of #843). A change of a file changes no construct that runs. The follow-up of #843 for this issue says: "`update/start` and the part `update` (D8, D15), the fault (D10), and the change of a script needs a Stop and a Run until the reload".
- `createUpdate({ store, scripts })` closes over one list of `LoadedScript`. The model subsystems of a hub must give the same result for the same inputs, because a rewind applies the recorded inputs again from a checkpoint, and a replay applies them in a new hub (`hub/src/hub.ts` on `main`: `rewind` calls `applyTo` for each input after the checkpoint, and `createHub({ record })` calls `apply` for each input).
- A submit from a listener of the hub goes to the end of the queue of the hub, and the hub applies the queue in one drain (`drain` in `hub/src/hub.ts`). An input of a timer (the clock) comes in a later task of the event loop.
- The scripts port of #843 (`attachScripts`) reads each applied event and the state after each rewind. It pauses the time after a rewind to a held fault (D10 of #843).
- Node.js caches an ES module by its URL. A second `import()` of the same URL gives the first module, and an import that failed gives the same error again. A query (`?load=2`) gives a new URL, but a relative import inside the module resolves with no query, so a helper file would stay at its first version. `module.registerHooks()` (Stability 1.1 in Node.js 24) gives a synchronous resolve hook in the same thread, and it works under `--permission` (fact of #843, D13 context). `module.register()` does not.
- Under `--permission` with `--allow-fs-read` for a folder, `fs.watch` of that folder needs no other flag. On Linux, it uses inotify. This is not yet checked: the probe of Task 1.1 checks it.
- On `main`, `childProcessLauncher` sends a ping to each product construct process each second, and ends a process that does not answer a ping or a submit in 5 seconds (`launchers.ts`). The ping needs no input of the workbench.
- A record of the hub holds a start (a joined state with each part) and the inputs after it. A replay (`createHub({ record })`) starts from the parts of the start of the record, also the part `update`.
- On `main`, no code outside the tests makes a hub from a record (`createHub({ record })`). Only the tests of `hub` and `update` replay a record. A step back of the workbench is a `hub/rewind` of the product construct (`constructs/rewind`).
- R3 (**Agreed**): the same start and the same inputs give the same result. R20 (**Agreed**): each change of the state goes through the hub. R4 (**Proposed**): code with no state can be replaced while the product runs.

## Goals / Non-Goals

**Goals:**

- Each item of the scope of #844, each **Agreed** item of #839 for `reload` and for the errors, and the result step 2 of #839 ("The new code runs at the next event. The live state is not reset.").
- A decision for question 1 of #839 that keeps R3.
- A reloaded script has the same reach as a script of the start (D18 of #843).
- Each task leaves the branch green.

**Non-Goals:**

- A reload in the workbench construct (#845).
- A reload in a product build. The scripts of a build are a part of `construct.mjs` (D19 of #843), and the end user does not edit them.
- The network part of the rule of a script. Question #885 holds it. A reloaded script has the same network as a script of the start.
- Code as a part of the state of the workbench, and an undo of a change of the code (#875). This change gives #875 the reload that it names.
- The prop maps and the types of a new script while the workbench runs (#859 for the views). A new sidecar with no prop map is an error of the reload that tells the person to run the generator.

## What this change takes from #843

Apply starts after #843 merges. The implementer checks each interface against the code of `main` at that time. The plan consumes these interfaces of #843:

| Interface of #843                                                                                                                     | Use in this change                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `LoadedScript`, `ScriptSource`, `checkScripts`, `errorText`, `SCRIPT_EVENTS`, `Script` (`scripts`, root entry)                        | D2: the event `reload`; D3: the script set                                               |
| `readScriptSources(folder)`, `loadScripts(folder)` (`scripts/node`)                                                                   | D3: a load with its own import token                                                     |
| `createUpdate({ store, scripts })`, `UPDATE_ID`, `UPDATE_START`, `UpdatePart`, `MissedEvents`, `ScriptFault`, `StoreWrite` (`update`) | D4 to D8: the library, the new inputs, the new fields of the part                        |
| The rule of the events in one function (`update/src/events.ts`, D7 of #843)                                                           | D5: `reload` is one more event of that rule                                              |
| `attachScripts(hub)`, `ScriptsPort` (`update/src/scripts-port.ts`, D8, D10 of #843)                                                   | D7: `reload`, `reloadFailed`, and the current code after a rewind                        |
| `ProductConstructOptions` (`scripts`, `holdScriptsStart`, `onFaultLine`), `ProductHubOptions.scripts` (`construct-manager/node`)      | D9: the library and the scripts port of a product construct                              |
| `InProcessLauncherOptions.scripts`, `childProcessLauncher({ productScripts })`, `product-construct-process.ts`                        | D9: the watch in each product construct process, and in process for the tests            |
| `scriptProcessOptions` (D18 of #843)                                                                                                  | D10: the reload uses the same flags; no change                                           |
| The ping of `childProcessLauncher` (`main`)                                                                                           | Failure Modes: a code file whose top level does not end                                  |
| `RunToolProps.stage`, `run-state.ts`, the alert line of the run bar, the server `--run` with `.e2e-run-scripts/` (D11, UI of #843)    | D11: the lines of a failed reload and of a fault after a reload                          |
| `tests/scripts.guide.spec.ts` (Task 8 of #843)                                                                                        | Its step "Restore the script, then Stop and Run" stays true; its fault line text changes |

## Reconciliation with #843

Each delta spec of this change is written against `main` with #843 merged. `openspec validate --strict` passes now. The archive of this change works only after the archive of #843. The lead agent compares each row again after #843 merges, and before Task 1.

| Requirement                                                                                        | `main` now | #843               | This change                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ---------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/script-contract`: "The default export of a script holds its handlers"                     | No spec    | Added              | Modified: the copy of the text of #843, with `reload`                                                                                                                                                                                                                      |
| `update/update-subsystem`: "The part update holds the state of the scripts"                        | No         | Added              | Modified: the copy of the text of #843, with `version` and `reloadError`                                                                                                                                                                                                   |
| `update/update-subsystem`: "The clear of a fault sends the events that the fault held back"        | No         | Added              | Modified: the copy of the text of #843; a component can get `reload` before the event of the rule                                                                                                                                                                          |
| `update/update-subsystem`: "The two subsystems of the update declare the same input types"         | No         | Added              | Not modified. The added requirement "A reload of the scripts is an input of the construct" adds the two types                                                                                                                                                              |
| `update/update-subsystem`: "The update subsystem wraps the store one time" (scenario of the types) | Yes        | Modified           | Not modified (the same reason). After #843 merges, its scenario "A store with a different ID" lists four types; the reconciliation adds the two types of this change to that scenario                                                                                      |
| `workbench/construct-manager`: "Each product construct process loads the product scripts"          | No         | Added              | Modified: the copy of the text of #843; the scenario "A running construct keeps its code" is replaced                                                                                                                                                                      |
| `workbench/construct-manager`: "Each product construct process loads the product code"             | Yes        | Removed            | Not touched                                                                                                                                                                                                                                                                |
| `workbench/run-controls`: "The controls show the fault of a script"                                | No         | Added              | Modified: the copy of the text of #843; "Correct the script, then press Resume."                                                                                                                                                                                           |
| `workbench/run-controls`: "Step sends one tick of the step length"                                 | Yes        | Modified           | Modified: the copy of the text of `main`, with the fault clause and the scenario "Step while a fault is held" of #843; that scenario permits the line of a failed reload under the line of the fault. The reconciliation takes the text of #843 and keeps only that change |
| `architecture/diagrams`: "The container diagram of the runtime units"                              | Yes        | Modified           | Modified: the copy of the text of `main`, with one new scenario. The reconciliation merges the scenarios of #843                                                                                                                                                           |
| `host-nodejs/cli`, `design-system/component-catalog`                                               | Yes        | Other requirements | Added only                                                                                                                                                                                                                                                                 |

## Approaches

The main problem is question 1 of #839: the model subsystems must give the same result for the same inputs, and a reload changes the code that the update subsystem runs. Four ways were considered.

1. **Each version in the process, and the version and its digest in the part `update` (selected).** The process keeps each set of scripts that it loaded, with a version number and a digest of the content of its files. `update/reload` holds the version and the digest. The part `update` holds the version and the digest of each position, so a rewind applies each input with the code of its position. After a rewind, the scripts port sends `update/reload` with the last version, so the code that runs next is the current file. A version number is local to a process, so a replay compares the digest too: a replay in a hub that does not have a version, or whose version has a different digest, fails, and the error names the version. R3 holds also in a different process: the same start, the same inputs, and the same code give the same result; a missing or different code stops the replay, and never gives a different result.
2. **One code in the closure, and a warning for a replay across a reload.** A rewind before a reload runs the new code on the old inputs. Rejected: a step back across a reload gives a state that the first run never had, and R3 does not hold. The warning cannot help the replay of the agent (R3, reason).
3. **The source of the code in the payload of `update/reload`.** A replay in a different process can then load each version. Rejected for this change: a script imports helper files, so the payload must hold the whole folder; each reload makes the record large; and the process must load code from the record, which needs a loader that is not the loader of the files (D13 of #843). #875 puts the code in the state of the workbench, and a later change can put the sources in the record then.
4. **The update subsystem reads the files.** Rejected: the update subsystem uses no Node.js API, and a model subsystem that reads a file is not a function of the inputs.

Two places for the watch were considered.

1. **The product construct process (selected).** It is the process that loads and runs the code, under the permission model of D18 of #843. The load of a reload and the load of the start are the same code in the same process.
2. **The workbench process, which tells the product construct process to reload.** Rejected: the workbench process does not load scripts (#843), so the check of the reload would be in a different process than the code, and a second message type on the IPC channel would carry control outside the hub.

## Decisions

Each decision here is a decision of the planner, not of the owner. None is **Agreed**. The **Agreed** items of #839 bind each decision.

### D1. Question 1 of #839: the construct keeps the old code

A rewind, a step back, and a replay in the same process apply each recorded input with the version of the code of its position (Approaches, 1). After a rewind or a step back, the next input runs the code that the process loaded last. Before each input, the update subsystem reads `version` and `digest` of the part `update`, and gets the set of that version from the library. When the library has no set of that version, it refuses the input with the problem `The version <n> of the scripts is not loaded in this process.`. When the digest of the set differs from the digest of the part, it refuses the input with the problem `The version <n> of the scripts in this process is not the version of the record.`. In a live hub, the part always holds a version of the library with its digest, so only a replay or a wrong input subsystem gets these problems. A replay gives a `ReplayError` at the sequence number of the first input that applies with that version: for the version of the start of the record, the first input of the record; for a later version, the `update/reload`. Thus a replay in a different process with different code for the version 1 fails, and never runs the different code. A set that a bundle or a test gives has no digests and the digest `""`, so a replay cannot tell two such sets apart (see "Risks"). Nothing on `main` replays a record in a different process, so no user sees this error now.

- Alternative: a warning for a replay from before a reload (Approaches, 2). Rejected.
- Alternative: after a rewind, keep the version of the target. Rejected: a step back would then run the code that the designer replaced, and the files would not agree with the construct. A step back keeps the authored changes on `main` ("A step back keeps the time state and the authored changes"); the code is authored too.

### D2. The event reload

`SCRIPT_EVENTS` gets `reload`, and `Script` gets `reload?: Handler<P, { readonly type: 'reload' }>`. The event has no payload. #839 (**Agreed**): "To each component of a component type, when the code of its script changes. A reload does not send `start`." The update subsystem sends `reload` to each component that got `start` and is live, whose component type has a script that changed or is new in the version of the input, in the model order (#839, **Agreed**, "Order"). A disabled component gets no event (**Agreed**); when it is enabled again, it gets `enable`, and its handler is of the new code. A new script of a type whose components got `start` gives `reload`, not `start`, because `started` holds the components of a type with no script (D15 of #843).

- Alternative: `reload` to each component of the type, also a disabled one. Rejected: "A disabled component gets no event" is **Agreed**.
- Alternative: `start` for the components of a new script. Rejected: #839 says that a start can reset values, and a reload keeps the live state.

### D3. The script set, its digests, and the import token of each load

`readScriptDigests(folder)` of `scripts/node` reads and hashes the files of the folder, and imports nothing. It gives `{ digests, digest }`. The digest of a script is the SHA-256 of its code file, its sidecar, and each helper file of the folder, in the order of the names. A helper file is each file of the folder that is not a code file or a sidecar of a script, a `.script.gen.ts` file, or a `.test.ts` file (for example `colors.ts` or `table.json`). A file in a sub-folder is not a helper file: the watch does not see it and no digest holds it, so a change of it needs a Stop and a Run. The README of `scripts` says this. Thus a change of a helper file changes each digest: the loader does not know which script imports which helper. The digest of the set is the SHA-256 of the lines `<name>:<digest>`, in the order of the names. A set that a bundle or a test gives has no digests and the digest `""`. A script is changed in a set when its digest differs from the earlier set, or when it is new.

`loadScriptSet(folder)` reads the digests with `readScriptDigests`, then reads the sources with `readScriptSources(folder, { token })`, checks them with `checkScripts`, and gives `{ scripts, digests, digest }`. The token is a load counter of the process: each call of `loadScriptSet` takes the next number, also a call that fails. `readScriptSources(folder, { token })` imports each code file at `<file URL>?load=<token>`. The first call of the entry `node` in a process registers one resolve hook with `module.registerHooks`: when the URL of the parent has the query `load`, and the resolved URL is a file in the same folder, the hook adds the same query. Thus each import attempt has its own URLs, for the code files and for the helper files: a failed import or an import that adds no version never gives its module or its error to a later load, and the modules of an earlier version stay. `loadScripts(folder)` of #843 is `(await loadScriptSet(folder)).scripts`.

The token is not the version. The library gives the version (D4), and only a set that the scripts port adds gets one.

- Alternative: the version number as the token. Rejected: a load that adds no version (the compare at the start of the watch, a failed load, the same content) would use the URL of the next version, and the next load would get the cached module or the cached error.
- Alternative: the digest of the set as the token. Rejected: a load of the same content after a failed load of a helper with a top-level error would get the cached error again.
- Alternative: a copy of the folder for each version. Rejected: the process has no write access (D18 of #843).
- Alternative: the dependency graph of the imports, so that a helper change marks only the scripts that import it. Rejected for this change: a resolve hook can record it, but a wrong graph sends no `reload` to a changed script. A later change can narrow it.
- Risk: `module.registerHooks` is Stability 1.1. Task 1 checks it with a probe under `--permission` on Node.js 24.16. When the probe fails, the task stops and reports it (see "Risks").

### D4. The script library of the update subsystem

`createScriptLibrary(first)` of `update` holds the script sets of a process, by version. `add(set)` gives the next version. `createUpdate({ store, library })` takes a library; `createUpdate({ store, scripts })` of #843 makes a library with one version and the digest `""`. The update subsystem reads `version` and `digest` of the part `update` before an input, checks them against the library (D1), and runs the handlers of `library.get(version)`. A library only grows, so the result of an input with a given version never changes in a process. The library holds each version until the process ends (see "Risks").

### D5. The inputs update/reload and update/reload-failed

| Input                  | Payload                           | Effect                                                                                                           |
| ---------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `update/reload`        | `{ "version": 2, "digest": "…" }` | `version` becomes 2, `digest` becomes the digest, `reloadError` becomes `null`, `reload` to each component of D2 |
| `update/reload-failed` | `{ "message": "Count.ts: …" }`    | `reloadError` becomes `{ message, seq }`; no other change                                                        |

Both subsystems of the update declare both types; the wrapped store applies the writes of the part `update` as for each input (D6 of #843). A version that the library does not have, or a digest that differs from the digest of that version in the library, is refused with `InputRefusedError` (a live input) and gives a `ReplayError` (a replay), with the problems of D1. `update/reload` with the current version is permitted: it clears `reloadError`, and no script is changed, so no handler runs. The scripts port uses it after a rewind (D7). The changed scripts are not in the payload: the update subsystem gets them from the digests of the two versions, so the record holds one value.

`update/reload-failed` is an input, so the message goes through the hub to the stage link (R20). A failed reload changes no code, so it changes no result of a later input.

### D6. A reload while a fault is held

While the part `update` holds a fault, no handler runs (#843). `update/reload` sets `version` and `digest` and keeps the fault, and `missed.reloaded` gets the changed scripts. When a handler of `reload` throws in a live `update/reload`, the input keeps no write of a handler (#843), and `missed.reloaded` gets each changed script of that input, so each component of those scripts gets `reload` at the clear, also a component whose handler ran before the throw. On a fault in the input of a clear, `missed.reloaded` is kept, as `missed.live` and `missed.changed` are (D10 of #843), so no held event is lost. At the clear (`time/set-running` with `running: true`), for each component in the model order: a component of `missed.live` that is live after the clear, whose script is in `missed.reloaded`, and that gets no `start`, `enable`, or `disable` gets `reload`, and then that component gets the event of the rule of D7 of #843 (`changed` or none). Then the next component gets its events. Thus the **Agreed** recovery holds: the designer corrects the script, the reload loads it, and `Resume` continues the construct with the new code. A fault of `update/start` (`begun: false`) clears with no event, and the scripts port sends `update/start` again with the new code (D10 of #843).

The reload does not clear the fault. The fault came from a handler, and only the designer knows that the new code corrects it. `Resume` is the act of the designer.

- Alternative: a reload clears the fault. Rejected: a reload of a different script would continue the construct with the fault not corrected, and the **Agreed** text says that the designer continues the construct.
- Alternative: at most one event for each component at the clear, with `reload` in place of `changed`. Rejected: a script with a handler of `changed` and no handler of `reload` would lose the change. `reload` and `changed` do not disagree, as `disable` and `enable` do (D7 of #843).

### D7. The scripts port loads, records, and keeps the current code

`attachScripts(hub, { library })` keeps the state of the last load: the last version, or the message of the last failed load. It gets two methods:

- `reload(set)` adds the set to the library and sends `update/reload` with the new version and its digest. When no script of the set changed from the last version (`changedScripts`), it adds no version and sends `update/reload` with the last version, which clears `reloadError`.
- `reloadFailed(message)` sends `update/reload-failed`.

`reload(set)` adds the set to the library when it is called, and the submit waits until the port sent `update/start` (D8 of #843), so a reload never comes before the start in the record. `reloadFailed` waits in the same way. After each rewind, the port compares the part `update` with the state of the last load:

- The last load succeeded: when `version` is not the last version, or `reloadError` is not `null`, it sends `update/reload` with the last version.
- The last load failed: when `version` is not the last version, it sends `update/reload` with the last version. Then, when `reloadError` does not hold the message of the last load, it sends `update/reload-failed` with that message.

The port sends these inputs from the listener of the `applied` event of the rewind, so they come in the same drain of the hub, before each input of a timer.

### D8. The part update

```json
{
  "begun": true,
  "started": ["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73", "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94"],
  "fault": null,
  "missed": null,
  "writes": [],
  "version": 2,
  "digest": "9f2c…",
  "reloadError": null
}
```

The first part has `version: 1`, `digest` of the first set (`""` for a set with no digests), and `reloadError: null`. `MissedEvents` gets `reloaded: readonly string[]` (the names of the scripts, in the order of the names).

### D9. The watch of a product construct

`watchScripts(folder, { onChange, onError, quietMs })` of `scripts/node` watches the folder with `fs.watch` (not recursive: the scripts of #843 are in one folder). It calls `onChange(files)` one time for each burst of events, after a quiet time of 50 milliseconds with no event, with the names of the files of the burst. It ignores `.script.gen.ts` and `.test.ts` files. It calls `onError` when the watch fails (for example, the folder is removed).

`watchProductScripts(folder, port, current, options)` of `construct-manager/node` joins the watch and the port. A scan does these steps, in this order:

1. It reads and hashes the files with `readScriptDigests(folder)`. It imports nothing.
2. When the digest of the set equals the digest of the current set and the last load succeeded, the scan ends. It sends nothing and prints no line.
3. Otherwise it calls `loadScriptSet(folder)`. Each call has its own import token (D3), so the scan never gets a module or an error of an earlier import.
4. When the load succeeds and a digest differs or a script is added or removed, it calls `port.reload(set)`, which adds a version.
5. When the load succeeds, no script changed, and the last load failed, it calls `port.reload(set)`, which then sends `update/reload` with the current version to clear `reloadError` and adds no version.
6. When the load fails, it calls `port.reloadFailed(message)`. The last load is then failed, so the next scan loads again, also when the digest of the files equals the digest of the failed load.

Thus a scan imports only when the files differ from the current code or the last load failed. A scan never sends `update/reload` for the content that already runs. `current` is the set of the last load that succeeded. When a load succeeds with no changed script, `current` becomes that set, so the digest of the next compare is the digest of the files.

At most one scan runs at a time. A change that comes while a scan runs sets a dirty flag, and one more scan starts after the end of that scan. Thus the loads and the reloads stay in the order of the changes, and the versions grow by 1.

The watch and its first scan start before the start is awaited. The first scan runs at the start of the watch, so a change between the load of the start and the start of the watch is not lost. The product construct process (`startProductConstruct`, and `inProcessLauncher({ productScripts })` for the tests) starts the watch before it awaits `holdScriptsStart` and before it sends `ready`, and it closes the watch when it ends. `port.reload` and `port.reloadFailed` wait for `update/start` (D7), so the `update/reload` of a change during a held start comes after `update/start` in the record.

`watchProductScripts` calls the option `onScan` when the compare of a scan ends, before the submit of the scan is applied, with the result of the scan. The result holds `submitted`, the promise of the submit, when the scan sent an input. Thus a test that holds the start waits for `onScan`, releases the hold, and then waits for `submitted`. `onScan` is the known event of the watch for the tests.

It prints the lines `the scripts are loaded again (version <n>): <names>` (with no `: <names>` when no script changed) and `the scripts cannot be loaded again: <message>`. After each 500 imports of the process, it prints one line that tells the designer that each import stays in memory and that Stop and Run frees it (D12, Risks). The option `warnEvery` sets the number for the tests.

- Alternative: `fs.watch` with `recursive: true`. Rejected: the folder has no sub-folder in #843, and a recursive watch costs more.
- Alternative: no quiet time. Rejected: an editor writes a file in more than one event, and each event would load the folder.

### D10. The reach of a reloaded script

The reload loads the code in the product construct process, with the flags and the environment that `scriptProcessOptions` gave it at its start (D18 of #843). The permission model of Node.js is for the whole process and cannot be widened while it runs, so a reloaded script has the same reach as a script of the start: read access to the read paths of D18 of #843, no write, no child process, no worker, no inherited variable. The watch needs only the read access to the folder of the scripts, which D18 of #843 gives. This change adds no flag. The tests of Task 6 change a script while the construct runs and check each part of the rule (a read of a secret file, a read at the top level of a code file, `spawnSync`, `new Worker`, an inherited variable, and the flags after the reload). The network part has the status of #885, the same as for a script of the start.

### D11. The workbench shows the reload

The run controls read `reloadError` of the part `update` of the stage link and show the line of D5 in the alert line of the run bar. The line of a fault says `Correct the script, then press Resume.` (in place of `Stop and Run` of #843), and `The construct has the new code. Press Resume to continue.` when `missed.reloaded` holds the script of the fault. The run bar holds `data-scripts-version` (the version of the part `update`), so a browser test waits for a reload with a known event. See "UI".

### D12. One terminal line for each reload

The product construct process prints one line for each reload and each failed reload. The construct manager prints it after `wishem: construct <id>: ` (#843). A compare with no change prints no line. After each 500 imports, it prints `wishem: construct <id>: the scripts are loaded <n> times; each load stays in memory; press Stop and Run to free it`.

## Interfaces

`@thrashplay/wishem-scripts` (root entry):

```ts
export const SCRIPT_EVENTS = ['time/advance', 'start', 'enable', 'disable', 'changed', 'reload'] as const

export type ScriptEvent =
  | { readonly type: 'time/advance'; readonly ms: number; readonly ticks: number; readonly now: number }
  | { readonly type: 'start' | 'enable' | 'disable' | 'reload' }
  | { readonly type: 'changed'; readonly props: readonly string[] }

export interface Script<P = Record<string, PropValue>> {
  // … the five handlers of #843
  readonly reload?: Handler<P, { readonly type: 'reload' }>
}

/** The scripts of one load of a folder. */
export interface ScriptSet {
  readonly scripts: readonly LoadedScript[]
  /** One digest for each name of a script. Empty for a set that a bundle or a test gives. */
  readonly digests: Readonly<Record<string, string>>
  /** The digest of the set: SHA-256 of the lines `<name>:<digest>`, in the order of the names. `""` for a set with no digests. */
  readonly digest: string
}

/** The names of the scripts of `next` whose digest differs from `previous`, or that are new, in the order of the names. */
export const changedScripts: (previous: ScriptSet, next: ScriptSet) => readonly string[]
```

`@thrashplay/wishem-scripts/node`:

```ts
export interface ReadScriptSourcesOptions {
  /** The query `load` of the import URLs. Default: the next number of the load counter of the process. */
  token?: number
}
export const readScriptSources: (folder: string, options?: ReadScriptSourcesOptions) => Promise<ScriptSource[]>
/** Reads and hashes the files. Imports nothing. */
export const readScriptDigests: (
  folder: string,
) => Promise<{ digests: Readonly<Record<string, string>>; digest: string }>
/** Takes the next token of the load counter, also when it fails. Rejects with a `ScriptError`. */
export const loadScriptSet: (folder: string) => Promise<ScriptSet>

export interface WatchScriptsOptions {
  /** The names of the files of one burst. */
  onChange: (files: readonly string[]) => void
  onError: (error: unknown) => void
  /** Default: 50. */
  quietMs?: number
}
export interface ScriptsWatch {
  close(): void
}
export const watchScripts: (folder: string, options: WatchScriptsOptions) => ScriptsWatch
```

`@thrashplay/wishem-update`:

```ts
export const UPDATE_RELOAD = 'update/reload'
export const UPDATE_RELOAD_FAILED = 'update/reload-failed'

export interface ReloadPayload {
  readonly version: number
  /** The digest of the set of that version in the process that sent the input. */
  readonly digest: string
}
export interface ReloadFailedPayload {
  readonly message: string
}
export interface ReloadError {
  readonly message: string
  /** The sequence number of the input `update/reload-failed`. */
  readonly seq: number
}

export interface UpdatePart {
  // … the fields of #843
  readonly version: number
  /** The digest of the set of `version`. A replay compares it with the library. */
  readonly digest: string
  readonly reloadError: ReloadError | null
}
export interface MissedEvents {
  // … the fields of #843
  /** The scripts that changed while the fault was held, in the order of the names. */
  readonly reloaded: readonly string[]
}

export interface ScriptLibrary {
  /** The last version. */
  readonly latest: number
  get(version: number): ScriptSet | undefined
  /** Adds a set and gives its version. */
  add(set: ScriptSet): number
}
/** The first set gets the version 1. */
export const createScriptLibrary: (first: ScriptSet) => ScriptLibrary

export interface UpdateOptions {
  store: ModelSubsystem<Model>
  /** Default: none. Makes a library with one version. Not with `library`. */
  scripts?: readonly LoadedScript[]
  library?: ScriptLibrary
}

export type ReloadResult = { ok: true; version: number; changed: readonly string[] } | SubmitRejected

export interface ScriptsPort {
  // … `onFault` and `close` of #843
  /** Adds the set to the library and sends `update/reload`, after `update/start`. */
  reload(set: ScriptSet): Promise<ReloadResult>
  /** Sends `update/reload-failed`, after `update/start`. */
  reloadFailed(message: string): Promise<SubmitResult>
}
export interface AttachScriptsOptions {
  /** The library of `createUpdate`. Default: a library with no version after 1, so no reload. */
  library?: ScriptLibrary
}
export const attachScripts: (hub: Hub, options?: AttachScriptsOptions) => ScriptsPort
```

`SubmitRejected` is the rejected form of `SubmitResult` of `hub`.

`@thrashplay/wishem-construct-manager/node`:

```ts
export interface ProductConstructOptions {
  // … the options of #843
  /** Not with `scripts`. */
  library?: ScriptLibrary
}
// The handle of `startProductConstruct` gets the scripts port:
export interface ProductConstruct {
  // … the members of #843
  readonly scripts: ScriptsPort
}

export interface ScriptsScan {
  /** The new version, when the scan sent `update/reload`. */
  version?: number
  changed: readonly string[]
  /** The message, when the scan sent `update/reload-failed`. */
  error?: string
  /** The submit of the input of the scan. Not set when the scan sent no input. */
  submitted?: Promise<unknown>
}
export interface WatchProductScriptsOptions {
  /** Gets each line of a reload. Default: `console.log` and `console.error`. */
  onLine?: (line: string) => void
  /**
   * For tests: called when the compare of a scan ends, before the submit of the scan is applied
   * (the start of the watch makes the first scan). The known event of the watch.
   */
  onScan?: (scan: ScriptsScan) => void
  quietMs?: number
  /** Default: 500. The number of imports after which the watch prints the line about the memory. */
  warnEvery?: number
}
/** Starts the first scan, and sends each reload through `port`. The caller starts it before it awaits the hold of the start. */
export const watchProductScripts: (
  folder: string,
  port: ScriptsPort,
  current: ScriptSet,
  options?: WatchProductScriptsOptions,
) => Promise<ScriptsWatch>

export interface InProcessLauncherOptions {
  // … the options of #843
  /** For tests: loads and watches this folder in the test process. Not with `scripts`. */
  productScripts?: string
  /** For tests: the `onScan` of the watch. */
  onScriptsScan?: (scan: ScriptsScan) => void
}
```

`@thrashplay/wishem-workbench-app`: no new export. `run-state.ts` gives the line of a failed reload and the new line of a fault.

## Data Model

New: `ScriptSet`, `ScriptLibrary`, `ReloadError`. Modified: `UpdatePart` (`version`, `reloadError`), `MissedEvents` (`reloaded`). No store of persisted data changes.

```mermaid
classDiagram
  class ScriptLibrary { latest: number; get(version); add(set) }
  class ScriptSet { scripts: LoadedScript[]; digests: Record~name, digest~; digest }
  class LoadedScript { name; componentType: Id; props: PropMap; handlers }
  class UpdatePart { begun; started; fault; missed; writes; version: number; digest; reloadError }
  class MissedEvents { live: Id[]; changed; reloaded: string[] }
  class ReloadError { message; seq }
  ScriptLibrary "1" *-- "1..*" ScriptSet : by version
  ScriptSet "1" *-- "*" LoadedScript
  UpdatePart "1" --> "1" ScriptSet : version names
  UpdatePart "1" *-- "0..1" MissedEvents : missed
  UpdatePart "1" *-- "0..1" ReloadError : reloadError
```

The lifecycle of the code of a product construct:

```mermaid
stateDiagram-v2
  [*] --> Current: the load of the start [version 1]
  Current --> Current: a file changes, the load succeeds [update/reload, version + 1, reload events]
  Current --> LoadFailed: a file changes, the load fails [update/reload-failed]
  LoadFailed --> Current: a file changes, the load succeeds [update/reload]
  LoadFailed --> LoadFailed: a file changes, the load fails [update/reload-failed]
  Current --> Earlier: hub/rewind to a position before a reload [the part has an earlier version]
  Earlier --> Current: the scripts port sends update/reload with the last version
  Current --> [*]: the process ends [each version is gone]
```

The lifecycle of a held fault of #843 gets one transition:

```mermaid
stateDiagram-v2
  [*] --> None
  None --> Held: a handler fails
  Held --> Held: update/reload [version changes; missed.reloaded grows; no handler]
  Held --> None: time/set-running running true [held reload, then the held events of #843]
```

## The path of a reload

```mermaid
sequenceDiagram
  participant Designer
  participant Files as Product scripts folder
  participant Watch as Watch (product construct process)
  participant Port as scripts (input)
  participant Hub as Hub of play
  participant Update as update (model)
  participant Store as store (wrapped)
  participant Page as Run controls
  Designer->>Files: saves Count.ts
  Files-->>Watch: fs.watch events
  Watch->>Watch: quiet time, then readScriptDigests(folder): the digest differs
  Watch->>Watch: loadScriptSet(folder) with its own import token
  Watch->>Watch: compare the digests: Count changed
  Watch->>Port: reload(set)
  Port->>Port: library.add(set) → 2
  Port->>Hub: update/reload {version: 2, digest}
  Hub->>Update: version 2; reload to each live started Counter component, in the model order
  Hub->>Store: apply the writes of the reload handlers
  Hub-->>Page: applied (stage link): data-scripts-version 2
  Note over Watch,Page: A load that fails
  Watch->>Watch: loadScriptSet fails: Count.ts cannot be loaded
  Watch->>Port: reloadFailed(message)
  Port->>Hub: update/reload-failed {message}
  Hub->>Update: reloadError; version stays 2
  Hub-->>Page: applied: the line of a failed reload
  Note over Port,Hub: A step back across a reload
  Hub-->>Port: applied: hub/rewind; the part has version 1
  Port->>Hub: update/reload {version: 2, digest} (the same drain, before a tick)
```

## The container diagram

The change adds one store and four relationships. New: the product scripts folder (a store of TypeScript files), the relationship "Edits files [text editor]" from the designer, "Reads and watches [file system]" from the product construct process, "Reads [file system]" from the Wishem command process (`wishem build` bundles the scripts, #843), and "Reads [file system]" from the workbench process (the check child of `checkProductScripts` loads the folder at a start, #843). No element moves and no element goes. The diagram below is the whole level after #843 and this change.

```mermaid
flowchart TB
  designer["Designer<br/>[Person]"]
  enduser["End user<br/>[Person]"]
  subgraph wishem["Wishem"]
    page["Page<br/>[Container: React, web browser]"]
    wbp["Workbench process<br/>[Container: Node.js]"]
    pcp["Product construct process<br/>[Container: Node.js]"]
    cmd["Wishem command process<br/>[Container: Node.js]"]
    model[("Model folder<br/>[Container: JSON files]")]
    product[("Product model folder<br/>[Container: JSON files]")]
    scripts[("Product scripts folder<br/>[Container: TypeScript files]")]
    rpage["React page<br/>[Container: React, web browser]"]
    rserver["React page server<br/>[Container: Node.js]"]
    sample["Sample construct process<br/>[Container: Node.js]"]
    pixip["PixiJS process<br/>[Container: Node.js]"]
    pixipage["PixiJS page<br/>[Container: PixiJS, web browser]"]
    godotapp["Godot application<br/>[Container: GDScript, Docker]"]
    runner["Godot runner<br/>[Container: Node.js]"]
    export["Godot export<br/>[Container: Godot, Docker]"]
    build[("Product build<br/>[Container: files]")]
    ppage["Product page<br/>[Container: React, web browser]"]
    pproc["Product process<br/>[Container: Node.js]"]
    cproc["Construct process<br/>[Container: Node.js]"]
    bgodot["Godot app of a build<br/>[Container: GDScript, Godot]"]
    writer["Archive writer<br/>[Container: Node.js]"]
    archive[("Workbench archive<br/>[Container: files]")]
  end
  designer -->|Starts| wbp
  designer -->|Starts| cmd
  designer -->|Starts| rserver
  designer -->|Starts| pixip
  designer -->|Starts| sample
  designer -->|Starts| runner
  designer -->|Looks at| page
  designer -->|Looks at| rpage
  designer -->|Looks at| pixipage
  designer -->|Edits files - text editor| model
  designer -->|Edits files - text editor| product
  designer -->|Edits files - text editor| scripts
  designer -->|Installs - npm| archive
  page -->|Gets page code - HTTP| wbp
  page -->|Connects to the hub - WebSocket link| wbp
  wbp -->|Reads, watches, and writes - file system| model
  wbp -->|Reads, watches, and writes - file system| product
  wbp -->|Starts, stops, and reaches the hub - child process, link over IPC| pcp
  wbp -->|Passes the links of the product constructs - WebSocket| pcp
  wbp -->|Reads - file system| scripts
  pcp -->|Reads and watches - file system| scripts
  cmd -->|Reads, watches, and writes - file system| model
  cmd -->|Reads, watches, and writes - file system| product
  cmd -->|Starts, stops, and reaches the hub - child process, link over IPC| pcp
  cmd -->|Reads - file system| scripts
  cmd -->|Writes - file system| build
  cmd -->|Exports the Godot pack - Docker| export
  rpage -->|Gets page code - HTTP| rserver
  rpage -->|Connects to the hub - WebSocket link| rserver
  rserver -->|Passes the link - WebSocket| sample
  pixipage -->|Gets page code - HTTP| pixip
  pixipage -->|Connects to the hub - WebSocket link| pixip
  pixip -->|Passes the link - WebSocket| sample
  sample -->|Reads - file system| product
  runner -->|Starts and copies the screenshots - Docker| godotapp
  godotapp -->|Connects to the hub - WebSocket link| runner
  runner -->|Carries the link - TCP| sample
  enduser -->|Starts| pproc
  enduser -->|Looks at| ppage
  enduser -->|Looks at| bgodot
  pproc -->|Starts and stops - child process, IPC| cproc
  pproc -->|Starts - child process| bgodot
  cproc -->|Reads - file system| build
  ppage -->|Gets page code, connects to the hub - HTTP, WebSocket link| cproc
  bgodot -->|Connects to the hub - WebSocket link| cproc
  writer -->|Writes - file system| archive
```

The relationships of the product page and the Godot app of a build to the construct process, and the construct process itself, come from #843 (D19 of #843). Task 5 checks each relationship of this diagram against `render.mjs` after #843 merges, and draws only the four new relationships and the new store. The labels of the relationships that #843 draws are the labels of #843.

## Examples

A session of the workbench (after this change):

```text
$ pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model --product-scripts /tmp/tmp.Xq3/scripts --product-views nodejs/wishem/sample-product/views/react
wishem: model /workspace/opus/nodejs/wishem/workbench/model
wishem: product /workspace/opus/nodejs/wishem/sample-product/model
wishem: product scripts /tmp/tmp.Xq3/scripts
wishem: product views /workspace/opus/nodejs/wishem/sample-product/views/react
wishem: product: 2 component types, 1 entity
wishem: link at ws://127.0.0.1:4747/link
wishem: workbench at http://localhost:5173/
wishem: construct play runs in the process 48213
wishem: construct play runs, link at ws://127.0.0.1:41377/link
wishem: construct play: the scripts are loaded again (version 2): Count
wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: SyntaxError: Unexpected token '}'
wishem: construct play: the scripts are loaded again (version 3): Count
```

The record of `play` after a reload and a step back across it:

```jsonc
[
  { "seq": 1, "source": "scripts", "type": "update/start", "payload": null },
  { "seq": 2, "source": "construct-manager", "type": "time/advance", "payload": { "ms": 50 } },
  { "seq": 3, "source": "scripts", "type": "update/reload", "payload": { "version": 2, "digest": "9f2c…" } },
  { "seq": 4, "source": "construct-manager", "type": "hub/rewind", "payload": { "seq": 1 } },
  { "seq": 5, "source": "scripts", "type": "update/reload", "payload": { "version": 2, "digest": "9f2c…" } },
  { "seq": 6, "source": "construct-manager", "type": "time/advance", "payload": { "ms": 50 } },
]
```

The input 4 applies the input 2 again with the version 1. The input 6 runs the version 2.

An error case: a replay of that record in a hub with only the version 1 fails with `ReplayError` at the sequence number 3, with the problem `The version 2 of the scripts is not loaded in this process.`. A replay in a hub whose version 1 has a different digest fails at the sequence number 1, with the problem `The version 1 of the scripts in this process is not the version of the record.`.

## UI

The look of a UI is the decision of the owner in the rule of `openspec/config.yaml`. In this autonomous run, the flow file gives the decision to the lead agent: the difference is small and easy to change later. The planner selected the option that reuses the alert line of the run bar of #843, with no new component and no new token.

Options:

1. **The alert line of the run bar (selected).** The run controls already show the line of a fault. A failed reload is about the code of the construct, not one component. A syntax error of a helper file has no component.
2. A callout on the group of each component of the script. Rejected: a failed load can name no script (a helper file, a removed folder), and the panel shows one entity at a time.
3. A toast for each successful reload. Rejected: the catalog has no toast, and the stage shows the new behavior.

The run controls with a failed reload, at a width of 768 pixels or more:

```text
PRODUCT  RUNNING  [Stop] [Pause] [Step (disabled)] [Step back]   TICK 57  2.85 S
The scripts cannot be loaded again: Count.ts: the code file cannot be loaded:
SyntaxError: Unexpected token '}'. The construct runs the earlier code.
```

The run controls with a fault after a reload:

```text
PRODUCT  PAUSED  [Stop] [Resume] [Step (disabled)] [Step back]   TICK 3  0.15 S
The script Color failed at the event time/advance: boom. The construct has the
new code. Press Resume to continue.
```

- Components: the alert line of the `RunBar` (#843). No new component and no new token. The run bar gets the attribute `data-scripts-version`, which does not show.
- States: the line of a failed reload shows or not. With a fault and a failed reload, the line of the fault is first, and the line of the failed reload is under it. Each in light and dark mode. With no stage link, no line shows. While the link is down, the last part shows (#843).
- New specimens of the style guide: "Run controls, failed reload" and "Run controls, fault after a reload", at the full width and in `Narrow.tsx` at 390 pixels. The screenshot baselines of the components section change in Task 7.
- Narrow viewport (390 pixels): the line wraps under the controls, as the line of a fault does.
- Keyboard and focus: the line takes no focus. It has the role `alert`, so a screen reader announces it when it appears.

## Failure Modes

| Failure                                                                              | Behavior                                                                                                                                                                                | Recovery                                   |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| A changed code file has an error of syntax, or throws at its top level               | `update/reload-failed`; the earlier code runs; the line in the terminal and in the run controls                                                                                         | Correct the file; the next save reloads    |
| A changed sidecar has no prop map, or two sidecars have one component type           | The same as a failed load, with the message of `checkScripts`                                                                                                                           | Run the generator, or correct the sidecar  |
| A partial write of an editor (two events in less than the quiet time)                | One load after the quiet time                                                                                                                                                           | None                                       |
| A partial write that is slower than the quiet time                                   | One failed load, then one reload when the write ends                                                                                                                                    | None                                       |
| The same content is written again                                                    | No input and no line                                                                                                                                                                    | None                                       |
| The top level of a changed code file does not end                                    | The process does not answer the ping of the construct manager (each second, no input of the workbench); the construct manager ends it after 5 seconds with the status `failed` (`main`) | Correct the file, then Stop and Run        |
| A handler of `reload` throws                                                         | A fault of the event `reload`; the input keeps no write of a handler; the pause (#843)                                                                                                  | Correct the script; the reload; Resume     |
| A reload while a fault is held                                                       | The fault stays; the version changes; the held `reload` comes at the clear (D6)                                                                                                         | Resume                                     |
| A rewind or a step back before a reload                                              | The recorded inputs apply with the old code; the port sends `update/reload` with the last version before a tick (D7)                                                                    | None                                       |
| A replay of a record in a hub that does not have a version, or has other code for it | `ReplayError` that names the version (D1)                                                                                                                                               | Replay in the process that made the record |
| A load that fails, and then a load of the corrected file                             | Each load has its own import token, so the corrected file runs and the failed import is never used again (D3)                                                                           | None                                       |
| The first save after the start of the watch                                          | The first scan hashes the files and finds no difference, so it imports nothing; the save loads with a new token (D9)                                                                    | None                                       |
| `update/reload` in a fault of a `reload` handler, or a fault in the input of a clear | `missed.reloaded` holds the changed scripts, so no held `reload` is lost (D6)                                                                                                           | Correct the script; Resume                 |
| The folder of the scripts is removed or replaced                                     | The watch fails; `update/reload-failed` with `The watch of the folder <folder> failed: <message>`; the earlier code runs                                                                | Stop and Run                               |
| A reloaded script reads a file, writes a file, starts a process, or reads a variable | `ERR_ACCESS_DENIED` or no value, as for a script of the start (D10)                                                                                                                     | Correct the script                         |
| Many reloads in one run                                                              | Each version, and each failed or unused import, stays in memory until the process ends; after each 500 imports, a terminal line says so (D12)                                           | Stop and Run                               |
| Two saves while a load runs                                                          | A dirty flag starts one more scan after the load; the port sends the reloads in the order of the scans; the versions grow by 1                                                          | None                                       |

`update/reload` with a version is idempotent in effect after the first time: the same version again changes no script and runs no handler. `update/reload-failed` with the same message changes only `seq` of `reloadError`. The watch makes at most one scan at a time, so two loads never add versions out of order.

## Package Impact

Each package is private. The version of each is `0.0.0`. A break before `1.0.0` is a `minor` bump.

| Package                                | Bump  | Why                                                                                                          |
| -------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------ |
| `@thrashplay/wishem-scripts`           | minor | The event `reload`; `loadScriptSet` with an import token and digests; `watchScripts`                         |
| `@thrashplay/wishem-update`            | minor | `update/reload`, `update/reload-failed`, the library, the version of each position, a reload of a held fault |
| `@thrashplay/wishem-construct-manager` | minor | Each product construct process watches and reloads its scripts; a step back keeps the current code           |
| `@thrashplay/wishem-workbench-app`     | minor | The run controls show a failed reload and the line of a fault after a reload                                 |
| `@thrashplay/wishem-command`           | patch | `wishem start` reloads a changed script (through `construct-manager`)                                        |
| `@thrashplay/wishem-workbench-archive` | patch | `wishem workbench` reloads a changed script (through `workbench-app` and `construct-manager`)                |

`product-build` does not change: its construct process gets the scripts of the bundle with `createUpdate({ scripts })` and has no watch. `sample-product`, `hub`, `core`, and the renderers do not change. No dependency between packages changes, so the package dependency view does not change; each task still runs `render.mjs --check`.

The changesets, one for each distinct change:

1. `scripts` minor: a script can have a handler of the event `reload`.
2. `scripts` minor: `loadScriptSet` loads the scripts of a folder with a new import token, with a digest of each script and of the set.
3. `scripts` minor: `watchScripts` reports each change of a file of a script of a folder.
4. `update` minor: the input `update/reload` runs a new version of the scripts and sends `reload` to the components of each changed script.
5. `update` minor: the input `update/reload-failed` records a failed load of the scripts in the part `update`.
6. `update` minor: a rewind and a replay run the version of the scripts of each position, and the scripts port sends the current version after a rewind.
7. `update` minor: a reload while a fault is held sends `reload` when the fault clears.
8. `construct-manager` minor: a running product construct loads a changed script again with no restart.
9. `construct-manager` minor: a step back keeps the current code of the scripts.
10. `workbench-app` minor: the run controls show a failed reload of the scripts.
11. `workbench-app` minor: the line of a fault tells the designer to press Resume after the correction.
12. `command`, `workbench-archive` patch: `wishem start` and `wishem workbench` load a changed script again while the construct runs.

The plan has its own empty changeset.

## Issues of the same files

The open issues of the type `Bug` with the label `app:wishem` (checked on 2026-11-28): none. The open issues of the label `app:wishem` have the types `Feature`, `Task`, `Question`, and `Review` only.

Other open issues of the same files or behavior:

| Issue | What this change does                                                                                                                                                                                                                     |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #843  | Builds on it (see "What this change takes from #843"). Apply starts after it merges.                                                                                                                                                      |
| #845  | Not done. The workbench construct gets the reload in #845. `watchProductScripts` and `attachScripts(hub, { library })` are the parts that #845 can use.                                                                                   |
| #875  | Not done. It names "A change of the code reloads it in the product construct, as the task #844 gives". The watch of D9 gives that for a file that #875 writes. A replay across processes waits for the code in the state (Approaches, 3). |
| #885  | Not changed. A reloaded script has the network of a script of the start (D10).                                                                                                                                                            |
| #859  | Not done. A new sidecar with no prop map is a failed reload with the message of the generator.                                                                                                                                            |
| #762  | Not done. A timeline of the product construct can show the inputs `update/reload` later.                                                                                                                                                  |
| #675  | Not changed. A fault of `reload` prints the fault line of #843.                                                                                                                                                                           |

## The test guide

The expected results are the results after this change, with #843 merged. The reload does not exist on `main`: on `main`, a running construct keeps its code (the scenario "A running construct keeps its code" of `wishem/workbench/construct-manager`). Each step uses real processes and real files. Run each command from the root of the repository.

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
GUIDE=$(mktemp -d)
cp -r nodejs/wishem/sample-product/scripts "$GUIDE/scripts"
```

1. Start the workbench:

   ```bash
   pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model --product-scripts "$GUIDE/scripts" --product-views nodejs/wishem/sample-product/views/react
   ```

   Open `http://localhost:5173/`, and press `Run`. Result: the stage shows `Count N` that grows by 1, and the color changes at each tick.

2. Make `Count` add 10. Run `node -e "const f=process.argv[1],fs=require('fs'),t=fs.readFileSync(f,'utf8');if(!t.includes('+ 1'))process.exit(1);fs.writeFileSync(f,t.replace('+ 1','+ 10'))" "$GUIDE/scripts/Count.ts"`. Result: the terminal shows `wishem: construct play: the scripts are loaded again (version 2): Count`. The count grows by 10 at each tick from the count that it had: it does not go back to 0. The terminal shows no second `runs in the process` line.
3. Press `Pause`. Note the count `C`. Press `Step`. Result: `C + 10`. Change `+ 10` to `+ 100` in the same way. Result: the line of the version 3. Press `Step back`, then `Step`. Result: after `Step back` the count is `C`; after `Step` it is `C + 100`, not `C + 10`.
4. Write an error into `Count.ts`: `echo '}' >> "$GUIDE/scripts/Count.ts"`. Result: the run controls show `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: …. The construct runs the earlier code.` The terminal shows the line `the scripts cannot be loaded again`. Press `Resume`. Result: the count still grows by 100. Remove the last line of the file (`sed -i '$ d' "$GUIDE/scripts/Count.ts"`). Result: the line goes, and the terminal shows `wishem: construct play: the scripts are loaded again (version 3)`. (The content is the content of the version 3, so no script changed: the port sends `update/reload` with the version 3 to clear the error, and no handler runs.)
5. Make `Color` throw at each tick: run `node -e "const f=process.argv[1],fs=require('fs'),a=\"'time/advance': (_props, { event }) =>\",t=fs.readFileSync(f,'utf8');if(!t.includes(a))process.exit(1);fs.writeFileSync(f,t.replace(a,\"'time/advance': () => { throw new Error('boom') }, old: (_props, { event }) =>\"))" "$GUIDE/scripts/Color.ts"`. Result: the construct pauses at the next tick, and the run controls show `The script Color failed at the event time/advance: boom. Correct the script, then press Resume.` Restore the file: `cp nodejs/wishem/sample-product/scripts/Color.ts "$GUIDE/scripts/Color.ts"`. Result: the line becomes `… The construct has the new code. Press Resume to continue.` Press `Resume`. Result: the line goes, the color changes at each tick, and the count did not go back.
6. Make a reloaded script read a file of the person. Run `node -e "const f=process.argv[1],fs=require('fs'),a='export default {',t=fs.readFileSync(f,'utf8');if(!t.includes(a))process.exit(1);fs.writeFileSync(f,t.replace(a,a+\" reload: () => { process.getBuiltinModule('node:fs').readFileSync(process.getBuiltinModule('node:os').homedir() + '/.bashrc') },\"))" "$GUIDE/scripts/Count.ts"`. (The check of a path comes before the read, so the result is the same when the file does not exist.) Result: the run controls show `The script Count failed at the event reload: ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.` Restore the file from the sample product, and press `Resume`.
7. Stop the workbench with Ctrl+C. Run `pnpm --filter @thrashplay/wishem-update test`. Result: the tests pass, and the output has the tests of a rewind and a replay across a reload.

The automated tests of the guide:

- `workbench-app/tests/reload.guide.spec.ts` (Playwright, on the server `--run`, port 4186, with `.e2e-run-scripts/` of #843) does steps 2, 3, 4, and 5. It changes the files in `.e2e-run-scripts/` and restores each original file in a `finally` block and after each test. After each write, it waits for the known event of the reload: the attribute `data-scripts-version` of the run bar gets the next value, or the line of a failed reload shows. No wait is a fixed delay. Each wait has its own limit of 15 seconds, at least 3 times the expected time of 1 to 5 seconds, and less than the test timeout of 60 seconds. In step 3, the count after `Step back` (`C`) differs from the count before it (`C + 10`), and the count after the next `Step` (`C + 100`) differs from the count of the old code (`C + 10`). The server is a Playwright `webServer`, so Playwright ends it and its product construct processes after the run.
- `update/src/reload.replay.test.ts` (step 7): `Count` adds 1 in the version 1 and 10 in the version 2. The hub applies `update/start`, three ticks, `update/reload` with the version 2, and two ticks (the count is 23). The checkpoint interval is larger than the number of inputs, so each rewind applies inputs again. A rewind to the state after the third tick gives the count 3 and the version 1, which differ from the current count and version. A rewind to the first tick after the reload gives 13. A replay in a new hub with the same library gives equal parts, and a rewind of the replayed hub to each tick gives the count of the first hub. A replay in a hub with only the version 1 fails with the `ReplayError` of D1. A replay in a hub whose version 1 has other code (a different digest) fails with the problem `The version 1 of the scripts in this process is not the version of the record.`, and the same for a version 2 with a different digest.
- `scripts/src/load-version.test.ts` (step 2): a load of a broken file and then a load of the corrected file runs the corrected code; a load with the same content as the earlier load, and then a load of a changed file, runs the changed code.
- `construct-manager/src/product-construct.reload.test.ts` (in process, with a fake timer of the clock and `inProcessLauncher({ productScripts })` on a `mkdtemp` copy of the sample scripts): each test waits for `onScriptsScan`, the known event of the watch, and never for a fixed delay. The test of the start uses the hold point `holdScriptsStart` of #843: it writes the file while the start is held, waits for `onScriptsScan`, releases the hold, and then waits for `submitted` of the scan. A test of the first save after the start writes a changed file and checks that its code runs (the restored value differs from the value of the new code). Each wait has its own limit of 5 seconds (at least 3 times the expected time of less than 1 second) and the test timeout is 20 seconds. The test closes each construct and each watch in `afterEach`.
- `construct-manager/src/construct-manager.reload.child.test.ts`, `construct-manager/src/script-permissions.reload.test.ts`, and `command/src/cli.reload.guide.test.ts` start real processes. Each one waits for the known event of the reload: the part `update` on the link of `play` gets the next `version` or a `reloadError`, or the terminal line of the reload. Each wait has its own limit of at least 3 times the expected time and less than the test timeout. Each test ends each process that it starts (the construct manager, the command process group) in `afterEach`, on a pass and on a failure, and checks that no child process stays. A secret of a test differs from each value of the model, so a field that holds it shows a leak.

## Risks / Trade-offs

- [`module.registerHooks` is Stability 1.1 in Node.js 24, and a helper file of a new version needs it] → Task 1 starts with a probe under `--permission` on Node.js 24.16. When the probe fails, the task stops and reports it. The fallback for the lead agent: a change of a helper file is a failed reload with the message `<file>: a change of a helper file needs a Stop and a Run`, and a change of a code file or a sidecar reloads with the query only.
- [Each version, and each failed or unused import, stays in memory; Node.js cannot unload an ES module. The module cache grows with each import attempt] → A Stop and a Run frees them. A designer saves a file a few hundred times in a session; a script is a few kilobytes. After each 500 imports, the terminal prints a line that tells the designer to press Stop and Run (D12).
- [A replay in a different process cannot get an earlier version] → The replay fails with the version, and never runs a different code, because the digest of each version is in the record (D1). #875 can put the code in the state.
- [A set that a bundle or a test gives has no digests, so two such sets have the digest `""`] → A product build has one set and no reload. A test that needs the check gives digests.
- [A helper file that is not a `.ts` file of the folder, or is in a sub-folder, changes no digest] → The README of `scripts` says that a helper is a file of the folder, and that a change of a file in a sub-folder needs a Stop and a Run (D3).
- [A change of a helper file sends `reload` to each script] → It is conservative: no changed script misses its event. A handler of `reload` must not depend on how many reloads come (R4).
- [The watch can miss an event on some file systems (for example a network folder)] → The next change gives a new compare of all digests, so a missed event is recovered at the next save. Stop and Run loads the files.
- [The deltas of this change modify requirements that #843 adds] → "Reconciliation with #843". The archive works only after the archive of #843.
- [Two events for one component at a clear (`reload` and `changed`)] → D6. The tests of Task 4 check the order.

## Migration Plan

1. No step for a person. A product of #843 reloads its scripts with no change of a file. A script with no handler of `reload` gets no call.
2. A script that kept state at module level (against R4) loses it at a reload. The README of `scripts` says this.
3. Rollback: revert the merge commit. No store of persisted data changes.

## Blueprint changes

- `glossary.md`: add **Reload** ("A load of the changed code of the scripts into a construct that runs. It is an input in the record. It keeps the live state and sends `reload`, not `start`."); add `reload` to the term **Event**.
- `concepts.md`: in the section of the update subsystem of #843, a paragraph on the version of the code in the part `update`, the code of each position in a rewind, and the current code after a rewind (D1).
- `designer-guide.md`: how a change of a script reaches a running construct, the line of a failed reload, and the recovery from a fault with a reload and `Resume`.
- `architecture/README.md` and `render.mjs`: the product scripts folder in the container diagram and in the table of the containers; the rows of the product construct process ("watches the product scripts and loads them again when a file changes") and of the Wishem command process.
- **Proposed** items of #839 that this change settles: "A reload of a script is an input in the record, so that a replay knows where the code changed." Question 1 of #839 is settled by D1. #839 is the brief of the owner, so this change does not edit it.

## Open Questions

None for the owner. D1 to D12 change no **Agreed** item. Question #885 holds the network part of the rule of a script, for the scripts of a start and for the reloaded scripts.

## Follow-up

- The finisher adds a comment to #839 with the decision of question 1 (D1).
- The finisher adds a comment to #845: `watchProductScripts`, `attachScripts(hub, { library })`, and the event `reload` are the parts that the workbench construct can use.
- The finisher adds a comment to #875: a replay across processes needs the code of each version in the record or the state (Approaches, 3).
