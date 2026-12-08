# Spec Delta

## MODIFIED Requirements

### Requirement: A process that loads the scripts of a project reads the packages of its side

A scripts folder `<root>/<side>/scripts` SHALL be in a project when `<side>` is `product` or `workbench`, `<root>` holds `pnpm-workspace.yaml`, and `<root>/<side>` holds `package.json`. For such a folder, `scriptProcessOptions` SHALL add one `--allow-fs-read` for the real path of `<side>/node_modules` and of the slot folder of each package of the closure of the side, except as "A link out of the project gives no package" says. For each other folder, it SHALL add none.

#### Scenario: The read paths of a product construct process

- **WHEN** the construct manager starts `play` for a project whose product has the package `noise`, and `noise` has the dependency `seed`
- **THEN** `process.execArgv` of `play` holds the read path of `product/node_modules` and of the slot folders of `noise` and of `seed`, and no read path is `node_modules/.pnpm`

#### Scenario: A package with a scope

- **WHEN** the construct manager starts `play` for a project whose product has the package `@types/noise`
- **THEN** the read path of that package is `node_modules/.pnpm/<slot>/node_modules`, two folders above the folder of the package

#### Scenario: A scripts folder of the checkout

- **WHEN** `scriptProcessOptions` makes the options for `nodejs/wishem/workbench/scripts` of the checkout
- **THEN** the options have no read path of a `node_modules` folder of `workbench`

### Requirement: The start makes the folders of the read paths

After the install, `wishem workbench` SHALL make `<root>/product/node_modules`, `<root>/workbench/node_modules`, and `<root>/node_modules/.pnpm` when they do not exist, before it starts a script process.

#### Scenario: A project with no package

- **WHEN** the designer starts the workbench of a project with empty `dependencies`, and a package is installed after the start
- **THEN** the three folders exist at the start, and a product construct that starts after the install imports the package

## ADDED Requirements

### Requirement: The closure of a side

The closure of a side SHALL be the packages that the links of `<side>/node_modules` reach, and the packages that each of them links in its slot, again for each package that is added. A link out of the virtual store adds no package. The slot folder of a package SHALL be its folder `node_modules/.pnpm/<slot>/node_modules`.

#### Scenario: A dependency of a dependency

- **WHEN** the product has `noise`, `noise` has the dependency `seed`, and `seed` has the dependency `grain`
- **THEN** the closure of the product holds `noise`, `seed`, and `grain`, and no package of the workbench

### Requirement: A script process reads only the package folders of its side

A script process of a side SHALL NOT read a file of a package that is not in the closure of its side, also by its path. This includes a package of the other side and `node_modules/.pnpm/lock.yaml`.

#### Scenario: A script reads a package of the other side by its path

- **WHEN** a product script reads a file of the folder of `png` in `node_modules/.pnpm`, and imports `png` by name
- **THEN** the read fails with `ERR_ACCESS_DENIED`, and the import fails with `ERR_MODULE_NOT_FOUND`

#### Scenario: A script reads the lockfile of the virtual store

- **WHEN** a workbench script reads `node_modules/.pnpm/lock.yaml`
- **THEN** the read fails with `ERR_ACCESS_DENIED`

### Requirement: The read paths of a side that do not fit on the command line

When the `--allow-fs-read` flags of the slot folders of a side have more than 24000 characters together, `scriptProcessOptions` SHALL add one `--allow-fs-read` for the real path of `node_modules/.pnpm` in place of them. Each start of a product construct process and of the workbench script process with these read paths SHALL print `wishem: warning: the scripts of <side>/ use <count> packages, which are too many read paths for the command line. They read each package of node_modules/.pnpm.`

#### Scenario: A side with too many packages

- **WHEN** `scriptProcessOptions` makes the options for the product scripts of a project whose product closure has slot flags of more than 24000 characters
- **THEN** the options hold the read path of `node_modules/.pnpm` and no slot folder, and the warning names `product/` and the number of packages

### Requirement: A package that an install adds after the start of a script process does not load in it

A script process SHALL read only the slot folders of its start. When the load of a script fails because it reads a package folder that is not in its read paths, the message of the load SHALL be `<file>: the code file cannot be loaded: ` and a text that names the package and the action of its side.

#### Scenario: A workbench script and a new package

- **WHEN** the workbench script process cannot start again (see `wishem/workbench/workbench-scripts`), and a workbench script `AppBar.ts` imports `png`, which an install added after the start of the process
- **THEN** the message of the load is `AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the workbench scripts. Restart the workbench to load png.`

#### Scenario: Play and a new package

- **WHEN** `play` runs, the add of `noise` to the product ends, and a person changes `Count.ts` to import `noise`
- **THEN** the part `update` of `play` holds `reloadError` with `Count.ts: the code file cannot be loaded: The package noise was installed after the start of the product. Press Stop and Run to load noise.`, and the earlier code runs

#### Scenario: Stop and Run

- **WHEN** a person then stops `play` and runs it again
- **THEN** the new process of `play` loads `Count.ts`, and the script uses `noise`

## REMOVED Requirements

### Requirement: A script can read a package of the other side by its path

**Reason**: Each script process of a side reads only the slot folders of the closure of its side (see "A script process reads only the package folders of its side").
**Migration**: None. A script imports and reads only the packages of its side.
