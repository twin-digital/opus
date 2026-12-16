# wishem/distribution/project-packages Specification

## Purpose

A project is a pnpm workspace with the packages `workbench` and `product`. This capability defines the workspace files, the pinned pnpm, the install at each start, and the package folders that scripts read.

## Requirements

### Requirement: A project is a pnpm workspace with two packages

A project SHALL be a pnpm workspace with the packages `workbench` and `product`, and with one lockfile, `pnpm-lock.yaml`, at its root. `pnpm-workspace.yaml` SHALL have an empty `allowBuilds`, `strictDepBuilds: false`, and `hoistWorkspacePackages: false`. Each `package.json` SHALL have the name of its folder, `private: true`, `type: "module"`, and empty `dependencies` and `devDependencies`. The root SHALL hold no `package.json`, and no file SHALL have a `packageManager` field.

#### Scenario: The files of a new project

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game/pnpm-workspace.yaml`, `my-game/workbench/package.json`, and `my-game/product/package.json` hold the content of the requirement, and `my-game/package.json` does not exist

#### Scenario: A different pnpm on the project

- **WHEN** a person runs `pnpm install` of pnpm 11 in a new project, with no option
- **THEN** the install ends with exit code 0, and `pnpm-lock.yaml` has the importers `workbench` and `product`

### Requirement: The workbench provides a pinned pnpm

`@thrashplay/wishem` SHALL depend on the npm package `pnpm` with an exact version. The workbench SHALL run the file `bin/pnpm.mjs` of that package with `process.execPath`, in the root of the project, with the environment of the workbench process. It SHALL find the package from its own module location, not with `PATH`. The designer SHALL need no other package manager.

#### Scenario: No pnpm on the PATH

- **WHEN** the designer starts the workbench of a project with a `PATH` that has no `pnpm`
- **THEN** the install runs and the terminal shows `wishem: the packages are installed`

### Requirement: The options of an install

Each install of the workbench SHALL have the options `--ignore-scripts`, `--ignore-pnpmfile`, `--no-frozen-lockfile`, `--prefer-offline`, `--pm-on-fail=ignore`, `--config.confirm-modules-purge=false`, `--fetch-retries=1`, `--fetch-retry-mintimeout=1000`, `--fetch-retry-maxtimeout=1000`, `--reporter=append-only`, and `--config.minimum-release-age-strict=true`.

#### Scenario: A packageManager field that names a different pnpm

- **WHEN** a person adds `"packageManager": "pnpm@10.0.0"` to `product/package.json`, and starts the workbench
- **THEN** the install runs with the pinned pnpm and downloads no pnpm

#### Scenario: A pnpmfile of the project

- **WHEN** the project has a `.pnpmfile.mjs` that writes a marker file, and the designer starts the workbench
- **THEN** the install ends with exit code 0, and the marker file does not exist

#### Scenario: The variable CI

- **WHEN** the workbench process has `CI=true`, a person added a dependency to `product/package.json`, and the workbench starts
- **THEN** the install ends with exit code 0, and `pnpm-lock.yaml` names the dependency

#### Scenario: A version younger than 24 hours at the start

- **WHEN** `product/package.json` has a dependency whose only version has a publish time of now in the registry, and the designer starts the workbench
- **THEN** pnpm refuses the version without a change of `pnpm-workspace.yaml`: the install ends with exit code 1 and a line with `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, no `minimumReleaseAgeExclude` entry exists, and the workbench starts

### Requirement: The layout of node_modules does not depend on a setting

Each install of the workbench SHALL have the options `--config.node-linker=isolated`, `--config.enable-global-virtual-store=false`, `--config.virtual-store-dir=node_modules/.pnpm`, `--config.modules-dir=node_modules`, `--config.public-hoist-pattern=` (empty), `--config.shamefully-hoist=false`, `--config.hoist-workspace-packages=false`, and `--config.hoist=false`. A setting of the user or of the environment SHALL NOT change where pnpm links a package.

#### Scenario: A setting of the user that moves the packages

- **WHEN** the workbench process has `pnpm_config_enable_global_virtual_store=true` and `pnpm_config_node_linker=hoisted`, and the designer starts the workbench of a project with the package `noise`
- **THEN** the link `product/node_modules/noise` leads to a folder below `node_modules/.pnpm` of the project

### Requirement: A package imports only the packages that it declares

pnpm SHALL make no `node_modules/.pnpm/node_modules` folder, so a package can import only the packages that its own `package.json` declares.

