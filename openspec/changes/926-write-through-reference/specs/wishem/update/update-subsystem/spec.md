# Spec Delta

## MODIFIED Requirements

### Requirement: The event changed comes for a change of a field by an input

When an input other than `time/advance` changes a field of a started, enabled component, and the prop map of its script names that field, the update subsystem SHALL send `changed` to that component, with the names of the changed props in the order of the map. A write of a handler SHALL NOT send `changed`. A write through a reference SHALL NOT send `changed` to its target.

#### Scenario: A change of the panel

- **WHEN** an input `store/set-field` changes the color of a started `Color` component from `#1d4ed8` to `#000000`
- **THEN** the handler of `changed` runs for that component with the event `{ type: 'changed', props: ['color'] }`

#### Scenario: The same value

- **WHEN** an input `store/set-field` sets the color to the color that it has
- **THEN** the handler of `changed` does not run

#### Scenario: A write of a handler

- **WHEN** the handler of `time/advance` of `Color` writes a new color
- **THEN** the handler of `changed` does not run in that tick

#### Scenario: A write through a reference

- **WHEN** the handler of `changed` of `Generator` writes `image` through `target`, and the target has a script with a handler of `changed` that maps `image`
- **THEN** the handler of `changed` of the target does not run for that input

### Requirement: The update subsystem wraps the store one time

The package `@thrashplay/wishem-update` SHALL make two model subsystems from one store and one list of checked scripts: the update subsystem with the ID `update`, and the wrapped store with the ID and the first part of the store. The wrapped store SHALL apply each input type of the store as the store does, and then the writes of the handlers of that input whose store is the store of the wrapped store. A construct SHALL have one update subsystem.

#### Scenario: An input of the store

- **WHEN** a hub has the time subsystem and the two subsystems of the update of a store, and an input subsystem sends `store/set-field` with a correct value
- **THEN** the part `store` holds the value, as with the store alone

#### Scenario: An input that the store refuses

- **WHEN** an input subsystem sends `store/set-field` for a component that does not exist
- **THEN** the hub refuses the input with the reason `invalid`, as with the store alone

#### Scenario: A store with a different ID

- **WHEN** the update wraps a store with the ID `product`
- **THEN** the wrapped store has the ID `product`, the update subsystem has the ID `update`, and the input types of each of the two are the input types of that store, `time/advance`, `time/set-running`, `update/start`, `update/reload`, and `update/reload-failed`

#### Scenario: A write into a different store

- **WHEN** a handler of the store `store` writes through a reference into a component of the store `product`
- **THEN** the wrapped store `store` does not apply that write, and the part `store` does not change for it

### Requirement: A fault of a handler is recorded and the input keeps no write of a handler

When a handler throws, or returns a value that the store refuses or that is not correct, the update subsystem SHALL set `fault` of the part `update` to the name of the script, the event, the entity, the component, the message (`errorText` of the error), and the sequence number of the input. The input SHALL be accepted with no write of any handler of that input. The mode `refuse` changes this for a write through a reference. `begun` and `started` SHALL keep their values from before the input.

#### Scenario: A handler throws at a tick

- **WHEN** the handler of `time/advance` of the script `Color` throws `Error('boom')`, and an input subsystem sends one tick
- **THEN** the result is `ok`, the part `time` has one more tick, the part `store` does not change, and `fault` names `Color`, `time/advance`, the entity, the component, and the message `boom`

#### Scenario: A thrown error with a code

- **WHEN** the handler of `start` of a script throws an error with the code `E_TEST` and the message `boom`
- **THEN** `fault` has the message `E_TEST: boom`

#### Scenario: A value of the wrong type

- **WHEN** a handler writes the text `"x"` into a field of the type `number`
- **THEN** `fault` has a message that names the field and the type `number`, and the part `store` does not change

#### Scenario: A change of the panel whose handler throws

- **WHEN** the handler of `changed` of `Color` throws, and an input `store/set-field` changes the color
- **THEN** the store holds the new color, and `fault` names the event `changed`

#### Scenario: A write through a reference with the mode refuse

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `store/set-field` makes the handler of `changed` of `Generator` write through `target`
- **THEN** the hub refuses the input, and `fault` of the part `update` does not change

### Requirement: The two subsystems of the update declare the same input types

The update subsystem and the wrapped store of its own store SHALL declare the same input types: each input type of the store, `time/advance`, `time/set-running`, `update/start`, `update/reload`, `update/reload-failed`, `update/send`, and `update/resume`. The wrapped store of a target SHALL declare the input types of its store and of its option `inputs`. For each input, the update subsystem SHALL set `writes` to the writes of the handlers of that input, or to an empty list.

#### Scenario: The writes of a tick are applied one time

