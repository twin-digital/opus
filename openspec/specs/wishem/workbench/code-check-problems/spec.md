# wishem/workbench/code-check-problems Specification

## Purpose

Defines the code check of the product scripts and views as a source of the problem list: the files that the workbench process checks, the rows of the key `check`, the limits, the first check, the check after a change, and the stop.

## Requirements

### Requirement: The workbench process checks each product script and view

With a product, the workbench process SHALL check with the code check each script (`<name>.ts` with `<name>.script.json`) and each view (`<name>.tsx` with `<name>.view.json`) of the product, one file at a time. The check SHALL use the code part of the product, the definitions of the product, and the limits of the code check, as the agent tools `checkScript` and `checkView` do. A code file with no sidecar SHALL NOT be checked.

#### Scenario: Two scripts and two views

- **WHEN** the workbench starts with a product that has two scripts and two views with no problem
- **THEN** the code check checks each of the four files one time, and the part `problems` has no key `check` after the first check

#### Scenario: A script that the agent wrote

- **WHEN** a wish writes a script with `writeScript`, and the check of the agent passes
- **THEN** after the next check of that file, the key `check` holds no row of that file

### Requirement: Each problem of the check is a row of the key check

The source SHALL set its rows under the key `check`. Each problem of the check SHALL be one row of the severity `error`, the source `script` for a script and `view` for a view, the file relative to the folder of the source, the line and the column of the problem, and the message `<code> <text>` (for example `TS2322 Type 'number' is not assignable to type 'string'.`). A problem with no code SHALL have the text only.

#### Scenario: A handler returns a number for a text field

- **WHEN** the handler of `Color.ts` at line 7 returns a number for the field `color` of the type `string`
- **THEN** the key `check` holds a row with `error`, the source `script`, the file `Color.ts`, the line 7, a column, and a message that starts with `TS2322 `, and the product still runs

#### Scenario: A view reads a prop that its prop map does not have

- **WHEN** the props of `Count.tsx` have the member `label: string`, which `Count.view.json` does not map, and the view reads it
- **THEN** the key `check` holds a row with `error`, the source `view`, the file `Count.tsx`, and the line of its default export

#### Scenario: A syntax error

- **WHEN** `Count.ts` has the text `export default {` at line 1 and no other line
- **THEN** the key `check` holds one row for `Count.ts` with a line, a column, and a message that starts with `TS1005 `

### Requirement: A row names the script or the view

A row of a problem of the checked code file or of its sidecar SHALL have the thing of the kind `script` (`script` is the name) or `view` (`view` is the code file name), with the component type of the sidecar and the label `Script <name>` or `View <name>`, then `·` and the label of the component type, or its first 10 characters when it has no label. A row of a problem of a helper file SHALL have no thing.

#### Scenario: The thing of a script row

- **WHEN** the component type of `Color.script.json` has the label `Color`, and the check of `Color.ts` gives a problem in `Color.ts`
- **THEN** the row has the thing `{ kind: 'script', script: 'Color', componentType, label: 'Script Color · Color' }`

#### Scenario: A problem of a helper file

- **WHEN** the checks of `Count.ts` and of `Color.ts` each give the same problem of `util.ts`
- **THEN** the key `check` holds one row for that problem, with the file `util.ts` and no thing

### Requirement: A warning of the check is a row of the severity warning

Each warning of the check SHALL be one row of the severity `warning`, with the source of the checked file. When the warning starts with `<file>: ` and `<file>` is a file of the folder, the row SHALL have that file and the rest of the text as its message.

#### Scenario: A prop map entry for a field that is not defined

- **WHEN** the check of `Count.ts` gives the warning `Count.script.json: the prop "old" names the field f_1, which the component type c_1 does not have, so the type Props has no member for it`
- **THEN** the key `check` holds a row with `warning`, the file `Count.script.json`, and the message that starts with `the prop "old"`

### Requirement: At most 50 problems of a file

A check gives at most 50 problems for a file and the number of the other ones. When that number is above zero, the source SHALL add one row of the severity `message`, the file of the checked code file, and the message `<n> more problems of <file> are not shown.`

#### Scenario: Sixty type errors

- **WHEN** `Count.ts` has 60 type errors
- **THEN** the key `check` holds 50 rows of the severity `error` for `Count.ts` and one row `10 more problems of Count.ts are not shown.`

### Requirement: A check that stops is a message row

When the check of a file reaches a limit (time, memory, size) or fails, the source SHALL set one row of the severity `message`, the file of the checked code file, its thing, and the message of the check. It SHALL NOT be a row of the severity `error`. The source SHALL then check the next file.

#### Scenario: The time limit

- **WHEN** the check of `Slow.ts` does not end in the time limit of the code check
- **THEN** the key `check` holds one row of the severity `message` for `Slow.ts` with the message of the time limit, and the other files get their rows

### Requirement: The first check does not delay the page

The source SHALL start after the page server serves the page. While the first check of the files runs, the key `check` SHALL hold the row of the severity `message`, the source `script`, and the message `The code check of the scripts and the views runs.` The row SHALL leave when the first check of each file ends.

#### Scenario: The page before the end of the first check

- **WHEN** the first check of a file is held, and a person opens the page
- **THEN** the page draws the product, the controls work, and the problems panel shows the row `The code check of the scripts and the views runs.`

### Requirement: A change starts the check of each file that it can change

After a change of the code part of the product, the source SHALL check: the changed code file of a script or a view; each file of the folder, after a change of a sidecar, of a helper file, or of the list of the files of that folder; each file, after a change of the definitions of the product or of its installed packages. A file in the queue SHALL be checked one time. A result of a file that changed during its check SHALL NOT be set.

#### Scenario: A repair

- **WHEN** the key `check` holds a row of `Color.ts`, and the person saves a correct `Color.ts`, with no restart
- **THEN** in 10 seconds the key `check` holds no row of `Color.ts`

#### Scenario: A field removed from a definition

- **WHEN** a person removes the field `color` from the definition file of the component type `Color`, and `Color.ts` and `ClearColor.tsx` use the field
- **THEN** in 10 seconds the key `check` holds a row of `Color.ts` or of `Color.script.json` and a row of `ClearColor.tsx` or of `ClearColor.view.json`, with no change of a code file

#### Scenario: A removed script

- **WHEN** the key `check` holds a row of `Count.ts`, and the person removes `Count.ts` and `Count.script.json`
- **THEN** in 10 seconds the key `check` holds no row of `Count.ts`

### Requirement: No row of the check holds an absolute path

No file and no message of a row of the key `check` SHALL hold an absolute path of the computer. A problem of a file outside the folder of the source SHALL have no file, and its message SHALL start with the last name of that file.

#### Scenario: A product in a temporary folder

- **WHEN** the product is in a temporary folder and the check gives rows
- **THEN** no text of the part `problems` holds the path of that folder

### Requirement: No check while the product model is not loaded

While the product model is not loaded, the source SHALL check no file and SHALL set no row. When the model loads, it SHALL check each file.

#### Scenario: A repair of state.json

- **WHEN** the workbench started with a `state.json` that is not valid JSON, and the person saves a correct `state.json`
- **THEN** after the load of the model, the source checks each script and each view

### Requirement: The stop ends the check

The stop of the workbench SHALL end the check that runs and its process, and the problem list SHALL get no `set` of the key `check` after the stop starts.

#### Scenario: A stop during a check

- **WHEN** a check runs, and the person stops the workbench
- **THEN** the code check process ends before the workbench process ends