#### Scenario: The workspace packages are not linked

- **WHEN** the designer starts the workbench of an installed project
- **THEN** `node_modules/.pnpm/node_modules` does not exist

#### Scenario: A package imports a package that it does not declare

- **WHEN** the package `reexport` of `product/package.json` imports `png`, which only `workbench/package.json` declares, and a product script imports `reexport`
- **THEN** the load fails with `ERR_MODULE_NOT_FOUND` and `Cannot find package 'png'`, and the check of the script reports the module problem

### Requirement: The start installs the packages of the project

`wishem workbench` SHALL run one install before it starts the workbench. It SHALL print `wishem: install the packages with pnpm <version>` before the install, and `wishem: the packages are installed` after an install that ends with exit code 0.

#### Scenario: A start with packages

- **WHEN** `product/package.json` has a dependency that is not in `node_modules`, and the designer starts the workbench
- **THEN** the terminal shows the two lines of the install before the line of the model folder, `product/node_modules/<name>` exists, and `pnpm-lock.yaml` names it

### Requirement: A failed install does not stop the workbench

For the install at the start with an exit code that is not 0, the workbench SHALL print each of the last 20 lines of the output of pnpm that are not empty as `wishem: pnpm: <line>`, and then `wishem: warning: the install of the packages failed (exit code <code>). The workbench starts with the packages that node_modules holds.` In each case of this requirement, the workbench SHALL then start. An install while the workbench runs prints its own last sentence (`wishem/workbench/package-state`).

#### Scenario: A start with no network

- **WHEN** `product/package.json` has a dependency that is not in the store, the registry cannot be reached, and the designer starts the workbench
- **THEN** the terminal shows a line `wishem: pnpm: ` with `ERR_PNPM_META_FETCH_FAIL`, then the warning with `(exit code 1)`, and then the address of the page, within 30 seconds

### Requirement: The limit of an install

For the install at the start that does not end in 300 seconds, the workbench SHALL stop pnpm and print `wishem: warning: the install of the packages did not end in 300 seconds. The workbench starts with the packages that node_modules holds.` For a pnpm that does not start at the start, it SHALL print `wishem: warning: pnpm did not start: <message>. The workbench starts with the packages that node_modules holds.` In both cases, the workbench SHALL start.

#### Scenario: An install that does not end

- **WHEN** the test pnpm of `WISHEM_TEST_PNPM` holds the install and `WISHEM_TEST_INSTALL_LIMIT_MS` is `2000`
- **THEN** the terminal shows the warning of the limit with `2 seconds`, and the workbench starts

### Requirement: A signal during the install

A `SIGINT` or `SIGTERM` during the install SHALL stop pnpm. The command SHALL end with exit code 0 and leave no process.

#### Scenario: SIGTERM at the hold point of the install

- **WHEN** the test pnpm of `WISHEM_TEST_PNPM` holds the install, and the process gets `SIGTERM`
- **THEN** the command ends with exit code 0, and no process of the workbench or of pnpm stays

### Requirement: No install script runs

An install of the workbench SHALL run no install script of a package, no lifecycle script of `workbench/package.json` or `product/package.json`, and no code of a pnpmfile of the project, also when a person sets an entry of `allowBuilds` to `true`. An install of a package with an install script SHALL end with exit code 0.

#### Scenario: A package with a postinstall script

- **WHEN** `product/package.json` has a dependency whose `postinstall` script writes a file, `allowBuilds` gives that package `true` (for a `file:` package, with the key `<name>@file:<path>`, where `<path>` is relative to the project root), and the designer starts the workbench two times
- **THEN** each start shows `wishem: the packages are installed`, the file does not exist, and `pnpm-workspace.yaml` did not change

### Requirement: The start makes an earlier project a workspace

When the root of a project has no `pnpm-workspace.yaml`, `wishem workbench` SHALL write, before the install, `pnpm-workspace.yaml`, and `workbench/package.json` and `product/package.json` where each one does not exist, with the content of "A project is a pnpm workspace with two packages". It SHALL replace no file.

#### Scenario: A package.json that the designer wrote

- **WHEN** the project has no `pnpm-workspace.yaml` and has `product/package.json` with a dependency
- **THEN** that file does not change, and the workbench writes `pnpm-workspace.yaml` and `workbench/package.json`

### Requirement: The upgrade adds node_modules to .gitignore

