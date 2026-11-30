# Spec Delta

## ADDED Requirements

### Requirement: A build with product scripts holds the scripts and the script process

With `--product-scripts`, the product build SHALL hold `scripts/`, a copy of each file of the product scripts folder, and `script-host/`, the files of the bundle of the script process and a `package.json` with `"type": "module"`. With no `--product-scripts`, the build SHALL hold neither folder.

#### Scenario: The files of the scripts

- **WHEN** the designer builds the sample product with `--product-scripts`
- **THEN** the build holds `scripts/Color.ts`, `scripts/Color.script.json`, `scripts/Count.ts`, `scripts/Count.script.json`, `script-host/process.js`, `script-host/bridge.js`, and `script-host/package.json`

## MODIFIED Requirements

### Requirement: The product build holds the parts of a product

The product build SHALL hold `run.mjs` (the product process), `construct.mjs` (the construct process, with the hub, the subsystems, and the clock), `model/` (a copy of the model folder of the product with no `.wishem/` folder), `product.json` (the name and the step of the clock), `README.txt` (how to run it), `NOTICE.txt`, and `THIRD-PARTY-NOTICES.txt`. With `--product-views`, it SHALL hold `page/`. With `--godot-views`, it SHALL hold `godot/product.pck`.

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
- **THEN** `node run.mjs` of the build runs the scripts `Color` and `Count`, the build holds `scripts/Color.ts`, `scripts/Color.script.json`, `scripts/Count.ts`, `scripts/Count.script.json`, `script-host/process.js`, `script-host/bridge.js`, and `script-host/package.json`, and neither `construct.mjs` nor `run.mjs` holds code of a script

#### Scenario: No product scripts

- **WHEN** the designer builds the sample product with no `--product-scripts`
- **THEN** the build holds no `scripts/` folder and no `script-host/` folder, and `node run.mjs` starts no script process

#### Scenario: A symbolic link in the product scripts

- **WHEN** `--product-scripts` names a folder that holds a symbolic link
- **THEN** the command prints `wishem: the product scripts are not correct: <path>: the scripts folder cannot hold a symbolic link.`, writes no file, and ends with exit code 1

### Requirement: The product build runs with no other file

The product build SHALL run on a computer with Node.js 26 or later with no `node_modules` folder, no package manager, and no checkout of the repository. Each module that `run.mjs`, `construct.mjs`, the script process, and the page need SHALL be in the build. A build with product scripts SHALL run in a folder that is not below a `node_modules` folder, because Node.js strips no types there. `readme.txt` SHALL say so.

#### Scenario: A build outside the repository

- **WHEN** a person extracts the archive in a folder outside the repository and runs `node run.mjs --port 0` in the folder `sample-product`
- **THEN** the product process starts, prints the address of the page and of the link, and the scripts `Color` and `Count` run

### Requirement: The product build holds nothing of the workbench

The command SHALL refuse a build in which a bundle holds a module of the workbench: a module of `workbench`, `workbench-app`, or `command`, a module of `construct-manager` other than the product construct and the script host, or a module of Vite. It SHALL print `wishem: the build holds <module>, which is not part of a product`, write no archive, and end with exit code 1. The page SHALL hold no hub.

#### Scenario: The sample product

- **WHEN** the designer builds the sample product
- **THEN** no module of the bundles is in a package of the workbench, and the bundle of the page holds no module of the hub other than the link client

#### Scenario: The modules of construct-manager in a build

- **WHEN** the designer builds the sample product with its scripts
- **THEN** the modules of `construct-manager` in the bundles are only `product-construct`, `ids`, `reaper`, `script-host/host`, `script-host/call-sync`, `script-host/proxy`, and `script-host/attach`

#### Scenario: A module of the workbench gets into the build

- **WHEN** the module list of the bundle of `construct.mjs` holds a module of `@thrashplay/wishem-workbench-app`
- **THEN** the command prints the line with that module, writes no archive, and ends with exit code 1

#### Scenario: A script imports a module of the workbench

- **WHEN** a handler of a script of the product imports a module of `@thrashplay/wishem-workbench-app` with a dynamic `import()`, and the end user runs `node run.mjs` of the build
- **THEN** no bundle of the build holds the module, and the part `update` holds a fault of that handler
