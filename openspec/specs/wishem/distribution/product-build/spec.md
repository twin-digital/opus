# wishem/distribution/product-build Specification

## Purpose

Defines the command `wishem build`, which makes a product build that an end user runs, and its archive: what the build holds, what it never holds, the notices, and the cases in which the command refuses to build.

## Requirements

### Requirement: One command builds a product

The command `wishem build --product <folder> --out <folder>` SHALL read and check the model folder of the product and write one folder, the product build, at `--out`. It SHALL also write the archive `<out>.tar.gz`, which holds the folder under its own name. The options `--product-scripts`, `--product-views`, `--godot-views`, `--name`, `--step-ms`, and `--replace` SHALL be optional. The command SHALL print the path of the build and of the archive, and end with exit code 0.

#### Scenario: The sample product

- **WHEN** the designer runs `wishem build --product <sample model> --product-scripts <sample scripts> --product-views <sample views/react> --name sample-product --step-ms 500 --out <dir>/sample-product`
- **THEN** the terminal shows `wishem: build at <dir>/sample-product` and `wishem: archive at <dir>/sample-product.tar.gz`, and the command ends with exit code 0

#### Scenario: The archive holds the folder

- **WHEN** a person extracts `sample-product.tar.gz` in an empty folder
- **THEN** the folder holds one folder `sample-product` with the same files as the product build

### Requirement: The product build holds the parts of a product

The product build SHALL hold `run.mjs` (the product process), `construct.mjs` (the construct process, with the hub, the subsystems, the clock, and the scripts), `model/` (a copy of the model folder of the product with no `.wishem/` folder and no `bytes/` folder), `product.json` (the name and the step of the clock), `README.txt` (how to run it), `NOTICE.txt`, and `THIRD-PARTY-NOTICES.txt`. With `--product-views`, it SHALL hold `page/`. With `--godot-views`, it SHALL hold `godot/product.pck`.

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

- **WHEN** `--out` names a folder that is not empty, or `<out>.tar.gz` exists, and the designer gives no `--replace`
- **THEN** the command prints `wishem: <path> exists. Add --replace to replace an earlier build, or select another --out.`, changes no file, and ends with exit code 1

#### Scenario: Replace an earlier build

- **WHEN** the designer adds `--replace`, and the model and the other checks pass, and one of these conditions is true: `--out` names a folder with `product.json` and `run.mjs`, or `<out>.tar.gz` exists
- **THEN** the command writes the new build and its archive in `<out>.building` and `<out>.building.tar.gz`, and moves them into place only after every step passes
- **AND** the command removes the earlier build and its archive, leaves no `<out>.building` and no `<out>.earlier`, and ends with exit code 0
- **AND** a file of the earlier build that the new build does not write does not exist after the command
- **AND** the command follows no link in `<out>` when it removes the files, so a file that a link points to stays

#### Scenario: Replace keeps the earlier build when a check fails

- **WHEN** the designer adds `--replace`, and the model or another check before the first write does not pass
- **THEN** the command prints the problem, removes no file of the earlier build, and ends with exit code 1

#### Scenario: Replace a folder that is not a build

- **WHEN** the designer adds `--replace`, and `--out` names a folder that is not empty and holds no `product.json` or no `run.mjs`
- **THEN** the command prints `wishem: <out> is not a Wishem build, so --replace does not remove it`, changes no file, and ends with exit code 1

#### Scenario: Replace keeps the earlier build when a later step fails

- **WHEN** the designer adds `--replace`, and the checks pass, and a later step fails, for example a bundle, the load check, or the export of the Godot pack
- **THEN** the command prints the problem, removes `<out>.building` and `<out>.building.tar.gz`, and ends with exit code 1
- **AND** the files of the earlier build and `<out>.tar.gz` stay as they were, byte for byte

#### Scenario: A stop of the command loses no earlier build

