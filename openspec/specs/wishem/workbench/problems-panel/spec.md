# wishem/workbench/problems-panel Specification

## Purpose

Defines the problems panel of the workbench page: the tab `Problems` of the dock, the count of the errors and of the warnings, the table of the problems of the product, its order, its limit, and its empty state.

## Requirements

### Requirement: The dock has the tab Problems

When the port of the page reads the part `problems` or the part `agent`, the page SHALL show the dock below the main area, across the full width. The dock SHALL have the tab list `Dock` with the tab `Wishes` when the port reads the part `agent`, and the tab `Problems` when the port reads the part `problems`. At the load of the page, the first tab SHALL be selected. Each panel SHALL stay mounted while its tab is not selected.

#### Scenario: A workbench with the agent

- **WHEN** a person opens the workbench page
- **THEN** the dock shows the tabs `Wishes` and `Problems`, and the tab `Wishes` is selected

#### Scenario: A draft stays

- **WHEN** a person types a wish, selects the tab `Problems`, and selects the tab `Wishes` again
- **THEN** the prompt box holds the text of the person

### Requirement: The count is always visible

The tab `Problems` SHALL show the number of the errors and the number of the warnings of the list, also while the tab is not selected: `<n> error` or `<n> errors`, and `<n> warning` or `<n> warnings`. A count above zero SHALL use the danger role for the errors and the warning role for the warnings. A count of zero SHALL use the neutral role. The accessible name of the tab SHALL hold the two counts.

#### Scenario: No problem

- **WHEN** a person opens the workbench page of a product with correct files
- **THEN** the tab `Problems` shows `0 errors` and `0 warnings`

#### Scenario: Open the panel with a keyboard

- **WHEN** the tab `Wishes` is selected, and a person presses Tab until the tab list has the focus, and then presses Right
- **THEN** the tab `Problems` is selected, and its panel shows

### Requirement: The table of the problems

The panel SHALL show the problems in a table with the name `Problems` and the columns `Severity`, `Message`, `File`, `Line`, and `Thing`. The severity SHALL show as a badge with its text. The line SHALL show as `<line>:<column>` when the problem has a column. A cell of a value that the problem does not have SHALL be empty. With no problem, the panel SHALL show `No problems.` and no table.

#### Scenario: A state.json that is not JSON

- **WHEN** the person saves a `state.json` of the product that is not valid JSON at line 3, column 12
- **THEN** in 5 seconds, with no reload, the table has a row with `Error`, the message, `state.json`, and `3:12`, and a row with `Message` and `The last correct model stays.`

#### Scenario: A workbench with no product

- **WHEN** a person opens the page of a workbench with no product
- **THEN** the panel shows `No problems.`

### Requirement: The order of the rows

At the load of the page, the rows SHALL be in this order: errors, then warnings, then messages; in one severity, by the file, with the rows that have no file last; in one file, by the line, with the rows that have no line first; then by the message. Each comparison of text SHALL use the order of the code points. This order SHALL be the sort by the column `Severity`, ascending.

#### Scenario: Mixed rows

- **WHEN** the list holds a message, a warning of `state.json`, an error of `state.json` at line 9, and an error of `definitions/a.json` at line 2
- **THEN** the rows are the error of `definitions/a.json`, the error of `state.json`, the warning, and the message

#### Scenario: The start sort

- **WHEN** a person opens the workbench page and selects the tab `Problems`
- **THEN** the header `Severity` shows the ascending sort, also to a screen reader

### Requirement: The panel has a limit of rows

The panel SHALL show at most 100 rows. When the filters or the limit show fewer rows than the list holds, the panel SHALL show the line `<shown> of <count> shown.` above the table. The counts of the tab SHALL count each problem of the list.

#### Scenario: More rows than the limit

- **WHEN** the list holds 130 problems, and no filter hides a row
- **THEN** the table shows the first 100 rows of the order, and the line `100 of 130 shown.`

### Requirement: The panel follows the part

The panel SHALL change with the part `problems` and the part `tasks` of the workbench, and with the rows of the run (`wishem/workbench/run-problems`), with no reload. After a reload, the panel SHALL show the same rows.

#### Scenario: A repair

