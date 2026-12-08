# Spec Delta

## MODIFIED Requirements

### Requirement: A change of the packages is written and installed

After an input changes a `package.json` text of the part, the package storage SHALL write the changed files, SHALL run the pinned pnpm in the root of the project, SHALL report `running` and then `installed` or `failed`, and SHALL send the new lockfile with `packages/lock` when it differs from the lockfile of the part. After `packages/install`, the storage SHALL install with no change of a file.

#### Scenario: An add in the panel

- **WHEN** a client adds `noise` `^1.0.0` to the product, and the local registry has `noise` 1.0.0
- **THEN** `product/package.json` on the disk has `noise`, the status is `running` and then `installed`, `product/node_modules/noise` exists, the part lockfile has `noise@1.0.0`, and the installed versions of the product have `noise` `1.0.0`

#### Scenario: A product script imports the new package

- **WHEN** `play` runs, the add of `noise` ends, and a person then changes `Count.ts` to import `step` of `noise`
- **THEN** the part `update` of `play` holds `reloadError` with `The package noise was installed after the start of the product. Press Stop and Run to load noise.`, its process id does not change, and its count goes up by 1 at each tick

#### Scenario: Stop and Run loads the new package

- **WHEN** a person then stops `play` and runs it again
- **THEN** `play` has a new process id, and its count goes up by 2 at each tick

#### Scenario: A workbench script imports the new package

- **WHEN** the add of `png` to the workbench ends, no task runs, and a person then changes `AppBar.ts` to import `bonus` of `png`
- **THEN** the workbench script process has a new process id, the part `update` of the workbench has the next version of the scripts, and the next rename of the title adds `bonus`
