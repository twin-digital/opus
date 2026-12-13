## ADDED Requirements

### Requirement: The byte storage gives back the entry of a hash of the hidden store

`Construct.bytes` of each store with a byte index SHALL have `ensure(hash)`. For a hash with an entry in the byte index, it SHALL give the entry and SHALL send no input. For a hash with no entry whose bytes the hidden store holds, it SHALL add the entry through the path of a put, and SHALL give it. For a hash with no bytes, it SHALL give no value.

#### Scenario: A hash from before a restart

- **WHEN** no value of the model names `H1`, the hidden store holds its bytes, the construct starts again, and a caller calls `ensure` with `H1`
- **THEN** the hub applies one `add` input of the byte index for `H1`, `/bytes/H1` answers `200`, and a `set-field` input with `H1` is applied

#### Scenario: A second call

- **WHEN** a caller calls `ensure` with `H1` again
- **THEN** the result is the entry, and the record holds no new input

#### Scenario: No bytes

- **WHEN** the hidden store has no file of `H9`
- **THEN** `ensure` gives no value