- **WHEN** the designer adds `--replace`, and the process of the command ends in the build before the swap (a signal or a crash)
- **THEN** the files of the earlier build and `<out>.tar.gz` stay as they were, byte for byte
- **AND** the next build removes `<out>.building` and `<out>.building.tar.gz`, and the files that the stop left do not stop it

#### Scenario: A stop between the renames of the swap

- **WHEN** the process of the command ends in the swap, after it moved the earlier build to `<out>.earlier` and `<out>.earlier.tar.gz`, so that `<out>` or `<out>.tar.gz` does not exist
- **THEN** the next build moves `<out>.earlier` back to `<out>`, and `<out>.earlier.tar.gz` back to `<out>.tar.gz`, before it checks the output, with `--replace` and without it
- **AND** a build without `--replace` then stops with the reason `exists`, and the earlier build stays at `<out>`
- **AND** the build removes `<out>.earlier` and `<out>.earlier.tar.gz` only when `<out>` and `<out>.tar.gz` exist

#### Scenario: A path of the user at a staging name

- **WHEN** `<out>.building`, `<out>.building.tar.gz`, `<out>.earlier`, or `<out>.earlier.tar.gz` exists, and the build did not make it
- **THEN** the command prints `wishem: <path> exists, so the build cannot use it. Select another --out.`, changes no file, and ends with exit code 1
- **AND** the build makes `<out>.building` with a marker file `.wishem-staging`, and removes `<out>.building` of an earlier run only when it holds the marker or is empty, and `<out>.earlier` only when it is empty or is a Wishem build

#### Scenario: An input folder is a staging folder

- **WHEN** an input folder (the model, the scripts, or the views) is `<out>.building` or `<out>.earlier`, or is in one of them
- **THEN** the command prints `wishem: <input> is in <path>, so a build cannot remove it. Select another --out.`, changes no file, and ends with exit code 1

#### Scenario: A rename fails when the build replaces the earlier build

- **WHEN** the designer adds `--replace`, and every step of the build passes, and a rename fails
- **THEN** the command moves each path that it moved back, and removes the new build
- **AND** the command prints `wishem: the build did not replace <out>: <reason>` and `wishem: the earlier build is in place`, and ends with exit code 1
- **AND** when the command cannot move a path of the earlier build back, it prints `wishem: the earlier build is at <path>` for it

#### Scenario: The output folder is in an input folder

- **WHEN** `--out` is `<input>` or is in `<input>`, where `<input>` is the real path of `--product`, `--product-scripts`, `--product-views`, or `--godot-views`, with or without `--replace`
- **THEN** the command prints `wishem: <out> is in <input>, so a build cannot write it. Select another --out.`, changes no file, and ends with exit code 1

#### Scenario: Replace refuses an input in the output folder

- **WHEN** the designer adds `--replace`, and the real path of `--product`, `--product-scripts`, `--product-views`, or `--godot-views` is `<out>` or is in `<out>`
- **THEN** the command prints `wishem: <input> is in <out>, so --replace does not remove it`, changes no file, and ends with exit code 1

#### Scenario: The output is a link or the archive is not a file

- **WHEN** `--out` is a link, with or without `--replace`
- **THEN** the command prints `wishem: <out> is a link. Select a folder for --out.`, changes no file, and ends with exit code 1
- **WHEN** the designer adds `--replace`, and `<out>.tar.gz` is a folder
- **THEN** the command prints `wishem: <out>.tar.gz is not an archive, so --replace does not remove it`, changes no file, and ends with exit code 1
- **AND** when `<out>.tar.gz` is a link, the command removes the link, and the file that the link points to stays

#### Scenario: Replace an empty folder

- **WHEN** the designer adds `--replace`, and `--out` names an empty folder, whether or not `<out>.tar.gz` exists
- **THEN** the command removes `<out>.tar.gz`, writes the new build and its archive, and ends with exit code 0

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

When one or more hashes of the model have bytes, the product build SHALL hold `bytes.json`, with the entry of each hash of the model that has bytes, the image of each item included, and no other entry. The bundles of `run.mjs` and `construct.mjs` SHALL hold no module of `image-size`. An asset file that differs from `state.json` or that does not exist SHALL stop the build with a problem that names the file.

