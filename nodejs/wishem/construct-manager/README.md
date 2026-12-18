# @thrashplay/wishem-construct-manager

The construct manager of the Wishem workbench. This package holds the construct list and the function that turns a change of a product model into inputs.

The package is private. The root entry uses no Node.js API. The entry `node` (`@thrashplay/wishem-construct-manager/node`) holds the construct manager, which starts and feeds the product constructs.

## The construct list

`createConstructList()` makes the model subsystem with the ID `constructs`. Its first part is `{ constructs: {} }`. Each entry of `constructs` is under the ID of a construct, and holds:

- `want`: `running` or `stopped`. The wanted state.
- `startTime`: `running` or `paused`. The time state when the construct starts.
- `startSeq`: The sequence number, in the workbench record, of the `constructs/start` that wrote the entry.
- `status`: `pending`, `running`, `stopped`, or `failed`. What the construct manager reported last.
- `link`, `time`: only with the status `running`.
- `message`, `lastSend`: optional.

The ID of a construct has the form of the ID of a subsystem, for example `play`. The list has five inputs. `constructInputs` makes them. An input that changes nothing returns the same part. The list refuses each input that is not correct with the reason `invalid` and a problem with a path.

| Input               | Effect                                                                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `constructs/start`  | Sets `want` to `running`. A new or stopped entry gets the status `pending` and the `startSeq` of the input.                 |
| `constructs/stop`   | Sets `want` to `stopped`. The entry stays. The construct must be in the list.                                               |
| `constructs/send`   | Changes no part. The construct must be wanted to run and have the status `running`.                                         |
| `constructs/rewind` | Changes no part. The construct must be wanted to run and have the status `running`. `ticks` is an integer of 1 or more.     |
| `constructs/report` | Sets the reported fields. Only the source `construct-manager` can send it. `stopped` and `failed` remove `link` and `time`. |

`createConstructList({ load })` takes the ID of a load part (see "The load part and the held store" in `@thrashplay/wishem-core`), for example `product-load`. The load part comes before the list in the order of the hub. While that part is `{ loaded: false }`, the list refuses `constructs/start` with the reason `invalid` and one problem with the text `RUN_HELD_MESSAGE`. `constructs/stop` and `constructs/report` work as before. With no option `load`, or with no part of that ID in the hub, a start works as before.

```ts
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { CONSTRUCT_MANAGER_ID, constructInputs, createConstructList } from '@thrashplay/wishem-construct-manager'

const hub = createHub({ subsystems: [createStore(), createConstructList()] })
const client = hub.attach({ id: 'client', kind: 'input' })
const manager = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
hub.start()

await client.submit(constructInputs.start('play', { running: false }))
await manager.submit(
  constructInputs.report({ construct: 'play', status: 'running', link: 'ws://127.0.0.1:41377/link' }),
)
await client.submit(constructInputs.send('play', { type: 'time/set-running', payload: { running: true } }))
await client.submit(constructInputs.stop('play'))
```

## The changes of a product model

`productChanges(before, after, storeId?)` returns the inputs that change a store from the model `before` to the model `after`. The default `storeId` is `store`.

- Equal models give no input.
- A change that keeps the live values has no `replace-model`. It has these phases:
  1. One `<storeId>/replace-definitions`, when the definitions differ. It holds the definitions of `after`. It also holds each type that only `before` holds, when a component of `before` has such a type. The store removes the value of each field that this list drops or changes in `type`, `accept`, or `requires`.
  2. One `<storeId>/add-asset` for each added asset, then one `<storeId>/add-entity` for each added entity, in the order of `after`. The payload has an `index`, unless the owner goes last. The first owner of its list in `after` gets the `index` 0. Each other owner gets the position after the owner before it in `after`.
  3. One `<storeId>/add-component` for each component that a kept entity or asset gets, in the order of `after`. The payload has the authored values and the flag of the component. It has an `index`, unless the component goes last. The `index` is the position after the previous component of `after` in the current list of the owner. The current list still holds the components that phase 8 removes.
  4. For each entity that both models hold, then for each asset that both models hold, one `<storeId>/set-field` for each changed value, matched by component ID. Each field with a changed `type`, `accept`, or `requires` also gets a `set-field` for its authored value in `after`. Then one `<storeId>/clear-field` for each removed value. A value that phase 1 removed gets no `clear-field`.
  5. One `set-field` for each value that phases 2 and 3 left out.
  6. One `<storeId>/set-entity-enabled` or `<storeId>/set-asset-enabled` for each changed flag `enabled` of an entity or an asset, and one `<storeId>/set-component-enabled` for each changed flag of a component. Each input holds the new value of the flag, so a flag that goes back to `true` gives `enabled: true`.
  7. One `<storeId>/clear-field` for each value that blocks a removal: a value of a removed entity that names a different removed entity, a value of a removed asset that names a different removed entity or asset, and a value of a removed owner or of a removed component that names a kept asset (also as an item of an `asset-list` value) that loses the component type that its field requires.
  8. One `<storeId>/remove-component` for each component that a kept entity or asset loses, then one `<storeId>/remove-entity` for each removed entity, then one `<storeId>/remove-asset` for each removed asset.
  9. One `<storeId>/replace-definitions` with the definitions of `after`, when phase 1 kept a type that `after` drops.
- The assets come first in an addition and last in a removal, because an entity uses an asset, and an asset names an entity less often.
- A `reference` value, a `reference-list` value, an `asset` value, an `asset-list` value, or an `image-list` value waits for a `set-field` of phase 5 when it names an entity or an asset that a later input adds (for an `asset-list` value: each asset of the list; for an `image-list` value: the `candidate` of each item), or a kept asset that does not yet hold the component type that its field requires. A cycle between a new asset and a new entity goes through this `set-field`. A changed list goes as one `set-field` with the full list. A value of an entity or an asset that both models hold, and that names a removed entity or asset, changes in phase 4 before the removal.
- A running product construct keeps the live values of each other field after these inputs. An added entity or component has its authored values.
- Each field input holds the ID of its component.
- An added entity or asset keeps its flags in `add-entity` or `add-asset`. An added component keeps its flag in `add-component`.
- A change gives one `<storeId>/replace-model` with `after` when the entities or the assets that both models hold change their order, when a kept entity or asset changes the order or the type of the components that it keeps, or when an added component has a component ID that `before` holds.

```ts
import { productChanges } from '@thrashplay/wishem-construct-manager'

const inputs = productChanges(before, after, 'product')
```

## The construct manager

`attachConstructManager({ hub, launch, log, onRestart, onLoaded })` is in the entry `node`. It reads the construct list of the workbench hub `hub` and starts or stops one product construct for each entry that wants `running`. The hub must have the parts `product` and `constructs`.

The option `launch` is a `ProductConstructLauncher`. It starts one product construct and gives a `LaunchedConstruct`. The default is `childProcessLauncher()`: each product construct runs in a product construct process. The manager uses only the ports of the `LaunchedConstruct`. `running` holds the `LaunchedConstruct` of each live product construct, by ID.

```ts
import { childProcessLauncher } from '@thrashplay/wishem-construct-manager/node'

const launch = childProcessLauncher({ productScripts: '/path/to/product/scripts' })
```

The example below uses `inProcessLauncher`, which runs each product construct in the process of the caller.

```ts
import { fileURLToPath } from 'node:url'
import { createStore } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createHub } from '@thrashplay/wishem-hub'
import { loadScripts } from '@thrashplay/wishem-scripts/node'
import { constructInputs, createConstructList } from '@thrashplay/wishem-construct-manager'
import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { attachConstructManager, inProcessLauncher } from '@thrashplay/wishem-construct-manager/node'

const eventually = async (check: () => boolean) => {
  while (!check()) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

const folder = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const model = (await readModelFolder(folder)).data as Model
const scripts = await loadScripts(fileURLToPath(new URL('../../sample-product/scripts', import.meta.url)))
const hub = createHub({
  subsystems: [createStore(), createStore({ id: 'product', model }), createConstructList()],
})
hub.start()
const manager = attachConstructManager({
  hub,
  launch: inProcessLauncher({ scripts }),
  log: (line) => console.log(line),
})
const client = hub.attach({ id: 'client', kind: 'input' })
const entry = () => (hub.read().constructs as ConstructList).constructs.play

await client.submit(constructInputs.start('play'))
await eventually(() => entry().status === 'running')
await client.submit(constructInputs.send('play', { type: 'time/set-running', payload: { running: false } }))
await eventually(() => entry().time === 'paused')
await client.submit(constructInputs.stop('play'))
await eventually(() => entry().status === 'stopped')
await manager.close()
hub.stop()
```

