# Spec Delta

## MODIFIED Requirements

### Requirement: The panel follows the part

The panel SHALL change with the part `problems` and the part `tasks` of the workbench, and with the part `update` of the stage link and of the page port, with no reload. After a reload, the panel SHALL show the same rows. The row of a failed reload SHALL stay after a reload while `reloadError` holds a message.

#### Scenario: A repair

- **WHEN** the panel shows the rows of a `state.json` that is not correct, and the person saves a correct `state.json`
- **THEN** in 5 seconds, with no reload, the rows of `state.json` and the row of the severity `message` leave the panel, and the count of the errors goes down

#### Scenario: A reload

- **WHEN** the panel shows two rows, and the person reloads the page
- **THEN** the panel shows the same two rows

#### Scenario: A reload with a failed reload of the scripts

- **WHEN** the panel shows the row of a failed reload of the scripts, and the person reloads the page
- **THEN** the panel shows the same row

## ADDED Requirements

### Requirement: The panel shows a failed reload of the scripts

While `reloadError` of the part `update` of the stage link, or of the part `update` of the page port, holds a message, the panel SHALL show one row with `Error`, the source `script`, and the message `The scripts cannot be loaded again: <message>. The construct runs the earlier code.` The file SHALL be the helper file and the line that the message names after `the code file cannot be loaded: `, else the code file at the start of the message. The row SHALL go when a reload succeeds.

#### Scenario: A person breaks a helper file by hand

- **WHEN** `play` runs, `Count.ts` imports `./rules.ts`, and a person saves `rules.ts` with a text that is not correct TypeScript at line 4
- **THEN** in 10 seconds, with no reload of the page, the panel has a row with `Error`, a message that starts with `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: rules.ts:4:`, the file `rules.ts`, and the line `4`, and the tab `Problems` counts one more error

#### Scenario: A person removes a helper file by hand

- **WHEN** `play` runs, `Count.ts` imports `./rules.ts`, and a person removes `rules.ts`
- **THEN** the panel has a row with `Error`, a message that names `rules.ts`, and the file `Count.ts`

#### Scenario: The correction

- **WHEN** the panel shows the row of a failed reload, and the person saves a correct `rules.ts`
- **THEN** in 10 seconds, with no reload of the page, the row leaves the panel and the count of the errors goes down

#### Scenario: A failed reload of a workbench script

- **WHEN** a person saves a workbench script `Trim.ts` with a text that is not correct TypeScript
- **THEN** the panel has a row with `Error`, a message that starts with `The scripts cannot be loaded again: Trim.ts: the code file cannot be loaded:`, and the file `Trim.ts`
