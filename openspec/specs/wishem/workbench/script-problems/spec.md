# wishem/workbench/script-problems Specification

## Purpose

Defines how the workbench shows a fault of the load of the product scripts in the problems panel: the key of the rows, the content of a row, the check after a change of a file, and the order of the checks.

## Requirements

### Requirement: The problem of the load is a row of the key scripts

With `--product-scripts`, the workbench process SHALL give the result of each check of the product scripts to the problem list under the key `scripts`. A check that fails SHALL give one row with the source `script` and the severity `error`. A check that passes SHALL give no row, so the part `problems` holds no key `scripts`.

#### Scenario: A syntax error

- **WHEN** the workbench starts with a product script `Count.ts` that has a syntax error
- **THEN** the part `problems` holds under `scripts` one row with the source `script`, the severity `error`, the file `Count.ts`, and a message that starts with `the code file cannot be loaded: `

#### Scenario: The repair

- **WHEN** the key `scripts` holds a row, and the person saves a correct `Count.ts`
- **THEN** in 5 seconds the part `problems` holds no key `scripts`, with no restart and no reload of the page

### Requirement: A row names the file and the script

When the message of the loader starts with the name of a file of the scripts folder and `: `, the row SHALL have that name as the file and the rest of the message as the message. When that file is a sidecar or the code file of a script, the row SHALL have the thing of the kind `script`, with the name of the script, and the component type of the sidecar when the sidecar can be read. Each other row SHALL have the whole message and no file.

#### Scenario: A sidecar that is not JSON

- **WHEN** `Count.script.json` is not valid JSON
- **THEN** the row has the file `Count.script.json`, the message `the text is not valid JSON`, and the thing `Script Count`

#### Scenario: A sidecar with no code file

- **WHEN** the folder holds `Extra.script.json` and no `Extra.ts`
- **THEN** the row has the file `Extra.script.json` and the message `the script has no code file Extra.ts`

#### Scenario: An import of a file that does not exist

- **WHEN** `Count.ts` imports `./missing.js`, and the sidecar of `Count` names the component type with the label `Counter`
- **THEN** the row has the file `Count.ts`, a message that starts with `the code file cannot be loaded: `, and the thing `Script Count · Counter`

#### Scenario: A check that does not end

- **WHEN** a script does not end when it loads
- **THEN** the row has the message `The check did not end in 5 seconds.` and no file

### Requirement: No row holds an absolute path

The message of a row SHALL hold no absolute path and no query of the loader (`?load=`). A path in the scripts folder SHALL show relative to that folder. A path in the parent folder of the scripts folder SHALL show relative to the scripts folder, with `../`. Each other absolute path SHALL show as its last name.

#### Scenario: A package that is not installed

- **WHEN** `Count.ts` imports a package that the product folder does not have
- **THEN** no text of the row holds the absolute path of the product folder or of the scripts folder

### Requirement: A change of a file starts a check

The workbench process SHALL check the product scripts again after each burst of changes of a code file name in the scripts folder, also while the product does not run. It SHALL run one check at a time. Changes during a check SHALL start one more check after it ends. Each check SHALL run in a child process, as the check of the start does.

#### Scenario: A save while the product does not run

- **WHEN** the product does not run, and the person saves a syntax error into `Count.ts`
- **THEN** in 5 seconds the part `problems` holds the row of `Count.ts`, before a click on Run

#### Scenario: A save during a check

- **WHEN** a check runs, and the person saves a correct `Count.ts`
- **THEN** one more check starts after the first check ends, and the key `scripts` holds the result of that second check

### Requirement: One row for one fault while the product runs

While the product runs, the panel SHALL show one row for a fault of the load: the row of the key `scripts`, or, for a syntax error that the code check reports with a line, the row of the key `check` (`wishem/workbench/problems-panel` "One row for a syntax error that two sources report"). The page SHALL NOT add a row for `reloadError` of the part `update`. The callout of the failed load SHALL show as before.

#### Scenario: A save while the product runs

- **WHEN** the product runs, and the person saves a syntax error into `Count.ts`
- **THEN** the panel shows one row for `Count.ts`, and the run tool shows the line `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: ...`

### Requirement: The stop ends the check

The stop of the workbench SHALL end the watch of the scripts folder and each check that runs, and SHALL leave no check process.

#### Scenario: A stop during a check

- **WHEN** a check runs, and the person stops the workbench
- **THEN** the check process ends before the workbench process ends, and the problem list gets no more `set` of the key `scripts`