The construct manager attaches the input port `construct-manager` and the output port `construct-manager-reader` to `hub`. The launcher attaches the same two ports to the hub of each product construct. `attachConstructManager` throws when `hub` uses one of these IDs.

A product construct (`startProductConstruct`, or a product construct process) holds:

- a hub with the parts `time`, `update`, and `store`. The update subsystem runs the `scripts`. The part `time` holds `stepMs`, the step length of the clock (default 50 milliseconds)
- the option `bytes` (`ByteIndexPart`, the entries of the byte index). With `bytes`, the hub has the parts `time`, `bytes`, `update`, and `store`, in this order. The store checks each hash of a `bytes` value against the part `bytes`, and `context.bytes(hash)` of a handler reads it. A script that loads again (`update/reload`) leaves the part `bytes` unchanged. With no `bytes`, the product construct has no byte index, and its store does not check a hash. The construct holds the entries only. It reads no file of the hidden store.
- a link server on the port of the option `port` (`linkUrl`, for example `ws://127.0.0.1:41377/link`). The default is 0: the system selects a free port. A port in use rejects `startProductConstruct` with `EADDRINUSE`, and then no timer and no open port stay.
- the option `handleRequest(request, response)`. The link server gives it each HTTP request that does not open a WebSocket. `url` is the HTTP address of the link server (for example `http://127.0.0.1:41377`). The construct manager gives no handler: `GET /` gets status 404. When the handler throws or rejects, the link server answers status 500, or ends the response if the handler sent the headers. The link keeps running.
- a clock on the port `clock`
- the option `onLinkSubsystems(ids)`. It gets the IDs of the subsystems that the clients of the link hold, after each attach and each detach. A hello that the hub refuses gives the calls of its attaches, and then a call without them. The clock and the scripts do not count. The default is no call. A hello gets the `seq` and the `status` of the hub.

A product construct process, the workbench script process, and the construct process of a product build register `handleScriptErrors` of `@thrashplay/wishem-scripts/script-errors`. An asynchronous error of a script gives one line (`the script <name> has an asynchronous error: <message>`), and the process continues. The product construct process writes the line to its standard error. The workbench script process sends it as a `line` message. The workbench script process formats the arguments of a console function in the scope of the script, and sends the line outside the scope. An error that no script made ends the process with exit code 1.

With the option `scripts` (a list of `LoadedScript`), `startProductConstruct` attaches the input subsystem `scripts` (`attachScripts` of `update`). It sends `update/start` after the hub starts and before the clock starts, so `update/start` is the first input. A fault of a script gives one line to `onFaultLine` (default `console.error`): `the script <name> failed at the event <event>: <message>`. The time pauses while the fault is held. A new wait of a script (an item of `waiting` of the part `update`) gives one line to `onFaultLine` too: `the script <name> waits for the field <field> of the prop "<prop>"`. For more missing fields, the clauses `the field <field> of the prop "<prop>"` follow, joined with `, `. A wait does not pause the time. `waitLine(item)` (entry `node`) gives this line. The test option `holdScriptsStart` is a promise that the start waits for before `update/start` and the clock. `startProductConstruct` resolves before the hold ends, so a test can send an input at that point.

The option `library` (a `ScriptLibrary` of `update`) replaces `scripts`, and gives the same attach. The option `startWatch(port)` starts the watch of the scripts with the scripts port. `startProductConstruct` calls it one time, right after `attachScripts` (after the hold of the start). `close()` of the construct closes the watch.

Only the source `construct-manager` can rewind the hub of a product construct. The construct manager rewinds it when a client sends the input `hub/rewind` with `constructs/send`.

The link of a product construct refuses `tasks/restore` for each client with `not-permitted`. A product construct has no task storage: its part `tasks` starts empty.

### The restart of a construct

At `onRestartWanted` of a launch, the construct manager calls `restart()` of the construct between two handled inputs. It sends no input to the construct during the restart.

- After a restart, `running` holds the new construct. The entry keeps `link`, `startSeq`, and the status `running`. The manager then calls `onRestart(id)`.
- After a failed restart, the earlier process runs. When the earlier process ended before or during the restart, the result has `ended: true` and the construct becomes `failed`.
- The manager calls `onLoaded(id)` for each `onLoaded` of the launch.

### Step back

The input `constructs/rewind` has the payload `{ construct, ticks }`. The construct manager keeps a history of the ticks of each live product construct. It rewinds the product construct to the state before the tick that is `ticks` ticks back. When the history is shorter, it rewinds to the state before the first tick. An empty history gives the result `invalid` with the problem `The construct has no tick to step back.` at `payload.ticks`. The result is the `lastSend` of the entry, under the sequence number of the `constructs/rewind`.

The history starts again at a restart of the construct, so a step back goes back at most to the restart.

A step back keeps the `running` value that the product construct had before it. It keeps the changes of the product model that the construct manager sent after the target. The construct manager sends the rewind and these inputs in one turn, so no tick comes between them. A rewind or a replay of the workbench does not step the construct back again.

```ts
await client.submit(constructInputs.rewind({ construct: 'play', ticks: 1 }))
```

When a product construct process ends and no stop was requested, the manager reports `failed` with the message of `ended`.

The construct manager gives each product construct the changes of the model `product` as inputs. It reports `running`, `stopped`, or `failed` for each construct with `constructs/report`. A `failed` construct stays `failed` until a client sends `constructs/stop` and then `constructs/start`.

When the workbench hub has the part `product-bytes`, the manager gives each product construct its entries as `bytes` at the start. Before it sends the inputs of a change of the product, after the `hub/rewind` of a step back, and after an input that changes only `product-bytes`, it sends `bytes/add` for each entry that the part `bytes` of the construct does not hold. The source is `construct-manager`. In a step back, the `bytes/add` inputs come before the replayed store inputs, in the same turn. A rewind of the workbench removes no entry from a product construct.

A `constructs/stop` and a `constructs/start` always give a new product construct: a new link address and a time that starts from 0. This is also true when the hub applies both inputs in one pass.

The construct manager writes these log lines:

- `wishem: construct <id> runs in the process <pid>`
- `wishem: construct <id> runs, link at <link>`
- `wishem: construct <id>: <line>` for each line that the construct writes to the standard output or the standard error
- `wishem: construct <id> stopped`
- `wishem: construct <id> failed: <message>`
- `wishem: construct <id> started again in the process <pid> to load <names>.`
- `wishem: construct <id> did not start again: <message>. The earlier process runs.`
- `wishem: construct <id> did not start again: <message>. The earlier process ended.` (the earlier process ended before or during the restart)
- `wishem: construct <id>: the change of the product was refused: <message>`

## The product construct process

`childProcessLauncher(options)` starts one product construct in a product construct process. This is a child process that runs `dist/product-construct-process.js`. The launcher gives a `LaunchedConstruct`: the link address (`linkUrl`), the process ID (`pid`), the ports `input` and `reader`, the promise `ended`, and `close()`.

The order of the start:

1. The launcher forks the process and sends `start`. The message holds `id`, `model`, `running`, and, when `ProductConstructStart` has them, `bytes`, `stepMs`, and `productScripts`. The child sends `starting` when its modules are loaded. Then it loads the product scripts (`productScripts`, the absolute path of a folder, loaded with `loadScriptSet`), checks them, makes the hub with a script library, starts the hub, and sends `update/start` when it has product scripts. Then it starts the watch of the folder (`watchProductScripts`) and answers `ready`.
2. The child answers `ready`. The launcher opens a link on the IPC channel with the IDs `construct-manager` (input) and `construct-manager-reader` (output).
3. The launcher sends `serve`. The child serves the WebSocket link on a port that the system selects, starts the clock, and answers `serving` with the address.

The manager holds both IDs before any WebSocket client can connect. A WebSocket client that asks for one of them gets `refused` with `id-in-use`. Only the source `construct-manager` can send `hub/rewind`. The texts of one turn go in one IPC message, so the hub queues the inputs of a step back before the next tick.

The launcher gives each line of the standard output and the standard error of the child to `onLine`. A start that fails rejects with the message of the child, and then no process stays.

`close()` sends `stop`. The child sends `stopping` on each WebSocket link, frees its port, and ends. The launcher sends `SIGKILL` after `stopMs` (default 2000). Each call gives the same promise.