- **WHEN** the handler of `time/advance` of `Count` adds 1 to `count` from `0` in a tick, and then an input `store/set-field` changes a field of a different component
- **THEN** the count is `1`, `writes` of the part `update` is empty, and the store did not apply the write of the tick a second time

#### Scenario: The input types of a reload

- **WHEN** the update wraps a store
- **THEN** the input types of the update subsystem and of the wrapped store each hold `update/reload` and `update/reload-failed`

#### Scenario: The input types of a custom event and of a resume

- **WHEN** the update wraps a store
- **THEN** the input types of the update subsystem and of the wrapped store each hold `update/send` and `update/resume`

#### Scenario: The input types of the wrapped store of a target

- **WHEN** the update subsystem has `targets: [product]`, and a hub gets `createWritesStore(product, { owner: 'store', inputs: update.inputs })`
- **THEN** the input types of that wrapped store hold each input type of the store `product` and each input type of the update subsystem, each one time (no repeat)

### Requirement: The update subsystem and the wrapped store can be made one by one

`@thrashplay/wishem-update` SHALL export `createUpdateSubsystem(options)` for the update subsystem (ID `update`) and `createWritesStore(store, options)` for the wrapped store. `createUpdate(options)` SHALL give the list of these two. The wrapped store SHALL apply the input of the store and each other input type of the update subsystem, and then each item of `writes` of the part `update` whose store is its own store. The option `owner` SHALL be the ID of the store of the update subsystem (default: the ID of `store`). A write with no `store` SHALL be a write to `owner`. It SHALL need no script.

#### Scenario: The same result as createUpdate

- **WHEN** a hub gets `createUpdateSubsystem({ store, scripts })` and `createWritesStore(store)` in this order, and a second hub gets `createUpdate({ store, scripts })`, and both apply the same inputs
- **THEN** the joined states of the two hubs are equal

#### Scenario: A wrapped store with no scripts

- **WHEN** a hub gets a stand-in subsystem `update` and `createWritesStore(store)`, and the stand-in gives a part with one write
- **THEN** the part `store` holds the value of that write

#### Scenario: The wrapped stores of two stores

- **WHEN** a hub gets a stand-in subsystem `update`, `createWritesStore(store)`, and `createWritesStore(product, { owner: 'store', inputs: update.inputs })`, and the stand-in gives a part with one write with `store: 'product'` and one write with no `store`
- **THEN** the part `product` holds the value of the first write, and the part `store` holds the value of the second write

### Requirement: scriptWrites gives the script of each write

`scriptWrites(part, store)` of `@thrashplay/wishem-update` SHALL give one item for each item of `writes` of the part `update`, in the order of `writes`, with `script`, `component`, `field`, and `value` (`undefined` for a `clear-field`), and `store`: the `store` of the write, or the argument `store` (default `store`) for a write with no `store`. It SHALL give an empty list for a part with no write.

#### Scenario: A write of a script

- **WHEN** the part `update` has one `set-field` write of `AppBar` for the field `renames` with the value `1`
- **THEN** `scriptWrites` gives one item with the script `AppBar`, that component, that field, and the value `1`

#### Scenario: A cleared field

- **WHEN** the part `update` has one `clear-field` write of `AppBar`
- **THEN** the item has the value `undefined`

#### Scenario: A write into the product

- **WHEN** the part `update` has one write with `store: 'product'`
- **THEN** the item of `scriptWrites` has `store: 'product'`

#### Scenario: A write into the own store

- **WHEN** the part `update` has one write with no `store`, and the caller gives no argument `store`
- **THEN** the item of `scriptWrites` has `store: 'store'`

## ADDED Requirements

### Requirement: The update subsystem gets the other stores of its construct

`UpdateOptions` SHALL have `targets`: the other store subsystems whose models a `component` field of the store can name. The scope of a reference SHALL be the model of the store first, and then the model of each target in its order, read from the joined state of the input. With no `targets`, the scope SHALL be the store alone. A product construct SHALL give no `targets`.

#### Scenario: A product construct

- **WHEN** a product construct runs a script whose `component` field refers to a component of its own store
- **THEN** the read and the write through the reference use that store

#### Scenario: A target in a different store

- **WHEN** an update subsystem has `targets: [product]`, and a `component` field of the store refers to a component of the part `product`
- **THEN** `ref` gives the props of that component, and a write through the reference goes to the store `product`

#### Scenario: No target store

- **WHEN** an update subsystem has no `targets`, and a `component` field of the store refers to a component that only the part `product` holds
- **THEN** `ref` gives `undefined`, and a write through the reference is an error of the handler

### Requirement: A write through a reference goes to the store of its target

Each write through a reference SHALL be an item of `writes` with the type, the payload with the ID of the target, and `script`. A write to a different store SHALL also hold `store`, the ID of that store. A wrapped store SHALL apply each write whose store is its own store, and SHALL NOT apply a different write. A write with no `store` SHALL be a write to the store of the update subsystem.

