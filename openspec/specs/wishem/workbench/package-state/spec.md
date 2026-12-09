# wishem/workbench/package-state Specification

## Purpose

Defines how the workbench keeps the package files and the install state: the storage, the install while the workbench runs, the undo of the package files, and the checks before pnpm runs.

## Requirements

### Requirement: The workbench of a project keeps the part packages

`wishem workbench` SHALL keep the part `packages` for the project. The first part SHALL hold the three files as the start install left them, the install state `installed` after a start install that succeeded and `failed` with the message and the lines after one that failed, and the installed versions. The `start` script with no project, `wishem start`, and a product build SHALL have no part `packages`.

#### Scenario: A new project

- **WHEN** a person runs `wishem new my-game` and `wishem workbench` in `my-game`
- **THEN** a client of the link gets the part `packages` with the texts of the two `package.json` files of `wishem new`, the status `installed`, and no installed package

#### Scenario: A start install that failed

- **WHEN** `product/package.json` has a package that the registry does not have, and a person starts `wishem workbench`
- **THEN** the part has the status `failed`, the message `pnpm ended with the exit code 1.`, and the last lines of pnpm

### Requirement: A change of the packages is written and installed

After an input changes a `package.json` text of the part, the package storage SHALL write the changed files, SHALL run the pinned pnpm in the root of the project, SHALL report `running` and then `installed` or `failed`, and SHALL send the new lockfile with `packages/lock` when it differs from the lockfile of the part. After `packages/install`, the storage SHALL install with no change of a file.

#### Scenario: An add in the panel

- **WHEN** a client adds `noise` `^1.0.0` to the product, and the local registry has `noise` 1.0.0
- **THEN** `product/package.json` on the disk has `noise`, the status is `running` and then `installed`, `product/node_modules/noise` exists, the part lockfile has `noise@1.0.0`, and the installed versions of the product have `noise` `1.0.0`

#### Scenario: A product script imports the new package

- **WHEN** `play` runs, the add of `noise` ends, and a person then changes `Count.ts` to import `step` of `noise`
- **THEN** `play` starts again in a new process with no step of a person (see `wishem/workbench/construct-manager`), its count and its tick go on from their values before the restart, its link address does not change, and its count goes up by 2 at each tick

### Requirement: A hand edit of a package file needs an install

The storage SHALL watch the three files. A change on the disk that the storage did not write SHALL become `packages/set-files` with the source `packages-files`, and the storage SHALL NOT install. After `packages/install`, the storage SHALL install.

#### Scenario: The range by hand

- **WHEN** a person changes the range of `noise` to `^2.0.0` in `product/package.json` with a text editor
- **THEN** the part has the new text and the status `needed`, and no pnpm process starts

#### Scenario: Install

- **WHEN** a client then sends `packages/install`
- **THEN** the status is `running` and then `installed` with `restart` `[{ side: 'product', name: 'noise' }]`, and the installed version of `noise` is `2.0.0`

### Requirement: One install runs at a time

The storage SHALL run at most one pnpm process. It SHALL NOT write a package file while pnpm runs. An input that changes the files during an install SHALL change the part at once. When the install ends and the part differs from the files of that install, the storage SHALL NOT send the lockfile of that install, SHALL write the files of the part, and SHALL install once more. Any number of changes during one install SHALL give one more install.

#### Scenario: Two adds during one install

- **WHEN** an install holds at its hold point, and a client adds `png` and then `noise` to the product
- **THEN** after the hold ends, one more install runs, the part lockfile has `png` and `noise`, the status is `installed` once at the end, and `.wishem/replaced/` does not exist

### Requirement: A request during an install makes one more install

An applied `packages/install` during an install SHALL make one more install after that install, with `force` when any request of the queue had it. The report of the running install SHALL NOT remove the request.

#### Scenario: Install during an install

- **WHEN** an install holds at its hold point, and a client sends `packages/install` with `force`
- **THEN** after the hold ends, one more install runs with `--force`, and the status is `installed` at the end

### Requirement: A rewind restores the package files and installs again

A `hub/rewind` that changes the package files of the part SHALL make the storage write them and install. A rewind during an install SHALL wait for the end of that install. A rewind that changes no package file SHALL start no install, and the storage SHALL report its last install state again when the part holds a different one.

#### Scenario: Undo of an add

- **WHEN** a client adds `noise` to the product, the install ends, and a client rewinds to the position before the add
- **THEN** `product/package.json` and `pnpm-lock.yaml` on the disk have their earlier texts, an install runs, `product/node_modules/noise` does not exist, and the status is `installed`

