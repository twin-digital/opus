# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The slot read paths of the check and of the workbench processes`
- TO: `### Requirement: The slot read paths of each process that loads the scripts of a project`

## REMOVED Requirements

### Requirement: A script can read a package of the other side by its path

**Reason**: `play` and its task process get the slot read paths, so no process that loads the scripts of a project reads the whole `node_modules/.pnpm`, except with the read paths of a long command line.

**Migration**: A script imports the packages of its own side by name. "No script reads a package of the other side by its path" replaces this requirement.

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: A process that loads the scripts of a project reads the packages of its side

A scripts folder `<root>/<side>/scripts` SHALL be in a project when `<side>` is `product` or `workbench`, `<root>` holds `pnpm-workspace.yaml`, and `<root>/<side>` holds `package.json`. For such a folder, `scriptProcessOptions` SHALL add the slot read paths of "The slot read paths of each process that loads the scripts of a project", except as "A link out of the project gives no package" and "The read paths of a side that do not fit on the command line" say. Else it SHALL add none.

#### Scenario: The read paths of a product construct process

- **WHEN** the construct manager starts `play` for a project whose product has the package `noise`
- **THEN** `process.execArgv` of `play` holds the read path of `product/node_modules` and of the slot folder of `noise`, and no read path is `node_modules/.pnpm`

#### Scenario: A scripts folder of the checkout

- **WHEN** `scriptProcessOptions` makes the options for `nodejs/wishem/workbench/scripts` of the checkout
- **THEN** the options have no read path of a `node_modules` folder of `workbench`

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

### Requirement: The start makes the folders of the read paths

After the install, `wishem workbench` SHALL make `<root>/product/node_modules`, `<root>/workbench/node_modules`, and `<root>/node_modules/.pnpm` when they do not exist, before it starts a script process. So a process that starts after a later install reads the packages of that install.

#### Scenario: A project with no package

- **WHEN** the designer starts the workbench of a project with empty `dependencies`, and a package is installed after the start
- **THEN** the three folders exist at the start, and a script that the construct process starts later imports the package

### Requirement: The read paths of a side that do not fit on the command line

When the `--allow-fs-read` flags of the slot folders of a side have more than 24000 characters together, `scriptProcessOptions` SHALL add one `--allow-fs-read` for the real path of `node_modules/.pnpm` in place of them. Each start of the workbench script process and of `play` with these read paths SHALL print `wishem: warning: the scripts of <side>/ use <count> packages, which are too many read paths for the command line. They read each package of node_modules/.pnpm.`

#### Scenario: A side with too many packages

- **WHEN** `scriptProcessOptions` makes the slot options for the workbench scripts of a project whose workbench closure has slot flags of more than 24000 characters
- **THEN** the options hold the read path of `node_modules/.pnpm` and no slot folder, and the warning names `workbench/` and the number of packages

#### Scenario: Play with too many packages

- **WHEN** the construct manager starts `play` for a project whose product closure has slot flags of more than 24000 characters
- **THEN** the terminal shows `wishem: construct play: wishem: warning: the scripts of product/ use <count> packages, which are too many read paths for the command line. They read each package of node_modules/.pnpm.`, and `play` starts with no restart at a later install

### Requirement: A package that an install adds after the start of a script process does not load in it

A process with the slot read paths SHALL read only the slot folders of its start. When the load of a script fails because it reads a package folder of its own side that is not in its read paths, the message of the load SHALL be `<file>: the code file cannot be loaded: ` and a text that names the package and what happens next.

#### Scenario: A workbench script and a new package

- **WHEN** the workbench script process cannot start again (see `wishem/workbench/workbench-scripts`), and a workbench script `AppBar.ts` imports `png`, which an install added after the start of the process
- **THEN** the message of the load is `AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.`

#### Scenario: A product script and a new package while a task runs

- **WHEN** a task of `play` runs, and a product script `Count.ts` imports `noise`, which an install added after the start of `play`
- **THEN** the message of the load is `Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.`
