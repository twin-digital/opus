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

The rows SHALL be in this order: errors, then warnings, then messages; in one severity, by the file, with the rows that have no file last; in one file, by the line, with the rows that have no line first; then by the message. Each comparison of text SHALL use the order of the code points.

#### Scenario: Mixed rows

- **WHEN** the list holds a message, a warning of `state.json`, an error of `state.json` at line 9, and an error of `definitions/a.json` at line 2
- **THEN** the rows are the error of `definitions/a.json`, the error of `state.json`, the warning, and the message

### Requirement: The panel has a limit of rows

The panel SHALL show at most 100 rows. When the list holds more, the panel SHALL show the line `100 of <count> problems shown.` above the table. The counts of the tab SHALL count each problem of the list.

#### Scenario: More rows than the limit

- **WHEN** the list holds 130 problems
- **THEN** the table shows the first 100 rows of the order, and the line `100 of 130 problems shown.`

### Requirement: The panel follows the part

The panel SHALL change with the part `problems`, with no reload. After a reload, the panel SHALL show the same rows.

#### Scenario: A repair

- **WHEN** the panel shows the rows of a `state.json` that is not correct, and the person saves a correct `state.json`
- **THEN** in 5 seconds, with no reload, the rows of `state.json` and the row of the severity `message` leave the panel, and the count of the errors goes down

#### Scenario: A reload

- **WHEN** the panel shows two rows, and the person reloads the page
- **THEN** the panel shows the same two rows
