# @thrashplay/wishem-update

The update subsystem of a Wishem construct. It runs the handlers of the scripts of a product. The package uses no Node.js API. The command `pnpm build --filter @thrashplay/wishem-update` fails when a source file uses a Node.js module or global.

## The two subsystems

`createUpdate({ store, scripts })` or `createUpdate({ store, library })` gives two model subsystems:

- The update subsystem has the ID `update`. It holds the state of the scripts (the part `update`) and runs the handlers.
- The wrapped store has the ID and the first part of `store`. It applies each input type of the store as the store does, and then the writes of the handlers of that input.

Put them in this order after the `time` subsystem of `@thrashplay/wishem-clock`: `[time, ...createUpdate(...)]`. A construct has one update subsystem. The two subsystems declare the same input types: each input type of the store, `time/advance`, `time/set-running`, `update/start`, `update/reload`, `update/reload-failed`, `update/send`, `update/resume`, and `tasks/result`. The subsystem `tasks` also applies `tasks/restore`.

`scripts` is the list of checked scripts (`LoadedScript` of `@thrashplay/wishem-scripts`). The default is an empty list. It makes a library with one version and the digest `""`. See that package for the files and the handlers of a script. `library` is a script library (see "The library and the reload"). Give `scripts` or `library`, not both.

`byteIndex` is the ID of a byte index that is earlier in the order of the hub, for example `createUpdate({ store, scripts, byteIndex: 'bytes' })`. For each input, the update subsystem reads that part of the same input and gives it to the lookup `bytes` of each handler, also after a write of an earlier handler. With no `byteIndex`, `context.bytes(hash)` gives `undefined`.

## The events

For one input, the update subsystem compares the model before and after the input of the store. It gives each component at most one event. The exception is a clear that holds a reload: the component gets `reload` and then `changed`.

| Event          | When                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------- |
| `start`        | The component and its entity are enabled, and the component did not get `start`.                  |
| `enable`       | A started component was not live and is live.                                                     |
| `disable`      | A started component was live and is not live, and it is still in the model.                       |
| `changed`      | An input other than `time/advance` changed a mapped prop of a started live component.             |
| `time/advance` | A tick, for each started live component.                                                          |
| `reload`       | `update/reload` loaded a changed or new script of the component type of a started live component. |

A component is live when the component and its entity are enabled. A component that leaves the model gets no event. A component that keeps its ID and gets a different component type is a removal and an addition: the script of the new type gets `start`, and the old type gets no more events. Before `update/start`, no handler runs. A write of a handler does not send `changed`.

## The order

The handlers run after the input of the store, for each entity in the order of the entities of the store, and for one entity for each component in its order. A handler gets the props after the writes of the handlers before it in the same input.

## The writes

A handler is synchronous. A handler that returns a promise is a fault with the message `The handler gives a promise.`, and the update subsystem handles the rejection of a native promise. In a process with `handleScriptErrors`, a later rejection does not end the process. A process without it (a library user of `createUpdate`) can still end for a `Proxy` with a `getPrototypeOf` or `defineProperty` trap, a promise with a `constructor` that cannot be replaced, or a promise with a null prototype. A handler returns the props that it changes, or no value. A value is a `set-field` and `undefined` is a `clear-field`. The update subsystem applies each write to its copy of the model with the store, so the next handler sees it and the store checks each value. It puts the list of writes in `writes` of the part `update`. Each item has `script`, the name of the script. The wrapped store applies the writes after the input of the store. It applies the writes of its own store in the order of `writes`. It applies one `write-fields` input for each run of field writes. It applies each `add-asset` write as its own input at its place. For a store that does not declare `write-fields`, it applies one input for each write. For each other input, `writes` is an empty list, so the store never applies the writes of an earlier input again.

The option `inScript(script, body)` of `UpdateOptions` runs the code of a script: the handler, the reads of its result, and the text of its error. The default calls `body` with no scope. A process that runs scripts passes `inLoadedScript` of `@thrashplay/wishem-scripts/script-errors`, so that an asynchronous error of the script gets the scope of the script (see the README of `scripts`). The option changes no fault, no write, and no record.

When no handler changes a field, the wrapped store returns the same part object, and the update subsystem returns the same part object when its state does not change.

### The new assets of a task result

The result of a task can hold the key `newAssets`: a list of `{ id, product?, enabled?, components }`, with each component `{ id, type, enabled?, fields }` and field IDs as the keys of `fields`. `product` and `enabled` are booleans or absent. Each new asset goes to the end of the assets of the model of `store`. With `product: true`, it goes to the end of the assets of the first store of `targets`. The update subsystem applies one `add-asset` write for each asset, in the order of the list, with copies of the values: `{ type: 'add-asset', payload: { asset }, script, store? }`. `asset` is the item with no key `product`. The new assets apply before the own props and `through`, so these writes can name a new asset or a new component. A new component gets no event.

An asset that breaks a rule fails the task, and the input applies no write of the result. The error is one of these texts, or the text of the refusal of the store:

- `The value of "newAssets" is not a list.`
- `The item <index> of "newAssets" is not an asset: it needs a string "id" and a list "components".`
- `The component <index> of the new asset <id> needs a string "id", a string "type", and an object "fields".`
- `The ID <id> of a new asset or component is already in use.` An entity, an asset, or a component of `store` or of a target has the ID, or an earlier part of the list has it.
- `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.` The update subsystem has no target.

Only a task result adds assets. A pure handler that returns the key `newAssets` is a fault with the message `The key "newAssets" is only for the result of a task.`, and no write of that handler applies.