The child ends when its IPC channel disconnects. This happens when the parent ends for any cause, also `SIGKILL`. The launcher also starts a reaper for each product construct process and each check. The reaper is a small detached Node.js process with no permission model. It checks the parent and the child each 500 ms, kills the child with `SIGKILL` when the parent is gone, and ends when the child is gone. So a child with a blocked event loop also ends within about 1 s after a `SIGKILL` of the parent. The child ignores `SIGINT`: a Ctrl+C of the process group stops the construct through `stop` or the disconnect. `ended` resolves with a message when the child ends and no `close()` was called.

### The restart of a product construct

An install can add or change a package of the product. Only a new process can load it. `childProcessLauncher` tells its caller when a restart can load the package, and does the restart.

```ts
const launch = childProcessLauncher({ productScripts })
let construct = await launch(start, {
  onRestartWanted: async (names) => {
    const result = await construct.restart?.()
    if (result?.ok) {
      construct = result.construct
    }
  },
})
```

At each `scanned` of the process, the launcher reads the packages that need a new process (`packagesForNewProcess`). It compares with the versions that it recorded at the fork (`linkedVersions`). A link out of the project (`outsideLinks`) gives no restart. The names of the last result wait for a restart. An empty result removes the names.

The launcher calls `onRestartWanted(names)` when names wait and each condition is true:

- No task runs in the task process, and no entry of the part `tasks` is `working`.
- The part `update` holds no fault.

The launcher checks at each `scanned`, at the end of each task, and at each change of the part `tasks` or `update`. It calls the hook at most one time until `restart()` ends. An install alone makes no call: the call needs a load of the scripts.

The launcher calls `onLoaded()` after a `scanned` of a load that succeeded, when no name needs a new process and each condition is true. For a `scanned` before the launch or the restart resolves, the call comes after that, and only for the last `scanned`. A play-test launch makes no call.

`restart()` forks a new process (N), moves the state of the earlier process (O) to it, and closes O. It never rejects.

| Result                                | Cause                                                                                      | Effect                                                                                                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ ok: true, construct, subscribe }`  | N serves.                                                                                  | `construct` has the state and the `linkUrl` of O, a new `pid`, and `restart`. O ends. `subscribe` adds a listener to `construct.reader` that first gets each earlier event of N. |
| `{ ok: false, waiting: true }`        | A task runs or a fault is held.                                                            | O goes on. The names wait, and the launcher checks the conditions again.                                                                                                         |
| `{ ok: false, message }`              | N fails, or `close()` of the construct is called.                                          | N ends. The names are removed, except names of a `scanned` after the restart start. A running O goes on.                                                                         |
| `{ ok: false, message, ended: true }` | O ended before or during the restart, also after a kill of O at the start limit of `thaw`. | N ends. The names are removed, except names of a `scanned` after the restart start. O is gone, so the manager prints that the earlier process ended.                             |

- The limit `processStartMs` applies to N until `starting`. The limit `startMs` then applies until `serving`, also to the answer of O to `freeze`.
- No tick runs and no client of the link is connected from `freeze` until a process serves.
- After a failure that follows `freeze`, the launcher sends `thaw` to O. O serves the same port again. The launcher kills an O that does not answer `serving` in `startMs`, and `ended` of O gives the message. The result has `ended: true`.
- N gets new package read paths. The restart calls `onLine`, `onRestartWanted`, and `onLoaded` of the launch, not `onProcess`.
- A play-test launch has no `restart`.

The options `holdFreeze`, `holdRestart`, `holdServing`, and `limitTimer` are for tests. `limitTimer` is a `LimitTimer` (`set(callback, ms)` gives a function that cancels the call). The launcher starts the timers of `processStartMs`, `startMs`, `thawMs`, `stopMs`, and the `answerMs` of a submit and of a ping with it. The default uses `setTimeout` and `clearTimeout`.

### The messages of a state move

The parent of a product construct process can move its state to a second process with these IPC messages. The first process is O, and the second process is N.

| Message to the process                     | Answer                            | Behavior                                                                                                                 |
| ------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `start` with `restart: true`               | `loaded { digest }`               | N sends `starting`, and loads the scripts. It makes no hub.                                                              |
| `freeze`                                   | `frozen { seq, state, versions }` | O stops its clock and its watch, ends each WebSocket link with `stopping`, and releases the port. The hub runs on.       |
| `freeze`, with a task or a fault           | `busy`                            | A task is `working`, or a fault is held. O starts its clock and its watch again, and keeps its links.                    |
| `thaw`                                     | `serving { linkUrl }`             | O waits for the end of `freeze`. Then O serves the same port again, and starts its clock and its watch.                  |
| `resume { from: { seq, state }, earlier }` | `ready`                           | N makes its hub with the state and the sequence number. It sends no `update/start`. `earlier` is `versions` of `frozen`. |
| `serve { port }`                           | `serving { linkUrl }`             | N serves on the port, and starts its clock and its watch.                                                                |

- `versions` holds each version of the scripts with its digests.
- When the scripts of N differ from the version of the part `update`, N sends `update/reload` at the next version before `ready`, and prints `the scripts are loaded again (version <n>): <names>`. Else N sends no reload, and prints `the scripts are loaded again (version <n>)`.
- The process sends `scanned { loaded }` after each scan of its watch that loaded the folder. `loaded` is `false` when the load failed. The first scan after `thaw` or `busy` sends no `scanned`.
- A failure of a step gives `failed { message }`, and the process ends.
- `start` with `holdFreeze: true` is for tests. `freeze` answers `freeze-held` after the clock and the watch stop, and waits for `freeze-release` before the check. `thaw` also ends this wait.

### The bytes of a product construct

The option `readBytes` (a `ReadBytes`: `(hash) => Promise<Uint8Array | undefined>`) makes a product construct serve `GET /bytes/<hash>` on its link port. The product construct uses the bytes handler of `host-nodejs` (`withBytes`) with the part `bytes` of its hub. `ProductConstructOptions`, `ChildProcessLauncherOptions`, and `InProcessLauncherOptions` have the option.

A product construct process has no file access. For a request, it sends `{ t: 'bytes', request, hash }` to the launcher. The launcher calls `readBytes` and answers `{ t: 'bytes-answer', request, base64 }`. `base64` is absent when `readBytes` gives `undefined`. The answer has `error: true` when `readBytes` rejects or does not end in `answerMs`.

The launcher runs at most 4 reads at a time and holds at most 256 more. A request over the limit gets `error: true` at once. A product construct process gives status 503 for an `error` answer. A close of the process drops the waiting requests.

### The tasks of a product construct

A product construct has the part `tasks` (`createTasks` after the update subsystem and the wrapped store). The option `execute` (a `TaskExecutor`) of `startProductConstruct` attaches the task runner (`attachTaskRunner`) to the raw hub before `update/start`, so a task on `start` runs one time. The runner is not a link subsystem: `onLinkSubsystems` does not count it. `ProductConstruct.tasks` gives the `TaskRunner`. A task puts bytes with `tasks.addBytes(payload)`, which submits `bytes/add` and resolves after the hub applies it. The construct needs the option `bytes` for it. The runner prints its lines through `onFaultLine`.

`childProcessLauncher` with `productScripts` runs the tasks of each product construct process in one task process (`startTaskProcess`, started at the first task). The task process gets no `targets`. The launcher starts it with the start message `tasks: true`. The messages on the IPC channel are:

- `task-run { task, request }` and `task-stop { task }` (child to launcher). The child has an executor that sends them. The launcher runs the task in the task process and aborts its signal at `task-stop`.
- `task-progress { task, message }` and `task-done { task, outcome }` (launcher to child). The launcher passes them back from the task process.
- `task-bytes-add { request, payload }` (launcher to child) and `task-bytes-answer { request, error? }` (child to launcher). The child calls `addBytes` with the payload. The put of the task waits for the answer. The launcher rejects the put when no answer comes in `answerMs`.

The option `writeBytes` of `childProcessLauncher` (`(data) => Promise<string>`) writes the bytes of a put to the hidden store of the product model folder and gives the hash, for example `createByteStore({ folder }).write`. The launcher then sends `task-bytes-add` with the entry of `describeBytes`. It sends no input to a workbench construct. The page reads the bytes through `readBytes`. With no `writeBytes`, a put rejects with `The construct gives no byte services to a task.` A put over 32 MiB rejects with `The bytes are larger than 32 MiB.`, and the launcher writes no file. A get reads with `readBytes`.

The option `readSecrets` (`SecretReader`) of `childProcessLauncher` reads the values of the declared secrets of a task of a product script. The launcher gives it to the task process (see "The secrets of a task and the secret guard"). The product construct process gets no value. With no option, a task that declares a secret fails as missing.

```ts
import { childProcessLauncher } from '@thrashplay/wishem-construct-manager/node'
import { userSecretReader } from '@thrashplay/wishem-host-nodejs/secret-store'

