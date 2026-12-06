# Spec Delta

## MODIFIED Requirements

### Requirement: An input removes an asset

The input `remove-asset` SHALL hold the ID of one asset. The store SHALL remove that asset. The store SHALL refuse the input when no asset has that ID, and when an `asset` field, an item of an `asset-list` field, or the `candidate` of an item of an `image-list` field of an entity or of a different asset names that asset. An asset whose own field names it SHALL be removed.

#### Scenario: An asset is removed

- **WHEN** the store holds two assets and gets `remove-asset` with the ID of the first one
- **THEN** the part holds only the second asset, and each entity is the same object as before

#### Scenario: An ID that does not exist

- **WHEN** the store gets `remove-asset` with an ID that no asset has
- **THEN** the store refuses the input with the problem `No asset has the ID "<ID>"` at the path `payload`, `asset`

#### Scenario: An asset that an entity uses

- **WHEN** an `asset` field of the entity `hero` names the asset `ring`, and the store gets `remove-asset` for `ring`
- **THEN** the store refuses the input with a problem that names `hero`, the field, and the ID of `ring`, and the part is the same object as before

#### Scenario: An asset that a different asset uses

- **WHEN** an `asset` field of the asset `sheet` names the asset `palette`, and the store gets `remove-asset` for `palette`
- **THEN** the store refuses the input with a problem that names `sheet`, the field, and the ID of `palette`

#### Scenario: An asset after the clear of its use

- **WHEN** the store applied `clear-field` for the only `asset` field that names `ring`, and then gets `remove-asset` for `ring`
- **THEN** the store removes `ring`

#### Scenario: An asset in a list

- **WHEN** the `asset-list` field `outputs` of the entity `generator` holds the ID of the asset `first`, and the store gets `remove-asset` for `first`
- **THEN** the store refuses the input with a problem that names `generator`, the field, the index of the item, and the ID of `first`, and the part is the same object as before

#### Scenario: An asset after its removal from the list

- **WHEN** the store applied `remove-reference` of `first` from the only list that names `first`, and then gets `remove-asset` for `first`
- **THEN** the store removes `first`

#### Scenario: A candidate in a list of images

- **WHEN** the item at the index `0` of `images` of `snap` names the asset `first` as `candidate`, and the store gets `remove-asset` for `first`
- **THEN** the store refuses the input with a problem that names `snap`, the field `images`, the index `0`, and the ID of `first`, and the part is the same object as before

#### Scenario: A list of images with no candidate

- **WHEN** no item names `first`, and the store gets `remove-asset` for `first`
- **THEN** the store removes `first`

## ADDED Requirements

### Requirement: An input sets and clears a list of images

The inputs `set-field` and `clear-field` SHALL apply to an `image-list` field. `set-field` SHALL replace the whole list with the list of the payload. The store SHALL refuse a list whose items are not correct, with the problem of the validation. A `set-field` of a list that is equal to the current value SHALL keep the part.

#### Scenario: A new list replaces the list

- **WHEN** the field `images` of `snap` holds two items, and the store gets `set-field` with a list of one item
- **THEN** the field holds the list of one item

#### Scenario: An item with a different key

- **WHEN** the store gets `set-field` for `images` with an item that has the key `reason`
- **THEN** the store refuses the input with a problem that names the index and `reason`, and the part is the same object as before

#### Scenario: An equal list with notes in a different key order

- **WHEN** the field holds an item with the notes `{ "a": 1, "b": 2 }`, and the store gets `set-field` with the same item and the notes `{ "b": 2, "a": 1 }`
- **THEN** the part is the same object as before

### Requirement: The list inputs do not apply to a list of images

The store SHALL refuse `add-reference` and `remove-reference` for an `image-list` field, with the problem of a field that does not have the type `reference-list` or `asset-list`.

#### Scenario: An add to a list of images

- **WHEN** the store gets `add-reference` for the `image-list` field `images`
- **THEN** the store refuses the input with a problem at the path `payload`, `field` that names the field and the types `reference-list` and `asset-list`, and the part is the same object as before

### Requirement: A store with a byte index checks the image of each item

A store with a byte index SHALL refuse each input after which the `image` of an item of an `image-list` value names a hash with no entry in the byte index, or bytes whose media type is not `image/<subtype>`. An item image that an item of the part before the input holds SHALL give no refusal for a missing entry. The problem SHALL name the owner, the field, the index of the item, and the hash, and SHALL have the path of the item.

#### Scenario: A hash with no entry

- **WHEN** the byte index holds `H1`, and an input subsystem sends `store/set-field` with a list whose item at the index `1` has the image `H2`, which the byte index does not hold
- **THEN** the input is refused with the reason `invalid`, the problem names the field, the index `1`, and `H2`, and the part does not change

#### Scenario: An item image with no bytes that the part already holds

- **WHEN** the part holds an item with the image `H4`, the byte index has no entry for `H4`, and the store gets `set-field` for a different field, or `set-field` for `images` with a list that holds the same item
- **THEN** the store accepts the input

#### Scenario: Audio in a list of images

- **WHEN** the byte index holds `H3` with the media type `audio/wav`, and an input subsystem sends `store/set-field` with an item whose image is `H3`
- **THEN** the input is refused, and the problem names `audio/wav` and `image/*`

#### Scenario: A PNG in a list of images

- **WHEN** the byte index holds `H2` with the media type `image/png`
- **THEN** a `store/set-field` with an item whose image is `H2` is accepted

### Requirement: A rewind restores a list of images

The inputs `set-field` and `clear-field` on an `image-list` field SHALL be in the record, and a rewind and a replay SHALL give the same list as the first run.

#### Scenario: A rewind after a replacement

- **WHEN** a hub with a store applies `set-field` of `[A, B]` and then `set-field` of `[C]` to `images`, and then `hub/rewind` to the sequence number before the second `set-field`
- **THEN** the field holds `[A, B]`, which differs from `[C]` before the rewind

#### Scenario: A replay

- **WHEN** a second hub with a store applies the record of the first hub
- **THEN** the part of the second store is equal to the part of the first store
