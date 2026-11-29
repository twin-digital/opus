# wishem/distribution/release Specification

## Purpose

Defines the release of Wishem from CI: the version of the package `@thrashplay/wishem`, the files of its release `@thrashplay/wishem@<version>`, the `release-assets` script that writes them, and the test of the script in the pull request CI.

## Requirements

### Requirement: A new version of a Wishem package gives a new Wishem version

The package `@thrashplay/wishem` SHALL have each other package of `nodejs/wishem/` in `dependencies` with the range `workspace:*`, except `@thrashplay/wishem-docs-check`. The version of `@thrashplay/wishem` is the Wishem version. A test of `nodejs/wishem/` SHALL fail when a package of `nodejs/wishem/` is not in the list, and SHALL name the package.

#### Scenario: A changeset names one Wishem package

- **WHEN** the only pending changeset gives `@thrashplay/wishem-hub` a patch bump
- **THEN** the Version Packages pull request gives `@thrashplay/wishem` a patch bump

#### Scenario: A new package is not in the list

- **WHEN** a change adds a package to `nodejs/wishem/` and does not add it to `dependencies` of `@thrashplay/wishem`
- **THEN** the tests of `@thrashplay/wishem-docs-check` fail, and the message names the new package

#### Scenario: The check package is in the list

- **WHEN** `dependencies` of `@thrashplay/wishem` names `@thrashplay/wishem-docs-check`
- **THEN** the tests of `@thrashplay/wishem-docs-check` fail

### Requirement: The release-assets script writes the files of a release

The `release-assets` script of `@thrashplay/wishem` SHALL take no argument. It SHALL write to `.release-assets/` of the package exactly two files: the workbench archive `wishem-workbench-<version>.tgz`, with `<version>` from `package.json` of `@thrashplay/wishem`, and `sample-product.tar.gz`, the product build of the sample product with the page and with no Godot pack.

#### Scenario: The files of the script

- **WHEN** a person runs the script after a build of `@thrashplay/wishem` and its dependencies, and the version is `0.2.0`
- **THEN** the script ends with exit code 0, and `.release-assets/` holds only `wishem-workbench-0.2.0.tgz` and `sample-product.tar.gz`

#### Scenario: The sample product build has the page and no Godot pack

- **WHEN** a person extracts `sample-product.tar.gz` and runs `node run.mjs --port 0` in the folder `sample-product`
- **THEN** the folder holds `run.mjs`, `page/index.html`, `NOTICE.txt`, and `THIRD-PARTY-NOTICES.txt`, and no folder `godot`, and `run.mjs` prints `wishem: page at http://127.0.0.1:<port>/`, and that address gives the page

### Requirement: The release-assets script writes only the files of one run

The `release-assets` script SHALL write no folder in `.release-assets/`, and SHALL remove each file that an earlier run left there. When a step fails, it SHALL print the reason and end with exit code 1.

#### Scenario: A package is not built

- **WHEN** `dist/` of `@thrashplay/wishem-hub` does not exist, and a person runs the script
- **THEN** the script prints `wishem: @thrashplay/wishem-hub is not built. Run pnpm build first.`, and ends with exit code 1

#### Scenario: A file of an earlier run

- **WHEN** `.release-assets/` holds a file of an earlier run, and a person runs the script
- **THEN** after the script, `.release-assets/` holds only the two files of this run

### Requirement: The release of a Wishem version holds its files

When the publish of changesets in the CI run of a push to `main` releases a new version of `@thrashplay/wishem`, the release `@thrashplay/wishem@<version>` SHALL get the two files of the `release-assets` script and `SHA256SUMS`. The changesets release of each other Wishem package SHALL stay.

#### Scenario: The Version Packages pull request merges

- **WHEN** the Version Packages pull request merges, and the publish releases `@thrashplay/wishem@0.2.0`
- **THEN** the release `@thrashplay/wishem@0.2.0` holds `wishem-workbench-0.2.0.tgz`, `sample-product.tar.gz`, and `SHA256SUMS`, and `sha256sum -c SHA256SUMS` in a folder with the three downloaded files prints two lines with `OK`

#### Scenario: A publish with no Wishem version

- **WHEN** the publish releases no new version of `@thrashplay/wishem`
- **THEN** no file goes to a release of a Wishem package

#### Scenario: A pull request

- **WHEN** CI runs for a pull request
- **THEN** no release is made and no file goes to a release

### Requirement: The pull request CI tests the release-assets script

The guide tests of `@thrashplay/wishem` SHALL run the `release-assets` script as the CI job runs it, and SHALL check its two files: the workbench archive installs with `npm install --global` in a new prefix outside the repository and runs `wishem`, and the sample product build extracts and serves its page. The tests SHALL install the archive from a URL whose path has the form of the download URL of a release, with the encoded tag.

#### Scenario: The install from the encoded path

- **WHEN** the test serves the archive of the script on `127.0.0.1` only at the path `/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%40<version>/wishem-workbench-<version>.tgz`, and runs `npm install --global --prefix <dir>` with that URL
- **THEN** the server gets that path with no change, npm ends with exit code 0, and `<dir>/bin/wishem` prints the four usage lines and ends with exit code 2

#### Scenario: The tests leave nothing

- **WHEN** the guide test of the script passes or fails
- **THEN** no process of the test stays, the server of the test is closed, and no temporary folder of the test and no `.release-assets/` folder of the package stays