const launch = childProcessLauncher({ productScripts: '/path/to/scripts', readSecrets: userSecretReader() })
```

The product construct process writes one line for each script that has a task on `time/advance` at its start and at each load of the scripts. The process ends the task process when the product construct process ends. `product-construct.tasks.test.ts` and `launchers.tasks.test.ts` test these. The test of the network grant skips on Node.js 24 with the reason `Node.js 24 has no network permission.`

### The trust model of a process that loads product scripts

`scriptProcessOptions(folder, { link, net })` (entry `node`) makes the `execArgv` and the `env` of each product construct process (`link: true`), each check (`link: false`), and each task process (`link: false, net: true`). The flags are `--permission` and one `--allow-fs-read=<real path>` for each read path. A product construct process and a task process get `--allow-net` on Node.js 25 or later, so their network is not limited. A check never gets it. The `env` is empty (on Windows, only `SystemRoot`).

The read paths are computed at each call:

- The real folder of `@thrashplay/wishem-construct-manager`, and the real folder of each package of the closure of its `dependencies`. The walk follows `dependencies` only.
- The folder of the product scripts.
- For a package in the closure that is in a `node_modules` folder and has no `dependencies` field in its `package.json`, the nearest enclosing `node_modules` folder. In the installed workbench, this is the `node_modules` folder of the installed workbench, which holds only the code of the workbench. In the checkout, this is the folder `node_modules/.pnpm/<package>/node_modules` of a third-party package with no dependencies (for example `ws`).
- With the option `builtInScripts`, the real path of that folder, and the package folders of the dependency closure of the nearest `package.json` at or above it. The folder gets no write path.
- For a scripts folder `<root>/<side>/scripts` of a project (`scriptPackages` of `@thrashplay/wishem-scripts/node`), the paths of `packageReadPaths`, which the result also gives as `readPaths`. A script imports only the packages of its side. With `slots: true` (each product construct process of `childProcessLauncher`, its task process, each check, the workbench script process, and its task process), the paths are the real path of `<root>/<side>/node_modules` and the slot folder `node_modules/.pnpm/<slot>/node_modules` of each package of the closure of the side. Such a process cannot read other packages by their paths, or a package that an install adds after its start. When the flags of the slot folders have more than 24000 characters, `node_modules/.pnpm` replaces them. Then `startScriptHost` gives a warning to `onWarning` at its start, and `childProcessLauncher` gives it to `onLine` at each start of a construct. With no `slots`, the paths are the real paths of `<root>/<side>/node_modules` and `<root>/node_modules/.pnpm`. A link out of the project (`outsideLinks`) removes all package read paths of its side (`<side>/node_modules` and `node_modules/.pnpm`, or each slot folder), or of both sides when the link is in `.pnpm`. `<side>/node_modules` or `node_modules/.pnpm` that is itself a link counts as a link out of the project, at any target. `projectLinks(folder)` makes the walk once for a start. The option `links` of `scriptProcessOptions`, `childProcessLauncher`, `checkProductScripts`, and `startScriptHost` reuses it. A path that leads to the root, to `product/model`, or to `workbench/` is never a read path. A scripts folder of the checkout adds none.

The model folder, the home folder, and the root of the repository are no read paths. A script cannot write a file, start a process, or start a worker thread. Each attempt gives `ERR_ACCESS_DENIED: <message>`.

The list is not the full reach:

- In the checkout, Node.js follows the links of pnpm in a granted `node_modules` folder. A script reads other package folders through them: `sample-product` with `model/state.json`, `eslint`, `vitest`, and the other packages that `construct-manager` links.
- In the installed workbench, a script reads the whole enclosing `node_modules` folder.
- A reloaded script has the same reach as a script of the start. The reload runs in the same process, with the same flags and the same environment, and it adds no flag. The network is the same as for a script of the start (question #885). `script-permissions.reload.test.ts` and `script-permissions.reload-flags.test.ts` test this with real processes.
- The IPC channel to the parent process stays open for the script. A script can send a message on it, also a message that looks like a message of the protocol.
- The network is not limited for a product construct process.

The permission model is not a boundary against code that is written to attack. A script is trusted code.

The reaper has no permission model, and it runs no script code. `startReaper` (`src/reaper.ts`, subpath `@thrashplay/wishem-construct-manager/reaper`) starts it for a child process. The product process `run.mjs` of a product build uses it for the construct process.

### The faults of a product construct process

Each fault gives `ended` a message, and the manager reports `failed`. The launcher does not start the construct again.

| Fault                                                                                  | Result                                                                                                               |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| The process ends                                                                       | `The process of the construct ended with the exit code <code>.` or `... with the signal <signal>.`                   |
| No `starting` in `processStartMs` (default 20000)                                      | The launch rejects with `The process of the construct did not start in <n> seconds.` The launcher kills the process. |
| No `serving` in `startMs` (default 10000) after `starting`                             | The launch rejects with `The construct did not start in <n> seconds.` The launcher kills the process.                |
| No `pong` in `answerMs` (default 5000) after a ping, sent each `pingMs` (default 1000) | `ended` resolves with `The construct did not answer in <n> seconds.` The launcher kills the process.                 |
| No result of a `submit` in `answerMs`                                                  | The `submit` of `input` rejects with the same message. The launcher kills the process.                               |
| The process does not end in `stopMs` after `close()`                                   | The launcher sends `SIGKILL`.                                                                                        |

A new process loads the current product scripts. A running process loads them again when a file changes (see "The reload of the product scripts"). The process writes the fault line and the wait line of a script to its standard error, so the construct manager prints `wishem: construct <id>: the script <name> failed at the event <event>: <message>` and `wishem: construct <id>: the script <name> waits for the field <field> of the prop "<prop>"`. A script that cannot be loaded rejects the launch with a message that names its file.

`inProcessLauncher(options)` runs the construct in this process with `startProductConstruct`, for tests with a fake clock. Its `LaunchedConstruct` also has `hub`.

### The play-test launch

`ProductConstructStart.playTest` (`{ input }`) starts a product construct that moves only at the inputs of its caller. It applies to `childProcessLauncher` and to `inProcessLauncher`:

- The input port has the ID `playTest.input` in place of `construct-manager`, so the record names that ID as the source. The output port stays `construct-manager-reader`. The port cannot send `hub/rewind`.
- No clock starts. A tick is the input `time/advance`. `startProductConstruct` has the same effect on the clock with `clock: false`.
- No watch of the product scripts folder. The construct runs the code of its start.
- No task runner and no task process. The entry of a task in the part `tasks` stays `working`, and `writeBytes` gets no call.
- The load of the scripts names the play-test in the text of a package that an install adds after the start: `The package <name> was installed after the start of the play-test. Start the play-test again to load <name>.`

The process, the permission model, `update/start`, the byte index, the bytes, the link, and the reaper are the same as for each other launch.

For a play-test launch, these differences replace the statements above on the input ID, the clock, the watch, and the tasks. The ID `construct-manager` is free: a link client can attach it, and that client can send `hub/rewind`.

### The run of a play-test

`runPlayTest(options)` is in the entry `node`. It starts one play-test construct with `options.launch`, runs the steps, and closes the construct. The type `PlayTestStep` is in the root entry.

```ts
const run = await runPlayTest({
  launch: inProcessLauncher({ productScripts }),
  start: { id: 'play-test-1', model, input: 'wish-1' },
  steps: [{ advance: { ticks: 3 } }],
  read: [counterComponent],
})
if (run.ok) {
  console.log(run.result.steps)
}
```

- `launch` is a `PlayTestLauncher`. `ProductConstructLauncher` meets it.
- `start` has the construct ID, the model, the ID of the input port, and optional `bytes`.
- `steps` are `{ set }`, `{ send }`, and `{ advance }` steps. `read` lists the component IDs whose values the result gives.
- `limitMs` (default 60000) limits the run from the end of the launch. `stepWaitMs` (default 5000) limits the wait for one input.
- `onLine` gets each output line of the construct.
- The result is `{ ok: true, result }` with a `PlayTestResult`, or `{ ok: false, text }` for a launch error. A refused step, 20 faults, the limit, and the end of the construct give a `result` with `stopped`.
- An abort of `signal` rejects the run with the reason of the signal. The construct is closed in each case.

`valuesOf(model, read)` gives the `PlayTestValue` items of the listed components.

### The form and the check of a kept play-test

The subpath export `./kept-play-test` holds the form of a kept play-test (`KeptPlayTest`) and its check. It uses no Node.js API. The root entry does not export it: `zod` would enter the bundle of the workbench page.

```ts
import {
  checkExpectations,
  describeFailure,
  parseKeptPlayTest,
} from '@thrashplay/wishem-construct-manager/kept-play-test'