- **WHEN** the panel shows the rows of a `state.json` that is not correct, and the person saves a correct `state.json`
- **THEN** in 5 seconds, with no reload, the rows of `state.json` and the row of the severity `message` leave the panel, and the count of the errors goes down

#### Scenario: A reload

- **WHEN** the panel shows two rows, and the person reloads the page
- **THEN** the panel shows the same two rows

### Requirement: The panel shows a failed task of the workbench

For each entry of the part `tasks` of the workbench with the status `failed`, the panel SHALL show one row with the severity `error`, the source `task`, no file, no line, and no thing. The message SHALL be `The task of the workbench script <script> failed: <error>`. An entry with no script SHALL use `the component <ID>` in place of `script <script>`. An entry with no error SHALL end the message with `failed.`

#### Scenario: A write that a cycle refused

- **WHEN** the task of the workbench script `Trim` fails with `The write through the reference "next" enters a cycle: c_a1 -> c_b2 -> c_a1.`
- **THEN** in 10 seconds, with no reload, the panel shows a row with `Error` and `The task of the workbench script Trim failed: The write through the reference "next" enters a cycle: c_a1 -> c_b2 -> c_a1.`, and the tab `Problems` counts one more error

#### Scenario: A failed entry with no error

- **WHEN** the entry of the component `c_a1` has the status `failed`, the script `Trim`, and the error `null`
- **THEN** the panel shows a row with the message `The task of the workbench script Trim failed.`

### Requirement: Only a failed task of the workbench gives a row

An entry with the status `working`, `idle`, or `interrupted` SHALL give no row, also when its `cycle` has IDs. A failed entry whose error is `The task was stopped.` SHALL give no row. A row SHALL leave the panel when its entry leaves the status `failed`. With no part `tasks` of the workbench, the panel SHALL show no row of the source `task` of the workbench; the rows of a failed task of the product are in `wishem/workbench/run-problems`.

#### Scenario: The target of the refused write

- **WHEN** a refused write gives the target an idle entry with a `cycle`
- **THEN** the panel shows no row for the target

#### Scenario: A stopped task

- **WHEN** a view stops a task with `tasks/stop`, so its entry is `failed` with `The task was stopped.`
- **THEN** the panel shows no row for it

#### Scenario: The next run of the task

- **WHEN** the panel shows the row of a failed task, and the next result of that task makes the entry `idle`
- **THEN** in 10 seconds, with no reload, the row leaves the panel and the count of the errors goes down

### Requirement: The severity filters

The panel SHALL have the toggle buttons `Errors`, `Warnings`, and `Messages`. Each button SHALL show the number of the problems of its severity in the list, and SHALL be pressed at the load of the page. While a button is not pressed, the table SHALL show no row of its severity.

#### Scenario: Only the errors

- **WHEN** the list holds 2 errors, 3 warnings, and 1 message, and a person presses `Warnings` and `Messages`
- **THEN** the buttons show the counts 2, 3, and 1, the table shows the 2 errors, and the line `2 of 6 shown.` shows

### Requirement: The text filter

The panel SHALL have the text box `Filter problems`. When its text is not empty after a trim, the table SHALL show only the rows that hold the text in the message, the file, or the label of the thing. Upper case and lower case SHALL be equal.

#### Scenario: A text

- **WHEN** a person types `COIN`, and one row has `coin` in its message, one in its file, and one in the label of its thing
- **THEN** the table shows these three rows only

### Requirement: The filter of the selected entity

While the toggle button `Selected entity only` is pressed, the table SHALL show only the rows of the selected entity of the product: a row whose thing has that entity; a row whose thing is a component type of a component of the entity; a row whose thing is a script or a view of such a type, from the thing, else from the sidecar of its file; a row with no thing whose code place is of such a type. A different selection SHALL change the rows.

#### Scenario: Two entities

- **WHEN** `Selected entity only` is pressed, and a person selects an entity, and then selects a second entity with other problems
- **THEN** the table shows the rows of the first entity and its component types, and then the rows of the second entity

### Requirement: No row matches the filters

