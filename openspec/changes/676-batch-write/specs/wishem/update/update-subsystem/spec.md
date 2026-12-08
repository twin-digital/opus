## ADDED Requirements

### Requirement: The wrapped store applies the writes of one input as one input

When its store declares the input type `<id>/write-fields`, the wrapped store SHALL apply the items of `writes` of the part `update` whose store is its own store as one `write-fields` input for each run of `set-field` and `clear-field` items, in the order of `writes`. It SHALL apply each `add-asset` item as its own input at its place in that order. When that list is empty, it SHALL apply no input. When the store does not declare that type, the wrapped store SHALL apply one input for each item.

#### Scenario: One input for the writes of a tick

- **WHEN** the handlers of one tick make three writes to the store `store`, and a spy records the inputs that the wrapped store gives to the store
- **THEN** the spy records one `store/write-fields` input with the three writes in their order, with no `script` and no `store` key

#### Scenario: A tick with no write

- **WHEN** no handler writes in a tick
- **THEN** the wrapped store gives the store no `write-fields` input

#### Scenario: A store with no write-fields input

- **WHEN** the wrapped store wraps a stand-in store that declares `set-field` and `clear-field` but not `write-fields`, and the part `update` holds two writes
- **THEN** the wrapped store gives the stand-in two inputs, one for each write

#### Scenario: An add-asset write between field writes

- **WHEN** the part `update` holds an `add-asset` write and then two field writes to the store `store`
- **THEN** the spy records one `store/add-asset` input and then one `store/write-fields` input with the two field writes