const parsed = parseKeptPlayTest('count-adds-three', text, model)
if (parsed.ok) {
  const failures = checkExpectations(parsed.test, run.result, model)
  failures.forEach((failure) => console.log(describeFailure(failure)))
}
```

- `KEPT_PLAY_TEST_NAME` is the rule of a name. `keptPlayTestPath(name)` gives `tests/<name>.playtest.json`.
- `parseKeptPlayTest(name, text, model)` checks the file with `zod` and checks each component and field against the model. It gives the test, or a list of `KeptPlayTestProblem` items with a `path` (for example `expect[0].component`) and a `text`. The path of a problem of the whole file is empty.
- `formatKeptPlayTest(test)` writes the keys `rule`, `steps`, and `expect` with `JSON.stringify(value, null, 2)` and a line end.
- `checkExpectations(test, result, model)` gives one failure for each fault, one for a stop, and one for each expected value that is not equal to the value after its step. A component that the step does not give has the value `undefined`.
- `describeFailure(failure)` gives one line, for example `step 1: Counter (c_…) field count (fld_…): expected 3, got 6`.

## The script host

`startScriptHost({ folder, builtInScripts, callTimeoutMs, startTimeoutMs, limitTimer, onLine, onWarning, byteIndex, targets, isPerson, taskBytes, readSecrets })` (entry `node`) runs the scripts of a workbench in a script process. It gives a `ScriptHost`: the ID of the current process (`pid`), the model subsystem `update` (the update proxy), the task process `tasks` (see "The workbench tasks"), the `state` (`running` or `down`), the message of the failure (`failure`), the listeners `onScan`, `onWatchLine`, `onDown`, and `onRefused`, `scanned(scan, result)`, `missingPackages()`, `restart(from)`, `reloadFromDigests(version)` (see "The restart of the script process"), and `close()`. The start rejects with a `ScriptError` when the folder cannot be loaded, and with an `Error` when the process does not start in `startTimeoutMs` (default 20000). No process stays after a rejected start.

At each scan of the current process, the host records the linked versions (`recordLinkedVersions`).

The parts:

- With `builtInScripts`, the script process and the task process load that folder with `folder` (see "The built-in scripts folder" of `@thrashplay/wishem-scripts`). The watch does not watch it. The script process writes one line for each problem of a load, through `onLine`.
- The script process (`dist/script-host/process.js`) is a child process of the process that calls `startScriptHost`. It loads the folder, runs the update subsystem of `update` with the parts of the request, watches the folder (`watchProductScripts`), and answers one request for each call. With the option `isPerson` (see `update`), the host calls it for the source of each input and sends the result with the request, so the gate of a script with a secret is in the update subsystem of the script process, also after a restart.
- The script bridge (`dist/script-host/worker.js`) is a worker thread that forks the script process, starts a reaper for it, and relays each request and its answer over the IPC channel.
- The update proxy is the model subsystem `update` that the hub runs. For each input it sends one synchronous call through the bridge: the thread blocks with `Atomics.wait` until the answer arrives or `callTimeoutMs` (default 5000) ends. The link, the page server, and the construct manager of the process wait for the call. The request holds the part `update`, the recorded input, and the parts `store`, `bytes`, `product`, `product-bytes`, and `time` of the joined state when they exist, and no other part. The part `bytes` needs the option `byteIndex`. The parts `product` and `product-bytes` need the option `targets`.

The option `targets` lists the IDs of the other stores that a script can name (`['product']` when a workbench has a product). The script process makes a store for each ID with the byte index `<ID>-bytes`, and runs the update subsystem in the mode `refuse` (`invalidReference: 'refuse'`).

The option `readSecrets` (`SecretReader`) reads the values of the declared secrets of a workbench task. The host gives it to its task process (see "The secrets of a task and the secret guard"). With no option, a task that declares a secret fails as missing.

The lines that the scripts write and the lines of the watch go to `onLine` (default: `console.log`). A warning of the host goes to `onWarning` (default: `console.log`). It is a complete line of the terminal, so print it with no prefix.

```ts
import { startScriptHost } from '@thrashplay/wishem-construct-manager/node'