#### Scenario: A write into the product

- **WHEN** a handler of the store `store` writes `H1` into `image` of a component of the part `product`
- **THEN** the item of `writes` holds `store: 'product'`, the wrapped store `product` applies it, and the part `store` does not change for that write

#### Scenario: A write into the own store

- **WHEN** a handler writes through a reference whose target is in its own store
- **THEN** the item of `writes` has no key `store`, and the wrapped store of the own store applies it

#### Scenario: The input types of the wrapped store of a target

- **WHEN** a wrapped store of the store `product` gets the input types of the update subsystem, and an input `store/set-field` gives a write into the product
- **THEN** the hub gives that input to the wrapped store `product`, and the part `product` holds the write after the input

### Requirement: The writes apply in the order of the handlers

The writes of one input SHALL apply in the order in which the handlers run (the model order). In one result, the writes of the own props SHALL come first, in the order of the keys, and then the writes of `through`, in the order of its keys. When two writes change one field, the last write SHALL give the value. A handler SHALL read the writes of the handlers before it.

#### Scenario: A write through a reference and the own handler of the target

- **WHEN** the entity `A` comes before the entity `B`, the handler of `A` writes `H1` into `image` of the component of `B` through a reference, and the handler of `B` writes `H2` into its own `image` in the same tick
- **THEN** `image` of `B` is `H2`

#### Scenario: The other order

- **WHEN** the entity `B` comes before the entity `A`, with the same handlers
- **THEN** `image` of `B` is `H1`

#### Scenario: Two writes in one result

- **WHEN** a handler of a component returns `{ image: 'H1', through: { self: { image: 'H2' } } }`, and `self` refers to that same component
- **THEN** `image` of the component is `H2`

### Requirement: A write through a reference that is not valid is a fault

With the default mode, an error of a write through a reference SHALL be a fault of the handler, with the rules of "A fault of a handler is recorded and the input keeps no write of a handler". The fault SHALL hold `reference`, the name of the prop of the reference. A different fault SHALL have no `reference`.

#### Scenario: A removed target in a product construct

- **WHEN** a product construct runs, the handler of `time/advance` of `Painter` writes through `target`, and an input removes the asset of the target
- **THEN** the next tick gives a fault with the script `Painter`, the event `time/advance`, the component of `Painter`, `reference: 'target'`, and the message of the reason, and the scripts port pauses the time

#### Scenario: A fault that is not of a reference

- **WHEN** a handler throws `Error('boom')`
- **THEN** the fault has no key `reference`

### Requirement: The update subsystem can refuse an input for a write through a reference that is not valid

With the mode `refuse`, an error of a write through a reference SHALL refuse the input with one problem: `The script <name> cannot write through the reference "<prop>" of the component <ID>: <reason>.`, with the path `["through", <ID>, <prop>]`. This SHALL apply to each input, also `update/reload`, `update/send`, and `update/resume`. For `update/start`, the error SHALL be a fault with `reference`, as in the default mode.

#### Scenario: A refused change

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `store/set-field` makes the handler of `changed` of `Generator` write through `target`
- **THEN** the hub refuses the input with the reason `invalid` and the problem, records nothing, and no part changes

#### Scenario: The start

- **WHEN** the mode is `refuse`, the target of `target` is gone, and the handler of `start` of `Generator` writes through `target`
- **THEN** the hub accepts `update/start`, and the part `update` holds the fault with `reference: 'target'`

#### Scenario: A reload

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `update/reload` gives a version whose handler of `reload` of `Generator` writes through `target`
- **THEN** the hub refuses `update/reload` with the reason `invalid` and the problem, records nothing, and `version` and `digest` of the part `update` keep their values

#### Scenario: A resume

- **WHEN** the mode is `refuse`, the part `update` holds a fault, `missed` holds `changed` of `prompt` for `Generator`, the target of `target` is gone, and an input `update/resume` comes
- **THEN** the hub refuses `update/resume` with the problem, and the part `update` keeps the fault

#### Scenario: A different fault

- **WHEN** the mode is `refuse`, and a handler of `changed` throws `Error('boom')`
- **THEN** the hub accepts the input, and the part `update` holds the fault, as in the default mode

### Requirement: A rewind restores the writes through a reference

A rewind and a replay SHALL give the parts of each store after the writes through a reference of each recorded input, also for a target in a different store.

#### Scenario: A rewind across two stores

- **WHEN** the handler of `Generator` in the store `store` writes `H1` and then `H2` into `image` of a component of the store `product`, and a rewind returns to the state after the first write
- **THEN** `image` of the component of the part `product` is `H1`

#### Scenario: A replay

- **WHEN** a new hub with the same subsystems replays the record of that run
- **THEN** the parts `store`, `product`, and `update` are equal to the parts of the first hub
