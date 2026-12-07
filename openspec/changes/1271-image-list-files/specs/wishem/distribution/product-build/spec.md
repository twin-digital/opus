## ADDED Requirements

### Requirement: A product build takes bytes from the byte files

For each hash of `bytes.json` that no asset file of `model/assets/` holds, the build SHALL take the bytes of `bytes/<hash>` from a byte file of the product, or else from its hidden store. The copy `model/` SHALL hold no `bytes/`. A byte file whose bytes do not agree with its name SHALL NOT be used.

#### Scenario: A clone with byte files

- **WHEN** an entity of the product has a `bytes` value with `H2` and an `image-list` value with the image `H3`, the product folder holds `bytes/<H2>.png` and `bytes/<H3>.png`, it has no `.wishem/`, the designer builds it, and an end user runs `node run.mjs --port 0` in the build
- **THEN** the build holds `bytes/<H2>` and `bytes/<H3>` with their bytes, `model/` holds no `bytes/`, `bytes.json` holds the entries of `H2` and `H3`, and `GET /bytes/<H3>` at the address of the product gives the bytes of `H3`

#### Scenario: A byte file with wrong bytes

- **WHEN** an entity of the product has a `bytes` value with `H2`, `bytes/<H2>.png` holds other bytes, and the product folder has no `.wishem/`
- **THEN** the command prints the problem that names `H2`, writes no build, and ends with exit code 1
