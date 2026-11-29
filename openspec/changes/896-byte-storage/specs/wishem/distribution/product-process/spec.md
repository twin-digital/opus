## ADDED Requirements

### Requirement: The product process gives the byte index of the build

When the product build holds `bytes.json`, the construct process `construct.mjs` SHALL read it and SHALL give its entries to the product construct, so that the product construct has the byte index `bytes` and its store checks each hash. With no `bytes.json`, the construct process SHALL start the product construct with no byte index. No process of the build SHALL write a file of bytes.

#### Scenario: A build of a product with an asset

- **WHEN** an end user runs `node run.mjs --port 0` in a build that holds `bytes.json` with the entry of `H1`, and `model/state.json` names `H1`
- **THEN** the process starts, and a client of the link gets a `welcome` with the parts `time`, `bytes`, `update`, and `store`, and the part `bytes` holds the entry of `H1`

#### Scenario: A build with no bytes value

- **WHEN** an end user runs `node run.mjs --port 0` in a build of the sample product
- **THEN** a client of the link gets a `welcome` with no part `bytes`
