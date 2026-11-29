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

With the mode `refuse`, an error of a write through a reference SHALL refuse the input with one problem: `The script <name> cannot write through the reference "<prop>" of the component <ID>: <reason>.`, with the path `["through", <ID>, <prop>]`. For `update/start` and `update/reload`, the error SHALL be a fault, as in the default mode.

#### Scenario: A refused change

- **WHEN** the mode is `refuse`, the target of `target` is gone, and an input `store/set-field` makes the handler of `changed` of `Generator` write through `target`
- **THEN** the hub refuses the input with the reason `invalid` and the problem, records nothing, and no part changes

#### Scenario: The start

- **WHEN** the mode is `refuse`, the target of `target` is gone, and the handler of `start` of `Generator` writes through `target`
- **THEN** the hub accepts `update/start`, and the part `update` holds the fault with `reference: 'target'`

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

### Requirement: scriptWrites gives the store of each write

Each item of `scriptWrites(part, store)` SHALL hold `store`: the `store` of the write, or the argument `store` (default `store`) for a write with no `store`.

#### Scenario: A write into the product

- **WHEN** the part `update` has one write with `store: 'product'`
- **THEN** the item of `scriptWrites` has `store: 'product'`

#### Scenario: A write into the own store

- **WHEN** the part `update` has one write with no `store`, and the caller gives no argument `store`
- **THEN** the item of `scriptWrites` has `store: 'store'`