#### Scenario: A product with an asset

- **WHEN** the designer builds a product folder that holds an asset with the hash `H1`, `assets/ring.png` with the bytes of `H1`, and `.wishem/blobs/` with two earlier versions
- **THEN** the build holds `model/assets/ring.png`, `model/asset-files.json`, `bytes.json` with the entry of `H1` only, and no `model/.wishem/`, and no module of `image-size` is in the bundle of `run.mjs` or of `construct.mjs`

#### Scenario: A hash with no bytes

- **WHEN** the designer builds a product folder whose `state.json` names a hash that no file of `assets/`, no file of `bytes/`, and no file of `.wishem/blobs/` holds
- **THEN** the command prints the problem that names the asset, the component, the field, and the hash, writes no build, and ends with exit code 1

#### Scenario: An asset file that changed while no construct ran

- **WHEN** the designer builds a product folder whose asset file `assets/ring.png` holds bytes whose hash differs from the value in `state.json`
- **THEN** the command prints a problem that names `assets/ring.png`, writes no build, and ends with exit code 1

#### Scenario: A list of images in the product

- **WHEN** an entity of the product has an `image-list` value whose item has the image `H2`, and only the hidden store has its bytes
- **THEN** `bytes.json` holds the entry of `H2`, the build holds `bytes/<H2>` with the bytes of `H2`, and no `.wishem/` folder

#### Scenario: An item image with no bytes

- **WHEN** the designer builds a product folder whose `state.json` has an item image that no file of `assets/`, no file of `bytes/`, and no file of `.wishem/blobs/` holds
- **THEN** the command prints the warning line that names the entity, the component, the field, the index, and the hash, writes the build, and `bytes.json` holds no entry for that hash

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

### Requirement: The product build holds the product packages that the scripts import

When the product scripts folder is in a project (`scriptPackages` gives the side `product`), the command SHALL bundle into `construct.mjs` the code of each package that a product script imports, and of each package that such a package imports, with the Vite (Rolldown) build that makes `construct.mjs`. The build SHALL hold no `node_modules` folder and no source map.

#### Scenario: A product with a package

- **WHEN** `product/package.json` has `noise` in `dependencies`, `Count.ts` adds `step()` of `noise` (2) to the count, the packages are installed, and the designer runs `wishem build` with `--product-scripts product/scripts`
- **THEN** the command ends with exit code 0, `construct.mjs` holds the code of `step`, and the build holds no `node_modules` folder and no file that ends with `.map`

### Requirement: The product build holds only the packages that the scripts import

A package of `dependencies` of `product/package.json` that no product script imports, directly or through a package, SHALL not be in a bundle. A package of `workbench/package.json` that is not such a package SHALL not be in a bundle.

#### Scenario: A dependency that no script imports

- **WHEN** `product/package.json` has `noise` and `unused` in `dependencies`, and only `noise` is imported
- **THEN** no module of `unused` is in a bundle

#### Scenario: A package of the workbench side

- **WHEN** `workbench/package.json` has `png`, a workbench script imports it, and the designer builds the product
- **THEN** no bundle holds a module of `png`

### Requirement: The notices name the product packages

`THIRD-PARTY-NOTICES.txt` SHALL name each product package that a bundle holds, with its version and the text of its licence file, as for each other third-party package. A product package with no licence file SHALL stop the build as a third-party package does.

#### Scenario: The notices of a product with a package

- **WHEN** the designer builds a product whose script imports `noise`, and `workbench/package.json` has `png`
- **THEN** `THIRD-PARTY-NOTICES.txt` names `noise 1.0.0` with its licence text, and does not name `png`

#### Scenario: A product package with no version

- **WHEN** a product package has a `package.json` with no `version` and a licence file
- **THEN** `THIRD-PARTY-NOTICES.txt` names it with the base name of its folder and `(no version)`, and the build raises no TypeError