const host = await startScriptHost({ folder: '/path/to/scripts', onLine: (line) => console.log(line) })
host.onDown((message) => console.log(message))
// host.update is a model subsystem with the ID `update`.
await host.close()
```

### The scripts port

`attachScriptHost(hub, host, { onLine, onScan, holdScriptsStart, onRestart, onLoaded })` (entry `node`) connects the host to a running hub. It attaches the task runner and then `attachScripts(hub, { onFault, onWait })`, so the first input of the record is `update/start` from the source `scripts`. With no hold, the port submits `update/start` before `attachScriptHost` returns its promise. The promise resolves after `update/start` is applied. It gives an `AttachedScriptHost` with the `port` and `close()`.

Use it as the option `onStart` of `startConstruct`, with `wrapStore: (store) => [host.update, createWritesStore(store)]` and `subsystems: [createTasks({ inputs: host.update.inputs })]`. The link then serves after `update/start`.

- Each `scan` message of the script process becomes `port.reloaded(version, digest, changed)` or `port.reloadFailed(message)`. A scan with no `version` and no `error` (a save that changed no script) sends no input and prints no line. `attachScriptHost` answers each scan with `host.scanned`. `onScan` of the options gets the scan, with the promise `submitted` of its input, before the input is applied. A scan that arrives while the start is held is submitted after `update/start`.
- A rewind sends `update/reload` for the last load, because the port of the workbench has no library.
- At each scan, `attachScriptHost` restarts the script process when `missingPackages()` gives a name, no task runs, and the part `update` holds no fault (see "The restart of the script process"). It submits the reload of the new process in place of the input of the scan, and prints `the workbench scripts started again in the process <pid> to load <names>.` and `the scripts are loaded again (version <n>): <names>`. Then it calls the option `onRestart`. A scan that arrives during a restart waits for its end.
- At a scan with no task, no fault, and no name from `missingPackages()`, `attachScriptHost` calls the option `onLoaded` after the hub applies the input of the scan.
- After a restart while the install status is `running` or `pending`, `attachScriptHost` calls `onLoaded` at the `installed` report of that install, when `missingPackages()` gives no name.
- After a restart with no switch, the scripts port keeps the last load of the earlier process.
- When the restart fails, `attachScriptHost` prints `the workbench scripts did not start again: <message>. The earlier process runs.` and submits the input of the scan. The next scan tries again.
- When an applied input leaves the part `update` at a version that the process holds only by digests, `attachScriptHost` submits `update/reload` of the set of the process (`reloadFromDigests`).
- The option `codeDigest` of `attachScriptHost` goes to `attachScripts`. It gives the digest of the scripts of the part `code`, for example `() => codeDigests(hub.read().code).digest`. With it, a rewind runs no `reload` handler of the undone code, and a scan of undone code gets success with no input (see `attachScripts` in `update`).
- Each line has the prefix `wishem: `. The lines are the fault of a script (one line for each fault), the wait of a script (one line for each new wait: `the script <name> waits for the field <field> of the prop "<prop>"`), the write of a handler (`the script <name> set <label> of <component ID> (input <seq>, <type>)`, and `cleared` in place of `set` for a cleared field; no line after `hub/rewind`), the new asset of a task result (`the script <name> added the asset <asset ID> (input <seq>, <type>)`, with ` in the product` after the asset ID for an asset of the product; no line after `hub/rewind`), the lines of the watch, and the failure of the host (`the workbench scripts stopped: <message>. Restart the workbench to run scripts again.`).
- When the host goes down, the port closes, so no input, no fault line, and no wait line follows the failure.

### The writes into the product

A handler of a workbench script can write through a reference into the product (`{ through: { target: { image: hash } } }`). The write has `store: 'product'`. It changes the part `product` in the input of its event, and the wrapped store of the product (`createWritesStore(product, { owner: 'store', inputs: host.update.inputs })`) applies it. A write of a hash that `product-bytes` does not hold is a fault of the handler. The call carries the whole model of the product, so a script reads the product model only through `ref`. The lookups of the context read the model of the store.

A write through a reference that is not valid refuses the input with `InputRefusedError`. The problem has the path `["through", <component ID of the script>, <prop>]`. The proxy calls each `onRefused` listener with the input and the problems before it throws. A `tasks/result` is not refused: the task fails and no write applies. An error in `update/start` is a fault with `reference` and not a refusal.

The terminal lines:

- `wishem: the script <name> set <label> of <component ID> in the product (input <seq>, <type>)` for a write into the product (`cleared` for a cleared field). `<label>` is the label of the field in the part `product`.
- `wishem: <problem> The input <type> is refused.` for each problem whose path starts with `through`, also for `update/reload` and `store/replace-model`.

A forged answer of a script process can also write into the product. The permission model does not stop it.

### The limits

- A call that does not end in `callTimeoutMs` makes the host kill the script process with `SIGKILL`. A handler that never ends is a fault of the script.
- A script process that ends, or that answers with an error, makes the host go `down` with a message such as `The workbench script process ended with the exit code 3.`
- A `down` host never starts the process again. The proxy makes no more calls. Each new input that is not in the kept answers (see below) gets a part `update` with a fault that has the script `workbench scripts` and the message of the failure, and the input of the store still applies. A new `update/send` or `update/resume` is refused with `InputRefusedError`: `The workbench script process is not running. Restart the workbench.`
- The proxy keeps the answer of each input that it applied, keyed by the `RecordedInput` object. After a failure, a replay of `hub/rewind` finds each recorded input in the kept answers and gives its answer with no call, so a rewind to each position of the record works. A replayed input that has no kept answer is refused.
- `close()` sends `close` to the script process, then `SIGKILL` after 5 seconds, and ends the worker thread. Each call gives the same promise. A reaper kills a script process that stays when the process of the host ends.
- The workbench runs the scripts again only after a restart of the workbench.

### The restart of the script process

A running process does not read a package that an install adds after its start. It also keeps the version of a package that it imported, because Node.js keeps the real path of the package link. A restart gives a new script process and a new task process with new read paths. The hub, its record, and the subsystem `update` stay. `attachScriptHost` does the restart at a load of the scripts. The calls below are the contract of the host.

`missingPackages()` gives the names of the packages of the side that need a new process: each package whose slot folder the current process does not read, and each package whose installed version changed after the start of the process. A process that reads `node_modules/.pnpm` reads each slot. The result is `[]` for a folder that is not in a project and for a project with a link out of the project.

```ts
const reload = await host.restart(part.version)
const result = await port.reloaded(reload.version, reload.digest, reload.changed)
if (result.ok) {
  reload.commit()
} else {
  reload.abort()
}
```

- `restart(from)` takes the version of the part `update`. `changed` holds the scripts that differ from that version.
- `restart(from)` forks a process that loads the folder and holds each earlier version by its digests. A set with the digest of an earlier version gets that version. Else it gets the next version.
- The option `limitTimer` is for tests: a `LimitTimer` that starts the timer of `startTimeoutMs`. The default uses `setTimeout` and `clearTimeout`.
- `restart(from)` rejects when the folder cannot be loaded, the new process ends or does not start in `startTimeoutMs`, or a different restart runs. The earlier process then continues.
- `restart(from)` also rejects when the host is down or closed. The earlier process then does not continue.
- The update proxy sends the next new `update/reload` to the new process. When that process gives a part, each later input goes to it. Else the reload is refused, and the earlier process continues.
- `commit()` and `abort()` end the restart. Each keeps the process that the proxy calls, and closes the other process. After a switch, the new process then watches the folder.
- After the switch, a replayed input from before the reload gets its kept answer. An input with no kept answer is refused with `The workbench script process started again. The input <seq> has no kept answer.`
- A new task runs in a new task process. The earlier task process closes after its last task. `tasks.running` counts the tasks of each task process.
- Each start prints the warning of the read paths, when there is one.

`reloadFromDigests(version)` gives `{ version, digest, changed }` of the current set when the current process holds `version` only by its digests, and else `undefined`. A rewind can leave the part `update` at such a version. The process applies only `update/reload` at that version.

### The trust model of the script process

`startScriptHost` forks the script process with `scriptProcessOptions(folder, { link: false, slots: true })`. The flags are `--permission` and one `--allow-fs-read=<real path>` for each read path of "The trust model of a process that loads product scripts" (with the scripts folder). The environment is empty. A script cannot write a file, start a process, or start a worker thread, and it reads no variable of the host process. Each attempt gives `ERR_ACCESS_DENIED`. `--allow-net` is never set, also when the host runs tasks, so the script process has no network. On Node.js 26, a script that opens a TCP connection gets `ERR_ACCESS_DENIED`. `host-permissions.test.ts` tests each of these with real processes.

The same limits as for the product construct process apply:

- In the checkout, a script reads other package folders through the links of pnpm in a granted `node_modules` folder.
- The IPC channel to the host process is an open file descriptor. The permission model does not close it. A script can call `process.send`.
- The host trusts the reply of the script process. The bridge relays only the first answer for the ID of a call, but a handler can forge that answer, a `scan` message, or a `line` message. A forged answer can write a field of a different component, or give a different script name. It gives no file, no network, and no secret.

The permission model is not a boundary against code that is written to attack. A script is trusted code.

### The workbench tasks

A workbench task (`task(...)` of `@thrashplay/wishem-scripts`) runs in the task process `host.tasks`, with the code of the digest of its mark. The workbench process and the script process never load the code of a task.

- `attachScriptHost` attaches `attachTaskRunner(hub, { execute: host.tasks.execute })` before `attachScripts`, so the runner sees the applied `update/start` and runs each task on `start` one time. `close()` of the attached host closes the runner.
- `host.tasks` starts at the first task, with the folder, `links`, and `targets` of the host. The script process keeps its own flags. It gets no `--allow-net`.
- The option `taskBytes` gives the byte services of the workbench construct (`construct.bytes.store`, and with a product `construct.bytes.product`). It is a function that returns a promise, so it can resolve when `startConstruct` returns. A put of a task on `start` waits for it, and the start does not wait for the task. With no `taskBytes`, a put or a get of a task rejects with `The workbench gives no byte services to a task.`
- The runner prints `wishem: the task <event> of <component> started`, and then `... ended` or `... failed: <error>` through the `onLine` of `attachScriptHost`. For a run that called `eachImage`, the line is `... ended (eachImage: <run> run, <cached> from the cache)`. The second line shows the outcome that the hub applied for the result of the task, so a cycle or a write problem gives `failed`. The lines of the task process (its standard output and error) go to the `onLine` of `startScriptHost`.
- At the start and at each load of the scripts, the script process writes one line for each script that has a task on `time/advance`: `the script <name> runs a task at each tick of time/advance`. The line goes to the `onLine` of `startScriptHost`.
- When the task process ends during a task, the entry of the task is `failed` with `The task process ended (<exit code or signal>).`, and `fault` of the part `update` stays `null`. A `store/set-field` with a handler of `changed` applies in its call limit while a task waits.
- `close()` of the host closes the script process and the task process.

`host-tasks.test.ts` and `host-permissions.test.ts` test these with a real host, a hub, and the fake image service. The test of the network grant skips on Node.js 24 with the reason `Node.js 24 has no network permission.`

## The task storage

`attachTaskStorage(hub, { folder, onLine })` (entry `node`) keeps the facts of the task results of the workbench in `.wishem/tasks.json` of the model folder `folder`. A fact holds what the last successful result of a component was made from (`made`: field IDs and a hash). The file holds no status, no error, and no value of a field.

```ts
const storage = await attachTaskStorage(hub, { folder: 'workbench/model', onLine: console.log })
const scripts = await attachScriptHost(hub, host)
// ...
await storage.close() // before the hub stops
```

```json
{ "version": 1, "facts": { "<component ID>": { "fields": ["<field ID>"], "hash": "fnv1a64-9c3e5a0b7f2d4e16" } } }
```

- The storage attaches the input subsystem `task-storage` and the output subsystem `task-storage-reader` to a running hub. Call it before `attachScriptHost`, so that `tasks/restore` comes before `update/start`.
- At the start, it sends `tasks/restore` with the facts of the file, and resolves after the hub applies it. A file that does not exist gives no input. A refusal gives the line `wishem: the restore of .wishem/tasks.json is refused: <problems>`.
- A file that is larger than 4 MiB or does not have the form above gives the line `wishem: .wishem/tasks.json is not valid, so it is ignored` and no input. The next change of the facts replaces it.
- A read that fails for a reason other than a file that does not exist gives the line `wishem: .wishem/tasks.json cannot be read, so it is not kept: <message>` and no input. The storage writes no file until the process stops.
- After each applied input, also a rewind, the storage writes the file when the facts of the part `tasks` change. Each write replaces `.wishem/tasks.json.tmp` and renames it. One write runs at a time, and the changes during a write give one more write.
- A failed write gives the line `wishem: .wishem/tasks.json cannot be written: <message>`. The next change writes again.
- `close()` resolves after the write in flight and the one write that waits. The ID `task-storage` stays in use until the hub stops.

## The task process

A task runs only in a task process. A process that holds the hub or a link never runs task code. `startTaskProcess` (entry `node`, and the subpath `task-process`) starts the parent of a task process:

```ts
import { startTaskProcess } from '@thrashplay/wishem-construct-manager/task-process'

