# @thrashplay/wishem-update

The update subsystem of a Wishem construct. It runs the handlers of the scripts of a product and the native behaviors of a product. The package uses no Node.js API. The command `pnpm build --filter @thrashplay/wishem-update` fails when a source file uses a Node.js module or global.

## The two subsystems

`createUpdate({ store, scripts, behaviors })` gives two model subsystems:

- The update subsystem has the ID `update`. It holds the state of the scripts (the part `update`) and runs the handlers.
- The wrapped store has the ID and the first part of `store`. It applies each input type of the store as the store does, and then the writes of the handlers of that input.

Put them in this order after the `time` subsystem of `@thrashplay/wishem-clock`: `[time, ...createUpdate(...)]`. A construct has one update subsystem. The two subsystems declare the same input types: each input type of the store, `time/advance`, `time/set-running`, and `update/start`.

`scripts` is the list of checked scripts (`LoadedScript` of `@thrashplay/wishem-scripts`). The default is an empty list. See that package for the files and the handlers of a script.

`checkBehaviors(value)` returns the list, or throws a `TypeError` that names the position or the ID of the first problem. `createUpdate` calls it.

## The events

For one input, the update subsystem compares the model before and after the input of the store. It gives each component at most one event:

| Event          | When                                                                                  |
| -------------- | ------------------------------------------------------------------------------------- |
| `start`        | The component and its entity are enabled, and the component did not get `start`.      |
| `enable`       | A started component was not live and is live.                                         |
| `disable`      | A started component was live and is not live, and it is still in the model.           |
| `changed`      | An input other than `time/advance` changed a mapped prop of a started live component. |
| `time/advance` | A tick, for each started live component.                                              |

A component is live when the component and its entity are enabled. A component that leaves the model gets no event. A component that keeps its ID and gets a different component type is a removal and an addition: the script of the new type gets `start`, and the old type gets no more events. Before `update/start`, no handler runs. A write of a handler does not send `changed`.

## The order

The handlers run after the input of the store, for each entity in the order of the entities of the store, and for one entity for each component in its order. A handler gets the props after the writes of the handlers before it in the same input. After the handlers of a tick, the native behaviors run, in the order of the list.

## The writes

A handler returns the props that it changes, or no value. A value is a `set-field` and `undefined` is a `clear-field`. The update subsystem applies each write to its copy of the model with the store, so the next handler sees it and the store checks each value. It puts the list of writes in `writes` of the part `update`. Each item has `script`, the name of the script (or the ID of a native behavior). The wrapped store applies the writes after the input of the store. For each other input, `writes` is an empty list, so the store never applies the writes of an earlier input again.

When no handler changes a field, the wrapped store returns the same part object, and the update subsystem returns the same part object when its state does not change.

## The part update

```json
{ "begun": false, "started": [], "fault": null, "missed": null, "writes": [] }
```

- `begun` is `true` after `update/start`.
- `started` holds the components of the model that got `start`, in the model order. It also holds a component of a type with no script.
- `fault` is the fault of a handler, or `null`. `missed` is the state of the held events while a fault is held, or `null`. See "The fault of a handler".
- `writes` holds the writes of the handlers of the last input.

## update/start

`attachScripts(hub)` attaches the input subsystem `scripts` to a running hub and sends `update/start`. The input is in the record, so a rewind and a replay run the `start` handlers again at the same position. `random()` in a handler gives the same values in a replay, because its seed is the sequence number of the input and the component ID.

## The fault of a handler

A handler faults when it throws, returns a value that is not an object, returns a prop that the map does not hold, or returns a value that the store refuses. The update subsystem then stops the handlers of that input and accepts the input:

- The input of the store applies. No write of a handler of that input applies.
- `fault` holds `script`, `event`, `entity`, `component`, `message` (`errorText` of the error), and `seq` (the sequence number of the input).
- `begun` and `started` keep their values from before the input. For a tick, the part `time` has one more tick.
- `missed.live` holds the started components that were live before the input, in the model order. `missed.changed` holds, for each of them, the names of the mapped props that the input of the store changed. For a fault in the input of a clear, `missed` keeps its earlier value.

A fault of a native behavior still refuses the input.

## The held fault

While `fault` is not `null`:

- No handler runs.
- The wrapped store applies each input of the store. `missed.changed` gets the names of the props that the input changed.
- `time/advance` and `update/start` are refused with `A fault of the script <name> holds the construct.`.
- `time/set-running` with `running` `false` keeps the fault.

`time/set-running` with `running` `true` clears `fault` and `missed`. In that input, the update subsystem sends the events that the fault held back, with the rule of the events: the components of `missed.live` are the components that were live before the input, and `missed.changed` gives the changed props. A component gets at most one event, in the model order. A component that was disabled and enabled again gets no event. When `begun` is `false`, the clear sends no event. The writes of these handlers apply in the input of the clear. A handler that faults at the clear gives a new fault, and `missed` stays.

## The scripts port

`attachScripts(hub)` gives a `ScriptsPort`:

- It sends `update/start` after the attach, and again when a fault of `update/start` clears.
- After each applied input, when `fault` is not `null` and `running` of the part `time` is `true`, it sends `time/set-running` with `running` `false`. It sends one pause for the ticks of one call of the clock, and one after a rewind to a held fault. It does not pause after Resume.
- `onFault(listener)` calls the listener one time for each fault with a `seq` that the port has not seen. A rewind to a held fault gives no call. A refusal of `update/start` gives a call with the event `update/start`. That fault has the script `update`, empty `entity` and `component`, and the text of the refusal as `message`. It returns a function that removes the listener.
- `close()` detaches the port.

## The refusal of an input

The update subsystem refuses the input in these cases:

- A native behavior throws an error, or the store refuses a value that a behavior returns.
- A fault is held and the input is `time/advance` or `update/start`.
- The joined state has no part `time` with the numbers `ticks` and `now`, for a tick.

The hub then refuses the input with the reason `invalid`, and no part changes. A fault of a handler is not a refusal: see "The fault of a handler".

## A native behavior (`behaviors`)

A native behavior has three members:

- `id`: text that is not empty, and unique in one list. Use the form `<package>/<name>`.
- `componentType`: the ID of one component type.
- `update(fields, tick)`: a pure function. It gets the fields of one component and the tick. The behavior runs one time for each enabled component of its component type, also for two components of that type in one entity. Each change goes to the store as a `set-field` input with the ID of that component. It returns the new fields, or the same object.

The behavior does not run for a component that has `enabled: false`, or for a component of an entity that has `enabled: false`. `enabledComponents` of `@thrashplay/wishem-core` selects the components.

The tick holds `ms` (the length of the tick), and `ticks` and `now` of the part `time` after the tick.

The update subsystem writes each field of the result whose value differs from the current value. A field that the result does not hold keeps its value. Each write goes through the store, so the store checks each value.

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
