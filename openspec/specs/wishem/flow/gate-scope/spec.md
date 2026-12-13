# wishem/flow/gate-scope Specification

## Purpose

The gate of a change checks the packages that the change can break. A change of the lock file that only lists packages of the change does not select each package of the workspace.

## Requirements

### Requirement: A changed importer of the lock file selects its package and the dependents

When the lock file `pnpm-lock.yaml` differs between the merge base and the checked commit, the scope of `check-change.mjs` SHALL include, for each importer block that the change adds, removes, or changes, the workspace package of that importer folder and each package that depends on it. An added or removed entry of the sections `packages:` and `snapshots:` SHALL add no package.

#### Scenario: A change adds a new package

- **WHEN** a change adds the package `nodejs/wishem/designer-driver`, adds its importer block and its new entries of `packages:` and `snapshots:` to the lock file, and adds its line to the package list of the root `README.md`
- **THEN** the scope is `@thrashplay/wishem-designer-driver` and its dependents. The lock file adds no other package

#### Scenario: A change adds a dependency to one package

- **WHEN** the only difference of the lock file is one new dependency line in the importer block of `nodejs/wishem/workbench-app`
- **THEN** the scope is `@thrashplay/wishem-workbench-app` and its dependents

#### Scenario: A change removes a package

- **WHEN** a change deletes a package and its importer block
- **THEN** the scope is the packages that depended on the deleted package at the merge base

### Requirement: The CHECK scope line shows the lock file reason

The `CHECK scope` line SHALL name the lock file and the packages of the changed importers. The lock file reason SHALL be one of the first 3 reasons of the line, also when the change has more than 3 other reasons.

#### Scenario: A change of many documents and the lock file

- **WHEN** a change has 4 documentation files and a lock file with a new importer block
- **THEN** the `CHECK scope` line names the lock file and the packages of the importer, before the documentation reasons

### Requirement: Other differences of the lock file select all packages

The scope SHALL include all packages, with a `CHECK scope` line that gives the cause, when the lock file has a difference the rule of the changed importers does not cover: a changed entry of `packages:` or `snapshots:`, a changed root importer `.`, an importer folder that is not a workspace package, a change of each other section, or a lock file that git cannot read at one of the two commits.

#### Scenario: A version of a shared dependency changes

- **WHEN** a change bumps a version in the `catalogs:` section of the lock file
- **THEN** the scope is all packages, and the `CHECK scope` line names `catalogs`

#### Scenario: A changed entry of packages

- **WHEN** an entry of `packages:` has the same key and a different text
- **THEN** the scope is all packages

#### Scenario: A lock file that git cannot read

- **WHEN** `git show` of the lock file fails at the merge base
- **THEN** the scope is all packages, and the `CHECK scope` line says that the lock file cannot be compared

### Requirement: The run and the receipt check use the same lock file rule

`check-change.mjs verify` SHALL compute the scope of the lock file with the same rule as `run`, from the merge base and the commit of the receipt.

#### Scenario: A receipt of a narrow scope

- **WHEN** `run` checked only the packages of the changed importers and wrote a receipt
- **THEN** `verify` of that receipt for the same commit exits with code 0