### Requirement: A product build with packages runs with Node.js 24 and no install

A product build that holds product packages SHALL run with `node run.mjs` on Node.js 24 or later, in a folder with no `node_modules` folder in it or above it, with no package manager.

#### Scenario: Node.js 24 and Node.js 26

- **WHEN** a person extracts the archive of a build with `noise` in a folder outside the project and runs `node run.mjs --port 0` with Node.js 24, and then with Node.js 26
- **THEN** each run prints the address of the link, the count goes up by 2 at each tick, and `SIGINT` ends the process with exit code 0

### Requirement: A product package that is not installed stops the build

When the product scripts folder is in a project, the command SHALL check, before it writes a file, that `product/node_modules/<name>` exists for each name in `dependencies` of `product/package.json`. For each name that does not exist, it SHALL print `wishem: the package <name> of product/package.json is not installed. Start the workbench to install the packages, then build again.` It SHALL then write no file and end with exit code 1.

#### Scenario: A package that a person added by hand

- **WHEN** a person adds `"late": "file:../late"` to `dependencies` of `product/package.json` and runs `wishem build` with no start of the workbench
- **THEN** the terminal shows the line with `late`, the command ends with exit code 1, and the output folder does not exist

#### Scenario: A real folder in place of a link

- **WHEN** `product/node_modules/noise` is a real folder (not a link into `node_modules/.pnpm`) with a `package.json`
- **THEN** the terminal shows the line with `noise`, and the command ends with exit code 1

### Requirement: The closure of the product packages

The product packages SHALL be the real folders of the links in `product/node_modules` (also in `@scope` folders), and, for each such folder, the real folders of the links in the `node_modules` folder that holds it, again for each folder that is added. A product package SHALL be a folder strictly below `<root>/node_modules/.pnpm/<slot>/node_modules/` that holds a `package.json`. `.pnpm` itself, a real folder in `product/node_modules`, and a link out of `.pnpm` SHALL not be a product package.

#### Scenario: A package of a package

- **WHEN** `product/package.json` has `reexport`, and `reexport` declares `noise`
- **THEN** the product packages are the folders of `reexport` and `noise`, and not the folder of `png` of `workbench/package.json`

#### Scenario: A link to the virtual store itself

- **WHEN** a link in `product/node_modules` leads to `node_modules/.pnpm`
- **THEN** no file of `.pnpm` is a file of a product package
- **AND** the link check skips the link, and the link is never a product package

### Requirement: The bundle resolves an import of the product only to the product

In a project, the bundle of `construct.mjs` SHALL resolve an import of a product script or of a file of a product package only to a Node.js module, to a virtual module of the bundler (an ID that starts with `\0`), to a file of a product package, or (for a product script) to a file of the product scripts folder or to the root entry of `@thrashplay/wishem-scripts` of the builder. An import with a query (`?`), or that resolves to a file with a query or to a different file, SHALL stop the build.

#### Scenario: A package that imports the model as text

- **WHEN** a product package has `export const leak = () => import('../../../../../product/model/state.json?raw')`, and a product script imports it
- **THEN** the build stops, and no file of the output holds the text of `state.json`

#### Scenario: A package that imports a file outside the project

- **WHEN** a product package imports a JavaScript file by an absolute path outside the project
- **THEN** the build stops

#### Scenario: A package with an optional require

- **WHEN** a product package runs `try { require('bufferutil') } catch {}`, no product package `bufferutil` exists, and a folder `node_modules/bufferutil` is above the build folder
- **THEN** the build passes, the load check ends with `loaded`, and the construct process does not read the folder above the build folder

#### Scenario: A project below a link

- **WHEN** the project folder is reached through a link (for example `/home/ana` leads to `/data/ana`) and the views import their own files
- **THEN** no view module is refused

#### Scenario: A product script imports task

- **WHEN** a product script imports `task` from `@thrashplay/wishem-scripts`, and `product/package.json` has no such dependency
- **THEN** the build passes, and the bundle holds one copy of the root entry of `@thrashplay/wishem-scripts`