#### Scenario: Redo

- **WHEN** a client then rewinds to the position after the add
- **THEN** the files have `noise` again, an install runs with no network, and `product/node_modules/noise` exists

#### Scenario: A rewind during an install

- **WHEN** the install of an add holds at its hold point, and a client rewinds to the position before the add
- **THEN** after the hold ends, the storage sends no lockfile of the add, writes the earlier files, installs again, and `product/node_modules/noise` does not exist

### Requirement: A rewind keeps a copy of a hand edit of a package file

When a rewind replaces a package file whose text on the disk came from a hand edit, the storage SHALL copy that text to `.wishem/replaced/<time>/packages/<file>` of the workbench model folder before the write, and SHALL print `wishem: the rewind replaced hand edits of <files>. They are in <folder>. A rewind to <seq> restores them.`

#### Scenario: A hand edit and a rewind

- **WHEN** a person edits `product/package.json`, and a client rewinds to the position before the edit
- **THEN** the file has its earlier text, the replaced folder has the edited text, and the terminal shows the line with `product/package.json`

### Requirement: A write over a hand edit outside a rewind keeps a copy

When the storage writes a package file over a text that came from a hand edit, outside a rewind, it SHALL copy that text to `.wishem/replaced/<time>/packages/<file>` of the workbench model folder before the write. The text came from a hand edit when the storage sent it as `packages/set-files`, or when it is on the disk and the storage did not send it yet. The storage SHALL print no line for this copy.

#### Scenario: An add after a hand edit

- **WHEN** a person edits `product/package.json`, the part has the edited text, and a client then adds `noise` to the product
- **THEN** `.wishem/replaced/<time>/packages/product/package.json` has the edited text, `product/package.json` has the edited text and `noise`, and the terminal shows no line

#### Scenario: A hand edit during an install

- **WHEN** an install holds at its hold point, a client adds `png` and then `noise` to the product, and a person edits `product/package.json` before the hold ends
- **THEN** after the hold ends, `.wishem/replaced/<time>/packages/product/package.json` has the edited text, and the terminal shows no line

### Requirement: A failed install shows the error

When pnpm ends with an exit code that is not 0, does not end in 300 seconds, or does not start, the storage SHALL report `failed` with the message `pnpm ended with the exit code <n>.`, `The install did not end in 300 seconds.`, or `pnpm did not start: <message>.`, and the last 20 lines of pnpm that are not empty. The part SHALL keep its files, and the workbench SHALL keep running. The next change or `packages/install` SHALL install again.

#### Scenario: A package that the registry does not have

- **WHEN** a client adds `missing` `^1.0.0` to the product
- **THEN** the status is `failed` with the exit code message and a line of pnpm that names `missing`, `product/package.json` keeps `missing`, and the workbench page still answers

#### Scenario: The remove of the missing package

- **WHEN** a client then removes `missing` from the product
- **THEN** the status is `installed`

### Requirement: A stopped install shows no error of the install

When a direct call of `startWorkbench` or `runWorkbench` gives the option `packages` with a start install that a signal stopped (`first` is `{ ok: false, stopped: true }`), the first part SHALL have the status `failed` with the message `The install was stopped.` and no line. `wishem workbench` starts no workbench after a stopped start install. An install while the workbench runs that a signal stops SHALL send no report.

#### Scenario: A signal stops an install

- **WHEN** a signal stops an install while the workbench runs
- **THEN** the storage sends no report

#### Scenario: A stopped install

- **WHEN** a script calls `startWorkbench` with `packages.first` `{ ok: false, stopped: true }`
- **THEN** the first part has the status `failed` with the message `The install was stopped.` and no line

### Requirement: The storage checks each name, range, and workspace file before pnpm runs

Before each install while the workbench runs, the storage SHALL check each dependency entry of both `package.json` files (`manifestProblems`), that `pnpm-workspace.yaml` holds no line that the workbench did not write, that the root holds none of the files `package.json`, `package.json5`, and `package.yaml`, and that the root `.npmrc` has the text that it had at the start of the workbench (or is still absent). With a problem, it SHALL start no pnpm and SHALL report `failed` with a message that names the file.

#### Scenario: A link range by hand

- **WHEN** a person adds `"x": "link:../outside"` to `product/package.json` and a client sends `packages/install`
- **THEN** no pnpm process starts, and the status is `failed` with the message that names `x` and `link:../outside`

#### Scenario: An entry in the workspace file