The record holds the result with its IDs, so a rewind and a replay add the same assets with the same IDs.

## Reads and writes through a reference

A handler reads the target of a `component` field of its own component with `ref(name)`. It gives the props of the target by the names of the requirement, or no value when the field has no value or the reference is not valid. It reads the model after the writes of the earlier handlers of the same input.

A handler writes into the target with `through`. The key `through` of the result holds one object for each `component` prop, with one value for each name of the requirement:

```ts
export default {
  changed: ({ prompt }, { ref }) => ({
    prompt: prompt?.trim(),
    through: { target: { image: ref('target')?.image === undefined ? 'sha256-…' : undefined } },
  }),
} satisfies Handlers
```

The own props apply first, in the order of the keys, and then `through`, in the order of its keys. Each write has `script`. A write to the own store has no key `store`. A write to a target in a different store has `store`, the ID of that store (see "The targets"). A write through a reference sends no `changed` to its target, except a write through a reference in a task result (see "The tasks").

A write through a reference that is not valid throws `ReferenceWriteError` (`The reference "target" is not valid: <reason>.`). It is a fault of the handler, and `fault.reference` holds the prop. A key that is not a `component` prop, a name that the requirement does not hold, and a value that is not an object fail the handler with a `TypeError`. These faults have no `reference`.

## The targets

`targets` of `UpdateOptions` lists the other store subsystems whose models a `component` field of the store can name. For each input, the scope of a reference is the model of the store, and then the model of each target in its order, read from the joined state. A target comes after the update subsystem in the order of the hub. With no `targets`, a reference into a different store is not valid. A product construct gives no `targets`.

`runHandlers` keeps one model for each store of the scope. It applies each write to the model of its store with the `apply` of that store, so the rules of the store check each value, and a later handler reads the write.

## The store of a write

A write through a reference into a target holds `store`: the ID of the store of the target. A write with no `store` goes to the store of the update subsystem. `createWritesStore(store, options)` applies only the writes whose `store` is its own. The option `owner` is the ID of the store of the update subsystem (default `store.id`). The option `inputs` adds input types. The wrapped store of a target has both options:

```ts
const update = createUpdateSubsystem({ store, library, targets: [product] })
const subsystems = [
  update,
  createWritesStore(store),
  createWritesStore(product, { owner: 'store', inputs: update.inputs }),
]
```

The wrapped store of the target declares the input types of the update subsystem, because an input of the store (for example `store/set-field`) can make a write into the target.

## The mode refuse

`invalidReference` of `UpdateOptions` is `'fault'` (default) or `'refuse'`. With `'refuse'`, a write through a reference that is not valid refuses the input with `InputRefusedError`. This applies to each input except `update/start`, also to `update/reload`, `update/send`, `update/resume`, and `tasks/result`. The problem has the path `["through", <component ID>, <prop>]` and the text `The script <name> cannot write through the reference "<prop>" of the component <ID>: <reason>.` The hub records nothing, and no part changes. For `tasks/result`, the input is accepted with no write, the entry of the task becomes `failed` with that text as `error`, and the part `update` holds no fault. For `update/start`, the error is a fault with `reference`, as in the default mode. A different error is a fault in both modes.

## The part update

```json
{
  "begun": false,
  "started": [],
  "fault": null,
  "missed": null,
  "writes": [],
  "version": 1,
  "digest": "",
  "reloadError": null,
  "marks": [],
  "taskResult": null,
  "waiting": []
}
```

- `begun` is `true` after `update/start`.
- `started` holds the components of the model that got `start`, in the model order. It also holds a component of a type with no script.
- `fault` is the fault of a handler, or `null`. `missed` is the state of the held events while a fault is held, or `null`. See "The fault of a handler".
- `writes` holds the writes of the handlers of the last input.
- `version` is the version of the code of the scripts. It is 1 at the start. `digest` is the digest of the set of that version. `reloadError` is the last failed reload (`{ message, seq }`), or `null`.
- `marks` holds the marks of the task handlers of the last input (see "The tasks"). `taskResult` holds the outcome of the last `tasks/result` (`{ seq, component, error, cycle, made }`), or `null` for each other input. `cycle` is `null`, or the list of a refused cycle (see "Two paths and a cycle"). `made` is `null` unless the result succeeded (see "Made and out of date").
- `waiting` holds the scripts that wait for a missing field (see "A waiting script").

## The library and the reload

`createScriptLibrary(first)` holds the script sets (`ScriptSet` of `@thrashplay/wishem-scripts`) of a process, by version. The first set has the version 1. `add(set)` gives the next version. `get(version)` gives the set, or `undefined`. A library only grows, and its sets are frozen.

Two inputs change the code:

- `update/reload` with `{ version, digest }` sets `version` and `digest`, and sets `reloadError` to `null`. The store keeps its live state, and no `start` runs. Each started live component whose script is new or changed in that version gets `reload`, in the model order. The scripts that changed are the scripts whose digest differs between the two versions. A script that the new version lacks is removed: its handlers are dropped, its components get no more events (also no `reload`), and the other scripts keep their state. The writes of the handlers apply in the input. A handler that throws gives a fault, `missed.reloaded` holds the changed scripts, and `missed.corrected` is empty. A component of an asset, a disabled component, and a component of a disabled entity get no event. Before `update/start`, no handler runs.
- `update/reload-failed` with `{ message }` sets `reloadError` to the message and the sequence number of the input. No handler runs, and the code stays.

