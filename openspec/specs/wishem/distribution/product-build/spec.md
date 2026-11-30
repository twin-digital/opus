# wishem/distribution/product-build Specification

## Purpose

Defines the command `wishem build`, which makes a product build that an end user runs, and its archive: what the build holds, what it never holds, the notices, and the cases in which the command refuses to build.

## Requirements

### Requirement: One command builds a product

The command `wishem build --product <folder> --out <folder>` SHALL read and check the model folder of the product and write one folder, the product build, at `--out`. It SHALL also write the archive `<out>.tar.gz`, which holds the folder under its own name. The options `--product-scripts`, `--product-views`, `--godot-views`, `--name`, and `--step-ms` SHALL be optional. The command SHALL print the path of the build and of the archive, and end with exit code 0.

#### Scenario: The sample product

- **WHEN** the designer runs `wishem build --product <sample model> --product-scripts <sample scripts> --product-views <sample views/react> --name sample-product --step-ms 500 --out <dir>/sample-product`
- **THEN** the terminal shows `wishem: build at <dir>/sample-product` and `wishem: archive at <dir>/sample-product.tar.gz`, and the command ends with exit code 0

#### Scenario: The archive holds the folder

- **WHEN** a person extracts `sample-product.tar.gz` in an empty folder
- **THEN** the folder holds one folder `sample-product` with the same files as the product build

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

### Requirement: The product build runs with no other file

The product build SHALL run on a computer with Node.js 24 or later with no `node_modules` folder, no package manager, and no checkout of the repository. Each module that `run.mjs`, `construct.mjs`, and the page need SHALL be in the build.

#### Scenario: A build outside the repository

- **WHEN** a person extracts the archive in a folder outside the repository and runs `node run.mjs --port 0` in the folder `sample-product`
- **THEN** the product process starts and prints the address of the page and of the link

### Requirement: The product build holds nothing of the workbench

The command SHALL refuse a build in which a bundle holds a module of the workbench: a module of `workbench`, `workbench-app`, or `command`, a module of `construct-manager` other than the product construct, or a module of Vite. It SHALL print `wishem: the build holds <module>, which is not part of a product`, write no archive, and end with exit code 1. The page SHALL hold no hub.

#### Scenario: The sample product

- **WHEN** the designer builds the sample product
- **THEN** no module of the bundles is in a package of the workbench, and the bundle of the page holds no module of the hub other than the link client

#### Scenario: A module of the workbench gets into the build

- **WHEN** a handler of a script of the product imports a module of `@thrashplay/wishem-workbench-app` with a dynamic `import()`, so that the check of the scripts loads the code file and the bundle holds the module
- **THEN** the command prints the line with that module, writes no archive, and ends with exit code 1

### Requirement: Each archive has the notices

`NOTICE.txt` SHALL hold the line `All rights reserved.` and SHALL name Wishem. `THIRD-PARTY-NOTICES.txt` SHALL hold, for each third-party package that a bundle of the build holds, its name, its version, and the text of its licence file. A package of Wishem (a package whose name starts with `@thrashplay/wishem-`) SHALL never be a third-party package, also when it is in a `node_modules` folder.

#### Scenario: The notices of the sample product

- **WHEN** a person reads the notices of a build of the sample product with a page
- **THEN** `NOTICE.txt` holds `All rights reserved.`, and `THIRD-PARTY-NOTICES.txt` names `react`, `react-dom`, and `ws`, each with the text of its licence

#### Scenario: The notices of a build from an installed workbench

- **WHEN** a person reads the notices of a build that the `wishem build` of an installed workbench wrote
- **THEN** `NOTICE.txt` holds `All rights reserved.`, `THIRD-PARTY-NOTICES.txt` names `react`, `react-dom`, and `ws`, and it names no package whose name starts with `@thrashplay/wishem-`

### Requirement: The command does not build a product that is not correct

The command SHALL check the model, the product scripts, and the views before it writes a file. It SHALL check the product scripts with the loader of the workbench (`checkProductScripts`), so that a script that the bundle accepts and Node.js cannot load is an error of the build. When a check fails, it SHALL print the reason, write no file, and end with exit code 1. A usage error SHALL end with exit code 2.

#### Scenario: A model that is not correct

- **WHEN** `state.json` of the product is not valid JSON
- **THEN** the command prints a problem that names `state.json`, writes no file, and ends with exit code 1

