# Spec Delta

## ADDED Requirements

### Requirement: The panel shows a failed task of the workbench

For each entry of the part `tasks` of the workbench with the status `failed`, the panel SHALL show one row with the severity `error`, the source `task`, no file, no line, and no thing. The message SHALL be `The task of the workbench script <script> failed: <error>`. An entry with no script SHALL use `the component <ID>` in place of `script <script>`. An entry with no error SHALL end the message with `failed.`

#### Scenario: A write that a cycle refused

- **WHEN** the task of the workbench script `Trim` fails with `The write through the reference "next" enters a cycle: c_a1 -> c_b2 -> c_a1.`
- **THEN** in 10 seconds, with no reload, the panel shows a row with `Error` and `The task of the workbench script Trim failed: The write through the reference "next" enters a cycle: c_a1 -> c_b2 -> c_a1.`, and the tab `Problems` counts one more error

#### Scenario: A failed entry with no error

- **WHEN** the entry of the component `c_a1` has the status `failed`, the script `Trim`, and the error `null`
- **THEN** the panel shows a row with the message `The task of the workbench script Trim failed.`

### Requirement: Only a failed task of the workbench gives a row

An entry with the status `working`, `idle`, or `interrupted` SHALL give no row, also when its `cycle` has IDs. A failed entry whose error is `The task was stopped.` SHALL give no row. A row SHALL leave the panel when its entry leaves the status `failed`. With no part `tasks`, the panel SHALL show no row of the source `task`.

#### Scenario: The target of the refused write

- **WHEN** a refused write gives the target an idle entry with a `cycle`
- **THEN** the panel shows no row for the target

#### Scenario: A stopped task

- **WHEN** a view stops a task with `tasks/stop`, so its entry is `failed` with `The task was stopped.`
- **THEN** the panel shows no row for it

#### Scenario: The next run of the task

- **WHEN** the panel shows the row of a failed task, and the next result of that task makes the entry `idle`
- **THEN** in 10 seconds, with no reload, the row leaves the panel and the count of the errors goes down

## MODIFIED Requirements

### Requirement: The panel follows the part

The panel SHALL change with the part `problems` and the part `tasks` of the workbench, with no reload. After a reload, the panel SHALL show the same rows.

#### Scenario: A repair

- **WHEN** the panel shows the rows of a `state.json` that is not correct, and the person saves a correct `state.json`
- **THEN** in 5 seconds, with no reload, the rows of `state.json` and the row of the severity `message` leave the panel, and the count of the errors goes down

#### Scenario: A reload

- **WHEN** the panel shows two rows, and the person reloads the page
- **THEN** the panel shows the same two rows