The update subsystem refuses `update/reload` when the library has no set of the version (`The version <n> of the scripts is not loaded in this process.`), or when the digest of that set differs from the digest of the input (`The version <n> of the scripts in this process is not the version of the record.`).

Before each input, the update subsystem gets the set of `version` of the part from the library, and runs the handlers of that set. Thus a rewind and a replay in the same process run the code of each position. A replay in a process that has no such version, or has other code for it, fails with a `ReplayError` at the first input that applies with that version. A set with no digests has the digest `""`, so a replay cannot tell two such sets apart.

### The library of a process that starts again

`createRestartLibrary(earlier, set)` is the library of a process that starts again. `earlier` is a map from each version of the earlier process to its `ScriptDigests`: `digest` (the digest of the set) and `digests` (one digest for each name of a script). The library holds each of these versions only by its digests. `set` gets the earlier version with the same set digest (the highest one when more than one version has it), else the version after the last earlier version. `get(version)` gives a set only for the version of `set` and for each added version. `digestsOf(version)` gives the digests of an earlier version. `latest` is the highest version, and `add` gives the version after it. When `set` has a version below `latest`, `get(latest)` gives `undefined`.

```ts
const library = createRestartLibrary(new Map([[1, { digest: 'd1', digests: { Count: 'a' } }]]), setOf(2, 'd2'))
library.latest // 2
library.get(1) // undefined
library.digestsOf?.(1) // { digest: 'd1', digests: { Count: 'a' } }
```

When the part `update` has a version that the library holds only by its digests, the update subsystem applies `update/reload` of a version that has a set. The changed scripts are the scripts whose digest differs between `digests` of the earlier version and the new set. A script that waits and does not change keeps its item in `waiting`. The subsystem refuses each other input, and a reload while the part holds a fault, with `The version <n> of the scripts is not loaded in this process.` It refuses the reload with `The version <n> of the scripts in this process is not the version of the record.` when the digest of the part differs from `digest` of the earlier version. A refused input does not change the part.

## update/start

`attachScripts(hub)` attaches the input subsystem `scripts` to a running hub and sends `update/start`. The input is in the record, so a rewind and a replay run the `start` handlers again at the same position. `random()` in a handler gives the same values in a replay, because its seed is the sequence number of the input and the component ID.

## The fault of a handler

A handler faults when it throws, returns a value that is not an object (an array, a `Map`, a `Date`, an `Error`, a `RegExp`, or a function), returns a prop that the map does not hold as an own name, or returns a value that the store refuses. The update subsystem then stops the handlers of that input and accepts the input:

- The input of the store applies. No write of a handler of that input applies.
- `fault` holds `script`, `event`, `entity`, `component`, `message` (`errorText` of the error), and `seq` (the sequence number of the input). It also holds `line` for a handler that throws: the line of the first frame of the stack in `<script>.ts`, from 1 (for `throw new Error(...)`, the line of the throw). A throw in a helper file gives the line of the call in the script. With no such frame (a thrown text, no `stack`), `fault` has no `line`. The part never holds the text of the stack.
- `begun` and `started` keep their values from before the input. For a tick, the part `time` has one more tick.
- `missed.live` holds the started components that were live before the input, in the model order. `missed.changed` holds, for each of them, the names of the mapped props that the input of the store changed. A reload while the fault is held gives the names again by the prop map of the new code. A script that the new code does not have keeps the names. A prop that the new code does not map loses its name, also when a later reload maps it again. For a fault in the input of a clear, `missed` keeps its earlier value.

## The held fault

While `fault` is not `null`:

- No handler runs.
- The wrapped store applies each input of the store. `missed.changed` gets the names of the props that the input changed.
- `time/advance`, `update/start`, and `update/send` are refused with `A fault of the script <name> holds the construct.`.
- `update/reload` sets `version`, `digest`, and `reloadError`, and keeps the fault. `missed.reloaded` and `missed.corrected` get the names of the changed scripts, in the order of the names. `corrected` names only the scripts that a reload changed while the fault was held.
- `update/reload-failed` sets `reloadError` and keeps the fault.
- `time/set-running` with `running` `false` keeps the fault.

`update/resume`, or `time/set-running` with `running` `true`, clears `fault` and `missed`. In that input, the update subsystem sends the events that the fault held back, with the rule of the events: the components of `missed.live` are the components that were live before the input, and `missed.changed` gives the changed props. The handlers are those of the current version. A component of `missed.live` that is live after the clear, whose script is in `missed.reloaded`, and that gets no `start`, `enable`, or `disable`, gets `reload` and then its event of the rule (`changed` or none), before the next component. A component that gets a different type gets `start` and no `reload`. Each other component gets at most one event, in the model order. A component that was disabled and enabled again gets no event. When `begun` is `false`, the clear sends no event. The writes of these handlers apply in the input of the clear. A handler that faults at the clear gives a new fault, and `missed` stays, with `reloaded`. `corrected` is empty then.

## A waiting script

A script waits while the model defines its component type and the prop map names a field ID that the definition does not have. The update subsystem sets `waiting` of the part `update` after each applied input, from the model and the version of the scripts after the input. It holds one item for each waiting script, in the order of the script names. `missing` is in the order of the prop map. A part with the same items keeps the same `waiting` object. `waitingScripts(model, scripts)` gives the same items.

```json
[
  {
    "script": "Color",
    "componentType": "ct_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05",
    "missing": [{ "prop": "phase", "field": "fld_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05" }]
  }
]
```

A waiting script gets no event:

- No handler of the script runs, and no task of the script gets a mark.
- The update subsystem drops each event of the components of its type, also `start`, `reload`, a held event at the clear of a fault, and the custom name of `update/send`. It accepts `update/send` with no write.
- A dropped event is not a fault. It is not held, and it does not come again when the wait ends.
- A component that gets `start` while its script waits is in `started`.
- The handlers of the other scripts run. The time does not pause.

The wait ends when the definition has each field of the prop map again, or when `update/reload` gives a version whose prop map names no missing field. The return of a field sends no `reload`.

## update/send and update/resume

`update/send` has the payload `{ component, name, values? }` (`SendPayload` of `@thrashplay/wishem-scripts`). It runs the handler `name` of the script of the component type for that component only (or marks it, when it is a task), with the event `{ type: name, values }` and `random()` of the sequence number of the input. The handler writes as for each other event. The input sends no `changed` event and no event to another component.

`values` of the event is a frozen copy of `values` of the payload, with a null prototype. For a payload with no `values`, it is an empty object. The mark of a task and the entry in the part `tasks` hold the same event. `runTask` gives the task a frozen event whose `values` has a null prototype, also for a request that crossed a process boundary.

```json
{
  "type": "update/send",
  "payload": { "component": "c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05", "name": "move", "values": { "x": 1, "y": 0 } }
}
```

