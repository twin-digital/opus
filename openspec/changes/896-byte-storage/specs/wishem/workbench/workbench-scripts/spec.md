## MODIFIED Requirements

### Requirement: The workbench process calls the script process one time for each input

For each input that the hub gives to the subsystem `update`, the proxy SHALL make one call to the workbench script process, and wait at most 5 seconds. The call SHALL hold the part `update`, the input, the parts `store` and `time` when they exist, and the part `bytes` of the byte index of the workbench construct, and no other part. The answer SHALL be the new part, a sign of no change, or a refusal with its problems. The script process SHALL run the update subsystem of `@thrashplay/wishem-update`, with the byte index `bytes`, and its store SHALL have the byte index `bytes`.

#### Scenario: One call for one input

- **WHEN** a client sends `store/set-field` for the title, and the script `AppBar` has a handler of `changed`
- **THEN** the proxy sends one call to the script process, the call holds the parts `store` and `bytes` and no part `product`, `product-bytes`, `constructs`, or `time`, and the handler of `changed` runs one time

#### Scenario: A refusal

- **WHEN** a handler returns a value that the store refuses
- **THEN** the input is applied with a fault, as in a product construct, and no write of the handler applies

#### Scenario: An input that changes nothing

- **WHEN** an input changes no part `update`
- **THEN** the proxy gives the same part object as before

#### Scenario: A script reads the entry of a hash

- **WHEN** the byte index `bytes` of the workbench construct holds `H1` with `width` `2`, and a handler of a workbench script calls `context.bytes(H1)`
- **THEN** the result is the entry of `H1`

#### Scenario: A script writes a hash with no entry

- **WHEN** a handler of a workbench script writes a hash that the byte index `bytes` does not hold to a `bytes` field
- **THEN** the input is applied with a fault of the handler, and the write of the handler is not applied
