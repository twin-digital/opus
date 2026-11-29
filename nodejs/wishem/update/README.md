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

A component is live when the component and its entity are enabled. A component that leaves the model gets no event. Before `update/start`, no handler runs. A write of a handler does not send `changed`.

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
- `fault` and `missed` are `null`.
- `writes` holds the writes of the handlers of the last input.

## update/start

`attachScripts(hub)` attaches the input subsystem `scripts` to a running hub and sends `update/start`. The input is in the record, so a rewind and a replay run the `start` handlers again at the same position. `random()` in a handler gives the same values in a replay, because its seed is the sequence number of the input and the component ID.

## The refusal of an input

The update subsystem refuses the input in these cases:

- A handler throws an error, or returns a value that is not correct.
- The store refuses a value that a handler or a behavior returns.
- The joined state has no part `time` with the numbers `ticks` and `now`, for a tick.

The hub then refuses the input with the reason `invalid`, and no part changes. The message of a problem of a handler starts with `The script "<name>" at the event "<event>" for the component "<component>": `.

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