- **WHEN** a person adds `overrides:` with the entry `noise: file:../outside` to `pnpm-workspace.yaml`, and a client sends `packages/install`
- **THEN** no pnpm process starts, the status is `failed` with a message that names `pnpm-workspace.yaml`, and the file does not change

#### Scenario: A package.json in the root

- **WHEN** a person writes `package.json` in the root of the project, and a client sends `packages/install`
- **THEN** no pnpm process starts, and the status is `failed` with a message that names `package.json` of the root

#### Scenario: A package.yaml or package.json5 in the root

- **WHEN** a person writes `package.yaml` or `package.json5` in the root of the project, and a client sends `packages/install`
- **THEN** no pnpm process starts, and the status is `failed` with a message that names that file of the root

#### Scenario: An .npmrc written while the workbench runs

- **WHEN** a person writes or changes `.npmrc` in the root while the workbench runs, and a client sends `packages/install`
- **THEN** no pnpm process starts, and the status is `failed` with a message that names `.npmrc` of the root

### Requirement: The arguments of pnpm hold no name and no range

The arguments of pnpm SHALL be `install`, the options of an install, and `--force` for a forced install, and no name or range.

#### Scenario: The arguments

- **WHEN** the storage installs after an add, and after `packages/install` with `force`
- **THEN** the arguments of pnpm are `install` and the options of an install, and the second has also `--force`

### Requirement: The install while the workbench runs keeps the rules of the start install

An install while the workbench runs SHALL use the pinned pnpm, SHALL run no install script and no pnpmfile, SHALL keep `hoist=false` and the layout of the start install, and SHALL NOT change `pnpm-workspace.yaml`. After each install, the workbench SHALL make the folders of the read paths (`ensurePackageFolders`).

#### Scenario: A package with an install script

- **WHEN** a client adds `with-script` to the product
- **THEN** the status is `installed`, its `postinstall` writes no file, and `pnpm-workspace.yaml` does not change

#### Scenario: A version younger than 24 hours

- **WHEN** a client adds `fresh` `^1.0.0` to the product, and the local registry gives `fresh` 1.0.0 a publish time of now
- **THEN** the status is `failed`, a line of the state has `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, `pnpm-workspace.yaml` does not change, and `product/package.json` keeps `fresh`

#### Scenario: The side rule after an add

- **WHEN** a client adds `png` to the workbench, and a person then checks a product script that imports `png`
- **THEN** the check gives the problem that `png` belongs to the workbench

### Requirement: An install while the workbench runs prints its own warning

For an install while the workbench runs that ends with an exit code that is not 0, the workbench SHALL print each of the last 20 lines of pnpm that are not empty as `wishem: pnpm: <line>`, and then `wishem: warning: the install of the packages failed (exit code <code>). The workbench keeps the packages that node_modules holds.` The limit and the start failure use the same last sentence.

#### Scenario: A failed install while the workbench runs

- **WHEN** a client adds `missing` `^1.0.0` to the product
- **THEN** the terminal shows a line `wishem: pnpm: ` with `missing`, and then the warning with `(exit code 1)` and the sentence `The workbench keeps the packages that node_modules holds.`

### Requirement: A link out of the project after an install stops the workbench

After each install while the workbench runs, the workbench SHALL look for a link that leaves the project (`outsideLinks`). For each link that the start did not find, it SHALL print the link warning and `wishem: a package links out of the project after the install. The workbench stops. Remove the package, then start the workbench again.`, and SHALL stop with the exit code 1.

#### Scenario: A link from a package

- **WHEN** an install makes a link in `product/node_modules` to a folder outside the project
- **THEN** the terminal shows the two lines, and the workbench process ends with the exit code 1 and leaves no process

### Requirement: The link refuses the inputs of the package storage

A client of the link of the workbench SHALL NOT be able to send `packages/set-files`, `packages/lock`, or `packages/report`. A client SHALL be able to send `packages/add`, `packages/remove`, and `packages/install`.

#### Scenario: A client sends set-files

- **WHEN** a client of the link sends `packages/set-files` with a text of `product/package.json`
- **THEN** the result is a rejection with the reason `not-permitted`, and the file does not change

### Requirement: A stop of the workbench stops the install

A stop of the workbench during an install SHALL stop pnpm with `SIGTERM`, and with `SIGKILL` after 5 seconds, and SHALL leave no process.

#### Scenario: Ctrl+C during an install

- **WHEN** an install holds at its hold point and the workbench process gets `SIGTERM`
- **THEN** the workbench ends with the exit code 0, and no process of its group stays
