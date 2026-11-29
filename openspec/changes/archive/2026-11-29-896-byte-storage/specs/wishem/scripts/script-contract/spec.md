## ADDED Requirements

### Requirement: The context gives the entry of the bytes of a hash

The context of a handler SHALL give the lookup `bytes(hash)`. It SHALL give the frozen entry of the hash from the byte index of the product construct or of the workbench construct: `mediaType`, `size`, and, for bytes with a known picture size, `width` and `height`. It SHALL give no value when the byte index has no entry for the hash, or when the construct has no byte index. The lookup SHALL read the part of the byte index of the same input.

#### Scenario: The size of an image

- **WHEN** the byte index `bytes` of a product construct holds `H1` with `width` `2` and `height` `2`, and a handler of `start` calls `context.bytes(H1)`
- **THEN** the result is `{ mediaType: 'image/png', size: 75, width: 2, height: 2 }`, and it is frozen

#### Scenario: A hash with no entry

- **WHEN** a handler calls `context.bytes` with a hash that the byte index does not hold
- **THEN** the result is `undefined`

#### Scenario: A product construct with no byte index

- **WHEN** the product construct has no byte index, and a handler calls `context.bytes(H1)`
- **THEN** the result is `undefined`

#### Scenario: An entry that the same input added

- **WHEN** an input adds the entry of `H2` to the byte index, and a tick after it runs a handler that calls `context.bytes(H2)`
- **THEN** the result is the entry of `H2`