The upgrade SHALL add the line `node_modules/` to `.gitignore` when `.gitignore` exists and has none of the lines `node_modules`, `node_modules/`, `/node_modules`, and `/node_modules/`. The added text SHALL start with a newline when `.gitignore` does not end with one.

#### Scenario: A .gitignore with no final newline

- **WHEN** the project has no `pnpm-workspace.yaml`, and `.gitignore` is `build/` with no newline at its end
- **THEN** `.gitignore` is `build/`, a newline, and `node_modules/`

#### Scenario: A .gitignore that has the line

- **WHEN** the project has no `pnpm-workspace.yaml`, and `.gitignore` has the line `/node_modules`
- **THEN** `.gitignore` does not change

### Requirement: The upgrade prints one line

The upgrade SHALL print `wishem: the project is a pnpm workspace now: wrote <paths>`, where `<paths>` are the written or changed paths below the root, in the order `pnpm-workspace.yaml`, `workbench/package.json`, `product/package.json`, `.gitignore`, joined with `, `. A start with no upgrade SHALL print no such line.

#### Scenario: A project of an earlier version

- **WHEN** the designer starts the workbench in a project that `wishem new` of version 0.3.0 made
- **THEN** the terminal shows `wishem: the project is a pnpm workspace now: wrote pnpm-workspace.yaml, workbench/package.json, product/package.json, .gitignore` once, and a second start shows no such line

### Requirement: The workbench warns about the lockfile of a different package manager

At each start, `wishem workbench` SHALL print `wishem: warning: the project has <path>. Wishem installs the packages with pnpm and does not read this file.` for each `package-lock.json` or `yarn.lock` in the root, in `workbench/`, or in `product/`, with `<path>` below the root. The workbench SHALL change no such file and SHALL start.

#### Scenario: A package-lock.json

- **WHEN** the designer ran `npm install` in `product/`, and starts the workbench
- **THEN** the terminal shows the warning with `product/package-lock.json`, and the workbench starts

### Requirement: A script imports only the packages of its side

A product script SHALL import a package only from `product/node_modules`, and a workbench script only from `workbench/node_modules`. An import of a package of the other side SHALL fail the load of the code file with the error of Node.js (`ERR_MODULE_NOT_FOUND`).

#### Scenario: A product script that imports a product package

- **WHEN** `product/package.json` has the package `noise` with a value `noise()`, and a product script imports it and writes `noise()` to a field
- **THEN** the product construct `play` runs the script, and the field holds the value

#### Scenario: A product script that imports a workbench package

- **WHEN** a product script imports `png`, which only `workbench/package.json` has
- **THEN** the check of the product scripts fails with a message that names the code file and holds `Cannot find package 'png'`

#### Scenario: A workbench script that imports a workbench package

- **WHEN** a workbench script imports `png` of `workbench/package.json` and writes a value of it to a field
- **THEN** the workbench script process runs the script, and the field holds the value

### Requirement: A scripts folder in a project

A scripts folder `<root>/<side>/scripts` SHALL be in a project when `<side>` is `product` or `workbench`, `<root>` holds `pnpm-workspace.yaml`, and `<root>/<side>` holds `package.json`.

#### Scenario: A scripts folder of the checkout

- **WHEN** `scriptProcessOptions` makes the options for `nodejs/wishem/workbench/scripts` of the checkout
- **THEN** the options have no read path of a `node_modules` folder of `workbench`

### Requirement: A process that loads the scripts of a project reads the packages of its side

For a scripts folder in a project, `scriptProcessOptions` SHALL add the slot read paths of "The slot read paths of each process that loads the scripts of a project", except as "A link out of the project gives no package" and "The read paths of a side that do not fit on the command line" say. For each other scripts folder, it SHALL add none.

#### Scenario: The read paths of a product construct process

- **WHEN** the construct manager starts `play` for a project whose product has the package `noise`
- **THEN** `process.execArgv` of `play` holds the read path of `product/node_modules` and of the slot folder of `noise`, and no read path is `node_modules/.pnpm`

### Requirement: No read path leads to the model

No package read path SHALL lead, also through a link, to the root of the project, to `product/model`, or to `workbench/`.

#### Scenario: The read paths of a project

- **WHEN** the construct manager starts `play` for a project with installed packages
- **THEN** no read path is the root of the project, `product/model`, or `workbench/`

#### Scenario: A script reads the model of its project

- **WHEN** a product script of a project reads `product/model/state.json`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script reads the model through the virtual store