The update subsystem refuses `update/send` with the reason `invalid` and no record when the payload is not correct, the name is not a custom name, the values are not correct (`eventValuesProblem` of `@thrashplay/wishem-scripts`; the path of the problem starts with `payload`, `values`), the component is not in an entity (also in an asset), the component or its entity is disabled, `begun` is `false`, a fault is held, the component type has no script, the script has no handler of the name, the handler is a task and the task of that component is working, or the handler is a task of a script with a secret and the source is not a person (see [A script with a secret](#a-script-with-a-secret)).

`update/resume` clears a held fault with the rule of `time/set-running` with `running` `true`, and does not change the part `time`. With no held fault, it runs no handler and sets `writes` to an empty list. The part is the same object when `writes` is already empty.

## The tasks

A handler that `task()` of `@thrashplay/wishem-scripts` marks is a task. The update subsystem never calls it. For each event of a task handler, it puts a `TaskMark` in `marks` of the part `update`: `component`, `entity`, `script`, `event`, a copy of the `props`, `version` and `digest` of the scripts, `timeLimit`, `partial` (`true`, only for a task with the option `partial`), `seq` (the sequence number of the input), and `path` (the components of the chain that led to the mark: the path of a task result and then the component for a mark from a `changed` of that result, and the component only for each other mark). When the script declares secrets, the mark also has `secrets`: the declared names in the order of the sidecar. The mark of a script with no secret has no key `secrets`. A mark never holds a value. The input applies no write of that handler. A component gets at most one mark in one input.

### A script with a secret

The option `isPerson: (source: string) => boolean` says which source of an input is an action of a person. With the option, a script that declares one secret or more gets a task mark only from an `update/send` of a person. An `update/send` of a different source to a task handler of the script is refused with `The script <name> uses a secret. Only an action of a person starts its task.` Each other event (`start`, `changed`, also from a task result, `time/advance`, and the others) makes no mark for such a task handler: the handler does not run, and no fault is held. A script with no secret gets its marks from each source. A pure handler of each script runs as usual. With no option, each script gets its marks from each source.

A replay of a record needs the same `isPerson`.

The model subsystem `tasks` (`createTasks({ inputs: update.inputs, store? })`, ID `tasks`) holds the part `tasks`: one `TaskEntry` for each component that had a task, by the ID of the component. An entry has `status` (`working`, `idle`, `failed`, or `interrupted`), `script`, `entity`, `event` (`null` for an entry that a refused write made for a target with no task, and for an entry that `tasks/restore` made), `props`, `version`, `digest`, `timeLimit`, `partial` (only for a task with the option `partial`), `stopping` (only for such a working entry after a stop or its time limit), `seq`, `path`, `secrets` (only for a script with declared secrets), `pending`, `cycle`, `error`, `progress`, `made`, and `outOfDate`. A component with no entry is idle. Only an input changes the part. The part is empty at the start.

The order of the hub is `[time, bytes?, update, store, product?, ..., tasks]`. The subsystem `tasks` comes after the update subsystem and the wrapped stores.

| Input                                                       | Applied by                        | Effect                                                                                                                                          |
| ----------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| each input of the update subsystem                          | `tasks`                           | each mark with `seq` of the input: `working`                                                                                                    |
| `tasks/result` `{ component, seq, result?, error?, path? }` | `update`, wrapped stores, `tasks` | writes of `result`; entry `idle` or `failed`; first `pending` mark: `working`; each mark with `seq` of the input: `working` or `pending`        |
| `tasks/progress` `{ component, seq, message }`              | `tasks`                           | `progress` of the working entry                                                                                                                 |
| `tasks/stop` `{ component }`                                | `tasks`                           | entry `failed`, `The task was stopped.`, or `stopping` for a task with `partial`; `pending` empty, but kept at a time limit of a `partial` task |
| `tasks/interrupt` `{ component, seq }`                      | `tasks`                           | entry `interrupted`, `The task was interrupted.`, `pending` empty                                                                               |
| `tasks/restore` `{ facts }`                                 | `tasks`                           | `made` of the entries, new `idle` entries                                                                                                       |

A mark with a `seq` that differs from the sequence number of the input is stale and sets nothing.

The construct refuses (reason `invalid`) `tasks/result`, `tasks/progress`, and `tasks/interrupt` when the entry of the component is not `working` or its `seq` differs. It refuses `tasks/result` with a `path` that differs from the `path` of the entry (`The path of the task result of the component <ID> is not the path of its task.`). A payload with no `path` uses the path of the entry. It refuses `tasks/stop` when the entry is not `working`, and when the entry has `stopping` (`The task of the component <ID> is stopping.`). It refuses `update/send` for a task handler of a component whose task is working (`The task of the component <ID> is working.`). A `changed` from a task result to a working task handler gives a mark that waits as a pending mark. Each other event of a working task handler gives no mark.

`tasks/result` applies the new assets of `result` first (see "The new assets of a task result"). It then applies the own props and `through` with the rules of the result of a pure handler (see "The writes" and "Reads and writes through a reference"), with the prop map of the version that the part `update` holds. The writes apply as the writes of one input, and the entry becomes `idle`. A task result sends no event to the own component. For each started, enabled component of the own store that a write `through` changed, it sends `changed` with the names of the changed props in the order of the prop map. A pure handler runs in the same input, and a task handler gets a mark with the path of the result and then its component (see "Two paths and a cycle"). A target in a different store, a disabled component, and a component of an asset get no event. A write of the same value sends no `changed`. A write through a reference in a pure handler of a target sends no `changed`. A fault of a handler of a target is held as for each other input: the writes of the result stay, `writes` holds the writes of the result only, the entry of the task becomes `idle`, and `pending` becomes empty (no task starts while a fault is held). `invalidReference: 'refuse'` applies to a handler of a target that a task result runs: the entry of the task becomes `failed` (see "The mode refuse"). When a write breaks a rule, the input applies no write, the part `update` holds no fault, and the entry becomes `failed` with the text of the problem. `taskResult` of the part `update` holds the outcome. A result with `error` applies no write, and the entry becomes `failed` with that error. While the part `update` holds a fault, a task result applies no write, and the entry becomes `failed` with `A fault of the script <name> holds the construct.`

### Two paths and a cycle

Each entry holds `path`, `pending`, and `cycle`.

A write `through` in a task result into a component on the path of that result changes no field. The path includes the component of the task. The input applies no write of the result. The conversion throws `TaskCycleError` (`prop`, `cycle`), and the entry of the task becomes `failed` with the error `The write through the reference "<prop>" enters a cycle: <cycle>.` The `cycle` is the path followed by the target. `fault` of the part `update` stays `null`. The part `update` holds `cycle` in `taskResult`. A write of the value that the field holds is no cycle.

The entry of the target gets the same `cycle` and keeps its status. A target with no entry gets an entry with the status `idle`, `event` `null`, its own component as `path`, `pending` empty, and that `cycle`. A mark that is not a promotion sets `cycle` of its entry to `null`.

A `changed` from a task result puts a mark also when the task of the target works. The `tasks` subsystem works in this order for one input:

1. A `tasks/result`, `tasks/stop`, or `tasks/interrupt` ends its entry. A `tasks/stop` for a task with `partial` does not end its entry.
2. A `tasks/result` that ended an entry with `pending` promotes the first pending mark: the entry is `working` with the path, the event, and the props of the mark, `seq` of the input, `error` `null`, and the `cycle` of the entry. This follows each outcome of the result (success, error of the task, write problem, cycle), but not a result with the error `The task was stopped.` for an entry with `stopping`: that entry is `failed`, and `pending` becomes empty. When the part `update` holds a fault at the end of the input, no promotion happens and `pending` becomes empty. The entry is `failed` for a fault that was held when the result came, and `idle` for a fault that a handler of a target made in the same input. `tasks/stop` and `tasks/interrupt` make `pending` empty. The `tasks/stop` that the runner sends at the time limit of a task with `partial` keeps `pending`.
3. A new mark makes an entry that is not `working` `working`. A `working` entry gets the mark in `pending` when the input is a `tasks/result`. Each other input ignores that mark.

The runner starts a promoted entry with no change, because its `seq` is the sequence number of the input. A rewind that ends the run of an entry makes the runner send `tasks/interrupt`, which empties `pending`. A rewind that keeps the run keeps the `pending` marks of the restored state. Each pending mark calls its service one time.

### Made and out of date

A successful `tasks/result` puts `made` in `taskResult` of the part `update`. `made` is `{ fields, hash }`. `fields` holds the field IDs of the props of the mark, sorted. It leaves out a prop that the prop map of the version does not hold, and a prop that the result writes on its own component (a key of `result` other than `through`). `hash` is `propsHash(fields, values)` with the values of these props in the mark. The subsystem `tasks` sets `made` of the entry that the result ends. A result of each event replaces it. An error, a stop, an interrupt, a write problem, a cycle, and a new mark keep `made`. A result whose writes stay under a fault of a target sets `made`. A promotion of a pending mark keeps the `made` that the result set. The entry that a refused write makes for a target has `made` `null`.

`propsHash(fields, values)` gives `fnv1a64-` and 16 lowercase hexadecimal digits: FNV-1a with 64 bits over the UTF-16 code units of the `JSON.stringify` text of `[[fieldId, value ?? null], ...]`. It uses no Node.js API.

After each input, the subsystem `tasks` sets `outOfDate` of each entry with `made`. `outOfDate` is `true` when the component is in the part `store` (the option `store` of `createTasks` names another part) and `propsHash` of its current values of `made.fields` differs from `made.hash`. A component that is gone gives `false`. An entry with no `made` has `outOfDate` `false`. The subsystem reads no component when the part is the same object as at its last check and no entry got a new `made` (a tick). The subsystem gives the same part object when no entry changes. `made` and `outOfDate` are functions of the record, so a replay and a rewind give the same values.

`tasks/restore` `{ facts: Record<ComponentId, { fields, hash }> }` sets `made` from facts of an earlier start. Only the source `task-storage` (`TASK_STORAGE_ID`) can send it. The subsystem refuses it (reason `invalid`) from another source with `The input tasks/restore comes only from the task storage.`, and when a fact is not `{ fields: string[], hash: string }`. A fact for a component that is not in the store is ignored. A component with no entry gets an `idle` entry with `event` `null`, `path` with its own ID, `pending` empty, `cycle` `null`, `props` `{}`, `timeLimit` `0`, `seq` of the input, and `script` empty. A later mark of the component sets `script` from the script of its event.

### The task runner

`attachTaskRunner(hub, { execute, onLine?, progressMs?, setTimer? })` gives a `TaskRunner`. It attaches the input subsystem `task-runner` and the output subsystem `task-runner-reader`. Attach it before `attachScripts`, so that it sees the `applied` event of `update/start`. It has no Node.js API.

```ts
const runner = attachTaskRunner(hub, {
  execute: async (request, signal, progress) => {
    const outcome = await runTask(script, request, { bytes, fetch: globalThis.fetch, signal, progress })
    return outcome
  },
  onLine: console.log,
})
const port = attachScripts(hub)
await runner.addBytes({ hash, mediaType: 'image/png', size: 75, width: 2, height: 2 })
```

`execute` gets the `TaskRequest` (`component`, `mark`, and the joined `state` after the input of the mark), an `AbortSignal`, and `progress`. It resolves `{ result, images? }` or `{ error }`.

- For each applied input that is not `hub/rewind`, the runner starts each `working` entry whose `seq` is the sequence number of that input. It sends `tasks/result` for the outcome, with the `path` of the entry.
- The time limit of the mark starts a timer. At the end of the time, the runner aborts the signal and sends the result with `The task did not end in <n> seconds.` It drops the later outcome.
- When an entry stops being `working` with its `seq` (a stop, an interrupt, or a rewind), the runner aborts the signal and sends nothing.
- For a task with `partial`, the runner sends `tasks/stop` at the end of the time limit. When the entry gets `stopping` (from that input or from a stop), the runner aborts the signal and waits 10 seconds. A result in that time applies as the result of a successful run. An error, or no result in that time, sends the result with the error of the stop (`The task was stopped.`) or of the time limit. A rewind to a state with no `stopping` ends the run, and the entry is `interrupted`.
- After `hub/rewind`, the runner sends `tasks/interrupt` for each `working` entry that it does not run. At the attach, it sends `tasks/interrupt` for each `working` entry of the state. Such an entry comes from a record.
- A rewind and a replay start no task.
- `progress(message)` sends `tasks/progress` with `String(message)` cut to 200 characters. The first message goes at once. Then at most one goes in each `progressMs` (default 1000), and the last message wins. A message equal to the last sent message is not sent. No waiting message goes after the end of the task.
- `onLine` gets `the task <event> of <component> started`, and then one line for the outcome that the hub applied for the result of the run: `... ended` when the entry becomes `idle`, or `... failed: <error>` with the `error` of the entry when it becomes `failed`. A write problem or a cycle gives `... failed: <error>`, and never `... ended`. When the hub refuses the `tasks/result`, the line is `... failed: <reason>`. For an outcome with `images`, the ended line is `the task <event> of <component> ended (eachImage: <run> run, <cached> from the cache)`. `images` is not in `tasks/result`, in the record, or in the part `tasks`.
- `setTimer(ms, run)` starts a timer and gives the function that cancels it. The default is `setTimeout`. A test gives its own.
- `addBytes(payload)` submits `bytes/add` from the port `task-runner`. It resolves after the hub applies it. When the hub refuses it, it rejects with the text of the problems.
- `close()` aborts each running task and closes the ports.

`runTask(script, request, services, options?)` runs one task handler. The context holds `event`, `self`, `entity`, `component`, `components`, `entitiesWith`, `assetComponent`, and `ref`, which read the joined state of the request, `sidecar` (the prop names and the key `stage` of `script`), and `bytes`, `signal`, `progress`, and `secrets` of `services`. `context.newId('asset')` gives `a_` and a new random UUID, and `context.newId('component')` gives `c_` and a new random UUID, for the IDs of `newAssets`. A pure handler has no `newId`. `context.fetch(input, init?)` calls `services.fetch`, the raw `fetch` of the process, with the signal of the task, or with a signal that aborts when the signal of the task or `init.signal` aborts. After `runTask` has the outcome of the handler, `context.fetch` sends no request and rejects with `TASK_ENDED` (`The task ended, so it cannot use the network.`). `services.secrets` holds the values by name (default: none). `context.secrets` is a frozen object with one key for each name in `script.secrets`. A declared name with no value in `services.secrets` gives `{ error: SECRET_MISSING(name) }` (`The secret "<name>" is not in the secret store.`) and no call of the handler. It has no `random`, no `bytes(hash)` lookup, and no handle on the hub. The handler and the checks run with `options.inScript`. `options.targets` lists the IDs of the parts that hold the target models of a reference. A thrown value gives `{ error }` with its text. A result that is not `undefined` or an object that a JSON copy gives back unchanged gives `{ error: 'The task gives a value that is not JSON data.' }`. `undefined` of an own prop, or of a name of `through.<prop>`, clears the field: `runTask` puts `null` there in the result and does not change the object of the script, and the update subsystem applies `null` at these two places as a `clear-field` write. `undefined` at another place gives the JSON error. `null` of the script at these two places gives `{ error }` with `The value of the prop "<name>" is not a prop value.` or `The value of "through.<prop>.<name>" is not a prop value.`

#### eachImage and its cache

The context of `runTask` also holds `eachImage`. The README of `@thrashplay/wishem-scripts` gives its results and its errors. A successful outcome of a run that called `eachImage` has `images: { run, cached }` (`ImageCounts`): the calls of the function and the hits of the cache, over all calls of the run.

`services.images` is `{ cache, version }`: an `ImageCache` and the digest of the script. With no `services.images`, `eachImage` calls the function for each item that is not dropped, and keeps nothing.

- The key is the JSON text of the script name, the digest, the event type, the index of the call in the run, the media type, the hash of the input image, and the pairs of a name and a value, sorted by name, of each prop of the mark whose field is not an `image-list` or a `component` field.
- A hit calls no `bytes.get` and no function. A hit with a new image calls `bytes.put` with the cached bytes, so the byte index has the hash.
- A miss stores the result after the item is done. An item that fails stores nothing.
- A rewind and a replay run no task, so they do not read or fill a cache.

`createImageCache(limits?)` makes an `ImageCache` (`get(key)` and `set(key, value)`) in memory. It keeps at most `limits.entries` values (default 4096) and `limits.bytes` bytes of images (default 64 MiB). A hit makes a value the most recent. Past a limit, the least recent values go. A value with more bytes than the byte limit is not kept.

```ts
const cache = createImageCache()
const outcome = await runTask(script, request, { bytes, fetch, signal, progress, images: { cache, version: digest } })
```

## The scripts port

`attachScripts(hub, options?)` gives a `ScriptsPort`. The option `onFault` is a listener that exists before `update/start`, so it gets a fault of the event `start`. A listener that `onFault` of the port adds gets only the faults after it. The option `onWait` is a listener that exists before `update/start`, so it gets a wait that starts with that input.

- It sends `update/start` after the attach. It sends it again after an applied `update/resume` or `time/set-running` with `running` `true`, and after a rewind, when `begun` is `false` and no fault is held. A rewind to the sequence number 0 gives `begun` `false`. When a reload is also needed after that rewind, the port sends `update/reload` before `update/start`. A rewind to a held fault of the start sends no `update/start`. When the hub refuses or rejects `update/start`, and a rewind or a resume applied before the port saw that result, the port sends `update/start` again one time after the result, if `begun` is `false`, no fault is held, the port is open, and the hub runs. An input of a timer that the hub applied before that result gets no handler of the update subsystem.
- After each applied input, when `fault` is not `null` and the joined state has a part `time` with `running` `true`, it sends `time/set-running` with `running` `false`. It sends one pause for the ticks of one call of the clock, and one after a rewind to a held fault. It does not pause after Resume. A construct with no part `time` gets no pause.
- `onFault(listener)` calls the listener one time for each fault with a `seq` that the port has not seen, from the time of the call. A fault of `update/start` that the hub applies during `attachScripts` goes only to the option `onFault`. A rewind to a held fault gives no call. A refusal or a rejection of `update/start` gives a call with the event `update/start`. That fault has the script `update`, empty `entity` and `component`, and the text of the refusal or of the error as `message`. It returns a function that removes the listener.
- `onWait(listener)` calls the listener with each new item of `waiting`, after an applied input or a rewind. An item is new when the part `update` before did not hold its script with the same `missing`. A wait that stays gives one call. A wait that the part held at the time of `attachScripts` gives no call. A listener that `onWait` of the port adds can miss a wait of `update/start`, because the hub can apply that input during `attachScripts`. The option `onWait` gets that wait. It returns a function that removes the listener.
- The option `library` is the library of `createUpdate`. Without it, `reload` is refused.
- `reload(set)` adds the set to the library and sends `update/reload` with the new version and its digest. It gives `{ ok: true, version, changed }`, or the rejection of the hub. When no script of the set differs from the last version, it adds no version and sends `update/reload` with the last version, which clears `reloadError`.
- `reloadFailed(message)` sends `update/reload-failed`.
- After each rewind, the port sends its code again, in the same turn as the rewind. It sends the accepted code first, and then the last loaded code. The accepted code is the last load that the hub applied from the port. The last loaded code is the last load that the port sent, also when the hub refused or rejected it. For each code: when the load succeeded and `version` is not the version of the load, or `reloadError` is not `null`, the port sends `update/reload` with that version. When the load failed, the port sends `update/reload` with that version when `version` differs, and then `update/reload-failed` with the message when `reloadError` does not hold it. After a failed load and a later refused load, each rewind adds one more `update/reload-failed`. A load that the hub refused goes again after each rewind, so a rewind that removes the cause of the refusal loads it. The handlers of `reload` of the accepted code run first. They can give a fault, or cause the refusal again. The port sends the accepted code and then the last loaded code, so a load that queues behind a rewind in a listener runs again after the rewind. A listener that resumes the clock after each pause makes the drain endless. A user of the port must not do this. A code with no load uses the last version of the `library`. These inputs come before each input of the clock after the rewind, and after `update/reload` and before `update/start` when a rewind to the sequence number 0 sends both.
- `reloaded(version, digest, changed)` sends `update/reload` with that version and digest, for a version that a host added to its own library. It comes after `update/start`. It gives `{ ok: true, version, changed }`, or the rejection of the hub. The port keeps the version and the digest as the last loaded code, and as the accepted code when the hub applies the load. `reloadFailed(message)` keeps its message in the same way. A port with no `library` uses these codes for the rules of the rewind above. `reload(set)` of a port with a library calls `reloaded` with the version of the library. The optional fourth argument `runs` tells whether the process of the load runs after the load. When it gives `false`, the port keeps the earlier last loaded code.
- The option `codeDigest` is a function that gives the digest of the scripts of the code of the state (the part `code`), or `undefined`. The port reads it after each applied input. It keeps each value that it read. A rewind that changes the value makes each earlier value undone, except the new value.
- After a rewind with a `codeDigest`, when its value equals `digest` of the part `update`, or the rewind changed the value, the version and the digest of the part take the place of the version and the digest of the accepted code and of the last loaded code. The failure of each code stays. So the port sends no `update/reload` for an equal version, and no handler of the undone code runs. When the value did not change and does not agree with the part, the port sends the accepted code and then the last loaded code as with no `codeDigest`. A load with an undone digest is not sent, and the part takes its place.
- When the value of `codeDigest` changes at an applied input that is not a rewind, equals the digest of the last loaded code, and differs from `digest` of the part, the port sends `update/reload` with the last loaded code. It does not send the accepted code.
- `reloaded` with an undone digest, while `codeDigest` gives a different value, sends no input, keeps the load as the last loaded code, and gives `{ ok: true, version, changed }`. A load with a digest that the code of the state never had is sent. A load of a mix of files (code that a rewind removes with a hand edit of a different file) runs its `reload` handlers one time, and then the restored code loads.
- `close()` detaches the port.

## The two subsystems one by one

`createUpdateSubsystem(options)` gives the update subsystem alone. `createWritesStore(store, options)` gives the wrapped store alone. It applies each input type of the update subsystem, then the `writes` of the part `update` for its own store, and it needs no script. `createUpdate(options)` gives `[createUpdateSubsystem(options), createWritesStore(options.store)]`. A process that runs the update subsystem in a different place than the store uses the two functions one by one.

## The script of a write

`scriptWrites(part, store)` gives one item for each `set-field` and `clear-field` item of `writes` of the part `update`, in order, and no item for an `add-asset` write. An item is `{ script, component, field, value, store }`. `value` is `undefined` for a `clear-field` write. `store` is the `store` of the write, or the argument `store` (default `store`) for a write with no `store`. It gives an empty list when the part has no write of a field.

## The refusal of an input

The update subsystem refuses the input in these cases:

- A fault is held and the input is `time/advance` or `update/start`.
- The joined state has no part `time` with the numbers `ticks` and `now`, for a tick.

The hub then refuses the input with the reason `invalid`, and no part changes. A fault of a handler is not a refusal: see "The fault of a handler".

## Example of a reload

```ts
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub } from '@thrashplay/wishem-hub'
import type { LoadedScript, ScriptSet } from '@thrashplay/wishem-scripts'
import { UPDATE_RELOAD, attachScripts, createScriptLibrary, createUpdate } from '@thrashplay/wishem-update'

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        { id: 'c_11111111-1111-4111-8111-111111111111', type: COUNTER, enabled: true, fields: { [COUNT]: 0 } },
      ],
    },
  ],
}

// A set with the digest of each script. `loadScriptSet` of `@thrashplay/wishem-scripts/node` gives such a set.
const setOf = (by: number, digest: string): ScriptSet => {
  const count: LoadedScript = {
    name: 'Count',
    componentType: COUNTER,
    props: { count: COUNT },
    handlers: { 'time/advance': (props) => ({ count: (props.count as number) + by }) },
  }
  return { scripts: [count], digests: { Count: digest }, digest }
}

const library = createScriptLibrary(setOf(1, 'd1'))
const hub = createHub({ subsystems: [createTime(), ...createUpdate({ store: createStore({ model }), library })] })
const controls = hub.attach({ id: 'controls', kind: 'input' })
hub.start()
attachScripts(hub)

await controls.submit(timeInputs.advance(50))
await controls.submit(timeInputs.advance(50))
// The count is 2.

const next = setOf(10, 'd2')
const version = library.add(next) // 2
await controls.submit({ type: UPDATE_RELOAD, payload: { version, digest: next.digest } })
await controls.submit(timeInputs.advance(50))
// The count is 12: the reload kept the count 2, and the next tick adds 10.
```

## Example

```ts
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub } from '@thrashplay/wishem-hub'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { attachScripts, createUpdate } from '@thrashplay/wishem-update'

const COUNTER = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'

const model: Model = {
  definitions: [{ id: COUNTER, label: 'Counter', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        { id: 'c_11111111-1111-4111-8111-111111111111', type: COUNTER, enabled: true, fields: { [COUNT]: 0 } },
      ],
    },
  ],
}

const count: LoadedScript = {
  name: 'Count',
  componentType: COUNTER,
  props: { count: COUNT },
  handlers: { 'time/advance': (props) => ({ count: (props.count as number) + 1 }) },
}

const subsystems = [createTime(), ...createUpdate({ store: createStore({ model }), scripts: [count] })] // `time` comes first.
const hub = createHub({ subsystems })
const controls = hub.attach({ id: 'controls', kind: 'input' })
hub.start()
const scripts = attachScripts(hub) // Sends `update/start`.

await controls.submit(timeInputs.advance(50))
await controls.submit(timeInputs.advance(50))
// The count is 2.
scripts.close()
```
