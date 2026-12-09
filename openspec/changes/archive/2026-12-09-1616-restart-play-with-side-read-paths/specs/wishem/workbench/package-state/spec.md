# Spec Delta

## MODIFIED Requirements

### Requirement: A change of the packages is written and installed

After an input changes a `package.json` text of the part, the package storage SHALL write the changed files, SHALL run the pinned pnpm in the root of the project, SHALL report `running` and then `installed` or `failed`, and SHALL send the new lockfile with `packages/lock` when it differs from the lockfile of the part. After `packages/install`, the storage SHALL install with no change of a file.

#### Scenario: An add in the panel

- **WHEN** a client adds `noise` `^1.0.0` to the product, and the local registry has `noise` 1.0.0
- **THEN** `product/package.json` on the disk has `noise`, the status is `running` and then `installed`, `product/node_modules/noise` exists, the part lockfile has `noise@1.0.0`, and the installed versions of the product have `noise` `1.0.0`

#### Scenario: A product script imports the new package

- **WHEN** `play` runs, the add of `noise` ends, and a person then changes `Count.ts` to import `step` of `noise`
- **THEN** `play` starts again in a new process with no step of a person (see `wishem/workbench/construct-manager`), its count and its tick go on from their values before the restart, its link address does not change, and its count goes up by 2 at each tick
