## MODIFIED Requirements

### Requirement: The product build holds the parts of a product

The product build SHALL hold `run.mjs` (the product process), `construct.mjs` (the construct process, with the hub, the subsystems, the clock, and the scripts), `model/` (a copy of the model folder of the product with no `.wishem/` folder), `product.json` (the name and the step of the clock), `README.txt` (how to run it), `NOTICE.txt`, and `THIRD-PARTY-NOTICES.txt`. With `--product-views`, it SHALL hold `page/`. With `--godot-views`, it SHALL hold `godot/product.pck`.

#### Scenario: A build with a page

- **WHEN** the designer builds the sample product with `--product-views`
- **THEN** the build holds `run.mjs`, `construct.mjs`, `model/definitions/`, `model/state.json`, `product.json`, `README.txt`, `NOTICE.txt`, `THIRD-PARTY-NOTICES.txt`, and `page/index.html`, and it holds no `godot/` folder

#### Scenario: The name and the step

- **WHEN** the designer gives `--name sample-product --step-ms 500`
- **THEN** `product.json` holds the name `sample-product` and the step 500

#### Scenario: No name and no step

- **WHEN** the designer gives no `--name` and no `--step-ms`, and `--out` is `<dir>/game`
- **THEN** `product.json` holds the name `game` and the step 50

#### Scenario: The scripts are in construct.mjs

- **WHEN** the designer builds the sample product with `--product-scripts`, and a person removes the folder `scripts/` of the sample product after the build
- **THEN** `node run.mjs` of the build runs the scripts `Color` and `Count`, the build holds no `scripts/` folder, `construct.mjs` holds the code of the scripts, and `run.mjs` holds no code of a script

## ADDED Requirements

### Requirement: A product build holds the entries of its hashes

When the model has a `bytes` value, the product build SHALL hold `bytes.json`, with the entry of the byte index of each hash of the model and no other entry. The bundles of `run.mjs` and `construct.mjs` SHALL hold no module of `image-size`. An asset file that differs from `state.json` or that does not exist SHALL stop the build with a problem that names the file.

#### Scenario: A product with an asset

- **WHEN** the designer builds a product folder that holds an asset with the hash `H1`, `assets/ring.png` with the bytes of `H1`, and `.wishem/blobs/` with two earlier versions
- **THEN** the build holds `model/assets/ring.png`, `model/asset-files.json`, `bytes.json` with the entry of `H1` only, and no `model/.wishem/`, and no module of `image-size` is in the bundle of `run.mjs` or of `construct.mjs`

#### Scenario: A hash with no bytes

- **WHEN** the designer builds a product folder whose `state.json` names a hash that no file of `assets/` and no file of `.wishem/blobs/` holds
- **THEN** the command prints the problem that names the asset, the component, the field, and the hash, writes no build, and ends with exit code 1

#### Scenario: An asset file that changed while no construct ran

- **WHEN** the designer builds a product folder whose asset file `assets/ring.png` holds bytes whose hash differs from the value in `state.json`
- **THEN** the command prints a problem that names `assets/ring.png`, writes no build, and ends with exit code 1
