## ADDED Requirements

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

In a project, the bundle of `construct.mjs` SHALL resolve an import of a product script or of a file of a product package only to a Node.js module, to a virtual module of the bundler (an ID that starts with `\0`), to a file of a product package, or (for a product script) to a file of the product scripts folder. An import with a query (`?`), or that resolves to a file with a query or to a different file, SHALL stop the build.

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
