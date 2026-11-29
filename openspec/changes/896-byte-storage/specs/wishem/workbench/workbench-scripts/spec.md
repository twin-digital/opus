## ADDED Requirements

### Requirement: The script process runs with the byte index of the workbench construct

The call of the proxy to the workbench script process SHALL also hold the part `bytes` of the byte index of the workbench construct. The script process SHALL run the update subsystem of `@thrashplay/wishem-update` with the byte index `bytes`, and its store SHALL have the byte index `bytes`.

#### Scenario: The call holds the part bytes

- **WHEN** a client sends `store/set-field` for the title, and the script `AppBar` has a handler of `changed`
- **THEN** the proxy sends one call to the script process, and the call holds the parts `store` and `bytes` and no part `product`, `product-bytes`, `constructs`, or `time`

#### Scenario: A script reads the entry of a hash

- **WHEN** the byte index `bytes` of the workbench construct holds `H1` with `width` `2`, and a handler of a workbench script calls `context.bytes(H1)`
- **THEN** the result is the entry of `H1`

#### Scenario: A script writes a hash with no entry

- **WHEN** a handler of a workbench script writes a hash that the byte index `bytes` does not hold to a `bytes` field
- **THEN** the input is applied with a fault of the handler, and the write of the handler is not applied
