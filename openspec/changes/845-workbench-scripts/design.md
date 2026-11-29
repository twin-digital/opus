# Design

## Context

See `proposal.md` for the reason. The marker issue #839 gives the decisions of the owner (**Agreed**) and the proposed form of a script (**Proposed**). The issue #845 gives the scope.

This change builds on the plans of #843 (commit `5ef717ed` of the branch `worktree-843-scripts-product-construct`, in apply, not merged) and #844 (commit `a701f720` of the branch `worktree-844-script-reload`, planned, not merged). Each name of #843 or #844 in this file comes from `design.md` of the plan of that issue. Apply of this change starts after both merge.

These are the facts of `main` (commit `178ea425`, with #841 and #842) that shape the design.

- `host-nodejs/src/start-construct.ts`: `startConstruct(options)` reads and checks the model folders, makes the hub with `createStore({ model })` (ID `store`), the store `product` when `--product` is given, and `options.subsystems`, attaches one storage subsystem for each folder (`attachModelFolderStorage`), serves the link with `serveHub`, calls `hub.start()`, and then starts the watch of each storage subsystem. The hub starts after the link server listens.
- `host-nodejs/src/model-folder-storage.ts`: the input subsystem `files` sends `store/replace-model` for a hand edit of a file. The output subsystem `files-writer` writes `state.json` from the part `store` after each applied event. A read after a write finds the same model, so it sends no input. `watch()` starts with a quiet read, so it finds a change that a person saved between the first read and the start of the watch. The storage subsystem has no hook that tells a test that its queue is empty.
- `hub/src/hub.ts`: a model subsystem is a synchronous function `apply(part, input, context)`. An `InputRefusedError` of a new input gives the result `invalid`. Each other error rejects the submit, and the hub keeps its state (the input is not recorded). `hub/rewind` gives no input to a model subsystem: `rewind()` applies the recorded inputs again from the nearest checkpoint, with the same `RecordedInput` objects of the record and their old sequence numbers. A rewind always makes a checkpoint, so a later replay never applies an earlier `hub/rewind` again. `rewind()` has no catch: an error of a replayed input, also an `InputRefusedError`, rejects the submit of the rewind with that error, and the hub keeps its state (the hub test "gives the error of a model subsystem to the sender and changes nothing"). Over the link, the client gets the message of that error. `RecordedInput.source` is the ID of the port that sent the input. `rewindSources` defaults to each input subsystem. The default checkpoint interval is 100, and the default record limit is 100000.
- `workbench-app/scripts/start.ts`: `startWorkbench` calls `startConstruct` with `subsystems: [createConstructList()]` when a product is mounted, attaches the construct manager, starts Vite, and keeps the view types current. `--model` has the default `modelFolder` of `@thrashplay/wishem-workbench`. `holdForTest` holds the start with `WISHEM_TEST_HOLD_START=1` until a signal arrives.
- `workbench-app/src/Page.tsx`: `Page` draws the workbench views with `Renderer` (the app bar), and then `Content` (the product panel and `RunTool`). `RunTool` sends `constructs/send` through the input port of the page and draws the stage with `<Renderer port={stagePort} views={productViews.views} />`, which has no input port, so each view on the stage gets the outcome `not-permitted`. Issue #761 asks for the general inputs of the stage. A view gets only the props of its component and the tools `wishem`, so it cannot read the joined state. `src/outcome-text.ts` gives the text `The workbench refused the change.` for the reason `unknown-type`.
- `workbench-app/scripts/e2e-server.ts`: each server of the browser tests copies its folders at its start, for all tests of the run (`--run`, port 4186, copies the sample product, its views to `.e2e-run-views/`, and, with #843, its scripts to `.e2e-run-scripts/`). The full-page screenshots `workbench-light.png` and `workbench-dark.png` (`tests/workbench.spec.ts`), `product-light.png` and `product-dark.png` (`tests/product.spec.ts`), and `run-paused-light.png`, `run-paused-dark.png`, and `run-narrow-dark.png` (`tests/run.guide.spec.ts`) show the app bar. ESLint ignores `.e2e-*` (`eslint.config.d/50-react.js`). The root `.gitignore` names each copy folder; it is outside `nodejs/wishem/`.
- `renderer-react/src/view-tools.ts`: `createViewTools({ input, component, definition, props })` gives `setField` and `submit`. `sendInput(port, input)` gives one outcome that never rejects. `stubViewTools` records each call.
- `product-build/src/page/ProductPage.tsx`: the page of a product build opens the link with one output subsystem and one input subsystem, and gives the input port to `Renderer`.
- `workbench-archive/src/launcher/new-project.ts`: `writeLayout` copies `modelFolder` to `workbench/model/` of a new project. `project-paths.ts`: `projectPaths(root)` gives `workbenchModel`, `productModel`, `productViews`, and `productCode`.
- The base workbench model has one component type `AppBar` (`ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34`, field `title`, `fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62`) and one entity with the component `c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05`. The view `AppBar.tsx` calls `wishem.setField('title', next)`.
- The machine runs Node.js 24.16. The permission model, its flags, and the missing network flag in Node.js 24 are the facts of D18 of #843. `Atomics.wait` works on the main thread of Node.js. `worker_threads.receiveMessageOnPort` receives a message from a port with no event loop.
- The open issues of the type `Bug` with the label `app:wishem`: none (checked on 2026-11-29).

## Goals / Non-Goals

**Goals:**

- Each **Agreed** item of #839 that is in the scope of #845: the update subsystem in the workbench construct with no clock, the reload of a changed script, `wishem.send(name)` for a workbench view and a product view, a handler write as a change of the authored state with the script as its source, and the test guide with a script that reacts to `changed` and a button that sends a custom event.
- The **Agreed** rule "no network, no file, no secret" for a workbench script, enforced as far as Node.js can enforce it, with tests.
- The rules of the events, the order, the fault, and the reload of #843 and #844 for the workbench construct, with no second implementation of them.
- Each task leaves the branch green.

**Non-Goals:**

- The agent, the wish box, and the component type panel (#870).
- Side effects, writes to a different entity, and new entities from a script (#839, "Not in scope").
- The network part of the rule on Node.js 24. Question #885 holds it. This change gives a script process that serves no link, so on Node.js 25 or later it has no network.
- A restart of the workbench script process while the workbench runs. D4 gives the reason.
- Scripts for the store `product` of the workbench. The scripts of a product run in its product construct (#843).
- `wishem start` with scripts. The command keeps its options.
- `wishem.send` in PixiJS views and in Godot views. Only React views get the tool.
- The general inputs of the stage (#761). The stage sends only `update/send`.
- Code as state (#875) and undo of a change of the code.

## What this change takes from #843 and #844

The implementer checks each interface against the code of `main` after both merge. Where a name differs, the code of `main` wins and the report says so.

| Interface (change)                                                                                                                                                         | Use in this change                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `createUpdate({ store, scripts })`, `UpdateOptions`, `UPDATE_ID`, `UPDATE_START` (#843, D6, D8, D15)                                                                       | D2: the script process runs it; Task 4 splits it                                   |
| `UpdatePart`, `ScriptFault`, `MissedEvents`, `StoreWrite` with `script` on each write (#843, D6, D10, D15)                                                                 | D9: the source of a change; D6: the fault in the page                              |
| The rule of the events in one function, `started`, `begun`, and the clear of a held fault (#843, D7, D10)                                                                  | `update/send` and `update/resume` use the same rule; no second copy                |
| `attachScripts(hub)`, `ScriptsPort.onFault`, the pause at a fault, the start after a clear (#843, D8, D10)                                                                 | D6: no pause without a part `time`; D10: the port gets `reloaded`                  |
| `LoadedScript`, `ScriptSource`, `checkScripts`, `loadScripts`, `readScriptSources`, `errorText`, `createLookups`, `createRandom`, `Script`, `Handler` (#843, D1 to D5, D9) | D7: the custom names; the script process loads and checks the folder               |
| A custom key of the default export is kept and gets no call (#843, D4)                                                                                                     | D7 gives it its call                                                               |
| `scriptProcessOptions(folder, { link })`, `ScriptProcessOptions`, the read paths, the empty environment, `--allow-net` for a link on Node.js 25 or later (#843, D18)       | D11: the flags of the workbench script process, with `link: false`                 |
| `generateScriptTypes`, `generate --scripts` of `workbench-app`, `.script.gen.ts` files (#843, D2, Task 2)                                                                  | D12: the generated types of the workbench scripts; Task 2 makes `Handlers` generic |
| The option `holdScriptsStart` of the product construct, and its test with the hold (#843, D8)                                                                              | The same hold point for the workbench (D5)                                         |
| The fault line `the script <name> failed at the event <event>: <message>` (#843, D10, #675)                                                                                | D13: the same line in the workbench terminal                                       |
| `core/src/prop-names.ts`: `newPropMap`, `mappedProps` (#843, D3)                                                                                                           | The generator writes the prop map of `AppBar.script.json`                          |
| `ScriptSet`, `createScriptLibrary`, `changedScripts`, `loadScriptSet`, `readScriptDigests` (#844, D3, D4)                                                                  | D10: the script process keeps the library and the digests                          |
| `watchScripts`, `watchProductScripts(folder, port, current, options)`, `ScriptsScan`, `onScan` (#844, D9)                                                                  | D10: the script process runs the scan and the watch                                |
| `update/reload`, `update/reload-failed`, `version`, `digest`, `reloadError`, `missed.reloaded`, the rewind rule, and the replay rule (#844, D1, D5, D6, D8)                | D10: the same inputs and the same part in the workbench construct                  |
| `ScriptsPort.reload(set)`, `ScriptsPort.reloadFailed(message)`, the wait for `update/start`, and the check after a rewind (#844, D7)                                       | D10: Task 4 adds `reloaded(version, digest, changed)`; the rest stays              |
| The lines `the scripts are loaded again (version <n>): <names>` and `the scripts cannot be loaded again: <message>` (#844, D9, D12)                                        | D13: the same lines in the workbench terminal                                      |

## Reconciliation with #843 and #844

Each delta spec of this change is written against `main`. `openspec validate --strict` passes now. The archive of this change works only after the archives of #843 and #844. The lead agent compares each row again after both merge, and before Task 1.

| Requirement                                                                                   | #843              | #844       | This change                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------- | ----------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/script-contract`: "The default export of a script holds its handlers"                | Added             | Modified   | Modified: the text of #844 with the handlers of a custom name. The reconciliation takes the text of #844 after the merge and keeps only the custom-name clauses                                                                                                                                                                                             |
| `scripts/script-contract`: "The generator writes a type of the props of each script"          | Added             | No         | Modified: the generic type `Handlers<Custom>`. The reconciliation takes the text of #843 after the merge and keeps only that change                                                                                                                                                                                                                         |
| `update/update-subsystem`: "The two subsystems of the update declare the same input types"    | Added             | No         | Modified: the text of #843 with `update/reload` and `update/reload-failed` (an added requirement of #844 declares them) and `update/send` and `update/resume`, and one new scenario. The reconciliation takes the text of #843 after the merge and keeps only the added input types                                                                         |
| `update/update-subsystem`: "A held fault stops the handlers until the time runs again"        | Added             | No         | Modified: the text of #843 with each scenario. The fault does not refuse `update/reload` and `update/reload-failed` (#844, "A held fault holds the reload event") and `update/resume`, refuses `update/send`, and `update/resume` also clears it. Two new scenarios. The reconciliation takes the text of #843 after the merge and keeps only these changes |
| `update/update-subsystem`: the other requirements of this change                              | Other ones        | Other      | Added only                                                                                                                                                                                                                                                                                                                                                  |
| `update/update-subsystem`: "The scripts port starts the scripts and pauses at a fault" (#843) | Added             | No         | Not edited. Two added requirements narrow it: no pause without a part `time`, and the start after a rewind to a position before the start (also in a product construct, D9)                                                                                                                                                                                 |
| `host-nodejs/server`, `host-nodejs/model-folder`                                              | No                | No         | Added only: the hooks of `startConstruct` (server) and `onIdle` (model folder). #843 changes only `host-nodejs/cli`                                                                                                                                                                                                                                         |
| `architecture/diagrams`: "The container diagram of the runtime units"                         | Modified          | Modified   | Modified: the text of `main` with two new scenarios, as #844 does. The reconciliation merges the scenarios of the three changes                                                                                                                                                                                                                             |
| `architecture/diagrams`: "The component diagram of the workbench process"                     | Modified          | No         | Modified: the text of `main` with two new scenarios. The reconciliation merges the scenarios of #843 (the scenario "The start script checks the product code" changes there)                                                                                                                                                                                |
| `workbench/stage`                                                                             | Modified (one)    | No         | Added: one new requirement, so no overlap                                                                                                                                                                                                                                                                                                                   |
| `workbench/start`                                                                             | Modified, removed | No         | Added: two new requirements, so no overlap                                                                                                                                                                                                                                                                                                                  |
| `distribution/project`                                                                        | Modified (three)  | No         | Added: two new requirements. The reconciliation checks that the list of files in "One command makes a new project" (#843) names `workbench/scripts/` or does not contradict it                                                                                                                                                                              |
| `renderer-html/views`, `renderer-html/renderer`                                               | No                | No         | Modified from `main`: "A view gets the tools to send inputs" and "The renderer sends an input only for a view"                                                                                                                                                                                                                                              |
| `distribution/product-page`, `design-system/component-catalog`                                | No / Other ones   | No / Other | Added only                                                                                                                                                                                                                                                                                                                                                  |

## Approaches

The scripts of the workbench must run with the rules of #843: no network, no file, no secret. The workbench process serves the page and the link, and reads and writes the files of the project, so the code of a script cannot run in it. Four ways were considered.

1. **Handlers in the workbench process, under the rule of the author only.** Rejected: the **Agreed** rule of #839 then holds for no process, and a script of the agent (#870) can read the project and the secrets of the workbench process.
2. **A script process that calls back through the hub (selected: the update subsystem runs in the script process, and the workbench process holds a proxy).** One synchronous call for each input. The process runs `createUpdate`, so the rules of the events, the library of versions, and the fault of #843 and #844 stay in one place.
3. **A script process that sends its writes as inputs of its own.** An input subsystem calls the script process after each applied event, and submits the writes of the handlers as separate inputs. Rejected: a write then comes after its event, a replay of the record does not run the handlers (D6 of #843 rejected this for the product), and the record holds a state that is not a function of the first inputs.
4. **One process for each call (`spawnSync`).** Rejected: each call starts a Node.js process and loads the folder, which takes much more time than an input of the designer should, and the process cannot keep the versions of the code of #844.

Two ways to make the synchronous call were considered.

1. **A worker thread that holds the child process, and `Atomics.wait` on the main thread (selected).** The main thread posts the call to the worker, waits on a shared flag, and reads the answer with `receiveMessageOnPort`. The worker owns the IPC channel of the child, so the channel works while the main thread waits.
2. **A synchronous read of a pipe of the child.** Rejected: Node.js has no supported synchronous read of the pipe of a child process, and a named pipe needs a different code for each operating system.

## Decisions

Each decision here is a decision of the planner, not of the owner. None is **Agreed**. The **Agreed** items of #839 bind each decision.

### D1. The workbench construct has the update subsystem, no clock, and no part time

`startConstruct` gets the options `wrapStore` and `onStart` (D5). The workbench construct has the model subsystems `update` and `store` in place of `store`, then `product` (when a product is mounted) and `constructs`. It has no `time` subsystem, no clock, and no `time/advance`. The update subsystem refuses `time/advance` when the joined state has no part `time` (#843), so a client that sends it gets `invalid`. The workbench has the part `update` only when it has scripts (D12).

- Alternative: a `time` subsystem that never ticks. Rejected: **Agreed** says "The workbench construct has no clock, so it has no `time/advance`", and a part that never changes shows a run state that does not exist.

### D2. The update subsystem runs in the script process; the workbench process holds a proxy

The workbench script process imports the code files of the folder and runs `createUpdateSubsystem({ store, library })` of `update` (Task 4 splits `createUpdate`, so that the process can run the update subsystem alone). The workbench process holds a model subsystem `update` that is a proxy: its `apply(part, input, context)` sends one call to the process (D3) and gives the answer. The workbench process also holds the wrapped store `createWritesStore(store)`, which applies the input of the store and then the `writes` of the part `update`. The proxy declares the input types that the real subsystem declares: the process sends the list at its start.

- Alternative: the handlers are proxies and the update subsystem stays in the workbench process. Rejected: a handler gets a context with closures (`entity`, `components`, `random`) that cannot cross a process boundary, and the update subsystem calls many handlers for one input, so one input costs many calls and the process needs the model for each one.
- Alternative: run the whole hub of the workbench in the script process. Rejected: the page, the storage, and the construct manager need the hub in the workbench process.

### D3. One synchronous call for each input

`callSync(request, limitMs)` posts the request to the bridge worker (a `MessagePort` that the worker owns on the other side), calls `Atomics.wait` on a shared flag with the limit, and reads the answer with `receiveMessageOnPort`. The worker forks the script process (with the flags of D11), relays each request over IPC, and sets the flag when the answer comes. The request holds the part `update`, the recorded input, and the parts `store` and `time` of the joined state, and no other part: the script process never gets the part `product`, the part `constructs`, or a link address. The part `time` is in the request only when the joined state has it; the workbench construct has none (D1). The spec and the tests say "the parts `store` and `time` when they exist, and no other part". The answer is `part`, `same` (the proxy then gives the same part object), `refused` with problems (the proxy throws `InputRefusedError`), or `error` with a message (a bug of the process, which the proxy treats as a failure of the process, D4). The bridge worker relays only the first answer with the `id` of the pending call, and drops each other answer (D11). The limit of a call is 5 seconds (option `callTimeoutMs`). The limit of the start is 20 seconds (option `startTimeoutMs`).

The main thread of the workbench process does not run while it waits, so the link, the page server, and the construct manager wait too. A handler is a pure function of a small model, so one call takes about one millisecond (Task 1 measures it). The 5 seconds are the worst case of a handler that does not end.

- Alternative: an asynchronous call, with the hub waiting for the answer. Rejected: a model subsystem is synchronous, and the hub applies one input at a time.
- Alternative: a limit that the process sets with a timer. Rejected: a handler that does not end blocks the event loop of the process, so no timer in it fires.

### D4. A process that does not answer or that ends holds the scripts; no restart

When a call takes longer than its limit, when the script process ends, or when it answers `error`, the host kills the process with `SIGKILL`, and its state becomes `down` with a message (`The workbench script process did not answer in 5 seconds.` or `The workbench script process ended with the exit code 3.`). The host never starts the process again. From then on, the proxy makes no call.

**The kept answers.** The proxy keeps the answer (`part` or `same`) of each input that it applies, in a `WeakMap` keyed by the `RecordedInput` object that the hub gives. A replay of `hub/rewind` gives the same objects of the record with their old sequence numbers (Context), so after the failure the proxy finds each replayed input in the map and gives its kept answer with no call. The state before a recorded input in a replay is the state before it in the first run, so the kept answer is the answer that the process would give. Thus a rewind to each position of the record works after the failure, before or after the position of the failure, and gives only states that the scripts made (R3, **Agreed**). An input that the hub refuses is never in the record, and the record limit drops old inputs, so the garbage collector removes those entries: the map holds at most the inputs of the record. While the process runs, the proxy calls the process also for a replayed input, so a rewind runs the handlers again (D9).

**A new input after the failure.** The proxy first looks in the map. An input that is not in the map, with a sequence number equal to or greater than the highest sequence number that the proxy answered, is a new input (a refused input gives its number again to the next input, so the number can be equal). For it, the proxy gives a part with the fault `{ script: 'workbench scripts', event: <type>, entity: '', component: '', message, seq }` (or the held fault of an earlier input), with `writes: []`, and the wrapped store applies the input of the store. The proxy keeps this answer too. The proxy refuses a new `update/send` or `update/resume` with `InputRefusedError` (`The workbench script process is not running. Restart the workbench.`), so the hub gives `invalid` and records nothing.

**A replayed input with no kept answer.** It cannot occur while the hub gives the objects of its record. If it occurs (an input that is not in the map, with a sequence number less than the highest sequence number that the proxy answered), the proxy throws `InputRefusedError` with the same problem. The hub does with it what it does with each error of a replayed input: the submit of the rewind rejects with that error, and the state does not change (Context).

When the host goes down, `attachScriptHost` closes the scripts port (D13). The port then sends no `update/start` and no `update/reload` after a rewind, and calls no fault listener. The line of the failure comes from `onDown`.

The designer can still edit the workbench: a fault never refuses an input of the store (D6). The designer restarts the workbench to run scripts again. A handler that does not end is a bug of the script, as in a product construct (#843: the construct becomes `failed` and the designer presses Stop and Run); the workbench has no Stop and Run for its own scripts in this change.

- Alternative: start the process again at `update/resume`. Rejected for this change: the new process has a library with one version, and the part `update` holds a version number of the old library. The new process then needs a first version number from the part, a rule for a missing earlier version, and a rule for the held events of scripts that it cannot compare. #875 (code as state) gives the reload of a script from the state, and a restart then needs no library of the old process. The owner can ask for the restart as a feature of its own.
- Alternative: refuse each input after the failure. Rejected: the designer could not rename the title, and could not correct the model, so the workbench would hold itself.
- Alternative: refuse each input whose sequence number is not greater than the last one that the proxy applied while the process ran. Rejected: a replay gives the old sequence numbers, so this refuses each rewind after the failure, also a rewind to a later position, and the hub rejects the submit with an error, not with `invalid`.
- Alternative: a change of the hub, so that an `InputRefusedError` in a replayed input gives `invalid`. Rejected: it changes `hub` for one caller, and the kept answers make each rewind work.
- Alternative: key the kept answers by the sequence number. Rejected: an input that the hub refuses uses the same sequence number as the next input, so the proxy cannot know which answer the record holds. The `RecordedInput` object of the record is unique.

### D5. startConstruct gets `wrapStore` and `onStart`, and the link serves after `onStart`

`wrapStore(store)` gets the store `store` and gives the list that replaces it; the last subsystem has the ID `store`.

When `onStart` is given, `startConstruct` calls `hub.start()`, then calls `onStart(hub)` in the same task and waits for it, then serves the link with `serveHub`, and then starts the watch of each storage subsystem. Thus no client of the link and no hand edit can send an input before `onStart` ends, and the first input of the record is `update/start`. A hand edit that a person saves while `onStart` runs comes after it: the watch starts with a quiet read (Context). With no `onStart`, the order of `main` stays: serve, start, watch. A rejection of `onStart`, or a failure of `serveHub` after `onStart`, stops the hub, closes the storages and each server that the start opened, and rejects `startConstruct` with that error.

`startWorkbench` passes `wrapStore: (store) => [host.update, createWritesStore(store)]` and an `onStart` that calls `attachScriptHost(hub, host)` and waits until `update/start` is applied. When no hold is given, `attachScriptHost` attaches the scripts port and the port submits `update/start` in the task of `onStart` (synchronously, before `attachScriptHost` returns its promise). The option `holdScriptsStart` (a promise; only tests give it) makes the port wait for the promise before it sends `update/start`. While it waits, the link does not serve, so a test that connects gets `ECONNREFUSED`. It is the hold point of the tests of a hand edit and of a reload during the start (#843 has the same option for a product construct). The storage subsystem gets the option `onIdle`, which tests give: it is called each time the queue of reads and writes becomes empty. It is the known event of the tests of a write and of the read after it.

- Alternative: `startWorkbench` attaches the scripts after `startConstruct` returns. Rejected: the watch of the storage and a client of the link can then send an input before `update/start`, and the record would not start with it.
- Alternative: serve the link before `hub.start()`, as `main` does, and require only a synchronous submit of `update/start`. Rejected: with `holdScriptsStart`, a client input then comes before `update/start`, and a later change that makes `onStart` wait for a different thing breaks the order with no failing test.
- Alternative: `startConstruct` knows about scripts. Rejected: `host-nodejs` uses no script and no update code, and the two hooks serve other callers.

### D6. A fault holds the scripts, and the designer presses Resume

The update subsystem of #843 holds a fault, runs no handler, and applies each input of the store while it holds one. The workbench construct keeps this. There is no clock to pause, so the scripts port sends no pause (Task 3: it sends `time/set-running` only when the joined state has a part `time` with `running` `true`). The hub refuses `update/send` while a fault is held. The input `update/resume` (Task 3) clears the fault and `missed` with the rules of the clear of #843 (D7, D10): the held `disable`, `enable`, `start`, and `changed` events come in the model order, with the code that the part names, and the held `reload` of #844 comes first (#844, D6). A fault of a handler of the clear gives a new fault. A construct with a clock accepts `update/resume` too (it clears the fault and leaves the time as it is); the run controls of #843 keep `time/set-running`.

The page shows the fault in a callout with the button `Resume` (D14). The reload does not clear the fault (#844, D6): the designer corrects the script, the reload loads it, and `Resume` continues with the new code (**Agreed**: "The designer corrects the script, the reload loads it, and the designer continues the construct").

- Alternative: one input for both, `time/set-running` with `running` `true`, in a construct with no clock. Rejected: it names a clock that does not exist, and a client could then start a part `time` by mistake.
- Alternative: refuse each input of the store while a fault is held. Rejected: the app bar is the designer's way to edit the workbench, and the designer must be able to edit while a script of the workbench fails.

### D7. `update/send` and the custom names

The input `update/send` has the payload `{ component, name }` (Task 2 puts `SEND_INPUT` and `SendPayload` in `scripts`, so a renderer can use them with no dependency on `update`). A custom name has the form `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$` and is not an event name (`isCustomEventName`). `checkScripts` fails a handler key that is a function and is not an event name or a custom name (`Count.ts: the handler name "Reset_Title" is not correct. A custom name has lowercase letters, digits, and hyphens.`), so a wrong name is an error of the load and not a handler that never runs. The update subsystem refuses an `update/send` for these causes: a payload that is not correct, a component that is not in the model, a disabled component or entity, `begun` `false`, a held fault, a component type with no script, and a script with no handler of that name. It refuses and does not accept-and-ignore, because a refusal gives the designer a reason, and the refusal depends only on the part `update` and the model, so a replay refuses the same inputs and the record never holds them. The handler runs for that one component with the event `{ type: name }`, `random()` of the sequence number of the input, and the lookups of the model. Its writes follow D6 of #843. The input sends no `changed` or other event to another component, because it changes no field by itself.

`Script<P, Custom extends string = never>` gets the members of the custom names. The generated type is `Handlers<Custom extends string = never> = Script<Props, Custom>`, and `AppBar.ts` has `satisfies Handlers<'reset-title'>`. A name that the argument does not list is a type error.

- Alternative: an index signature in `Script` for each name. Rejected: the handlers of the events have their own context types, and one index signature must accept all of them.
- Alternative: a payload in `update/send` (`send(name, data)`). Rejected: **Agreed** gives `wishem.send(name)`; a payload gives a handler data that is not in the model, and a later change can add it.

### D8. Which inputs send `changed` in the workbench construct

The rule of #843 (D7) compares the model before and after the input of the store. In the workbench construct this means: `store/set-field`, `store/clear-field`, the list inputs of the store, and `store/replace-model` send `changed` for each live component whose mapped field changed. `store/replace-model` is the input of a hand edit of `state.json` (the source `files`), so a hand edit sends `changed` too. This is **Agreed**: "`changed`: When an input changes a field of the component". A write of a handler sends no `changed` (**Agreed**), so the write of `renames` by `AppBar` does not loop. The write of the storage subsystem and the read after it send no input (D9).

### D9. The source of a change, the record, undo, and the writer of the model files

A handler write is not an input of its own (D6 of #843). The record holds the input of the event with its own source (`page-input`, `files`, `scripts`). The part `update` after that input holds each write with the name of its script. `scriptWrites(part)` of `update` gives each write with `script`, `component`, `field`, and `value`, so a reader of an applied event gets the script as the source of the change (**Agreed**, #839: "The source of such a change is the script"). The workbench prints one line for each write (D13). #711 (the provenance in the authored state) stays open: the model holds no source.

- **The record.** It holds the event and no write. A replay runs the handlers again with the code of the version of each position (#844, D1). The script process keeps each version.
- **Undo.** The undo of the workbench is `hub/rewind`. A rewind restores the part `store` and the part `update` of the target, so the writes of a handler go with their input: the designer cannot undo a write of a script by itself, and a step back before an event removes the event and its writes. A rewind to a position before `update/start` gives `begun` `false`, and the scripts port sends `update/start` again (Task 3), so the scripts run after an undo of everything. The rule is in the shared scripts port, so a product construct gets it too: a step back of `play` to a position before `update/start` makes the port of the product construct send `update/start` again, and the next tick runs the handlers. Task 3 tests it in a hub with a part `time`. While the process runs, a rewind runs the handlers again in the script process, so a rewind is as fast as the number of inputs after the nearest checkpoint (at most 100 on `main`). After a failure of the process, the proxy gives the kept answers (D4), and a rewind makes no call.
- **The writer of the model files.** `files-writer` writes `state.json` from the part `store` after each applied event, as for each other change. It does not know the source. The read of the file after the write finds the same model and sends no input. Task 12 tests this with the hook `onIdle`.

### D10. The reload in the workbench construct

The script process holds the library of #844 and runs the watch and the scan: `watchProductScripts` with a port adapter in place of the real port. The adapter adds a changed set to the library (`changedScripts`), and sends a `scan` message to the workbench process with the new version, the digest, and the changed names, or the message of a failed load. The workbench process (`attachScriptHost`) receives the message and calls `port.reloaded(version, digest, changed)` or `port.reloadFailed(message)` of the scripts port. Task 4 adds `reloaded`: it sends `update/reload` for a version that a host already added to its library, after `update/start` (the rule of #844, D7), and keeps the state that the check after a rewind uses. `reload(set)` of #844 becomes `library.add(set)` and then `reloaded`. A rewind finds the part `update` at an earlier version, and the port sends `update/reload` with the last version before an input of a timer (#844, D7); the script process has each version, so this works. The lines are the lines of #844 (D13). `holdScriptsStart` holds `update/start`, so a test changes a file during the start and waits for `onScan`, the known event of the watch (#844).

- Alternative: the scan in the workbench process, with the process only loading. Rejected: the digests, the library, and the load are then in two processes. With the scan in the script process, the process that runs the code also reads the files, so the digest of a version is the digest of the code that runs, and one place keeps the versions.

### D11. The reach of a workbench script

The workbench script process is a fork with the options of `scriptProcessOptions(folder, { link: false })` of #843: `--permission`, `--allow-fs-read` for each package folder of its code and for the scripts folder, no write, no child process, no worker thread, no addon, no WASI, no inspector, and an environment that holds no variable of the workbench process. The `link: false` choice means no `--allow-net` on Node.js 25 or later, so the process has no network there. Node.js 24 has no flag for the network, so a workbench script can open a connection there. This is the status of #885, with one difference from the product construct: the script process serves nothing, so the full rule needs only the Node.js version and no isolation work later. The IPC channel to the workbench process is an open file descriptor, which the permission model does not close; the READMEs say so, with the other limits of #843 (D18): the model is not a boundary against code that attacks, and a symbolic link leaves a read path. The model folder and the project files of the person are not in the read paths, so a workbench script cannot read them. A script sees only the parts `store` and `time` (D3), so it does not see the product model.

The bridge worker thread is in the workbench process and has no limit. It handles only JSON of the protocol and runs no script.

The reply of the script process is trusted. The bridge relays only the first answer with the `id` of the pending call, and drops each other answer. But a handler can call `process.send`, so it can forge an answer (for example writes to a different component of its type, or a different `script` name), a `scan` message, or a `line` message before the real answer. This breaks the rule that a handler writes only the fields of its own component, and the source of the change (D9). It gives no file, no network, and no secret. A forged `scan` with a version that the process did not load gives an `update/reload` that the update subsystem refuses (#844). The permission model is not a boundary against code that attacks (#843, D18), and the READMEs of `construct-manager` and `workbench-app` say so.

- Alternative: the proxy checks that each write names a component of the type of its script. Rejected: the proxy then needs the map of the scripts to the component types for each version, and a forged answer can still write a different component of the same type.

- Alternative: the same process, with a loader hook that denies `node:fs`. Rejected for the reasons of #843 (D18).

### D12. The scripts folder, the first script, and the options

`@thrashplay/wishem-workbench` has the folder `scripts/` and the export `scriptsFolder`. The folder has `AppBar.ts`, `AppBar.script.json`, and `AppBar.script.gen.ts` (the generator writes the last one). The definition of `AppBar` gets the field `renames` (`number`, `fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45`); `state.json` stays the same (no value). The script:

```ts
import type { Handlers } from './AppBar.script.gen.js'

export default {
  changed: ({ renames }, { event }) => (event.props.includes('title') ? { renames: (renames ?? 0) + 1 } : undefined),
  'reset-title': () => ({ title: 'Wishem' }),
} satisfies Handlers<'reset-title'>
```

The `start` script of `workbench-app` gets `--scripts <folder>` and `--no-scripts`. With no `--model` and no `--scripts`, the folder is `scriptsFolder`. With `--model` and no `--scripts`, there is no script: a script is written against a model, and the tests and the guides that give a copy of the model keep their behavior. `wishem new` copies `scriptsFolder` to `workbench/scripts/`, and `wishem workbench` gives the folder to the start script when it exists. A project of an earlier version keeps its model and has no workbench scripts. A script whose component type the model does not define never gets an event (D17 of #843).

- Alternative: a default for each model. Rejected: a model of a test would run a script that it did not choose.
- Alternative: a script in the app bar view. Rejected: a view is a pure function of its props, and a script is the code that changes the state.

### D13. The terminal lines

| Line                                                                                                            | When                                         |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `wishem: scripts <absolute path>`                                                                               | After the line of the model folder           |
| `wishem: workbench scripts run in the process <pid>`                                                            | After the script process loads the folder    |
| `wishem: scripts: <line>`                                                                                       | A line that a script writes                  |
| `wishem: the script <name> failed at the event <event>: <message>`                                              | A new fault                                  |
| `wishem: the script <name> set <label> of <component ID> (input <seq>, <type>)` (`cleared` for a cleared field) | A write of a handler, not after `hub/rewind` |
| `wishem: the scripts are loaded again (version <n>): <names>`                                                   | A reload that adds a version                 |
| `wishem: the scripts cannot be loaded again: <message>`                                                         | A failed reload                              |
| `wishem: the workbench scripts stopped: <message>. Restart the workbench to run scripts again.`                 | The script process failed (D4)               |
| `wishem: the workbench scripts are not correct: <message>`                                                      | The start failed                             |

`attachScriptHost` prints the fault, write, and reload lines from the applied events and the scan messages. It prints each fault one time (`ScriptsPort.onFault` calls its listener for a new `seq` only). When the host goes down, it prints the line of the failure from `onDown`, and closes the scripts port (D4), so the fault part of the proxy gives no fault line.

### D14. The page: the callout, the button, and the stage

**The callout of a fault** (UI section). `Page` reads the part `update` of the workbench port and draws the callout between the workbench views and `Content`. **The button `Reset title`** in the app bar calls `wishem.send('reset-title')`. The view `views/AppBar.tsx` always gives `onResetTitle`, so the button shows also in a workbench with no scripts: a view gets only its props (Context) and cannot see whether the joined state has a part `update`. In a workbench with no scripts, no subsystem declares `update/send`, so the hub gives `unknown-type`, and the line below the bar says `The title is not reset. The workbench refused the change.` (`outcomeText`). The screenshots that show the app bar change (UI).

- Alternative: hide the button when the joined state has no part `update`. Rejected: the view then needs a new prop or a new tool that gives the joined state, and a view is a pure function of its component. **The stage input.** `RunTool` gives its `Renderer` an input port that accepts only `update/send`, and sends it as `constructs/send` for `play` through the page input port. It waits for the result of the construct manager with `waitForSend` (the code that the controls use) and gives the outcome of that result. A field input from a view on the stage is still `not-permitted`. #761 (the general inputs) stays open.

A product view of a product build needs no change: its page already gives the input port of its link to `Renderer`, so `wishem.send` reaches the construct process, which has the update subsystem of #843.

- Alternative: the stage link gets an input subsystem. Rejected: the page would then hold two input paths to `play`, and the construct manager would not see the input (**Agreed**: only the construct manager rewinds a construct, and the record of `play` holds the inputs of the manager).

### D15. The stop and the processes

The stop order of `startWorkbench`: the keeper, the construct manager, the links, the page server, the construct (the hub stops), then the script host (a `close` message to the process, then `SIGKILL` after 5 seconds, then the worker thread ends). The IPC channel disconnects when the workbench process ends with `SIGKILL`, and the script process ends on `disconnect`. A signal during the start of the script process stops the start: the hold point is `WISHEM_TEST_HOLD_SCRIPT_HOST=1`, which `start.ts` reads (only tests set it), and it holds the start after the fork and before the wait for `ready` until a signal arrives. The variable `WISHEM_TEST_SCRIPT_HOST_START_LIMIT_MS` gives the limit of the start for the test of a code file that does not end.

## Interfaces

`@thrashplay/wishem-scripts` (root entry, no Node.js API):

```ts
export const SEND_INPUT = 'update/send'
export interface SendPayload {
  readonly component: Id
  /** A custom name. */
  readonly name: string
}
/** `true` for a name of the form `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$` that is not an event name. */
export const isCustomEventName: (name: string) => boolean

export interface CustomEvent<Name extends string = string> {
  readonly type: Name
}
export interface ScriptContext<E extends ScriptEvent | CustomEvent = ScriptEvent> extends Lookups {
  // … the members of #843
}
export type Script<P = Record<string, PropValue>, Custom extends string = never> = {
  // … the six handlers of #843 and #844
} & { readonly [Name in Custom]?: Handler<P, CustomEvent<Name>> }
```

`@thrashplay/wishem-update`:

```ts
export const UPDATE_SEND = SEND_INPUT
export const UPDATE_RESUME = 'update/resume'

/** The update subsystem alone (ID `update`). `createUpdate(options)` is `[createUpdateSubsystem(options), createWritesStore(options.store)]`. */
export const createUpdateSubsystem: (options: UpdateOptions) => ModelSubsystem<UpdatePart>
/** The wrapped store: the input of the store, and then the `writes` of the part `update`. It needs no script. */
export const createWritesStore: (store: ModelSubsystem<Model>) => ModelSubsystem<Model>

export interface ScriptWrite {
  readonly script: string
  readonly component: Id
  readonly field: Id
  /** `undefined` for a `clear-field` write. */
  readonly value: FieldValue | undefined
}
export const scriptWrites: (part: UpdatePart) => readonly ScriptWrite[]

export interface ScriptsPort {
  // … `onFault`, `close` (#843), `reload`, `reloadFailed` (#844)
  /** Sends `update/reload` for a version that a host added to its library. After `update/start`. */
  reloaded(version: number, digest: string, changed: readonly string[]): Promise<ReloadResult>
}
```

`@thrashplay/wishem-construct-manager/node`:

```ts
export interface ScriptHostOptions {
  /** The absolute path of the scripts folder. */
  folder: string
  /** Default 5000. */
  callTimeoutMs?: number
  /** Default 20000. */
  startTimeoutMs?: number
  /** Gets each line that the script process writes to its standard output or standard error. Default: `console.log`. */
  onLine?: (line: string) => void
  /** For tests: the start waits for this promise after the fork and before `ready`. */
  holdStart?: Promise<void>
  /** The options of #844. */
  quietMs?: number
  warnEvery?: number
  /** The inputs of `scriptProcessOptions`. */
  nodeVersion?: string
  platform?: NodeJS.Platform
}

export interface HostScan {
  /** The new version, when the scan added one or cleared a failed load. */
  version?: number
  digest?: string
  changed: readonly string[]
  /** The message of a failed load. */
  error?: string
}

export interface ScriptHost {
  readonly pid: number
  /** The proxy: a model subsystem with the ID `update`. Its `apply` makes one synchronous call (D3), and keeps each answer for a replay after a failure (D4). */
  readonly update: ModelSubsystem<UpdatePart>
  readonly state: 'running' | 'down'
  /** The message of the failure, when `state` is `down`. */
  readonly failure: string | undefined
  onScan(listener: (scan: HostScan) => void): () => void
  onDown(listener: (message: string) => void): () => void
  /** Sends `close`, then `SIGKILL` after 5 seconds, and ends the worker thread. Gives the same promise on each call. */
  close(): Promise<void>
}
/** Rejects with a `ScriptError` (a load that failed), or with an `Error` for a start that did not end in the limit. */
export const startScriptHost: (options: ScriptHostOptions) => Promise<ScriptHost>

export interface AttachScriptHostOptions {
  onLine?: (line: string) => void
  /** For tests: called when a scan message arrives, before its input is submitted. `submitted` is the submit. */
  onScan?: (scan: HostScan & { submitted?: Promise<unknown> }) => void
  /** For tests: `update/start` waits for this promise. */
  holdScriptsStart?: Promise<void>
}
export interface AttachedScriptHost {
  readonly port: ScriptsPort
  close(): void
}
/**
 * Attaches `attachScripts(hub)`, connects the scan messages and the failure of the host to it, and prints the lines of D13.
 * With no hold, the port submits `update/start` before this function returns. Resolves after `update/start` is applied.
 * Closes the port when the host goes down.
 */
export const attachScriptHost: (
  hub: Hub,
  host: ScriptHost,
  options?: AttachScriptHostOptions,
) => Promise<AttachedScriptHost>
```

The synchronous call (`construct-manager/src/script-host/call-sync.ts`, not exported):

```ts
type CallResult<Reply> =
  | { readonly kind: 'reply'; readonly reply: Reply }
  | { readonly kind: 'timed-out' }
  | { readonly kind: 'ended'; readonly code: number | null; readonly signal: string | null }
interface Bridge<Request, Reply> {
  /** Posts the request to the worker, waits with `Atomics.wait` for at most `limitMs`, and reads the answer with `receiveMessageOnPort`. */
  callSync(request: Request, limitMs: number): CallResult<Reply>
  /** Gets each message of the child that is not the answer of a call (`ready`, `scan`, `line`). */
  onMessage(listener: (message: Reply) => void): () => void
  /** Ends the child and the worker thread. Gives the same promise on each call. */
  close(): Promise<void>
}
/** Starts the bridge worker thread, which forks `modulePath` with `execArgv` and `env`. */
const startBridge: <Request, Reply>(options: {
  modulePath: string
  execArgv: readonly string[]
  env: NodeJS.ProcessEnv
}) => Bridge<Request, Reply>
```

The protocol between the workbench process and the script process (`construct-manager/src/script-host/protocol.ts`, not exported):

```ts
type HostRequest =
  | {
      id: number
      type: 'apply'
      part: UpdatePart
      input: RecordedInput
      state: { store: Model; time?: unknown }
    }
  | { type: 'close' }
type HostReply =
  | { type: 'ready'; initial: UpdatePart; inputs: readonly string[]; pid: number }
  | { type: 'start-failed'; message: string }
  | { id: number; type: 'part'; part: UpdatePart }
  | { id: number; type: 'same' }
  | { id: number; type: 'refused'; problems: InputProblem[] }
  | { id: number; type: 'error'; message: string }
  | ({ type: 'scan' } & HostScan)
  | { type: 'line'; text: string }
```

`@thrashplay/wishem-host-nodejs`:

```ts
export interface ConstructOptions {
  // … the options of `main`
  /** Replaces the store `store`. The last subsystem of the list has the ID `store`. */
  wrapStore?: (store: ModelSubsystem<Model>) => readonly ModelSubsystem[]
  /**
   * Runs in the task of `hub.start()`. When it is given, the link serves and the watch of each storage subsystem
   * starts only after it ends. A rejection stops the start.
   */
  onStart?: (hub: Hub) => void | Promise<void>
}
export interface ModelFolderStorageOptions {
  // … the options of `main`
  /** For tests: called each time the queue of reads and writes becomes empty. */
  onIdle?: () => void
}
```

`@thrashplay/wishem-renderer-react`:

```ts
export interface ViewTools<Values extends object = Readonly<Record<string, FieldValue>>> {
  // … `setField`, `submit`
  /** Sends `update/send` with the ID of the component of the view and `name`. A name that is not a custom name gives `invalid`, with no input. */
  send(name: string): Promise<InputOutcome>
}
export type ViewToolsCall =
  | { readonly kind: 'send'; readonly name: string }
  | // … the calls of `main`
```

`@thrashplay/wishem-workbench`: `export const scriptsFolder: string`.

`@thrashplay/wishem-workbench-app` (`scripts/start.ts`): `WorkbenchOptions` gets `scripts?: string`, `noScripts?: boolean`, `callTimeoutMs?: number`, `startTimeoutMs?: number`, `holdScriptsStart?: Promise<void>` (the last three for tests). `AppBarProps` gets `onResetTitle?: () => Promise<RenameOutcome>`.

`@thrashplay/wishem-workbench-archive`: `ProjectPaths.workbenchScripts?: string`, absent when `workbench/scripts` does not exist.

## Data Model

New: `ScriptHost`, `HostRequest`, `HostReply`, `HostScan`, `SendPayload`, `ScriptWrite`. Modified: `Script` (a type argument for custom names), `ScriptsPort` (`reloaded`), `ConstructOptions`. No store of persisted data changes: the base model gets one field value of a definition (`renames`), which the model folder already allows.

```mermaid
classDiagram
  class ScriptHost { pid: number; update: ModelSubsystem; state; failure; onScan(); onDown(); close() }
  class UpdateProxy { id: update; inputs; apply(part, input, context) }
  class HostRequest { id; type: apply; part: UpdatePart; input: RecordedInput; state }
  class HostReply { type: part or same or refused or error or scan or line or ready }
  class HostScan { version; digest; changed: string[]; error }
  class UpdatePart { begun; started; fault; missed; writes; version; digest; reloadError }
  class ScriptWrite { script; component: Id; field: Id; value }
  class SendPayload { component: Id; name }
  class LoadedScript { name; componentType: Id; props; handlers }
  ScriptHost "1" *-- "1" UpdateProxy : update
  UpdateProxy ..> HostRequest : sends one for each input
  HostRequest ..> HostReply : answered by
  HostReply "1" o-- "0..1" UpdatePart : part
  HostReply "1" o-- "0..1" HostScan : scan
  UpdatePart "1" *-- "*" ScriptWrite : writes, read by scriptWrites
  SendPayload --> LoadedScript : the handler of name, for one component
```

The lifecycle of the script host:

```mermaid
stateDiagram-v2
  [*] --> Starting: startScriptHost forks the process
  Starting --> Running: ready [the folder loaded and checked]
  Starting --> [*]: start-failed, the limit, or a signal [startScriptHost rejects, no process left]
  Running --> Running: a call is answered [part, same, or refused]
  Running --> Running: a scan [update/reload or update/reload-failed]
  Running --> Down: a call over its limit, an exit, or an error answer [SIGKILL, fault in the part update]
  Running --> Closed: close [message, then SIGKILL after 5 seconds]
  Down --> Down: an input [a kept answer for a replayed input, else the fault part; no call]
  Down --> Closed: close
  Closed --> [*]
```

The lifecycle of a fault in the part `update` of the workbench construct:

```mermaid
stateDiagram-v2
  [*] --> None
  None --> Held: a handler fails [the input applies with no write of a handler]
  Held --> Held: an input of the store [no handler; missed.changed grows]; update/reload [version changes]; update/send [refused]
  Held --> None: update/resume [the held events run, in the model order]
  Held --> Held: a handler of a held event fails [missed is kept]
```

## The path of an input and of a failure

```mermaid
sequenceDiagram
  participant Page as Page (app bar view)
  participant Hub as Hub of the workbench
  participant Proxy as update (proxy, workbench process)
  participant Bridge as Script bridge (worker thread)
  participant Proc as Workbench script process
  participant Store as store (wrapped)
  participant Files as files-writer
  Hub->>Proxy: update/start (seq 1)
  Proxy->>Bridge: apply (part, input, store)
  Bridge->>Proc: apply
  Proc-->>Bridge: part (begun, started)
  Bridge-->>Proxy: part
  Page->>Hub: store/set-field (title) with source page-input
  Hub->>Proxy: input (seq 2)
  Proxy->>Bridge: apply (main thread waits)
  Bridge->>Proc: apply
  Proc->>Proc: handler changed of AppBar: renames + 1
  Proc-->>Bridge: part with writes
  Bridge-->>Proxy: part
  Hub->>Store: apply the field, then the writes of the part update
  Hub-->>Files: applied
  Files->>Files: write state.json (title and renames)
  Hub-->>Page: applied: new title
  Note over Page,Files: A custom event
  Page->>Hub: update/send (component, reset-title)
  Hub->>Proxy: input (seq 3)
  Proxy->>Proc: apply, through the bridge
  Proc-->>Proxy: part with the write of title
  Hub->>Store: apply the writes
  Hub-->>Page: applied: title Wishem
  Note over Proxy,Proc: A handler that does not end
  Page->>Hub: store/set-field (title)
  Hub->>Proxy: input (seq 4)
  Proxy->>Bridge: apply
  Bridge->>Proc: apply
  Bridge->>Proc: SIGKILL after the limit
  Bridge-->>Proxy: timeout
  Proxy-->>Hub: part with the fault of the script process
  Hub->>Store: apply the field only
  Hub-->>Page: applied: the callout shows the fault
```

The path of a custom event from a view on the stage:

```mermaid
sequenceDiagram
  participant View as Product view on the stage
  participant Stage as Stage input port (page)
  participant WB as Hub of the workbench
  participant CM as Construct manager
  participant Play as Hub of play (product construct process)
  View->>Stage: wishem.send(generate)
  Stage->>WB: constructs/send {construct: play, input: update/send}
  WB-->>CM: applied
  CM->>Play: update/send, source construct-manager
  Play->>Play: the handler generate of the script of the component type
  Play-->>CM: result
  CM->>WB: constructs/report with lastSend
  Stage-->>View: the outcome of lastSend
```

## The container diagram

The change adds one container and one store, and three relationships. New: the workbench script process (a Node.js child process of the workbench process), the workbench scripts folder (a store of TypeScript files), "Starts, stops, and calls the handlers [child process, IPC]" from the workbench process, "Reads and watches [file system]" from the workbench script process, and "Edits files [text editor]" from the designer. No element moves or goes. The workbench process holds the script host, the script bridge, and the update proxy: they are components, and the component diagram shows them. The diagram below is the whole level after #843, #844, and this change.

```mermaid
flowchart TB
  designer["Designer<br/>[Person]"]
  enduser["End user<br/>[Person]"]
  subgraph wishem["Wishem"]
    page["Page<br/>[Container: React, web browser]"]
    wbp["Workbench process<br/>[Container: Node.js]"]
    wsp["Workbench script process<br/>[Container: Node.js]"]
    pcp["Product construct process<br/>[Container: Node.js]"]
    cmd["Wishem command process<br/>[Container: Node.js]"]
    model[("Model folder<br/>[Container: JSON files]")]
    product[("Product model folder<br/>[Container: JSON files]")]
    wscripts[("Workbench scripts folder<br/>[Container: TypeScript files]")]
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
  designer -->|Edits files - text editor| wscripts
  designer -->|Edits files - text editor| scripts
  designer -->|Installs - npm| archive
  page -->|Gets page code - HTTP| wbp
  page -->|Connects to the hub - WebSocket link| wbp
  wbp -->|Reads, watches, and writes - file system| model
  wbp -->|Reads, watches, and writes - file system| product
  wbp -->|Starts, stops, and calls the handlers - child process, IPC| wsp
  wsp -->|Reads and watches - file system| wscripts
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

The relationships and the containers of #843 and #844 are in this diagram as #844 draws them. Task 9 checks each one against `render.mjs` after both merge, and draws only the new container, the new store, and the three new relationships. It also adds the other new rows and the component diagram of the workbench process (the script host, the script bridge, and their relationships). The Wishem command process also writes `workbench/scripts/` when it runs `wishem new`: Task 14 adds that sentence to its row, as for the model folder.

## Examples

A start of the workbench with its base scripts, and the first rename:

```text
$ pnpm --filter @thrashplay/wishem-workbench-app start
wishem: model /workspace/opus/nodejs/wishem/workbench/model
wishem: scripts /workspace/opus/nodejs/wishem/workbench/scripts
wishem: workbench scripts run in the process 51207
wishem: link at ws://127.0.0.1:4747/link
wishem: workbench at http://localhost:5173/
wishem: the script AppBar set renames of c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05 (input 2, store/set-field)
wishem: the scripts are loaded again (version 2): AppBar
wishem: the script AppBar failed at the event changed: boom
```

An error case:

```text
$ pnpm --filter @thrashplay/wishem-workbench-app start --scripts ./broken
wishem: model /workspace/opus/nodejs/wishem/workbench/model
wishem: scripts /workspace/opus/broken
wishem: the workbench scripts are not correct: AppBar.script.json: the sidecar has no prop map. Run the generator to write it.
```

The record of the workbench after a rename, a custom event, and an undo of the rename:

```jsonc
[
  { "seq": 1, "source": "scripts", "type": "update/start", "payload": null },
  {
    "seq": 2,
    "source": "page-input",
    "type": "store/set-field",
    "payload": {
      "component": "c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05",
      "field": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62",
      "value": "Wishem studio",
    },
  },
  {
    "seq": 3,
    "source": "page-input",
    "type": "update/send",
    "payload": { "component": "c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05", "name": "reset-title" },
  },
  { "seq": 4, "source": "page-input", "type": "hub/rewind", "payload": { "seq": 1 } },
]
```

The part `update` after the input 2:

```json
{
  "begun": true,
  "started": ["c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05"],
  "fault": null,
  "missed": null,
  "writes": [
    {
      "type": "set-field",
      "payload": {
        "component": "c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05",
        "field": "fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45",
        "value": 1
      },
      "script": "AppBar"
    }
  ],
  "version": 1,
  "digest": "4f8a…",
  "reloadError": null
}
```

The input 4 applies the input 1 again, so `renames` has no value and the title is `Wishem`. The request of a view and two results:

```jsonc
// the input that wishem.send('reset-title') sends
{ "type": "update/send", "payload": { "component": "c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05", "name": "reset-title" } }
// the result of the hub
{ "ok": true, "seq": 3 }
// the result while a fault of AppBar is held
{ "ok": false, "reason": "invalid", "problems": [{ "message": "A fault of the script AppBar holds the construct.", "path": ["update", "fault"] }] }
```

## UI

The look of a UI is the decision of the owner in the rule of `openspec/config.yaml`. In this autonomous run, the flow file gives the decision to the lead agent: the difference is easy to change later, so it does not pass "When to ask the owner". The planner selected the options that reuse the catalog with no new component and no new token.

Options for the fault:

1. **A callout between the workbench views and the main area, with the button `Resume` (selected).** The designer sees the error next to the bar that the script changes, and the button is where the error is.
2. A line in the app bar. Rejected: the bar has a fixed height of 48 pixels, and the message and the component name do not fit.
3. A toast. Rejected: the catalog has no toast, and a fault stays until the designer acts.

Options for the custom event:

1. **The catalog `Button` `Reset title` (variant `quiet`) at the end of the bar (selected).** A quiet button does not compete with the title.
2. A menu in the bar. Rejected: one action does not need a menu.
3. Only a key. Rejected: a designer does not find a key.

The app bar with the button, at a width of 768 pixels or more:

```text
┌ wishem.                                                        [Reset title] ┐
└──────────────────────────────────────────────────────────────────────────────┘
```

After a refusal of the button:

```text
┌ wishem.                                                        [Reset title] ┐
└──────────────────────────────────────────────────────────────────────────────┘
The title is not reset. A fault of the script AppBar holds the construct.
```

The callout of a fault, under the bar:

```text
┌ wishem.                                                        [Reset title] ┐
└──────────────────────────────────────────────────────────────────────────────┘
┃ Script error
┃ The script AppBar failed at the event changed: boom
┃ AppBar C_5D1F8A3E                                                    [Resume]
```

- Components: the catalog `Callout` (variant `danger`, title `Script error`), the catalog `Button` (`quiet` for `Reset title`, `neutral` for `Resume`), and the existing app bar. No new component and no new token.
- States of `Reset title`: ready, loading (the button shows its spinner and ignores clicks), and refused (the line below the bar). With no `onResetTitle`, no button shows. In light and dark mode.
- States of the callout: shown with `Resume`, shown with `Resume` in the loading state, shown for a fault of the script process (the text `The workbench scripts stopped: <message>` and no button), and not shown. A refused `Resume` shows a line under the button with the problem. In light and dark mode.
- New specimens of the style guide: "App bar, reset title", "App bar, reset title saving", "App bar, reset title not reset", "Workbench script fault", "Workbench script fault, resuming", and "Workbench script fault, script process stopped", at the full width and in `Narrow.tsx` at 390 pixels.
- The screenshot baselines that change in Task 13: `components-light.png` and `components-dark.png` (the components section, `tests/style-guide.spec.ts`), and the full-page screenshots that show the app bar with the new button: `workbench-light.png` and `workbench-dark.png` (`tests/workbench.spec.ts`), `product-light.png` and `product-dark.png` (`tests/product.spec.ts`), and `run-paused-light.png`, `run-paused-dark.png`, and `run-narrow-dark.png` (`tests/run.guide.spec.ts`). The other baselines (`principles-*`, `tokens-*`, `typography-*`) do not change.
- Narrow viewport (390 pixels): the title truncates and the button stays on one line. The text of the callout wraps, and the button is below the text.
- Keyboard and focus: `Reset title` is after the title in the tab order and has the focus ring of the catalog button. The callout takes no focus and has the role `alert`, so a screen reader announces it when it appears. `Resume` is a button in the tab order. After `Resume`, the focus stays on the page, because the callout goes.

## Failure Modes

| Failure                                                                                              | Behavior                                                                                                                                                                                            | Recovery                                          |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| A script file has an error at the start of the workbench                                             | The script process fails its load; the workbench does not start; the line `the workbench scripts are not correct`; no process stays                                                                 | Correct the file, then start again                |
| A code file does not end when it loads                                                               | The start limit (20 seconds) ends; the same line; the process is killed                                                                                                                             | Correct the file, then start again                |
| A handler throws                                                                                     | The input applies with no write of a handler; the part `update` holds the fault; the callout shows it                                                                                               | Correct the script; the reload loads it; `Resume` |
| A handler does not end                                                                               | The call ends at its limit (5 seconds); the host kills the process; the fault of the script process; no restart                                                                                     | Restart the workbench                             |
| A handler calls `process.exit`                                                                       | The process ends; the same fault with the exit code                                                                                                                                                 | Restart the workbench                             |
| The script process is killed from outside                                                            | The same fault at the next call                                                                                                                                                                     | Restart the workbench                             |
| A new input while the script process is down                                                         | The input of the store applies with no call; the fault stays; a new `update/send` or `update/resume` is refused with `invalid`                                                                      | Restart the workbench                             |
| A replayed input with no kept answer (it cannot occur while the hub gives the objects of its record) | The proxy throws `InputRefusedError`; the submit of the rewind rejects with that error; the state does not change                                                                                   | Restart the workbench                             |
| A rewind after the failure of the script process                                                     | The proxy gives the kept answer of each replayed input, with no call; the state equals the state of the first run at the target, before or after the position of the failure (D4)                   | None                                              |
| `update/send` while a fault is held, or before the start, or for a disabled component                | The hub refuses it with `invalid` and a problem; the record holds nothing                                                                                                                           | Correct the cause                                 |
| A name in a script that is not a custom name                                                         | The check fails the load with the text of D7                                                                                                                                                        | Correct the name                                  |
| A button calls `wishem.send` for a name with no handler                                              | The hub refuses it with `invalid` and the text `the script AppBar has no handler …`; the button shows its line                                                                                      | Add the handler, or remove the button             |
| A workbench project of an earlier version has no scripts folder                                      | The workbench starts with no scripts; the hub gives `unknown-type` for `update/send`, and the button `Reset title` shows its line `The title is not reset. The workbench refused the change.` (D14) | Make `workbench/scripts/` from the base workbench |
| A hand edit of `state.json` while a fault is held                                                    | `store/replace-model` applies; `missed.changed` holds the changed names                                                                                                                             | `Resume`                                          |
| A hand edit of `state.json` changes the definition of the component type of a script                 | The script never gets an event for a type that the model does not define (D17 of #843)                                                                                                              | Correct the model                                 |
| A changed code file has an error                                                                     | `update/reload-failed`; the earlier code runs; the line                                                                                                                                             | Correct the file                                  |
| The workbench process ends with `SIGKILL`                                                            | The IPC channel disconnects; the script process ends                                                                                                                                                | Start the workbench again                         |
| The bridge call blocks the workbench process                                                         | The page and the link do not answer for the time of the call, at most 5 seconds                                                                                                                     | None; the limit gives the end                     |
| Two saves of a script while a load runs                                                              | The dirty flag of #844 starts one more scan; the versions grow by 1                                                                                                                                 | None                                              |

`update/send` is not idempotent: each input runs its handler once, and a handler is a pure function, so a replay gives the same result. `update/resume` with no fault is idempotent. A wrong `callTimeoutMs` of a test changes only when a hang is detected.

## Package Impact

Each package is private. The version of each is `0.0.0`. A break before `1.0.0` is a `minor` bump.

| Package                                | Bump  | Why                                                                                                                                                                                                     |
| -------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | minor | `SEND_INPUT`, `SendPayload`, `isCustomEventName`, `Script<P, Custom>`, the check of a custom name, the generic `Handlers`                                                                               |
| `@thrashplay/wishem-update`            | minor | `update/send`, `update/resume`, `createUpdateSubsystem`, `createWritesStore`, `scriptWrites`, `ScriptsPort.reloaded`, no pause without a part `time`, the start again after a rewind to the first state |
| `@thrashplay/wishem-renderer-react`    | minor | `wishem.send`, and the stub that records it                                                                                                                                                             |
| `@thrashplay/wishem-host-nodejs`       | minor | `wrapStore`, `onStart`, and the storage hook `onIdle`                                                                                                                                                   |
| `@thrashplay/wishem-construct-manager` | minor | The script host, the script bridge, and the script process; `attachScriptHost`                                                                                                                          |
| `@thrashplay/wishem-workbench`         | minor | The folder `scripts/`, the field `renames`, and `scriptsFolder`                                                                                                                                         |
| `@thrashplay/wishem-workbench-app`     | minor | `--scripts` and `--no-scripts`, the callout, the button, and the stage input                                                                                                                            |
| `@thrashplay/wishem-workbench-archive` | minor | `workbench/scripts/` of a new project, and `--scripts` of `wishem workbench`                                                                                                                            |
| `@thrashplay/wishem-sample-product`    | patch | The generated files `*.script.gen.ts` have the generic `Handlers`                                                                                                                                       |
| `@thrashplay/wishem-product-build`     | patch | A view of a product build can call `wishem.send` (a real-build test and the README)                                                                                                                     |

`command` does not change: `wishem start` has no scripts. `three-renderers`, `pixi-page`, `renderer-godot`, and `hub` do not change. `core` does not change. `docs-check` gets no bump. The package dependency view changes: `renderer-react` and `workbench` use `scripts`, and `workbench-app` uses `update` (for `scriptWrites` the lines need). Each task that changes a dependency runs `render.mjs --check`.

The changesets, one for each distinct change:

1. `scripts` minor: a script can have handlers of custom names, and a name that is not correct fails the load.
2. `scripts` minor: `isCustomEventName`, `SEND_INPUT`, and `SendPayload` give the rule and the input of a custom event.
3. `scripts` minor: the generated `Handlers` takes the custom names as a type argument.
4. `sample-product` patch: the generated script types have the generic `Handlers`.
5. `update` minor: the input `update/send` runs the handler of a custom name for one component.
6. `update` minor: the input `update/resume` clears a held fault.
7. `update` minor: the scripts port pauses nothing in a construct with no part `time`.
8. `update` minor: the scripts port sends `update/start` again after a rewind to a position before the start.
9. `update` minor: `createUpdateSubsystem` and `createWritesStore` give the two subsystems of the update one by one.
10. `update` minor: `scriptWrites` gives the script of each write of a handler.
11. `update` minor: `ScriptsPort.reloaded` sends `update/reload` for a version that a host added to its library.
12. `renderer-react` minor: `wishem.send` sends a custom event for the component of the view.
13. `host-nodejs` minor: `startConstruct` takes the start hooks `wrapStore` and `onStart` (the link serves after `onStart`).
14. `host-nodejs` minor: the storage subsystem takes the test option `onIdle`.
15. `construct-manager` minor: a script host runs the update subsystem in a script process under the permission model.
16. `construct-manager` minor: the script host holds the scripts when the script process fails (a rewind still works).
17. `construct-manager` minor: the script host loads a changed script again.
18. `workbench` minor: the base workbench has the script `AppBar` and the field `renames`.
19. `workbench-app` minor: the `start` script takes `--scripts` and `--no-scripts` and runs the workbench scripts.
20. `workbench-app` minor: the page shows a fault of a workbench script with a button `Resume`.
21. `workbench-app` minor: the app bar has the button `Reset title`.
22. `workbench-app` minor: a view on the stage can send a custom event to the product construct.
23. `workbench-archive` minor: a new project has `workbench/scripts/`.
24. `workbench-archive` minor: `wishem workbench` gives `workbench/scripts/` of the project to the workbench.
25. `product-build` patch: a view of a product build can send a custom event to its construct.

The plan has its own empty changeset.

## Issues of the same files

The open issues of the type `Bug` with the label `app:wishem` (checked on 2026-11-29): none. The open issues of the label `app:wishem` have the types `Feature`, `Task`, `Question`, and `Review` only.

Other open issues of the same files or behavior:

| Issue      | What this change does                                                                                                                                                                               |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #843, #844 | Builds on them (see "What this change takes from #843 and #844"). Apply starts after both merge.                                                                                                    |
| #885       | Not changed. The script process has no network on Node.js 25 or later and an open network on Node.js 24 (D11). The finisher adds a comment to #885 with this difference from the product construct. |
| #761       | Partly: the stage sends `update/send` only (D14). The general inputs of the stage stay open. The finisher adds a comment to #761.                                                                   |
| #711       | Not done. The record and `scriptWrites` give the script as the source (D9); the authored state holds no source. The finisher adds a comment to #711.                                                |
| #875       | Not done. A restart of the script process and the code in the state belong to it (D4). The finisher adds a comment to #875.                                                                         |
| #870, #874 | Not done. The agent and its tool server use `update/send`, `update/resume`, and `scriptWrites`. The finisher adds a comment to #870.                                                                |
| New        | `wishem.send` in PixiJS views and in Godot views (Non-Goals). The finisher makes a `Feature` issue with the label `app:wishem` and links it to #613 (an input subsystem in the Godot application).  |
| #613       | Not done. A Godot view has no input subsystem, so it cannot send `update/send`. The new issue above depends on it.                                                                                  |
| #859       | Not done. The generator of the workbench runs by hand for the workbench scripts (`generate --scripts`).                                                                                             |
| #822, #716 | Not done. The panels stay as they are; the callout is not a part of the product panel.                                                                                                              |

## The test guide

The expected results are the results after this change, with #843 and #844 merged. The workbench scripts do not exist on `main`, so no result of a step comes from a run on `main`. The lines that `main` also prints (`wishem: model …`, `wishem: link at …`, `wishem: workbench at …`) keep their form. Each step uses real processes and real files. Run each command from the root of the repository.

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
GUIDE=$(mktemp -d)
cp -r nodejs/wishem/workbench/model "$GUIDE/model"
cp -r nodejs/wishem/workbench/scripts "$GUIDE/scripts"
```

1. Check the generated types. Run `pnpm --filter @thrashplay/wishem-workbench-app generate --model nodejs/wishem/workbench/model --scripts nodejs/wishem/workbench/scripts --check`. Result: `wishem: the generated files of 1 script are current`, exit code 0.
2. Start the workbench with the copies:

   ```bash
   pnpm --filter @thrashplay/wishem-workbench-app start --model "$GUIDE/model" --scripts "$GUIDE/scripts"
   ```

   Result: the lines `wishem: model <GUIDE>/model`, `wishem: scripts <GUIDE>/scripts`, `wishem: workbench scripts run in the process <pid>`, the link, and `wishem: workbench at http://localhost:5173/`.

3. Open `http://localhost:5173/`. The app bar shows `wishem.` and the button `Reset title`. Select the title, type `Wishem studio`, and press Enter. Result: the title is `Wishem studio`, and the terminal shows `wishem: the script AppBar set renames of c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05 (input 2, store/set-field)`. After one second, `$GUIDE/model/state.json` holds `"renames": 1` and the new title.
4. Press `Reset title`. Result: the title is `Wishem` again, the terminal shows a line of a write for `title` (input 3, `update/send`), and `renames` stays `1` (the write of a handler sends no `changed`).
5. Change the script while the workbench runs. Run `sed -i 's/+ 1 }/+ 10 }/' "$GUIDE/scripts/AppBar.ts"`. Result: the terminal shows `wishem: the scripts are loaded again (version 2): AppBar` (input 4, `update/reload`). Rename the title to `Studio two`. Result: `renames` is `11` in `state.json` (input 5).
6. Make `changed` throw. Run `sed -i "s/changed: (/changed: () => { throw new Error('boom') }, old: (/" "$GUIDE/scripts/AppBar.ts"`. Result: the terminal shows `wishem: the scripts are loaded again (version 3): AppBar` (input 6). Rename the title to `Studio three`. Result: the title changes, the page shows the callout `Script error` with `The script AppBar failed at the event changed: boom` and `AppBar C_5D1F8A3E`, `renames` stays `11`, and the terminal shows `wishem: the script AppBar failed at the event changed: boom` (input 7). Press `Reset title`. Result: the line `The title is not reset. A fault of the script AppBar holds the construct.` shows below the bar, and the record gets no input.
7. Correct the script. Run `cp nodejs/wishem/workbench/scripts/AppBar.ts "$GUIDE/scripts/AppBar.ts"`. Result: the terminal shows `wishem: the scripts are loaded again (version 4): AppBar` (input 8; the library compares a set only with the last version, #844), and the callout stays. Press `Resume`. Result: the callout goes, and `renames` is `12`: the held `changed` event ran with the code of the version 4, which adds 1 (input 9). Press `Reset title`. Result: the title is `Wishem` (input 10).
8. Edit `$GUIDE/model/state.json` by hand: change the title to `Hand edit`. Result: the app bar shows `hand edit.` and `renames` is `13` (input 11, `store/replace-model` with the source `files`).
9. Undo. Run `pnpm --filter @thrashplay/wishem-workbench-app exec node --input-type=module -e "import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'; const link = await openLink(await webSocketChannel(new WebSocket(process.argv[1])), [{ id: 'undo', kind: 'input' }]); console.log(JSON.stringify(await link.ports.undo.submit({ type: 'hub/rewind', payload: { seq: Number(process.argv[2]) } }))); link.close()" ws://127.0.0.1:4747/link 2`. Result: `{"ok":true,"seq":12}`, the title is `Wishem studio`, and `renames` is `1` (the state after the input 2 of step 3, with its write). Both values differ from the values before the undo (`Hand edit` and `13`). The terminal shows no new line of a write. The scripts port then sends `update/reload` with the version 4 (input 13, #844), because the part `update` of the input 2 has the version 1.
10. Stop the workbench with Ctrl+C. Result: exit code 0, and `ps -p <pid>` with the `<pid>` of the line `wishem: workbench scripts run in the process <pid>` of step 2 shows no process (exit code 1). Make a script that reads a file of the model folder:

    ```bash
    sed -i "s|export default {|export default { start: () => { process.getBuiltinModule('node:fs').readFileSync('$GUIDE/model/state.json') },|" "$GUIDE/scripts/AppBar.ts"
    ```

    Start the workbench as in step 2. Result: the callout says `The script AppBar failed at the event start: ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.` The text of `ERR_ACCESS_DENIED` for `readFileSync` is the text of Node.js 24.16 (checked on 2026-11-29). The form of the fault text comes from `errorText` of #843, and Task 16 checks it. Restore the script with `cp nodejs/wishem/workbench/scripts/AppBar.ts "$GUIDE/scripts/AppBar.ts"`, and stop the workbench.

11. A product view sends a custom event. This step has no manual command: its fixtures are files of its test (`workbench-app/tests/fixtures/stage-send/`: a `Count.ts` with the handler `reset` for `Count`, and a `Count.tsx` view with a button that calls `wishem.send('reset')`). Run `pnpm --filter @thrashplay/wishem-workbench-app test:ui tests/stage-send.guide.spec.ts` (it needs Docker). Result: the test passes. In it, the count on the stage goes back to `0` after the press.

The automated tests of the guide:

- `workbench-app/tests/workbench-scripts.guide.spec.ts` (Playwright, on a new server `--scripts`, port 4189, which copies the model and the scripts of the base workbench to `.e2e-scripts-model/` and `.e2e-scripts/`) does steps 3, 4, 5, 6, 7, and 9, in this order, in one test. ESLint ignores `.e2e-*`. The new file `workbench-app/.gitignore` names the new copy folders, because the root `.gitignore` is outside `nodejs/wishem/`. The test opens a link to `ws://127.0.0.1:4189/link` with an output subsystem and an input subsystem. It waits for the known event of each step: the `applied` event of the input of the step (for a reload, the applied `update/reload` with its version). It writes each changed `AppBar.ts` into `.e2e-scripts/` and restores the original in a `finally` block. It takes the sequence number of the rename of step 3 from its `applied` event, and step 9 sends `hub/rewind` with it through the input subsystem. The expected values (the sequence numbers are the numbers of a fresh server):

  | Step | Action                                                      | Inputs                                                                       | Title           | `renames` | Fault                                               |
  | ---- | ----------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------- | --------- | --------------------------------------------------- |
  | 3    | Rename to `Wishem studio`                                   | 2 `store/set-field`                                                          | `Wishem studio` | 1         | none                                                |
  | 4    | `Reset title`                                               | 3 `update/send`                                                              | `Wishem`        | 1         | none                                                |
  | 5    | `+ 10`, then rename to `Studio two`                         | 4 `update/reload` (version 2), 5 `store/set-field`                           | `Studio two`    | 11        | none                                                |
  | 6    | Throwing `changed`, rename to `Studio three`, `Reset title` | 6 `update/reload` (version 3), 7 `store/set-field`; the press gives no input | `Studio three`  | 11        | `AppBar`, `changed`, `boom`; the line below the bar |
  | 7    | The original `AppBar.ts`, `Resume`, `Reset title`           | 8 `update/reload` (version 4), 9 `update/resume`, 10 `update/send`           | `Wishem`        | 12        | none                                                |
  | 9    | `hub/rewind` to the input of step 3                         | 11 `hub/rewind`, then 12 `update/reload` (version 4) from the port           | `Wishem studio` | 1         | none                                                |

  The restored values of step 9 (`Wishem studio` and `1`) differ from the values before it (`Wishem` and `12`). Each wait has its own limit of at most 15 seconds, at least 3 times the expected time of 1 to 5 seconds, and less than the test timeout of 90 seconds. The server is a Playwright `webServer`, so Playwright ends it and its script process after the run.

- `workbench-app/tests/stage-send.guide.spec.ts` (Playwright, on a new server `--stage-send`, port 4191) does step 11. The server copies the base model to `.e2e-stage-model/`, the sample product model to `.e2e-stage-product/`, the sample scripts to `.e2e-stage-scripts/`, and the sample views to `.e2e-stage-views/`. Then it copies the two fixture files of `tests/fixtures/stage-send/` over `Count.ts` and `Count.tsx` of the copies. The fixture files import only packages, so they type-check where they are. The server `--run` does not change, so `run.guide.spec.ts` and its baselines do not change. The test presses `Run`, waits for the `applied` event of the stage link with a count of 5 or more, presses `Pause`, and waits for `running` `false`. It reads the count (5 or more), presses the button of the view, and waits for the count `0`. The count after the press (`0`) differs from the count before it.
- `construct-manager/src/script-host/probe.test.ts` and `call-sync.test.ts` (Task 1) start a real bridge worker and a real child under `--permission`.
- `construct-manager/src/script-host/host.test.ts` and `host-down.test.ts` (Task 8) start real script processes with scripts of the test (the handlers `changed`, `reset`, one that throws, one that does not end, one that calls `process.exit`). Each wait has its own limit of at least 3 times the expected time. The hang test gives `callTimeoutMs` 1000, asserts an elapsed time between 1 and 3 seconds, and has the wait limit of 9 seconds. Each test closes its host in `afterEach` and checks that no child process stays.
- `construct-manager/src/script-host/host-permissions.test.ts` (Task 9) runs the cases of the requirement "The workbench script process runs with the permission model" with real processes: a read of a file in a `mkdtemp` folder; a read of the `state.json` of a model folder that the test makes; a read of `../model/state.json` from a handler in the default layout of a workbench (a `mkdtemp` folder with `model/` and `scripts/` next to each other, as in `nodejs/wishem/workbench/`); a write in the scripts folder; `spawnSync`; `new Worker`; and `process.env.WISHEM_TEST_SECRET` (set only in the environment of the test). A test of a TCP connection runs only on Node.js 25 or later (`it.skipIf`); the flags for `24.16.0` and `26.1.0` are tested on each version. The report of the task says which test did not run.
- `construct-manager/src/script-host/host-rewind.test.ts` (Task 10) tests a rewind before and after a failure of the script process with a real hub, the proxy, `createWritesStore`, `attachScriptHost`, and a real script process. Task 10.2 gives the history and the values.
- `host-nodejs/src/start-construct.test.ts` (Task 6) and `workbench-app/src/start.scripts.test.ts` (Task 12) test `update/start` first with a hold point (an `onStart` that returns a promise of the test, and `holdScriptsStart`). The test saves a hand edit while the start is held, checks that a connection to the port of the link is refused, releases the hold, waits for the `onIdle` of the storage subsystem, and checks the order of the record. They test the write in `start` and the read after the write with `onIdle`. No delay and no poll is a hold point.
- `update/src/workbench.replay.test.ts` (Task 4) tests the undo with values that differ from the current ones: the script writes `renames` (a count) at `changed`, the hub applies `update/start`, a rename to `A` and a rename to `B`, so that the title is `B` and `renames` is `2`; the checkpoint interval is larger than the number of inputs, so each rewind applies the inputs again. A rewind to the first rename gives the title `A` and `renames` `1`. A rewind to the sequence number 0 gives `begun` `false`, no `renames`, and the title of the model, and then the port sends `update/start`. A replay in a new hub gives equal parts.
- `workbench-app/src/start.child.guide.test.ts` and `workbench-app/src/start-signal.test.ts` (Task 12) start real processes: a start with scripts and a signal, a start with the hold `WISHEM_TEST_HOLD_SCRIPT_HOST=1` and `SIGTERM`, a start with a code file that does not end and `WISHEM_TEST_SCRIPT_HOST_START_LIMIT_MS=2000` (elapsed time 2 to 6 seconds; the wait limit is 18 seconds), and a `SIGKILL` of the workbench process (the script process ends). Each test ends the process group in `afterEach` and checks that no process stays.

## Risks / Trade-offs

- [The synchronous call blocks the event loop of the workbench process] → The limit is 5 seconds, a handler is a pure function of a small model, Task 1 measures one call, and the tests assert the limit. A model that grows to some megabytes makes each call slow; a later change can send a delta.
- [`Atomics.wait` with a worker thread and a forked child is a new mechanism] → Task 1 is the probe under `--permission` on Node.js 24.16, before each other task. When it fails, the implementer stops and reports it to the lead agent, and no later task starts. The lead agent re-plans D2 and D3 with `/openspec-update-change`. When the only other way breaks the **Agreed** rule "no network, no file, no secret" (for example the handlers in the workbench process, Approach 1), the lead agent makes a Question issue for the owner first. Tasks 2, 3, 5, and 15 do not use the bridge, so the re-plan can keep them.
- [The workbench cannot restart its script process] → D4. The designer restarts the workbench. The risk grows with the agent (#870), which can write a loop that does not end. The report of the final review names it for the owner.
- [The proxy keeps the answer of each input of the record after a failure, and depends on the identity of the `RecordedInput` objects of a replay] → The map holds at most the inputs of the record (D4). The real-hub test of Task 10 fails when the hub gives different objects in a replay.
- [A handler can forge an answer of the script process with `process.send`] → D11. The reply is trusted, as the permission model is not a boundary against code that attacks.
- [The bridge sends the model for each input] → The model of the workbench is small. The probe checks the time for the base model.
- [The network is open on Node.js 24] → The same status as #843 (#885), with the difference of D11.
- [The deltas of this change modify requirements that #843 and #844 add or modify] → "Reconciliation with #843 and #844". The archive works only after both archives.
- [A script of a project of an earlier version is missing] → D12: the workbench runs with no script, and the button shows a clear line.
- [The default `--scripts` follows `--model`] → D12. A designer who uses a copy of the model gives `--scripts` as well.

## Migration Plan

1. A project of an earlier version: copy `scripts/` of `@thrashplay/wishem-workbench` to `workbench/scripts/`, and add the field `renames` (type `number`, ID `fld_9c4e7a21-5b36-4f08-a1d2-3e8b6c0f7d45`) to the definition of `AppBar` in `workbench/model/definitions/`. The workbench of the project then runs the script. Without the copy, the workbench runs with no script.
2. A person who starts the workbench with `--model` gives `--scripts` to run scripts.
3. Rollback: revert the merge commit. No store of persisted data changes.

## Blueprint changes

- `glossary.md`: add **Workbench script process** (the child process of the workbench process that runs the scripts of the workbench construct), **Script host** (the code of the workbench process that starts and calls it), and **Custom event** (an event with a custom name, which a view sends with `wishem.send(name)`); **Script**: also in the workbench construct; **Event**: the custom names.
- `concepts.md`: "The workbench construct has no clock" (line 424): it has the update subsystem, and its scripts run in the workbench script process; the paragraph on undo (the writes of a handler go with their input); the paragraph on the source of a change (the record and `writes`).
- `rules.md`: R22 (one update subsystem): the proxy in the workbench process runs no rule, so the rule holds. The text adds the sentence.
- `docs/designer-guide.md`: how to write a workbench script, the button of a view, the fault and `Resume`, the reload, the limits of the trust model, and the restart of the workbench after a failure of the script process.
- `architecture/README.md` and `render.mjs`: the workbench script process and the workbench scripts folder in the container diagram and its table; the script host and the script bridge in the component diagram of the workbench process and its table; the dependencies of the package view; the paragraph of the workbench process.
- `docs/autonomous-flow.md`: the ports 4189 (`--scripts`) and 4191 (`--stage-send`) of `workbench-app` in the table of the ports (Tasks 12 and 13).
- The READMEs of `scripts`, `update`, `construct-manager`, `host-nodejs`, `renderer-react`, `workbench`, `workbench-app`, and `workbench-archive`, and the trust-model paragraph of #843 (D18) for the workbench script process.
- **Proposed** items of #839 that this change settles: which inputs send `changed` in the workbench (D8), the handlers of custom names (D7), and the name `update/resume`.

## Open Questions

None for the owner. D1 to D15 change no **Agreed** item. Question #885 holds the network part of the rule of a script, for the workbench script process too. The lack of a restart of the script process (D4) is a limit of a case that the **Agreed** text does not name (a handler that does not end), and the final review reports it.

## Follow-up

- The finisher adds a comment to #885: the workbench script process serves no link, so on Node.js 25 or later it has no network (D11).
- The finisher adds a comment to #761: the stage sends `update/send` through `constructs/send` (D14).
- The finisher adds a comment to #711: `scriptWrites` and the record give the script as the source of a change (D9).
- The finisher adds a comment to #875 and #870: the restart of the script process and the code in the state (D4), and the inputs `update/send` and `update/resume`.
- The finisher adds a comment to #843 and #844: the interfaces that this change consumes (see the first table).
- The finisher makes a `Feature` issue with the label `app:wishem`: `wishem.send` in PixiJS views and in Godot views (Non-Goals), linked to #613.