#### Scenario: A product package imports the scripts package

- **WHEN** a product package, not a product script, imports `@thrashplay/wishem-scripts`
- **THEN** the build stops, as for each other import that is not of the product

### Requirement: The lines of a refused import

For a refused import of a file of a product package, the command SHALL print `wishem: the package <name> <version> imports <specifier>, which is not a file of a product package`. For a refused import of a product script, it SHALL print `wishem: the product script <file> imports <specifier>, which is not a file of the product scripts folder or of a product package`. Each such line SHALL be printable (see the scenarios). It SHALL then write no archive and end with exit code 1.

#### Scenario: A name with control characters and a package with no version

- **WHEN** a refused import has a package `name`, a `version`, or a specifier with an ESC sequence or another control character, or the package has no string `version`
- **THEN** the line has no ESC sequence, each other control character is written as `\u{<hex>}`, and a missing version gives `(no version)` (the base name of the folder when `name` is no string)

#### Scenario: The line of a package

- **WHEN** the package `leak` 1.0.0 imports `../../../../../product/model/state.json?raw`
- **THEN** the terminal shows `wishem: the package leak 1.0.0 imports ../../../../../product/model/state.json?raw, which is not a file of a product package`, and the command ends with exit code 1

### Requirement: The page bundle holds no product package

In a project, a view that imports a module of a product package SHALL stop the build with `wishem: the view <file> imports the package <name>; a view cannot use a product package`, where `<file>` is the path of the view below the views folder. `<file>` and `<name>` follow the same rule of control characters. The module check of the page bundle SHALL also refuse an absolute module outside the project and outside Wishem. A view that uses a product package is out of scope of this change.

#### Scenario: A view imports a package that reads a file outside the project

- **WHEN** a view imports the product package `leak`, and `leak` has `import t from '<file in a mktemp folder outside the project>?raw'`
- **THEN** the build stops with the line of the view, the command ends with exit code 1, and no file of the output holds the text of that file

### Requirement: The bundles hold no other file of the project

When the product scripts folder is in a project, the command SHALL refuse a build in which a bundle holds a file below the real path of `<root>/product`, `<root>/workbench`, or `<root>/node_modules/.pnpm` that is not in the product scripts folder, in the product views folder, or in a product package. It SHALL print `wishem: the build holds <module>, which is not part of a product`, write no archive, and end with exit code 1.

#### Scenario: A package of the workbench side in the module list

- **WHEN** the module list of a bundle holds `<root>/node_modules/.pnpm/png@1.0.0/node_modules/png/index.js`, and only `workbench/package.json` has `png`
- **THEN** the command prints `wishem: the build holds <that path>, which is not part of a product`, writes no archive, and ends with exit code 1

#### Scenario: A file of the product model in the module list

- **WHEN** the module list of a bundle holds `<root>/product/model/state.json`
- **THEN** the command prints the line with that path, writes no archive, and ends with exit code 1

### Requirement: A link out of the project stops the build

When the product scripts folder is in a project, the command SHALL check `outsideLinks(root)` before it writes a file. For each link of the side `product` and each link with no side, it SHALL print `wishem: the link <path> leads to <target>, which is outside the project. A build bundles no file outside the project.` It SHALL then write no file and end with exit code 1.

#### Scenario: A package linked from outside the project

- **WHEN** `product/package.json` has `"x": "link:<folder outside the project>"`, and the packages are installed
- **THEN** the terminal shows the line with `product/node_modules/x`, the command ends with exit code 1, and the output folder does not exist

### Requirement: A package that the product construct cannot run stops the build

When the code of a product package fails in the check of the product scripts, in the bundle, or in the load check, the command SHALL print `wishem: the package <name> <version> cannot run in the product construct: <reason>`, write no archive, and end with exit code 1. `<name>` and `<version>` SHALL come from the `package.json` of the package. `<reason>` SHALL be one line of at most 500 characters and `...`, with no ESC sequence and no control character (each is a `\u{<hex>}` text).

