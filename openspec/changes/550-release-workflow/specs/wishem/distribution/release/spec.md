# Spec Delta

## Purpose

Defines the release of Wishem from CI: when a new Wishem version on `main` makes a GitHub prerelease, which releases and files it makes, the checks before a release, and the rules that keep each release complete, private, and unchanged after it is made.

## ADDED Requirements

### Requirement: All Wishem packages have one version

Each package whose name starts with `@thrashplay/wishem-` SHALL have the same version. A changeset that names one Wishem package SHALL give each Wishem package the new version. This version is the Wishem version.

#### Scenario: A changeset names one package

- **WHEN** the only pending changeset gives `@thrashplay/wishem-hub` a patch bump, and the Wishem version is `0.2.0`
- **THEN** the Version Packages pull request gives each Wishem package the version `0.2.1`

#### Scenario: No Wishem changeset

- **WHEN** no pending changeset names a Wishem package
- **THEN** the Version Packages pull request changes the version of no Wishem package

### Requirement: A new Wishem version on main makes the releases

When the publish of changesets in the CI run of a push to `main` releases a new version of `@thrashplay/wishem-workbench-archive`, CI SHALL make the workbench release of that version. When it releases a new version of `@thrashplay/wishem-sample-product`, CI SHALL make the sample product release of that version. A publish with no Wishem version SHALL make no Wishem release.

#### Scenario: The Version Packages pull request merges

- **WHEN** the Version Packages pull request merges, and the publish releases `@thrashplay/wishem-workbench-archive@0.2.0` and `@thrashplay/wishem-sample-product@0.2.0`
- **THEN** the CI run makes the prereleases `wishem-workbench-v0.2.0` and `wishem-sample-product-v0.2.0`

#### Scenario: A publish of a different product

- **WHEN** the publish releases only packages whose names do not start with `@thrashplay/wishem-`
- **THEN** the plan prints `wishem-release: no Wishem version in this publish`, and the CI run makes no Wishem release

#### Scenario: A pull request

- **WHEN** CI runs for a pull request
- **THEN** no Wishem release is made, also when the pull request changes a version

### Requirement: The workbench release

The workbench release SHALL be a GitHub prerelease with the tag `wishem-workbench-v<version>` on the commit of the CI run, and the title `Wishem workbench <version>`. It SHALL hold the files `wishem-workbench-<version>.tgz` and `SHA256SUMS`. Its notes SHALL give the install command with the URL of the archive of the release, the short commit, a link to the designer guide, and the notice.

#### Scenario: The files of the workbench release

- **WHEN** a person reads the release `wishem-workbench-v0.2.0`
- **THEN** it is a prerelease with the files `wishem-workbench-0.2.0.tgz` and `SHA256SUMS`, and `sha256sum -c SHA256SUMS` in a folder with the two downloaded files prints `wishem-workbench-0.2.0.tgz: OK`

#### Scenario: The install command of the notes

- **WHEN** a person runs the install command of the notes with `--prefix <dir>` and runs `<dir>/bin/wishem`
- **THEN** npm ends with exit code 0, and `wishem` prints the four usage lines and ends with exit code 2

#### Scenario: The notice of the notes

- **WHEN** a person reads the notes of the workbench release
- **THEN** the notes hold `All rights reserved.`, the sentence that Wishem has no licence, and a link to `nodejs/wishem/docs/designer-guide.md` on `main`

### Requirement: The sample product release

The sample product release SHALL be a GitHub prerelease with the tag `wishem-sample-product-v<version>` on the commit of the CI run, and the title `Wishem sample product <version>`. It SHALL hold `sample-product.tar.gz` and `SHA256SUMS`. The archive SHALL be the product build of the sample product with the page and the Godot pack. Its notes SHALL tell how to run the build, and hold the notice.

#### Scenario: The files of the sample product release

- **WHEN** a person extracts `sample-product.tar.gz` of the release `wishem-sample-product-v0.2.0`
- **THEN** the folder `sample-product` holds `run.mjs`, `page/index.html`, `godot/product.pck`, `NOTICE.txt`, and `THIRD-PARTY-NOTICES.txt`

#### Scenario: The build of the release runs