const tasks = startTaskProcess({ folder, bytes: async () => ({ put, get }) })
const outcome = await tasks.execute(request, signal, (message) => console.log(message))
await tasks.close()
```

- `execute` is a `TaskExecutor` of `@thrashplay/wishem-update`. It starts the process at its first call and never rejects. The outcome is `{ result }` or `{ error }`. A `{ result }` of a run that called `eachImage` also holds `images: { run, cached }`. The parent keeps `images` only when `run` and `cached` are integers of 0 or more.
- The process runs `dist/task-process-entry.js` with `scriptProcessOptions(folder, { link: false, net: true, builtInScripts })` (the task processes of the script host and of `childProcessLauncher` add `slots: true`): the permission model, the read paths of the scripts folder, no write, no child process, no worker thread, no variable, and `--allow-net` on Node.js 25 or later. It serves no link and has no connection to the hub. It gets only the task request and a byte channel to its parent. The options `entry`, `args`, and `execArgv` replace the entry, its arguments, and its flags.
- The option `targets` lists the IDs of the target stores of the construct. The parent sends them to the process in the message `init` before the first task, and `serveTasks` gives them to `runTask`, so `context.ref` gives the same result as in the construct.
- The messages on the IPC channel are `ToTaskProcess` (`init`, `run`, `stop`, `bytes-answer`) and `FromTaskProcess` (`progress`, `bytes-put`, `bytes-get`, `done`). The parent does each `bytes-put` and `bytes-get` with the services of the option `bytes`. A put of more than 32 MiB gives the error `The bytes are larger than 32 MiB.` The child side is `serveTasks(load)`.
- `serveTasks` keeps each loaded `ScriptSet` by its digest. For a digest that it does not hold, it calls `load`. When the set has another digest, the task fails with `The code of the script <name> changed before the task ran.`
- A task uses the network with `context.fetch`. `serveTasks` gives `runTask` the `fetch` of the process.
- A task process keeps the cache of `eachImage` in its memory (4096 values, 64 MiB). `serveTasks` gives `runTask` the cache and the digest of the script. A new process starts with an empty cache. The task process of a build has no cache, because its script set has no digests.
- A `stop` aborts the signal of the task, and with it each request of `context.fetch`. When the process gives no `done` in `stopMs` (default 5000), the parent kills it with `SIGKILL`. For a task with `partial`, this time is at least 12 000 ms, which is more than the 10 s wait of the task runner. From the stop of such a task, its process gets no new task: the next task starts a new process. The earlier process ends after its last task.
- When the process ends, each open task fails with `The task process ended (<exit code or signal>).`, and the next task starts a new process. `close` kills the process and resolves when it has ended.
- `running` is the number of tasks that run now. `closeWhenIdle` closes the process when no task runs.
- The parent drops the `ExperimentalWarning` line of `--allow-net` and the line after it from the standard error of the process, and passes each other line to `onLine`.

### The secrets of a task and the secret guard

- The option `readSecrets` of `startTaskProcess` (`SecretReader`, `(names) => Promise<Record<string, string>>`) reads the values of the secrets. The parent calls it at each run of a task whose mark has `secrets`, before it starts a process and before it sends `run`. A task with no declared secret calls no reader. With no option, the reader gives no value, so a task that declares a secret fails as missing. A stop during the read ends the task with `The task was stopped.` and sends no `run`.
- The parent sends the values only in the message `run`, as `secrets`. The message holds only the declared names.
- A task fails with no `run` in these cases:
  - A name has no value: `The secret "<name>" is not in the secret store.`
  - A value is not usable: `The secret "<name>" has no usable value.` A usable value follows `secretValueProblem` of `@thrashplay/wishem-host-nodejs/secret-store`: a well-formed string of 8 to 4096 characters with no character in U+0000 to U+001F, U+007F to U+009F, U+2028, or U+2029.
  - The reader rejects: the text of the error. A `SecretStoreError` holds the path of the store file and no value.
- The parent makes one guard for each process that it starts. The guard holds each value that the process got, also a value of an earlier task and an old value. For each value it checks the exact text, the URL-encoded text, and the JSON-escaped text. When two names have one value, a hit names the first name in the sorted order.
- The guard checks each message of the process before anything else:
  - `done` with `result`: a key, a string, or the decimal text of a number that holds a value gives the outcome `{ error: SECRET_REFUSAL(name) }`. The text is `The task result holds the value of the secret "<name>". The result is refused.` The check does not recurse.
  - `done` with `error`, and `progress`: the parent replaces each value with `[secret <name>]`. A progress message that is not a string goes through `String`.
  - `bytes-put`: bytes or media type that hold a value get the answer `The put holds the value of the secret "<name>". The put is refused.` The parent calls no `bytes.put`.
  - `bytes-get`: a hash that holds a value gets the answer `The get holds the value of the secret "<name>". The get is refused.`
  - Each line of the standard output and the standard error: the parent replaces each value before `onLine`.
- The task process of the entry `task-process-entry` has a guard of its own with the values of each `run`. It replaces each value in the text of an asynchronous error before it cuts the text to 500 characters, so a cut leaves no part of a value. A process that calls `serveTasks` gets this only when it gives one guard to `serveTasks` and to `handleScriptErrors`.
- `serveTasks` sets `inspect.defaultOptions.maxStringLength` to `Infinity`, so the output of `util.inspect` shows each string in full and the parent mask finds the whole value. A script can set it again (the guard does not cover code that attacks).
- When the guard throws, it fails closed: a result gives `{ error: SECRET_GUARD_FAILED }` (`The guard cannot check the task result. The result is refused.`), a put or a get gets `The guard cannot check the bytes. The put is refused.` or `... The get is refused.`, and a progress message or a line becomes `[the guard failed]`. When the guard cannot take the values of a task, the task gives `{ error: SECRET_GUARD_FAILED }` with no `run`.
- Each handler of a message of the process is total. The parent drops a message that is not a plain object, a message of an unknown type, and a message of a task that is not open. A `done` with an outcome that is not a plain object ends the task with `The task process sent an outcome that is not valid.` A put whose `base64` or `mediaType` is not a string, or a get whose `hash` is not a string, gets the answer `The put message is not valid. The put is refused.` or `The get message is not valid. The get is refused.` The parent calls no byte service for it.
- The guard does not cover the network of a task, a forged `task-run` name, or a read of the raw `run` message by a script.

`secret-guard.test.ts`, `task-process.secrets.test.ts`, and `task-process.guard-failure.test.ts` test these. `SECRET_REFUSAL`, `SECRET_GUARD_FAILED`, and `SecretReader` come from the entry `node`.

`task-process.test.ts` and `task-process.permissions.test.ts` test these with real processes and the fake image service. The test of the network grant skips on Node.js 24 with the reason `Node.js 24 has no network permission.`

## The check of the product scripts

`checkProductScripts(folder, { onLine, startMs, answerMs, signal, limitTimer })` loads the scripts of `folder` with `loadScripts` in a short child process. It gives each line of the standard output and the standard error of the child to `onLine`. It never rejects. It gives `{ ok: true, count }`, or `{ ok: false, reason, message, packageFolder? }`. `reason` is `scripts` (the message of an error of the loader; for a package that an install adds after the start of the check, the text is `The package <name> was installed after the start of the check. Check the scripts again to load <name>.`; with `packageFolder`, the folder of the product package whose code failed, when the `ScriptError` has one) or `load` (the child failed, the child did not start the load in `startMs`, default 20000, or the load did not end in `answerMs`, default 5000). The option `signal` stops the check: an abort kills the child with `SIGKILL` and gives `{ ok: false, reason: 'load', message: 'The check was stopped.' }`. A signal that aborted before the call gives the same result and starts no child. The launcher kills the child in each case, so no process stays. The option `limitTimer` is for tests: a `LimitTimer` that starts the timers of `startMs` and `answerMs`. The default uses `setTimeout` and `clearTimeout`.

`inProcessLauncher({ scripts })` gives the scripts to the construct. The fault lines and the wait lines of a construct go to `onLine` of the hooks of the launch.

`inProcessLauncher({ productScripts, onScriptsScan })` loads the folder `productScripts` in this process with `loadScriptSet`, and watches it. The lines of a reload go to `onLine` of the hooks. The option `onScriptsScan` gets each scan of the watch (see below). It is for tests, which run a folder whose name matches the rule of `vitest.config.d/10-external-scripts.ts`, so that Node.js loads it and not Vite.

## The reload of the product scripts

`watchProductScripts(folder, port, current, options)` (entry `node`) joins `watchScripts` of `scripts` with the scripts port of `update`. `current` is the set that the process loaded at its start, and the option `firstVersion` is its version (default 1). A product construct process starts it after `attachScripts`, and `startProductConstruct` starts it through the option `startWatch`. A scan runs for the first time when the watch starts, and after each burst of changes of the folder. A scan does these steps:

1. It reads and hashes the files with `readScriptDigests`. It imports nothing. When the digest of the set equals the digest of the current set and the last load succeeded, the scan ends. It sends nothing and prints no line. With the option `reportUnchanged`, such a scan after a change of the folder calls `unchanged()` of the port and waits for it. The workbench script process sets this option.
2. Otherwise it loads the folder with `loadScriptSet`. When the load succeeds, it calls `port.reload(set)` and prints `the scripts are loaded again (version <n>): <names>`. A set with no changed script gives the line with no names, and sends `update/reload` with the current version. This clears the last `reloadError`. A script whose files are removed (its code file or its sidecar) is a removed script: the set without it is a new version, the line names it, and its components get no more events.
3. When the load fails, it calls `port.reloadFailed(message)` and prints `the scripts cannot be loaded again: <message>`. The earlier code runs. When the watch of the folder fails (for example, the folder is removed), the watch calls `port.reloadFailed` with `The watch of the folder <folder> failed: <message>`, and prints a line. The next scan loads again, also when the digest of the files equals the digest of the failed load.

One scan runs at a time. A change that comes while a scan runs sets a dirty flag, and one more scan follows. After each 500 imports of the process (the option `warnEvery`), the watch prints `the scripts are loaded <n> times; each load stays in memory; press Stop and Run to free it`. The construct manager prints each line after `wishem: construct <id>: `.

The option `onScan(scan)` is for tests. It is called when the compare of a scan ends, before the submit of the scan is applied. `scan.changed` holds the names of the changed scripts, `scan.version` the new version, `scan.error` the message of a failed load, and `scan.submitted` the promise of the input that the scan sent. A scan that sent no input has no `submitted`.

```ts
import { watchProductScripts } from '@thrashplay/wishem-construct-manager/node'