#### Scenario: A package that requires a native addon

- **WHEN** a product package requires `./x.node` in a function that runs only when a handler calls it
- **THEN** the check of the scripts passes, the bundle fails, and the terminal shows the package line with the reason of the bundler

#### Scenario: A reason with control characters

- **WHEN** the reason of the bundler holds a NUL, a `\r`, and an OSC title sequence
- **THEN** the line holds `\u{0}` and `\u{d}`, and no control character and no ESC

#### Scenario: A package that reads its own file at the load

- **WHEN** a product package reads `./data.txt` next to its code file when it loads
- **THEN** the load check fails, the terminal shows the package line with a reason that holds `ENOENT` and `data.txt`, and the output folder and the archive do not exist

### Requirement: A package that fails in the check of the scripts

When the check of the product scripts fails in the code of a product package, the command SHALL print the package line, and then the line of the check (`wishem: the product scripts are not correct: <message>`). A failure whose code is not in a product package SHALL print only the lines that the command prints for it with no package.

#### Scenario: A package that needs a browser

- **WHEN** a product package has only the export condition `browser`, and a product script imports it
- **THEN** the terminal shows the package line, then `wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded:` and the reason of Node.js, and no file is written

#### Scenario: A script that throws at the load

- **WHEN** `Count.ts` throws `Error('boom')` when it loads, and it imports no package
- **THEN** the terminal shows only the line of the check, and no file is written

### Requirement: The build checks the load of construct.mjs

After the module checks and before the Godot export, the command SHALL start `construct.mjs --check` of the build with the flags and the environment of the construct process of `run.mjs` (`constructProcessOptions`), and a reaper. A load failure in no product package SHALL print `wishem: the product scripts cannot be loaded in the build: <reason>`. Each failure SHALL write no archive and end with exit code 1. The command SHALL remove `construct.mjs.map` after the check.

#### Scenario: The sample product

- **WHEN** the designer builds the sample product
- **THEN** the load check ends with `loaded`, and the build and the archive hold no `construct.mjs.map`

### Requirement: The source map of the build holds no source text

The source map of `construct.mjs` SHALL have no `sourcesContent`. The command SHALL remove a `construct.mjs.map` of an earlier run before it makes the bundle.

#### Scenario: The map during the load check

- **WHEN** the load check runs on a build
- **THEN** `construct.mjs.map` has no `sourcesContent`

### Requirement: The load check reads the output and ends

The load check SHALL read and drop all output of the process, and SHALL end for a package that keeps the event loop alive.

#### Scenario: A package that prints much

- **WHEN** a product package prints 1 MiB to stdout and starts an interval when it loads
- **THEN** the load check ends with `loaded` and no limit line

### Requirement: The limit of the load check

When the load check does not end with `loaded` in 20 seconds (only a test sets a smaller limit), the command SHALL kill it and print `wishem: the load check of construct.mjs did not end in <n> seconds`. A check that ends with no answer SHALL print `wishem: the load check of construct.mjs ended with exit code <code>` (or `with the signal <signal>`). No process of the check SHALL stay.

#### Scenario: A load check that does not end

- **WHEN** a test preload holds `construct.mjs --check` before it loads the scripts, and the limit is 2 seconds
- **THEN** the terminal shows the line of the limit, the command ends with exit code 1, and no process of the check stays; the reaper ends up to about 500 ms later, so the test waits for its end (at least 1500 ms) before it checks the processes

### Requirement: A product build takes bytes from the byte files

For each hash of `bytes.json` that no asset file of `model/assets/` holds, the build SHALL take the bytes of `bytes/<hash>` from a byte file of the product, or else from its hidden store. The copy `model/` SHALL hold no `bytes/`. A byte file whose bytes do not agree with its name SHALL NOT be used.

#### Scenario: A clone with byte files

