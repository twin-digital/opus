# Spec Delta

## MODIFIED Requirements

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

### Requirement: The designer installs the workbench with one command

The command `npm install --global <archive>` SHALL install the workbench, where `<archive>` is the URL or the path of the archive. After the install, the command `wishem` SHALL be on the path of the designer. The install SHALL need no checkout of the repository, no pnpm, and no package of Wishem on the npm registry. The URL of the archive of a release SHALL be `https://github.com/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%40<version>/wishem-workbench-<version>.tgz`.

#### Scenario: An install outside the repository

- **WHEN** a person runs `npm install --global --prefix <dir> <path of the archive>` in a folder outside the repository, and adds `<dir>/bin` to the path
- **THEN** npm ends with exit code 0, and `wishem` prints the usage lines and ends with exit code 2

#### Scenario: An install from the URL of a release

- **WHEN** a person runs `npm install --global --prefix <dir>` with the URL of the archive of the release `@thrashplay/wishem@0.2.0`
- **THEN** npm ends with exit code 0, and `<dir>/bin/wishem` prints the usage lines and ends with exit code 2

#### Scenario: The removal

- **WHEN** a person runs `npm uninstall --global --prefix <dir> @thrashplay/wishem`
- **THEN** `<dir>/bin/wishem` does not exist

## ADDED Requirements

### Requirement: The workbench archive holds no package for the version only

The archive SHALL hold no Wishem package that the workbench does not use at run time, also when that package is in `dependencies` of `@thrashplay/wishem` for its version.

#### Scenario: A package for the version only

- **WHEN** a person lists the files of the archive
- **THEN** the list holds no folder of `@thrashplay/wishem-pixi-page`, `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem-renderer-pixi`, `@thrashplay/wishem-sample-product`, or `@thrashplay/wishem-browser-server`, and `package.json` of the archive does not name `pixi.js`
