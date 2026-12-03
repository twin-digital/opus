## ADDED Requirements

### Requirement: A project is a pnpm workspace with two packages

A project SHALL be a pnpm workspace with the packages `workbench` and `product`, and with one lockfile, `pnpm-lock.yaml`, at its root. `pnpm-workspace.yaml` SHALL have an empty `allowBuilds` and `strictDepBuilds: false`. Each `package.json` SHALL have the name of its folder, `private: true`, `type: "module"`, and empty `dependencies` and `devDependencies`. The root SHALL hold no `package.json`, and no file SHALL have a `packageManager` field.

#### Scenario: The files of a new project

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game/pnpm-workspace.yaml`, `my-game/workbench/package.json`, and `my-game/product/package.json` hold the content of the requirement, and `my-game/package.json` does not exist

#### Scenario: A different pnpm on the project

- **WHEN** a person runs `pnpm install` of pnpm 11 in a new project, with no option
- **THEN** the install ends with exit code 0, and `pnpm-lock.yaml` has the importers `workbench` and `product`

### Requirement: The workbench provides a pinned pnpm

`@thrashplay/wishem` SHALL depend on the npm package `pnpm` with an exact version. The workbench SHALL run the file `bin/pnpm.mjs` of that package with `process.execPath`, in the root of the project, with the environment of the workbench process. It SHALL find the package with `import.meta.resolve`, not with `PATH`. The designer SHALL need no other package manager.

#### Scenario: The archive pins pnpm

- **WHEN** the archive writer writes the workbench archive
- **THEN** the `dependencies` of its `package.json` hold `pnpm` with the version of the checkout, with no range operator

#### Scenario: No pnpm on the PATH

- **WHEN** the designer starts the workbench of a project with a `PATH` that has no `pnpm`
- **THEN** the install runs and the terminal shows `wishem: the packages are installed`

### Requirement: The options of an install

Each install of the workbench SHALL have the options `--ignore-scripts`, `--no-frozen-lockfile`, `--prefer-offline`, `--pm-on-fail=ignore`, `--config.confirm-modules-purge=false`, `--fetch-retries=1`, `--fetch-retry-mintimeout=1000`, `--fetch-retry-maxtimeout=1000`, and `--reporter=append-only`.

#### Scenario: A packageManager field that names a different pnpm

- **WHEN** a person adds `"packageManager": "pnpm@10.0.0"` to `product/package.json`, and starts the workbench
- **THEN** the install runs with the pinned pnpm and downloads no pnpm

#### Scenario: The variable CI

- **WHEN** the workbench process has `CI=true`, a person added a dependency to `product/package.json`, and the workbench starts
- **THEN** the install ends with exit code 0, and `pnpm-lock.yaml` names the dependency

### Requirement: The start installs the packages of the project

`wishem workbench` SHALL run one install before it starts the workbench. It SHALL print `wishem: install the packages with pnpm <version>` before the install, and `wishem: the packages are installed` after an install that ends with exit code 0.

#### Scenario: A start with packages

- **WHEN** `product/package.json` has a dependency that is not in `node_modules`, and the designer starts the workbench
- **THEN** the terminal shows the two lines of the install before the line of the model folder, `product/node_modules/<name>` exists, and `pnpm-lock.yaml` names it

### Requirement: A failed install does not stop the workbench

For an install with an exit code that is not 0, the workbench SHALL print each of the last 20 lines of the output of pnpm that are not empty as `wishem: pnpm: <line>`, and then `wishem: warning: the install of the packages failed (exit code <code>). The workbench starts with the packages that node_modules holds.` In each case of this requirement, the workbench SHALL then start.

#### Scenario: A start with no network

- **WHEN** `product/package.json` has a dependency that is not in the store, the registry cannot be reached, and the designer starts the workbench
- **THEN** the terminal shows a line `wishem: pnpm: ` with `ERR_PNPM_META_FETCH_FAIL`, then the warning with `(exit code 1)`, and then the address of the page, within 30 seconds

### Requirement: The limit of an install

For an install that does not end in 300 seconds, the workbench SHALL stop pnpm and print `wishem: warning: the install of the packages did not end in 300 seconds. The workbench starts with the packages that node_modules holds.` For a pnpm that does not start, it SHALL print `wishem: warning: pnpm did not start: <message>. The workbench starts with the packages that node_modules holds.` In both cases, the workbench SHALL start.

#### Scenario: An install that does not end

- **WHEN** the test pnpm of `WISHEM_TEST_PNPM` holds the install and `WISHEM_TEST_INSTALL_LIMIT_MS` is `2000`
- **THEN** the terminal shows the warning of the limit with `2 seconds`, and the workbench starts

### Requirement: A signal during the install

A `SIGINT` or `SIGTERM` during the install SHALL stop pnpm. The command SHALL end with exit code 0 and leave no process.

#### Scenario: SIGTERM at the hold point of the install

- **WHEN** the test pnpm of `WISHEM_TEST_PNPM` holds the install, and the process gets `SIGTERM`
- **THEN** the command ends with exit code 0, and no process of the workbench or of pnpm stays

### Requirement: No install script runs

An install of the workbench SHALL run no install script of a package and no lifecycle script of `workbench/package.json` or `product/package.json`, also when a person sets an entry of `allowBuilds` to `true`. An install of a package with an install script SHALL end with exit code 0.

#### Scenario: A package with a postinstall script

- **WHEN** `product/package.json` has a dependency whose `postinstall` script writes a file, `allowBuilds` gives that package `true`, and the designer starts the workbench
- **THEN** the terminal shows `wishem: the packages are installed`, the file does not exist, and `pnpm-workspace.yaml` did not change

### Requirement: The start makes an earlier project a workspace

When the root of a project has no `pnpm-workspace.yaml`, `wishem workbench` SHALL write, before the install, `pnpm-workspace.yaml`, and `workbench/package.json` and `product/package.json` where each one does not exist, with the content of "A project is a pnpm workspace with two packages". It SHALL add the line `node_modules/` to `.gitignore` when `.gitignore` exists and has no such line. It SHALL replace no file.

#### Scenario: A package.json that the designer wrote

- **WHEN** the project has no `pnpm-workspace.yaml` and has `product/package.json` with a dependency
- **THEN** that file does not change, and the workbench writes `pnpm-workspace.yaml` and `workbench/package.json`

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

### Requirement: A process that loads the scripts of a project reads the packages of its side

A scripts folder `<root>/<side>/scripts` SHALL be in a project when `<side>` is `product` or `workbench`, `<root>` holds `pnpm-workspace.yaml`, and `<root>/<side>` holds `package.json`. For such a folder, `scriptProcessOptions` SHALL add one `--allow-fs-read` for each real path of `<root>/<side>/node_modules` and `<root>/node_modules/.pnpm` that exists. For each other folder, it SHALL add none.

#### Scenario: The read paths of a product construct process

- **WHEN** the construct manager starts `play` for a project with installed packages
- **THEN** `process.execArgv` of `play` holds the two read paths, and no read path is the root of the project, `product/model`, or `workbench/`

#### Scenario: A script reads the model of its project

- **WHEN** a product script of a project reads `product/model/state.json`
- **THEN** the handler fails with a message that holds `ERR_ACCESS_DENIED`

#### Scenario: A scripts folder of the checkout

- **WHEN** `scriptProcessOptions` makes the options for `nodejs/wishem/workbench/scripts` of the checkout
- **THEN** the options have no read path of a `node_modules` folder of `workbench`