- **WHEN** a person runs `node run.mjs --port 0` in the extracted folder
- **THEN** the product process prints the address of the page and of the link

### Requirement: Each file is checked before a release

Before a release is published, the release job SHALL install the workbench archive with npm in a new folder outside the checkout and run `wishem`, and SHALL extract the product build in a new folder and run `node run.mjs --port 0` until it prints the address of the page. When a check fails, the job SHALL publish no release of that version, print the reason, and end with exit code 1.

#### Scenario: The workbench archive does not install

- **WHEN** `npm install` of the workbench archive fails in the check
- **THEN** the job prints `wishem-release: the check of wishem-workbench-v<version> failed: <reason>`, publishes no release, and ends with exit code 1

#### Scenario: The product build does not start

- **WHEN** `node run.mjs --port 0` of the extracted product build ends before it prints the address of the page
- **THEN** the job prints the check line with the tag `wishem-sample-product-v<version>` and the reason, publishes no release, and ends with exit code 1

### Requirement: A release needs each Wishem package to be private

The release job SHALL refuse to make a release when a `package.json` in `nodejs/wishem/` does not have `"private": true`. It SHALL print the name of the package, make no file, and end with exit code 1.

#### Scenario: A package that is not private

- **WHEN** `package.json` of `@thrashplay/wishem-hub` has `"private": false`
- **THEN** the job prints `wishem-release: @thrashplay/wishem-hub is not private. A release needs each Wishem package to be private.`, makes no file, and ends with exit code 1

### Requirement: An existing release does not change

The release job SHALL not change a tag or a release that exists. When the tag of a release exists, the job SHALL print a line that names the tag, make no file and no release for it, and continue with the other releases. A second run of the same publish SHALL make no change.

#### Scenario: A release by hand exists

- **WHEN** the publish releases `@thrashplay/wishem-workbench-archive@0.1.0`, and the tag `wishem-workbench-v0.1.0` exists
- **THEN** the plan prints `wishem-release: wishem-workbench-v0.1.0 exists. No release.`, and the release `wishem-workbench-v0.1.0` and its files do not change

#### Scenario: A second run

- **WHEN** a person runs the failed or finished release job again for the same CI run
- **THEN** each release that the first run published does not change, and the job makes only each release that the first run did not publish

### Requirement: A release is complete or it is not published

The release job SHALL make each release as a draft, upload each file, and make sure that the draft holds each file with its size, before it makes the draft a prerelease. When a step fails, the job SHALL delete the draft, print the reason, and end with exit code 1. No published release SHALL have a missing file.

#### Scenario: An upload fails

- **WHEN** the upload of `wishem-workbench-0.2.0.tgz` fails
- **THEN** the job deletes the draft, no release `wishem-workbench-v0.2.0` is published, and the job ends with exit code 1

#### Scenario: A draft of an earlier run

- **WHEN** a draft with the tag name `wishem-workbench-v0.2.0` stays from an earlier run that was stopped
- **THEN** the job deletes that draft before it makes a new draft

### Requirement: Only the publish step can write to the repository

The release workflow SHALL run only as a part of the CI run of a push to `main`, after the checks of that run pass. No step that builds, makes, or checks the files SHALL have a token in its environment. Only the environment of the step that publishes SHALL hold a token with `contents: write`.

#### Scenario: The permissions of the workflow

- **WHEN** a person reads `.github/workflows/wishem-release.yaml`
- **THEN** its only trigger is `workflow_call`, the plan job has `contents: read`, each checkout has `persist-credentials: false`, and `GH_TOKEN` with write permission is only in the environment of the publish step

### Requirement: The release by hand stays possible

The README of `@thrashplay/wishem-release` SHALL give the commands that make a release by hand, with the same command and the same result as the CI job. The command SHALL take `--dry-run`, which prints each `gh` command and changes nothing on GitHub.

#### Scenario: A dry run

- **WHEN** a person runs `wishem-release publish --from <dir> --dry-run` after `make`
- **THEN** the command prints the `gh release create` command with `--draft`, `--prerelease`, `--target <commit>`, and the title, prints the `gh release edit` command with `--draft=false`, makes no request that changes GitHub, and ends with exit code 0