// `port` is the result of `attachScripts(hub, { library })`, and `set` is the first `loadScriptSet(folder)`.
const watch = await watchProductScripts(folder, port, set, {
  onLine: (line) => console.log(line),
  onScan: (scan) => console.log(scan.changed),
})
watch.close()
```

## The replay of a record with code

`recordedLibrary({ record, code?, part, builtInScripts? })` (entry `node`) makes the `ScriptLibrary` for the replay of `record` in a process that has no scripts folder. `code` is the record of the workbench that holds the code. The default is `record`. `part` is the code part: `code` for a record of the workbench, and `product-code` for the record of a product construct. Give `builtInScripts` for a record of a process that had this folder.

- `codeVersions(record, part)` gives each different code part of a record, in the order of the sequence numbers. It covers the part of the start, each `set-files` of the part, and the target of each `hub/rewind`.
- For each version that the record needs (the part `update` of its start and each `update/reload`), the function takes the first code with the digest of that version. It writes the `scripts/` files of that code to a new temporary folder, loads them with `loadScriptSet`, compares the digest again, and removes the folder.
- A version with no code, or with code that does not load (an import of `./lib/x.ts` or of a package that the process does not have), has no set. The function does not reject. The replay gives the error `The version <n> of the scripts is not loaded in this process.`.
- The library gets the version 1 as an empty set with the digest `""` when no code is found for it. The replay then gives the error that the version 1 is not the version of the record.

The function runs the code of the designer in the process that calls it. Never call it in the workbench process.

```ts
import { recordedLibrary } from '@thrashplay/wishem-construct-manager/node'

// Give `library` to `createUpdate({ store, library })` of the hub that replays `productRecord`.
const library = await recordedLibrary({ record: productRecord, code: workbenchRecord, part: 'product-code' })
```

## The model host

`createModelHost(options)` (entry `node`) runs the Claude command for the model asks of a stage task. It gives `{ criteriaMark, ask(request, signal?), stop() }`.

For each ask, the host makes a new temporary folder, writes the images as `a.png` to `z.png`, then `p27.png`, `p28.png`, and so on in their order (at most 40), and runs the command in that folder, in its own process group, with the login of the user. It removes the folder after each ask, also after a failure or a stop. The command is called with these arguments:

```
-p <text and the line of the files> --model <model> --system-prompt <system> --output-format json
  --no-session-persistence --tools Read --allowedTools "Read(./**)" --permission-mode dontAsk --restricted
  --strict-mcp-config --disable-slash-commands --safe-mode
```

The line of the files is `The pictures are the files a.png, b.png in this order. Read each one.` The model reads only the files of the temporary folder. The answer text is `result` of the JSON output. The tokens are the sum of `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, and `output_tokens` of `usage`.

Options:

- `command`: the program and its fixed arguments. The default is the one program path of `WISHEM_MODEL_COMMAND`, or `claude`.
- `criteria`, `fixedTexts`: see "The criteria" below.
- `log`: the file of the model log (the workbench gives it the value of `WISHEM_MODEL_LOG`).
- `env`: variables for the command, besides the environment of the process.
- `timeoutMs`: the limit of one ask. The default is 120 seconds.

### The failures

| Failure                                   | Error                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| The command is not on the path            | `Error`: `The Claude command is not on the path. Install Claude Code and log in with claude.`          |
| The ask passes the limit                  | `ModelCommandError` (`@thrashplay/wishem-scripts`): `The model command did not answer in 120 seconds.` |
| A non-zero exit, an error result, no JSON | `ModelCommandError`: `The model command failed: <the last 300 characters of stderr>`                   |
| The exit code 3                           | `ModelRefusedError`: the first line of stderr                                                          |
| A marker outside a fixed text             | `ModelRefusedError`: `The criteria marker is not in a fixed text.` No command runs.                    |
| A fixed text and no criteria              | `ModelRefusedError`: `The model service has no criteria.` No command runs.                             |
| A stop (the signal or `stop()`)           | `Error`: `The task was stopped.` The host kills the process group.                                     |

A judge stage treats a `ModelCommandError` as an invalid sample. Each other error ends the run.

### The criteria

`readCriteriaFile(file)` reads a file and replaces each line break and each run of white space with one space. The workbench reads the file of `WISHEM_JUDGE_CRITERIA` (an absolute path) at its start, and gives the text to the host as `criteria`. It gives the fixed texts of the judge as `fixedTexts`, in the marker form.

- A `system` text that is byte-equal to a fixed text gets the criteria in place of each marker `{{criteria}}`.
- The marker in the `text`, or in a `system` text that is not a fixed text, fails the ask. The host appends a line with `refused` and `criteria-refused` to the model log.
- An ask with no marker goes to the command unchanged.
- `criteriaMark` is the mark of the criteria (`criteriaMarkOf`), or `none` with no criteria.
- The host removes the criteria from the text of each error of the command. No error, log line, or file of the project holds the criteria.
- The host replaces each run of 5 words of the criteria in a model answer with `[removed]`. It does this for each JSON string of the answer, one string at a time. The answer stays valid JSON, and the host holds back and drops no note.

### The model log

`WISHEM_MODEL_LOG` names the file of the model log. For each refusal of a marker, the host appends one JSON line: `time`, `model`, `status` (`refused`), and `reason` (`criteria-refused`). A line holds no text of an ask or of an answer, and no criteria. With no value, the host writes no log.

### The tests

The tests use the fake command `wishem-fake-claude` of `@thrashplay/wishem-fake-image-service`, behind small test programs. No test runs the real Claude command.
