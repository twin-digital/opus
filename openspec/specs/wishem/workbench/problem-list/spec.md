# wishem/workbench/problem-list Specification

## Purpose

Defines the list of the problems of the product in the workbench process: the part `problems` of the workbench hub, the record of one problem, the problem list that each source writes through, and the rules that keep the list equal to the present state, also after a rewind.

## Requirements

### Requirement: A problem of the product

A problem SHALL be one record with the severity (`error`, `warning`, or `message`), the message (1 to 2000 characters), the source (`model`, `script`, `view`, `run`, or `task`), and optionally the file, the line, the column, and the thing. The file SHALL be a relative path in its folder, with `/` between the names. A column SHALL come only with a line. The thing SHALL have a kind, the IDs of that kind, and a label.

#### Scenario: A problem of state.json

- **WHEN** the model source reports text that is not valid JSON at line 3, column 12 of `state.json`
- **THEN** the record has the severity `error`, the source `model`, the file `state.json`, the line 3, the column 12, and no thing

#### Scenario: A problem of a field

- **WHEN** the model source reports a value of the wrong type in the field `Max` of the component type `Health` of an entity
- **THEN** the thing has the kind `field`, the IDs of the entity, the component, the component type, and the field, and the label `Entity <first 10 characters of the ID> · Health · Max`

### Requirement: The part problems holds the present problems

With the option `problems` of the workbench construct, the workbench hub SHALL hold the model subsystem `problems`. Its part SHALL map each key to the problems of that key. A key with no problem SHALL NOT be in the part. The part SHALL hold only the problems that are true now; it is not a log.

#### Scenario: A workbench with no problem

- **WHEN** a workbench with a product and correct model files starts
- **THEN** the part `problems` is `{}`

#### Scenario: A source clears its problems

- **WHEN** the key `model` holds one problem, and the model source sets the key `model` to an empty list
- **THEN** the part `problems` does not hold the key `model`

### Requirement: Only the problem list writes the part

The subsystem `problems` SHALL apply `problems/set` with `{ key, problems }`. It SHALL refuse the input with the reason `invalid` and the message `The input problems/set comes only from the problem list.` when its source is not `problems-reporter`. The link of the workbench SHALL refuse `problems/set` from a client with the reason `not-permitted`.

#### Scenario: A page sends problems/set

- **WHEN** a client of the link sends `problems/set`
- **THEN** the hub refuses it with the reason `not-permitted`, and the record does not hold it

### Requirement: The part refuses a list that is not valid

The subsystem `problems` SHALL refuse `problems/set` with the reason `invalid` for a key that is empty, longer than 200 characters, or has a control character; for a part of more than 100 keys; for more than 500 problems for one key; and for a problem that is not a valid record. A refused input SHALL NOT change the part.

#### Scenario: An absolute file

- **WHEN** the problem list sends a problem with the file `/home/designer/game/state.json`
- **THEN** the hub refuses the input with the reason `invalid`, and the part does not change

#### Scenario: A refused list

- **WHEN** the hub refuses `set` of the key `model` with `invalid`
- **THEN** the part holds for `model` only the message `The problems of model cannot be shown.`

### Requirement: A source writes through the problem list

The problem list SHALL give each source one operation: set the problems of one key. The operation SHALL replace each problem of that key and SHALL keep the problems of each other key. A key SHALL name its source, for example `model`. The problem list SHALL send no input when the part already holds the same problems for the key.

#### Scenario: Two keys

- **WHEN** the key `model` holds two problems, and a second source sets the key `scripts` to one problem
- **THEN** the part holds two problems under `model` and one under `scripts`

### Requirement: The problem list keeps a list in its limits

When a key gets more than 500 problems, the problem list SHALL keep the first 499 and add one problem of the severity `message` that says how many more problems are not listed. A message longer than 2000 characters SHALL be cut to 2000 characters that end with `…`.

#### Scenario: Too many problems

- **WHEN** a source sets 620 problems for one key
- **THEN** the part holds 500 problems for that key, and the last one has the severity `message` and the text `121 more problems are not listed.`

### Requirement: A rewind gives no old problems

After each `hub/rewind` that the hub applies, the problem list SHALL send `problems/set` for each key whose problems in the part differ from the current problems of the source, before each other input of the problem list. When the hub starts, the problem list SHALL do the same for each key that it set while the hub did not run.

#### Scenario: A rewind to a state with a fault

- **WHEN** the key `model` held a problem at the sequence number 4, the person repaired the file, so the key holds no problem, and an undo rewinds the hub to 4
- **THEN** after the rewind and the inputs of the same turn, the part does not hold the key `model`

### Requirement: No problem holds an absolute path

No file and no message of a problem SHALL hold an absolute path of the computer.

#### Scenario: A file that cannot be read

- **WHEN** the `state.json` of the product cannot be read because of its permissions
- **THEN** the problem has the file `state.json` and the message `the file cannot be read (EACCES)`