#### Scenario: Product code that cannot be loaded

- **WHEN** `--product-scripts` names a folder in which a sidecar has no code file
- **THEN** the command prints `wishem: the product scripts are not correct: <reason>`, writes no file, and ends with exit code 1

#### Scenario: A script that Node.js cannot strip

- **WHEN** `--product-scripts` names a folder in which `Count.ts` declares an `enum`
- **THEN** the command prints `wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded:` and the reason of Node.js, writes no file, and ends with exit code 1

#### Scenario: A views folder with no view

- **WHEN** `--product-views` names a folder that holds no sidecar of the kind `react`
- **THEN** the command prints `wishem: the folder <folder> holds no React view`, writes no file, and ends with exit code 1

#### Scenario: No renderer

- **WHEN** the designer gives neither `--product-views` nor `--godot-views`
- **THEN** the command prints `wishem: a build needs --product-views or --godot-views` and the usage line, and ends with exit code 2

#### Scenario: The output folder exists

- **WHEN** `--out` names a folder that is not empty, or `<out>.tar.gz` exists
- **THEN** the command prints `wishem: <path> exists`, changes no file, and ends with exit code 1

### Requirement: A product build with a Godot renderer

With `--godot-views <folder>`, the command SHALL export the Wishem Godot application with the Godot views of that folder as one pack, `godot/product.pck`, in Docker. The pack SHALL hold no test of the application. When Docker is not available, the command SHALL show that it needs Docker, write no archive, and end with exit code 1.

#### Scenario: The Godot views of the sample product

- **WHEN** the designer builds the sample product with `--godot-views nodejs/wishem/renderer-godot/godot/views`
- **THEN** the build holds `godot/product.pck`, and the terminal shows `wishem: Godot pack at <out>/godot/product.pck`

#### Scenario: Docker is not available

- **WHEN** `docker info` fails and the designer gives `--godot-views`
- **THEN** the command shows that it needs Docker, writes no archive, and ends with exit code 1

### Requirement: The command builds a product from an installed workbench

The `wishem build` of an installed workbench SHALL build a product of a project outside the repository, with no checkout and no pnpm. The product build SHALL be the same as a build from a checkout: the same files, the same check of the workbench modules, and the same notices.

#### Scenario: A product of a project

- **WHEN** the designer adds the component types, the entity, the React views, and the scripts of the sample product to a new project, and runs `wishem build --product product/model --product-scripts product/scripts --product-views product/views/react --name my-game --out build/my-game` in the project
- **THEN** the command prints `wishem: build at <project>/build/my-game` and `wishem: archive at <project>/build/my-game.tar.gz`, and ends with exit code 0

#### Scenario: The build runs

- **WHEN** a person extracts `my-game.tar.gz` in a folder outside the repository and runs `node run.mjs --port 0` in the folder `my-game`
- **THEN** the product process prints the address of the page and of the link, and the count of the entity goes up at each tick

#### Scenario: A Godot build from an installed workbench

- **WHEN** Docker runs, and the designer builds a project with `--godot-views` and a folder of Godot views
- **THEN** the build holds `godot/product.pck`, and the command ends with exit code 0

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

### Requirement: A product build holds the bytes of each of its hashes

For each hash of `bytes.json`, the product build SHALL hold the bytes: in the asset file of `model/assets/` that the map of the asset files ties to the hash, or else in `bytes/<hash>`. `bytes/` SHALL hold no other file, and a build whose hashes all have an asset file SHALL hold no `bytes/` folder. The archive SHALL hold the same files. The bundles SHALL hold no module of `image-size`.

#### Scenario: A hash with an asset file

- **WHEN** the designer builds a product whose one asset has `H1` in `assets/iron-ring.png`
- **THEN** the build holds `model/assets/iron-ring.png`, and it holds no `bytes/` folder

#### Scenario: A hash of an entity

- **WHEN** an entity of the product has a `bytes` value with `H2`, and only the hidden store has its bytes
- **THEN** the build holds `bytes/<H2>` with the bytes of `H2`, and no `.wishem/` folder

#### Scenario: A lost map

- **WHEN** the product has no `asset-files.json`, and the file `assets/iron-ring.png` holds the bytes of `H1`
- **THEN** the build holds `bytes/<H1>`
