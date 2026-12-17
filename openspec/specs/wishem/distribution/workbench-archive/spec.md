# wishem/distribution/workbench-archive Specification

## Purpose

Defines the workbench archive: how the archive writer makes it from a checkout, what it holds, how a designer installs and removes it with npm, and the `wishem` command that the installed workbench gives.

## Requirements

### Requirement: The archive writer writes the workbench archive

The archive writer SHALL write one file `wishem-workbench-<version>.tgz` in the output folder, and print its path. `<version>` SHALL be the value of `--version`, or the version of `@thrashplay/wishem` when no `--version` is given. The writer SHALL not change a file of the checkout.

#### Scenario: A release version

- **WHEN** a person runs the archive writer with `--version 0.1.0 --out <dir>` after a build of the Wishem packages
- **THEN** the terminal shows `wishem: archive at <dir>/wishem-workbench-0.1.0.tgz`, the command ends with exit code 0, and `git status` of the checkout shows no change

#### Scenario: A version that is not correct

- **WHEN** a person gives `--version 1.x`
- **THEN** the writer prints `wishem: --version must be a version such as 0.1.0, not "1.x"`, writes no file, and ends with exit code 2

#### Scenario: No version is given

- **WHEN** a person runs the archive writer with `--out <dir>` and no `--version`, and the version of `@thrashplay/wishem` is `0.2.0`
- **THEN** the writer writes `<dir>/wishem-workbench-0.2.0.tgz`

### Requirement: The archive writer refuses an archive that is not complete

The writer SHALL refuse to write the archive when a package that the archive holds has no `dist/` folder, or when the archive file exists. It SHALL print a line that names the package or the file, and end with exit code 1.

#### Scenario: A package that is not built

- **WHEN** `dist/` of `@thrashplay/wishem-hub` does not exist
- **THEN** the writer prints `wishem: @thrashplay/wishem-hub is not built. Run pnpm build first.`, writes no archive, and ends with exit code 1

#### Scenario: The archive exists

- **WHEN** `<dir>/wishem-workbench-0.1.0.tgz` exists
- **THEN** the writer prints `wishem: <dir>/wishem-workbench-0.1.0.tgz exists`, does not change the file, and ends with exit code 1

### Requirement: The workbench archive holds the runtime packages of the workbench

The archive SHALL be an npm package with the name `@thrashplay/wishem`, `"private": true`, the bin `wishem`, and the engine Node.js 26 or later (`>=26`). It SHALL hold each Wishem package that the workbench uses at run time, with `package.json`, `dist/`, `src/`, and the other files that the package reads at run time. It SHALL hold no test file and no third-party package.

#### Scenario: The files of the archive

- **WHEN** a person lists the files of the archive
- **THEN** the list holds `package.json`, `NOTICE.txt`, `GUIDE.md`, and the folders of `@thrashplay/wishem-command`, `@thrashplay/wishem-workbench-app`, `@thrashplay/wishem-product-build`, and `@thrashplay/wishem-hub` in `node_modules/`, and it holds no file whose name ends with `.test.ts` or `.test.tsx`, and no folder of `react` or `vite`

#### Scenario: The third-party packages

- **WHEN** a person reads `package.json` of the archive
- **THEN** `dependencies` gives an exact version for each third-party package that a package of the archive needs at run time, and `bundleDependencies` names each Wishem package of the archive

### Requirement: The workbench archive has the notices

The archive SHALL hold `NOTICE.txt` with the line `All rights reserved.`, the name Wishem, and the sentence that npm installs the third-party packages from the npm registry under their own licences.

#### Scenario: The notice of the archive

- **WHEN** a person reads `NOTICE.txt` of an installed workbench
- **THEN** the file holds `All rights reserved.` and names Wishem

### Requirement: The designer installs the workbench with one command

The command `npm install --global <archive>` SHALL install the workbench, where `<archive>` is the URL or the path of the archive. After the install, the command `wishem` SHALL be on the path of the designer. The install SHALL need no checkout of the repository, no pnpm to install, and no package of Wishem on the npm registry. The URL of the archive of a release SHALL be `https://github.com/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%40<version>/wishem-workbench-<version>.tgz`.

#### Scenario: An install outside the repository

- **WHEN** a person runs `npm install --global --prefix <dir> <path of the archive>` in a folder outside the repository, and adds `<dir>/bin` to the path
- **THEN** npm ends with exit code 0, and `wishem` prints the usage lines and ends with exit code 2

#### Scenario: An install from the URL of a release