When the list holds rows and the filters show none, the panel SHALL show `No problem matches the filters.`, or `No entity of the product is selected.` when `Selected entity only` is pressed with no selected entity of the product, and the button `Clear filters`. It SHALL NOT show `No problems.` or a table.

#### Scenario: A text that no row holds

- **WHEN** a person types `zzz`
- **THEN** the panel shows `No problem matches the filters.` and `Clear filters`, and no table

### Requirement: Clear filters

While a filter hides rows, the shown line SHALL have the button `Clear filters`. It SHALL press each severity button, empty the text box, and release `Selected entity only`. It SHALL keep the sort, and SHALL move the focus to the text box.

#### Scenario: Each filter on

- **WHEN** `Warnings` is not pressed, the text box holds `coin`, `Selected entity only` is pressed, the column `File` is sorted, and a person presses `Clear filters`
- **THEN** each row of the list shows, sorted by `File`, and the shown line leaves

### Requirement: The sort by a column

A click on a column header, or Enter or Space on it, SHALL sort the rows by that column, ascending. Each next click on the same header SHALL turn the order. A row with no value in the column SHALL be last in both orders. Rows with equal values SHALL keep the order of the load. The sorted header SHALL show the direction, also to a screen reader.

#### Scenario: The column File

- **WHEN** a person clicks the header `File`, and then clicks it again
- **THEN** the rows are by file in code-point order, then in the other order, and the header shows `ascending`, then `descending`, to a screen reader

### Requirement: The count does not follow the filters

The counts of the tab `Problems` and of the severity buttons SHALL count each problem of the list, also while a filter hides rows.

#### Scenario: A filter on

- **WHEN** the list holds 2 errors and 3 warnings, and a person presses `Errors`
- **THEN** the tab shows `2 errors` and `3 warnings`, and the button `Errors` shows 2

### Requirement: The filters stay while the page is open

The filters and the sort SHALL stay when a person selects another tab of the dock and selects `Problems` again, and when the list changes. A reload of the page SHALL give the values of the load.

#### Scenario: A reload

- **WHEN** `Errors` is not pressed, the text box holds `json`, the column `Message` is sorted, and a person reloads the page
- **THEN** each button is pressed, the text box is empty, and the header `Severity` shows the ascending sort

### Requirement: The filters with a keyboard and a screen reader

Each filter control SHALL have a name for a screen reader, and a person SHALL use it with the keyboard only. A toggle button SHALL show its state to a screen reader as pressed or not pressed.

#### Scenario: The keyboard only

- **WHEN** a person presses Tab until `Errors` has the focus and presses Space, and then presses Tab and types `json`
- **THEN** `Errors` is not pressed, and the table shows only the rows of the other severities that hold `json`

### Requirement: One row for a syntax error that two sources report

The panel and the counts of the tab SHALL NOT show a row of the key `scripts` whose message holds `ERR_INVALID_TYPESCRIPT_SYNTAX` when the key `check` holds an `error` row of the source `script` with the same file and a line. They SHALL NOT show an `error` row of the key `views` with a line when the key `check` holds an `error` row of the source `view` with the same file, a line, and a message that starts with `TS1`.

#### Scenario: A syntax error in a script

- **WHEN** `Count.ts` has a syntax error at line 2, so the key `scripts` holds the row of the loader and the key `check` holds the row `TS1005 ...` at line 2
- **THEN** the panel shows one row for `Count.ts`: the row of the check, with `2:<column>`, and the tab counts one error

#### Scenario: A syntax error in a script and Run

- **WHEN** `Count.ts` has a syntax error and the person presses Run, and play fails to load `Count.ts`
- **THEN** the panel shows one row for the syntax error (the row of the check), and the tab counts one error

#### Scenario: A syntax error in a view

- **WHEN** `Count.tsx` has a syntax error, so the key `views` holds the row of the page server with a line and the key `check` holds a row `TS1...` with a line
- **THEN** the panel shows only the row of the check for `Count.tsx`

#### Scenario: A load fault that is not a syntax error

- **WHEN** the key `scripts` holds the row `the code file cannot be loaded: Cannot find package 'png'` of `Cross.ts`, and the key `check` holds the row `TS2307 ...` of `Cross.ts`
- **THEN** the panel shows the two rows
