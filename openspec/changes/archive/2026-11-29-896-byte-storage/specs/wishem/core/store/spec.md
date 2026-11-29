## ADDED Requirements

### Requirement: A store can check each hash against a byte index

The code that makes a store MAY give the ID of a byte index. The code that makes the hub SHALL put the byte index earlier than the store, so that the store reads the new part of the byte index of the same input. When the joined state has no part with that ID, the store SHALL refuse each input. A store with no byte index SHALL NOT check that a hash has bytes.

#### Scenario: A store with no byte index

- **WHEN** a store with no byte index applies `set-field` that sets a `bytes` field to a content hash that no byte index holds
- **THEN** the input is accepted

#### Scenario: A byte index that the joined state does not have

- **WHEN** a store is made with the byte index `bytes`, the hub has no model subsystem `bytes`, and an input subsystem sends `store/set-field` for a `number` field
- **THEN** the input is refused with the reason `invalid`, and the problem names the byte index `bytes`

### Requirement: A store with a byte index refuses a hash that has no entry

A store with a byte index SHALL refuse each input after which a `bytes` value of an entity or of an asset names a hash that the part of the byte index does not hold. The problem SHALL name the entity or the asset, the field, the component type, and the hash, and SHALL have the path of the value.

#### Scenario: A new hash with no entry

- **WHEN** the byte index holds `H1`, and an input subsystem sends `store/set-field` that sets the `bytes` field of an asset from `H1` to `H2`, which the byte index does not hold
- **THEN** the input is refused with the reason `invalid`, the problem names the asset, the field `bytes` of `Image`, and `H2`, and the part does not change

#### Scenario: An entry, then the hash

- **WHEN** an input subsystem sends `bytes/add` for `H2`, and then `store/set-field` that sets the `bytes` field of an asset to `H2`
- **THEN** the two inputs are accepted, in this order

#### Scenario: A replace-model with a hash that has no entry

- **WHEN** an input subsystem sends `store/replace-model` with a model in which a component of an entity has a `bytes` value with no entry
- **THEN** the input is refused, and the problem has a path that starts with `entities`

#### Scenario: An input of a different value

- **WHEN** the store holds an asset with the hash `H1`, the byte index holds `H1`, and an input subsystem sends `store/set-field` for a `string` field of an entity
- **THEN** the input is accepted

### Requirement: A store with a byte index refuses a media type that the field does not accept

A store with a byte index SHALL refuse each input after which a `bytes` value names bytes whose media type the `accept` list of its field does not accept. The problem SHALL name the entity or the asset, the field, the hash, the media type, and the list `accept`.

#### Scenario: Audio in an image field

- **WHEN** the byte index holds `H3` with the media type `audio/wav`, and an input subsystem sends `store/set-field` that sets a `bytes` field with `accept` `["image/*"]` to `H3`
- **THEN** the input is refused, and the problem names `audio/wav` and `image/*`

#### Scenario: A PNG in an image field

- **WHEN** the byte index holds `H2` with the media type `image/png`, and the field has `accept` `["image/*"]`
- **THEN** a `store/set-field` that sets the field to `H2` is accepted

### Requirement: A rewind keeps the store and its byte index together

A rewind SHALL return the store and its byte index to their parts at the same target. A rewind to a target after an `add` and before the input that used its hash SHALL give a correct part of the store.

#### Scenario: An undo of a new version

- **WHEN** the byte index holds `H1`, an input subsystem sends `bytes/add` for `H2`, then `store/set-field` that changes the `bytes` field of an asset from `H1` to `H2`, and then `hub/rewind` with the sequence number of the `bytes/add`
- **THEN** the part of the store holds `H1`, and the part of the byte index holds `H1` and `H2`

## MODIFIED Requirements

### Requirement: The same inputs give the same model

Two stores that start from equal models and get the same inputs in the same order SHALL hold equal models. For a store with a byte index, the two byte indexes SHALL also start from equal parts and get the same inputs. The store SHALL make no ID and SHALL read no clock and no random value.

#### Scenario: Two hubs with the same record

- **WHEN** the inputs of the record of one hub are sent in order to a second hub that has a store with an equal first model
- **THEN** the store parts of the two hubs are equal

#### Scenario: Two hubs with a byte index and the same record

- **WHEN** a hub has a byte index and a store with that byte index, and its record holds `bytes/add` and `store/set-field` inputs, and a second hub with equal first parts replays that record
- **THEN** the parts of the stores and the parts of the byte indexes of the two hubs are equal
