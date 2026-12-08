## MODIFIED Requirements

### Requirement: The update subsystem and the wrapped store can be made one by one

`@thrashplay/wishem-update` SHALL export `createUpdateSubsystem(options)` for the update subsystem (ID `update`) and `createWritesStore(store, options)` for the wrapped store. `createUpdate(options)` SHALL give the list of these two. The wrapped store SHALL apply the input of the store and each other input type of the update subsystem, and then each item of `writes` of the part `update` whose store is its own store. When its store declares the input type `<id>/write-fields`, the wrapped store SHALL apply these items as one `write-fields` input, in the order of `writes`. When the list is empty, it SHALL apply no input. When the store does not declare that type, the wrapped store SHALL apply one input for each item. The option `owner` SHALL be the ID of the store of the update subsystem (default: the ID of `store`). A write with no `store` SHALL be a write to `owner`. It SHALL need no script.

#### Scenario: The same result as createUpdate

- **WHEN** a hub gets `createUpdateSubsystem({ store, scripts })` and `createWritesStore(store)` in this order, and a second hub gets `createUpdate({ store, scripts })`, and both apply the same inputs
- **THEN** the joined states of the two hubs are equal

#### Scenario: A wrapped store with no scripts

- **WHEN** a hub gets a stand-in subsystem `update` and `createWritesStore(store)`, and the stand-in gives a part with one write
- **THEN** the part `store` holds the value of that write

#### Scenario: The wrapped stores of two stores

- **WHEN** a hub gets a stand-in subsystem `update`, `createWritesStore(store)`, and `createWritesStore(product, { owner: 'store', inputs: update.inputs })`, and the stand-in gives a part with one write with `store: 'product'` and one write with no `store`
- **THEN** the part `product` holds the value of the first write, and the part `store` holds the value of the second write

#### Scenario: One input for the writes of a tick

- **WHEN** the handlers of one tick make three writes to the store `store`, and a spy records the inputs that the wrapped store gives to the store
- **THEN** the spy records one `store/write-fields` input with the three writes in their order, with no `script` and no `store` key

#### Scenario: A tick with no write

- **WHEN** no handler writes in a tick
- **THEN** the wrapped store gives the store no `write-fields` input

#### Scenario: A store with no write-fields input

- **WHEN** the wrapped store wraps a stand-in store that declares `set-field` and `clear-field` but not `write-fields`, and the part `update` holds two writes
- **THEN** the wrapped store gives the stand-in two inputs, one for each write