- **WHEN** a person runs `npm install --global --prefix <dir>` with the URL of the archive of the release `@thrashplay/wishem@0.2.0`
- **THEN** npm ends with exit code 0, and `<dir>/bin/wishem` prints the usage lines and ends with exit code 2

#### Scenario: The archive pins pnpm

- **WHEN** the archive writer writes the workbench archive
- **THEN** the `dependencies` of its `package.json` hold `pnpm` with the version of the checkout, with no range operator

#### Scenario: The removal

- **WHEN** a person runs `npm uninstall --global --prefix <dir> @thrashplay/wishem`
- **THEN** `<dir>/bin/wishem` does not exist

### Requirement: The installed wishem command has its subcommands

The installed `wishem` command SHALL have the subcommands `new`, `workbench`, `start`, `build`, `export`, `test`, `actions`, and `id`, and one usage line for each. `start` and `build` SHALL behave as `wishem/host-nodejs/cli` and `wishem/distribution/product-build` give. `wishem/distribution/project` gives `new`, `workbench`, `test`, and `id`. No subcommand, or an unknown subcommand, SHALL print the usage lines and end with exit code 2.

#### Scenario: No subcommand

- **WHEN** the designer runs `wishem` with no argument
- **THEN** the command prints eight usage lines that start with `wishem new`, `wishem workbench`, `wishem start`, `wishem build`, `wishem export`, `wishem test`, `wishem actions`, and `wishem id`, and ends with exit code 2

#### Scenario: A subcommand that is not known

- **WHEN** the designer runs `wishem open`
- **THEN** the command prints the usage lines and ends with exit code 2

#### Scenario: The start of a construct

- **WHEN** the designer runs `wishem start workbench/model --port 0` in a new project
- **THEN** the command prints the address of the link, as the `wishem` command of a checkout does

### Requirement: The installed workbench needs Node.js 26 or later

The installed `wishem` command SHALL refuse to run on a Node.js with a major version lower than 26. It SHALL print `wishem: the workbench needs Node.js 26 or later. This is Node.js <version>.` and end with exit code 1.

#### Scenario: A different Node.js

- **WHEN** the designer runs `wishem` with Node.js 22
- **THEN** the command prints the line with the version and ends with exit code 1

### Requirement: The workbench archive holds the guide and the system prompt

The copy of `@thrashplay/wishem-agent` in the archive SHALL hold the folder `guide/` with each topic file and the file `prompt/system.md`, so that the tool server of an installed workbench gives the same topics and the agent gets the same system prompt as in the repository.

#### Scenario: The files of the agent package

- **WHEN** a person lists the files of the archive
- **THEN** the list holds `node_modules/@thrashplay/wishem-agent/guide/script-api.md` and `node_modules/@thrashplay/wishem-agent/prompt/system.md`, and no test file of that package

#### Scenario: The third-party packages of the tool server

- **WHEN** a person reads `package.json` of the archive
- **THEN** `dependencies` gives an exact version of `@modelcontextprotocol/server`, `@modelcontextprotocol/node`, and `zod`, and no version of `@modelcontextprotocol/client`

### Requirement: The workbench archive holds no package for the version only

The archive SHALL hold no Wishem package that the workbench does not use at run time, also when that package is in `dependencies` of `@thrashplay/wishem` for its version.

#### Scenario: A package for the version only

- **WHEN** a person lists the files of the archive
- **THEN** the list holds no folder of `@thrashplay/wishem-pixi-page`, `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem-renderer-pixi`, `@thrashplay/wishem-sample-product`, or `@thrashplay/wishem-browser-server`, and `package.json` of the archive does not name `pixi.js`

### Requirement: The installed workbench can check code

`dependencies` of the archive SHALL give an exact version of `typescript`, `@types/react`, and `@types/react-dom`. The check of a script and of a view of a project SHALL work in an installed workbench, for a project that has no `node_modules` folder and no checkout of the repository.

#### Scenario: The dependencies of the check

- **WHEN** a person reads `package.json` of the archive
- **THEN** `dependencies` gives an exact version of `typescript`, `@types/react`, and `@types/react-dom`, and the archive holds no file of these packages

#### Scenario: A view of a project

- **WHEN** the workbench is installed with npm outside the repository, and the check of the installed `@thrashplay/wishem-agent` gets a correct view and then a view with a type error, for the views folder of a new project
- **THEN** the first check gives no problem, and the second check gives the problem with its line and its code

#### Scenario: A script of a project

- **WHEN** the same check gets a correct script and then a script that returns a `number` for a prop of the type `string`
- **THEN** the first check gives no problem, and the second check gives a problem with the code `TS2322`