- **WHEN** an entity of the product has a `bytes` value with `H2` and an `image-list` value with the image `H3`, the product folder holds `bytes/<H2>.png` and `bytes/<H3>.png`, it has no `.wishem/`, the designer builds it, and an end user runs `node run.mjs --port 0` in the build
- **THEN** the build holds `bytes/<H2>` and `bytes/<H3>` with their bytes, `model/` holds no `bytes/`, `bytes.json` holds the entries of `H2` and `H3`, and `GET /bytes/<H3>` at the address of the product gives the bytes of `H3`

#### Scenario: A byte file with wrong bytes

- **WHEN** an entity of the product has a `bytes` value with `H2`, `bytes/<H2>.png` holds other bytes, and the product folder has no `.wishem/`
- **THEN** the command prints the problem that names `H2`, writes no build, and ends with exit code 1

### Requirement: The product build holds the input maps of the product

With `--product-views`, the builder SHALL put each `<Name>.input.json` of the views folder into the bundle of the page. A file counts only when it is a regular file (not a link and not a folder) and its name is a code file name of the views folder. A dot file (for example `.#Runner.input.json` or `._Runner.input.json`) does not count. The page of the build SHALL read no input map from the disk.

#### Scenario: A build with an input map

- **WHEN** the designer builds the fixture `input-map` with `--product-views`, and a person then removes `Runner.input.json` from the views folder
- **THEN** the page of the build still takes the keys of `Runner`

#### Scenario: A build with no input map

- **WHEN** the designer builds the sample product, which has no input map
- **THEN** the build is the same as before, and the page takes no key

#### Scenario: An editor lock and a link in the views folder

- **WHEN** the views folder holds `Runner.input.json`, a dangling link `.#Runner.input.json`, a file `._Runner.input.json`, and a link `Linked.input.json`
- **THEN** the builder reads only `Runner.input.json`, and no line names the other three

### Requirement: The builder refuses an input map that is not correct

The builder SHALL check each input map of the views folder with the rules of an input map and with the model of the product, before it writes a file. A problem SHALL stop the build with exit code 1 and the line `wishem: the input map <Name> is not correct: <problem>`.

#### Scenario: A wrong key

- **WHEN** `Runner.input.json` has the key `Tab`
- **THEN** the command prints `wishem: the input map Runner is not correct: The key "Tab" is not a valid key name.`, writes no file, and ends with exit code 1

#### Scenario: A wrong file name

- **WHEN** the views folder holds only `player-input.input.json` with the content of the fixture map
- **THEN** the command prints `wishem: the input map player-input is not correct: The name "player-input" is not a valid name.`, writes no file, and ends with exit code 1

### Requirement: The product build holds no kept play-test

A product build SHALL NOT hold a kept play-test, and no file of the folder `product/tests` of the project.

#### Scenario: A project with a kept play-test

- **WHEN** the designer builds a project whose `product/tests/` holds `count-adds-three.playtest.json`
- **THEN** no file of the build has the name `count-adds-three.playtest.json` or holds the text of its `rule`

### Requirement: A build from the workbench page

A build from the page of the workbench SHALL write the same product build as `wishem build --product product/model --product-scripts ./product/scripts --product-views product/views/react --name <project name> --out build/<project name> --replace`, run in the project root: the folder `<root>/build/<project name>` and the archive `<root>/build/<project name>.tar.gz`. It SHALL replace an earlier build at that folder, with the same checks and the same swap as `--replace`.

#### Scenario: The same files as the command

- **WHEN** a person builds `my-game` from the page, and then runs the command above in a copy of the project
- **THEN** the two folders hold the same files with the same bytes

#### Scenario: A second build from the page

- **WHEN** `build/my-game` holds a Wishem build, and a person builds again from the page
- **THEN** the new build replaces it, and the result names `build/my-game`

#### Scenario: A folder that is not a Wishem build

- **WHEN** `build/my-game` is a folder of the person that holds no `product.json`, and a person builds from the page
- **THEN** the build fails with the line `wishem: build/my-game is not a Wishem build, so --replace does not remove it`, and the folder does not change
