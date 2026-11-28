## MODIFIED Requirements

### Requirement: The default export of a script holds its handlers

The default export of the code file SHALL be an object. Each key SHALL be the name of an event, and each value SHALL be a function, the handler of that event. The handlers of `time/advance`, `start`, `enable`, `disable`, `changed`, and `reload` SHALL run. A handler of a different name SHALL be kept and SHALL get no call in a product construct.

#### Scenario: A script with one handler

- **WHEN** the default export of `Count.ts` is `{ 'time/advance': handler }`
- **THEN** the check accepts the script, and the script listens only for `time/advance`

#### Scenario: No default export

- **WHEN** `Count.ts` has no default export
- **THEN** the check fails with the error `Count.ts: the default export is not an object of handlers`

#### Scenario: A value that is not a function

- **WHEN** the default export of `Count.ts` is `{ start: 3 }`
- **THEN** the check fails with the error `Count.ts: the handler "start" is not a function`

#### Scenario: A custom name

- **WHEN** the default export of `Count.ts` is `{ generate: handler }`
- **THEN** the check accepts the script, and no event of a product construct calls `generate`

#### Scenario: A handler of reload

- **WHEN** the default export of `Count.ts` is `{ reload: handler }`
- **THEN** the check accepts the script, the script listens for `reload`, and the handler gets the event `{ type: 'reload' }`

## ADDED Requirements

### Requirement: The load of a folder gives a version and a digest of each script

The loader SHALL load the scripts of a folder for a version number that the caller gives, and SHALL give the checked scripts and one digest for each script. The digest SHALL change when the code file, the sidecar, or a helper file of the folder changes. A generated file (`.script.gen.ts`) and a test file (`.test.ts`) SHALL NOT change a digest.

#### Scenario: The same files

- **WHEN** a test loads the scripts of one folder for the versions 1 and 2, and no file changed between the two loads
- **THEN** the two digests of each script are equal

#### Scenario: A changed code file

- **WHEN** a test loads a folder with `Count` and `Color`, changes `Count.ts`, and loads the folder again
- **THEN** the digest of `Count` changes, and the digest of `Color` does not change

#### Scenario: A changed helper file

- **WHEN** a folder holds `Count`, `Color`, and the helper file `colors.ts`, and a test changes `colors.ts` and loads the folder again
- **THEN** the digests of `Count` and of `Color` change

#### Scenario: A changed generated file

- **WHEN** a test changes `Count.script.gen.ts` and loads the folder again
- **THEN** no digest changes

### Requirement: A load for a new version runs the new code of each file

A load for a version that the process has not loaded SHALL import each code file of the folder again, and each helper file that a code file imports from the folder, so that the scripts of that version run the content of the files at the time of the load. The scripts of an earlier version SHALL keep the code of their load.

#### Scenario: A changed code file

- **WHEN** a test loads a folder for the version 1, changes the handler of `Count` to add `10`, and loads the folder for the version 2
- **THEN** the handler of `Count` of the version 2 adds `10`, and the handler of the version 1 still adds `1`

#### Scenario: A changed helper file

- **WHEN** `Color.ts` imports `COLORS` from `./colors.ts`, a test loads the folder for the version 1, changes the first color in `colors.ts` from `#1d4ed8` to `#000000`, and loads the folder for the version 2
- **THEN** the script `Color` of the version 2 gives `#000000` as its first color, and the script of the version 1 gives `#1d4ed8`

#### Scenario: Under the permission model

- **WHEN** a process with `--permission` and read access to the folder of the scripts and to the packages of the loader loads a changed helper file for the version 2
- **THEN** the load succeeds, and the script of the version 2 gives the new value of the helper file

### Requirement: The watch of a folder of scripts reports each change of a file of a script

The watch of a folder SHALL report a change after a file of a script changes, is added, or is removed: a code file, a sidecar, or a helper file. It SHALL report one change for the files of a burst, after a quiet time. A change of a generated file or a test file only SHALL NOT be reported. The watch SHALL report an error when it cannot watch the folder.

#### Scenario: A changed code file

- **WHEN** a test watches a folder and writes `Count.ts`
- **THEN** the watch reports one change that names `Count.ts`

#### Scenario: A generated file and then a code file

- **WHEN** a test watches a folder, writes `Count.script.gen.ts`, and then writes `Count.ts`
- **THEN** the first change that the watch reports names `Count.ts` and does not name `Count.script.gen.ts`

#### Scenario: A folder that is removed

- **WHEN** a test watches a folder and removes the folder
- **THEN** the watch reports an error that names the folder

### Requirement: A reloaded script reaches no file, no process, and no secret

A script that a product construct process loads again while it runs SHALL run in the same process as the scripts of its start, under the same permission model and with the same environment. The reload SHALL add no `--allow-*` flag and no variable. Each scenario of "A script reaches no file, no process, and no secret" SHALL also be true for the code of a reload.

#### Scenario: A reloaded handler reads a file

- **WHEN** a product construct runs, and a person changes a script so that its handler of `reload` reads a file in a temporary folder outside the folders of the code and of the scripts
- **THEN** the read throws an error with the code `ERR_ACCESS_DENIED`, and the part `update` holds a fault of the event `reload`

#### Scenario: A reloaded code file reads a file when it loads

- **WHEN** a product construct runs, and a person changes a code file so that its top level reads that file
- **THEN** the reload fails with a message that names the code file and holds `ERR_ACCESS_DENIED`, and the earlier code runs

#### Scenario: A reloaded handler reads an inherited secret

- **WHEN** the process that starts the workbench has the environment variable `WISHEM_TEST_SECRET`, and a person changes a script so that its handler of `reload` writes `process.env.WISHEM_TEST_SECRET ?? 'none'` into a text field
- **THEN** the field holds `none`

#### Scenario: The flags after a reload

- **WHEN** a product construct process loads its scripts again
- **THEN** `process.execArgv` of the process is the same as at its start, and `process.permission.has('child')`, `process.permission.has('worker')`, and `process.permission.has('fs.write')` are `false`