- **WHEN** a product script of an installed project reads `<root>/node_modules/.pnpm/node_modules/product/model/state.json` or `<root>/node_modules/.pnpm/node_modules/workbench/package.json`
- **THEN** the handler fails with an error, and the file text is in no result

### Requirement: The start makes the folders of the read paths

After the install, `wishem workbench` SHALL make `<root>/product/node_modules`, `<root>/workbench/node_modules`, and `<root>/node_modules/.pnpm` when they do not exist, before it starts a script process. So a process that starts after a later install reads the packages of that install.

#### Scenario: A project with no package

- **WHEN** the designer starts the workbench of a project with empty `dependencies`, and a package is installed after the start
- **THEN** the three folders exist at the start, and a script that the construct process starts later imports the package

### Requirement: A link out of the project gives no package

For each link in `<side>/node_modules` (also in `@scope` folders), in `<root>/node_modules/.pnpm/node_modules`, and in `<root>/node_modules/.pnpm/*/node_modules` whose real path is not below the real path of `<root>/node_modules/.pnpm`, `scriptProcessOptions` SHALL add no package read path for the side of the link, or for both sides when the link is in `.pnpm`.

#### Scenario: A link in a side

- **WHEN** `product/package.json` has the dependency `"x": "link:<folder outside the project>"`
- **THEN** `process.execArgv` of `play` holds no package read path, and the workbench scripts still import the packages of `workbench/`

### Requirement: A link at node_modules of the root gives no package

A link at `<root>/node_modules` SHALL give no package read path for both sides, and the start SHALL make no folder in its target. The start SHALL warn about it as about a link in `.pnpm`, with the last sentence `The scripts of the project import no package.`

#### Scenario: A link at node_modules of the root

- **WHEN** `<root>/node_modules` is a link to a folder outside the project
- **THEN** `process.execArgv` of `play` holds no package read path, the start makes no folder in the target, and the terminal shows the warning for `node_modules` with `The scripts of the project import no package.`

### Requirement: The start warns about a link out of the project

After each install, `wishem workbench` SHALL print, for each link of the previous requirement, `wishem: warning: the link <path> leads to <target>, which is outside the project. The scripts of <side>/ import no package.` where `<path>` is below the root with `/`, `<target>` is the real path, and `<side>/` is `product/` or `workbench/`. For a link in `.pnpm`, the last sentence SHALL be `The scripts of the project import no package.`

#### Scenario: A package with a link to a folder outside the project

- **WHEN** a package of `product/package.json` has a dependency `link:<folder outside the project>`, and the designer starts the workbench
- **THEN** the terminal shows the warning for the link in `.pnpm` with `The scripts of the project import no package.`, and a script that imports the target of the link fails

#### Scenario: A link in a side (warning)

- **WHEN** `product/package.json` has the dependency `"x": "link:<folder outside the project>"`, and the designer starts the workbench
- **THEN** the terminal shows the warning with `The scripts of product/ import no package.`

### Requirement: The slot read paths of each process that loads the scripts of a project

For `play`, the task process of `play`, the check of the product scripts, the workbench script process, and its task process, `scriptProcessOptions` SHALL add one `--allow-fs-read` for the real path of `<side>/node_modules` and of the slot folder of each package of the closure of the side. The walk runs in the parent before the fork. The process of a product build SHALL keep its read paths.

#### Scenario: The read paths of the workbench script process

- **WHEN** the workbench starts the workbench script process for a project whose workbench has the package `png`, and `png` has the dependency `zlib`
- **THEN** `process.execArgv` of the process holds the read path of `workbench/node_modules` and of the slot folders of `png` and of `zlib`, and no read path is `node_modules/.pnpm`

#### Scenario: The read paths of the task process of play

- **WHEN** a product script of `play` starts a task, and the product has the package `noise`
- **THEN** `process.execArgv` of the task process holds the read path of `product/node_modules` and of the slot folder of `noise`, and no read path is `node_modules/.pnpm`

#### Scenario: A package with a scope

- **WHEN** the workbench starts the workbench script process for a project whose workbench has the package `@types/png`
- **THEN** the read path of that package is `node_modules/.pnpm/<slot>/node_modules`, two folders above the folder of the package

### Requirement: The closure of a side

The closure of a side SHALL be the packages that the links of `<side>/node_modules` reach, and the packages that each of them links in its slot, again for each package that is added. A link out of the virtual store adds no package. The slot folder of a package SHALL be its folder `node_modules/.pnpm/<slot>/node_modules`.

