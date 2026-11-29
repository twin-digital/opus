## MODIFIED Requirements

### Requirement: A product construct holds the product and no storage

A product construct SHALL have the model subsystems `time`, `update`, and `store`, in this order, and MAY have the byte index `bytes` directly after `time`. The model subsystems `update` and `store` SHALL be the update of a store that starts from the product model at the start, with the scripts of the product, or with no script when the workbench has no product scripts. A product construct SHALL have a clock and SHALL have no storage subsystem. A product construct SHALL write no file.

#### Scenario: The sample product with its rules

- **WHEN** the workbench has the product scripts of the sample product, a construct runs for 500 milliseconds of real time, and a client reads it
- **THEN** the part `store` holds the entity of the product with a count larger than `0`, the part `update` has `begun` `true`, and the part `time` has `running` set to `true`

#### Scenario: A product with no rules

- **WHEN** the workbench has no product scripts, and a construct runs for 500 milliseconds
- **THEN** the part `time` has more than 0 ticks, and the count is the count of the product model

#### Scenario: A behavior that throws

- **WHEN** the product scripts have a handler of `time/advance` that throws, and an input subsystem sends `constructs/send` with `time/advance` to `play`
- **THEN** the part `constructs` holds the result of the pass with `"ok":true`, the part `update` of `play` holds the fault that names the script, and the part `time` of `play` has `running` set to `false`

#### Scenario: No file changes

- **WHEN** a construct runs, gets inputs, and is rewound
- **THEN** the `state.json` of the product folder does not change

#### Scenario: The code runs in the product construct process

- **WHEN** a script of the product scripts writes `pid <process.pid>` with `console.log` when it loads, and an input subsystem starts `play`
- **THEN** the terminal shows `wishem: construct play: pid <pid>`, `<pid>` is the ID of the process of `play`, and it is not the ID of the process of the workbench

#### Scenario: A product with an asset

- **WHEN** the product folder holds an asset with the hash `H1`, and an input subsystem starts `play`
- **THEN** a client of the link of `play` gets a `welcome` with the parts `time`, `bytes`, `update`, and `store`, and the part `bytes` holds the entry of `H1`

#### Scenario: A workbench construct with no byte index

- **WHEN** the workbench construct of a test has the part `product` and no part `product-bytes`, and the construct manager starts `play`
- **THEN** `play` has the parts `time`, `update`, and `store` only, and its store does not check its hashes

## ADDED Requirements

### Requirement: A product construct holds the byte index of the product

When the workbench construct has the part `product-bytes`, each product construct SHALL have the byte index `bytes` directly after `time`, and its store SHALL check its hashes against `bytes`. With no part `product-bytes`, a product construct SHALL have no byte index.

#### Scenario: A product construct of the workbench construct

- **WHEN** the workbench construct of `startConstruct` mounts a product, and an input subsystem starts `play`
- **THEN** the store of `play` refuses a `store/set-field` from a client of its link that sets a `bytes` field to a hash that its part `bytes` does not hold

#### Scenario: A reload of a script

- **WHEN** `play` has the part `bytes` with the entry of `H1`, and a script of the product scripts changes, so that `play` applies `update/reload`
- **THEN** the part `bytes` of `play` is the same object as before the reload

### Requirement: The construct manager sends the entries of the byte index of the product

When the workbench construct has the part `product-bytes`, the construct manager SHALL give each product construct the entries of `product-bytes` at its start. Before it sends the inputs of a change of the product, and after the `hub/rewind` of a step back, it SHALL send `bytes/add` for each entry of `product-bytes` that the part `bytes` of the product construct does not hold, with the source `construct-manager`.

#### Scenario: A new version of an asset

- **WHEN** `play` runs with a live count of `25`, and a person saves an asset file of the product with new bytes `H2`
- **THEN** the record of `play` holds `bytes/add` for `H2` and then `store/set-field` with `H2`, each with the source `construct-manager`, and the count stays `25` or more

#### Scenario: A new entry with no change of the product

- **WHEN** `play` runs, and a program calls `put` of the store `product` with new bytes
- **THEN** the part `bytes` of `play` holds the entry of the new hash, and the record of `play` holds no store input

#### Scenario: A step back across an add

- **WHEN** `play` is paused after a step, a person saves an asset file with new bytes `H2`, and then an input subsystem sends `constructs/rewind` with `ticks` set to `1`
- **THEN** the store of `play` holds `H2`, and the record of `play` holds `hub/rewind`, then `bytes/add` for `H2`, then the `store/set-field` with `H2`

#### Scenario: A rewind of the workbench

- **WHEN** a person saved an asset file with new bytes `H2`, and `hub/rewind` of the workbench returns the part `product` to `H1`
- **THEN** `play` gets one `store/set-field` with `H1`, and its part `bytes` still holds `H2`
