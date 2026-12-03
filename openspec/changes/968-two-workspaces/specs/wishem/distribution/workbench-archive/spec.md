## MODIFIED Requirements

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