#### Scenario: A dependency of a dependency

- **WHEN** the product has `noise`, `noise` has the dependency `seed`, and `seed` has the dependency `grain`
- **THEN** the closure of the product holds `noise`, `seed`, and `grain`, and no package of the workbench

### Requirement: The read paths of a side that do not fit on the command line

When the `--allow-fs-read` flags of the slot folders of a side have more than 24000 characters together, `scriptProcessOptions` SHALL add one `--allow-fs-read` for the real path of `node_modules/.pnpm` in place of them. Each start of the workbench script process and of `play` with these read paths SHALL print `wishem: warning: the scripts of <side>/ use <count> packages, which are too many read paths for the command line. They read each package of node_modules/.pnpm.`

#### Scenario: A side with too many packages

- **WHEN** `scriptProcessOptions` makes the slot options for the workbench scripts of a project whose workbench closure has slot flags of more than 24000 characters
- **THEN** the options hold the read path of `node_modules/.pnpm` and no slot folder, and the warning names `workbench/` and the number of packages

#### Scenario: Play with too many packages

- **WHEN** the construct manager starts `play` for a project whose product closure has slot flags of more than 24000 characters
- **THEN** the terminal shows `wishem: construct play: wishem: warning: the scripts of product/ use <count> packages, which are too many read paths for the command line. They read each package of node_modules/.pnpm.`. A later install that only adds a package of the product does not start `play` again. A later install that changes the version of a package that `product/node_modules` links starts `play` again.

### Requirement: A package that an install adds after the start of a script process does not load in it

A process with the slot read paths SHALL read only the slot folders of its start. When the load of a script fails because it reads a package folder of its own side that is not in its read paths, the message of the load SHALL be `<file>: the code file cannot be loaded: ` and a text that names the package and what happens next.

#### Scenario: A workbench script and a new package

- **WHEN** the workbench script process cannot start again (see `wishem/workbench/workbench-scripts`), and a workbench script `AppBar.ts` imports `png`, which an install added after the start of the process
- **THEN** the message of the load is `AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.`

#### Scenario: A product script and a new package while a task runs

- **WHEN** a task of `play` runs, and a product script `Count.ts` imports `noise`, which an install added after the start of `play`
- **THEN** the message of the load is `Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.`

#### Scenario: A product script and a new package in a play-test

- **WHEN** a play-test launch loads a product script `Count.ts` that imports `noise`, and the read paths of the launch do not include the package folder of `noise`
- **THEN** the launch fails with the message `Count.ts: the code file cannot be loaded: The package noise was installed after the start of the play-test. Start the play-test again to load noise.`, and the message does not contain `Play starts again`

#### Scenario: A product script and a new package in the check of the product scripts

- **WHEN** the check of the product scripts loads a product script `Count.ts` that imports `noise`, and the read paths of the check do not include the package folder of `noise`
- **THEN** the check gives `reason: 'scripts'` with the message `Count.ts: the code file cannot be loaded: The package noise was installed after the start of the check. Check the scripts again to load noise.`, and the message does not contain `Play starts again`

### Requirement: No script reads a package of the other side by its path

A script of `play`, of the task process of `play`, of the check, of the workbench script process, or of its task process SHALL NOT read a package outside the closure of its side by its path, or `node_modules/.pnpm/lock.yaml`. This SHALL NOT apply to a process with the read paths of "The read paths of a side that do not fit on the command line".

#### Scenario: A product script reads a package of the workbench by its path

- **WHEN** a product script in `play` reads `node_modules/.pnpm/png@1.0.0/node_modules/png/package.json` with `readFileSync` in a handler
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A workbench script reads a package of the product by its path

- **WHEN** a workbench script reads `node_modules/.pnpm/noise@1.0.0/node_modules/noise/package.json` with `readFileSync`
- **THEN** the read fails with `ERR_ACCESS_DENIED`

#### Scenario: The check reads a package of the workbench by its path

- **WHEN** a product script reads a file of the folder of `png` in `node_modules/.pnpm` when it loads, and the check of the product scripts loads it
- **THEN** the check fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A script reads the lockfile of the virtual store

- **WHEN** a product script in `play` or a workbench script reads `node_modules/.pnpm/lock.yaml`
- **THEN** the read fails with `ERR_ACCESS_DENIED`
