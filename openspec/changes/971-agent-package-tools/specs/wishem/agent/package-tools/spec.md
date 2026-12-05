## ADDED Requirements

### Requirement: addPackage checks the arguments before any process starts

`addPackage` SHALL take `name`, `range`, and `side`. It SHALL refuse a name, a range, or a side that `packageNameProblem`, `rangeProblem`, or `sideProblem` of `@thrashplay/wishem-core` refuses, with that problem as the error, and SHALL then start no process and send no input. With no part `packages`, the error SHALL be `This workbench has no packages. Start it with wishem workbench in a project.`

#### Scenario: A name that is an option

- **WHEN** the agent calls `addPackage` with the name `--registry=http://evil`, the range `^1.0.0`, and the side `product`
- **THEN** the result is an error with the problem of the name, no pnpm process starts, and the record holds no input of the wish

### Requirement: addPackage reads the metadata of the package first

After the checks, `addPackage` SHALL get the metadata of the package from the pinned pnpm (`pnpm view <name>@<range> --json` in the root of the project): the version, `dist.unpackedSize`, the number of `dependencies`, and the publish time. A package has an install script when the version has a `preinstall`, `install`, or `postinstall` script, `gypfile: true`, or `hasInstallScript: true`.

#### Scenario: The metadata of noise

- **WHEN** the local registry serves `noise` 1.0.0 with an unpacked size of 120 bytes, and the agent calls `addPackage` for `noise` `^1.0.0` on the product
- **THEN** the request of the wish has the version `1.0.0`, the size 120, 0 dependencies, and no install script

### Requirement: A metadata failure ends the tool with no request

When `pnpm view` fails, ends after 30 seconds, or gives no version, `addPackage` SHALL give the error `The workbench could not read <name>@<range> from the registry. <reason>` and SHALL send no input. When the publish time of the version is less than 24 hours ago, the error SHALL be `The version <version> of <name> is younger than 24 hours, so the install refuses it. Ask for an older range.`

#### Scenario: A package that the registry does not have

- **WHEN** the agent calls `addPackage` for `missing` `^1.0.0`
- **THEN** the result is an error that starts with `The workbench could not read missing@^1.0.0 from the registry.`, and the part `agent` has no request

#### Scenario: A version of today

- **WHEN** the agent calls `addPackage` for `fresh` `^1.0.0`, whose version 1.0.0 was published now
- **THEN** the result is the error of the young version, and no request waits

### Requirement: An add of a package with the same range needs no approval

When the side already has the package in `dependencies` with the same range, `addPackage` SHALL send no input and ask for no approval, and SHALL give `unchanged: true` with the version, the entry points, and the types of the installed package.

#### Scenario: The types of a package that the designer added

- **WHEN** the designer added `noise` `^1.0.0` to the product in the Packages panel, and the agent calls `addPackage` with the same arguments
- **THEN** the result has `unchanged: true`, the version `1.0.0`, and the entry points, and no request shows

### Requirement: addPackage asks the designer and waits for the answer

`addPackage` SHALL send `agent/ask` with the metadata through the port of the wish, and SHALL wait until the request is not `waiting`. When the request is `allowed`, it SHALL send `packages/add { name, range, side }` through the same port. When it is `denied`, `expired`, or `stopped`, it SHALL send no `packages/add`.

#### Scenario: Allow

- **WHEN** the agent calls `addPackage` for `noise` `^1.0.0` on the product, and the designer selects **Allow**
- **THEN** the record holds `packages/add` with the source of the wish after `agent/approve`, and `product/package.json` names `noise`

### Requirement: A denial goes back to the agent

The result of a request that is not allowed SHALL be an error with `answer` and the text: for `denied`, `The designer denied <name>. It was not added. Do not ask again in this wish. Say in your reply what needs it.`; for `expired`, `The designer did not answer in 10 minutes, so <name> was not added. Say in your reply what needs it.`; for `stopped`, the text of a closed session.

#### Scenario: Deny

- **WHEN** the agent calls `addPackage` for `with-script` and the designer selects **Deny**
- **THEN** the result is the error of a denial with `answer: "denied"`, no `packages/add` is in the record, and no install runs

### Requirement: addPackage waits for the install

After `packages/add`, `addPackage` SHALL wait until the part `packages` holds `installed` or `failed` from a report after the add, at most 360 seconds. `failed` SHALL give an error with the message and the lines of the install, and the add stays. A package with an install script SHALL give the warning `The install script of <name> did not run. The package can fail.`

#### Scenario: A failed install

- **WHEN** the designer allows a package whose tarball the registry does not serve
- **THEN** the result is an error with `install: "failed"`, the message, and the lines, and `product/package.json` still names the package

### Requirement: The result of addPackage gives the entry points and the types

The result of an installed add SHALL hold `version` (the installed version), `entryPoints` (each subpath of `exports`, or `.` when the package has no `exports`, as an import specifier), the types file of each entry point that `checkScript` resolves (a path from the root of the project, or `null`), and `types`: `package`, `types-package`, or `none`.

#### Scenario: A package with its own types

- **WHEN** the designer allows `noise`, whose `package.json` has `types: "index.d.ts"`
- **THEN** the result has `entryPoints` `[{ "specifier": "noise", "types": "product/node_modules/noise/index.d.ts" }]` and `types: "package"`

#### Scenario: A package with no types

- **WHEN** the designer allows a package with no declaration file and no `@types` package
- **THEN** the result has `types: "none"`, each `types` of the entry points is `null`, and the text says to add `@types/<name>` or to declare the module in the script

### Requirement: The result of addPackage gives the text of the types

When the first entry point has a types file, the result SHALL hold `typesText`, the text of that file, cut to 16384 characters with the line `// The file has <n> more characters.` at the end of a cut text.

#### Scenario: A long declaration file

- **WHEN** the types file of the first entry point has 20000 characters
- **THEN** `typesText` holds the first 16384 characters and the line that names 3616 more characters

### Requirement: removePackage removes a package with no approval

`removePackage` SHALL take `name` and `side`, check them as `addPackage` does, and send `packages/remove` through the port of the wish with no request. It SHALL give the error `The <side> has no package <name>.` when neither `dependencies` nor `devDependencies` of the side names it. It SHALL wait for the install as `addPackage` does.

#### Scenario: A removal

- **WHEN** the product has `noise`, and the agent calls `removePackage` for `noise` on the product
- **THEN** the record holds `packages/remove` with the source of the wish, no request shows, and the result has `install: "installed"`

### Requirement: removePackage names the scripts that import the package

The result of `removePackage` SHALL hold `warnings`: one line `<path> imports <name>. It fails to load after Stop and Run, or after a restart of the workbench.` for each script of the side whose code imports the package (`packageImports` of `@thrashplay/wishem-scripts`), in the order of the paths.

#### Scenario: A script imports the package

- **WHEN** `scripts/Count.ts` of the product imports `noise`, and the agent removes `noise` from the product
- **THEN** the warnings hold the line of `scripts/Count.ts`

### Requirement: The package tools send no name to a shell

The tools SHALL start no process other than the pinned pnpm with the arguments `view`, `<name>@<range>`, and `--json`, with no shell. The name and the range SHALL pass the checks of `core` before the start.

#### Scenario: The arguments of the view

- **WHEN** a test records the arguments of pnpm during `addPackage` for `noise` `^1.0.0`
- **THEN** the recorded arguments are `view`, `noise@^1.0.0`, and `--json`
