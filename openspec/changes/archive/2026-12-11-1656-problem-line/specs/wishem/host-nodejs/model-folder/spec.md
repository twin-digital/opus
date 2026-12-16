# Spec Delta

## MODIFIED Requirements

### Requirement: A problem of a model file has its place

The file of a problem SHALL be relative to the model folder, also for the product. A problem of text that is not valid JSON SHALL have the line and the column of the fault when the parser gives its position. A problem of the check of the model SHALL have the line and the column of the value that its path names, or of the nearest value that holds it. A problem of an entity or an asset as a whole SHALL have the line and the column of the start of that entity or asset.

#### Scenario: A missing comma

- **WHEN** a person saves a `state.json` with no comma between two entities
- **THEN** the problem has the file `state.json` and the line and the column of the start of the second entity

#### Scenario: Text in a number field at line 14

- **WHEN** a person saves a `state.json` with the text `"ten"` in a `number` field at line 14
- **THEN** the problem has the file `state.json` and the line 14

#### Scenario: A field type that does not exist at line 6

- **WHEN** a person saves a definition file with a field of the type `money` at line 6
- **THEN** the problem has the file of the definition and the line 6

#### Scenario: Two entities with one ID

- **WHEN** a person saves a `state.json` in which the second entity has the ID of the first entity, and the second entity starts at line 20
- **THEN** the problem has the file `state.json` and the line 20

### Requirement: A problem of a model file holds no path in its message

The message of a problem that the storage subsystem gives SHALL hold no path. A file that cannot be read SHALL give `the file cannot be read (<error code>)`, and a model folder that does not exist SHALL give `the model folder does not exist`. The terminal lines SHALL keep the path of the file.

#### Scenario: A file that cannot be read

- **WHEN** `state.json` cannot be read because of its permissions
- **THEN** the message of the problem is `the file cannot be read (EACCES)`, and the terminal line names the path as before this change

### Requirement: Each line about the product model names the product

Each problem and each warning of a file of the product folder SHALL name the absolute path of that file. Each other line of the storage subsystem of the product SHALL start with `wishem: product: `. The lines of the storage subsystem of the store `store` SHALL not change.

#### Scenario: A file of the product that is saved in part

- **WHEN** the construct runs, and the `state.json` of the product folder `/tmp/a4-product` is saved with text that is not valid JSON
- **THEN** the terminal shows a line that starts with `wishem: problem in /tmp/a4-product/state.json:1:` and ends with `: the text is not valid JSON`, and the line `wishem: product: the last correct model stays`

#### Scenario: A hold of the product

- **WHEN** the `definitions` folder of the product is read-only, and an input subsystem sends `product/replace-model` that changes a label of a component type of the product
- **THEN** the terminal shows `wishem: product: the definitions of the store differ from the files in definitions, so state.json is not written`

#### Scenario: A stop with a hold of the product

- **WHEN** the definitions of the store `product` differ from the files of the product folder, and the construct stops
- **THEN** the terminal shows `wishem: product: the process stops, and the model folder does not hold the last changes of the store`

#### Scenario: A warning of a definition file of the product

- **WHEN** the construct runs, and a person adds the file `definitions/b.json` to the product folder `/tmp/a4-product` with the label of the component type in `definitions/a.json` and a different ID
- **THEN** the terminal shows a line that starts with `wishem: warning in /tmp/a4-product/definitions/b.json:`, and no line that starts with `wishem: product: warning`

### Requirement: A problem names its file

When the model data from a folder is not correct, each problem that comes from one file SHALL name that file. When the model data from a folder is correct, each warning that comes from one file SHALL name that file.

#### Scenario: A field type that is not known

- **WHEN** a definition file declares a field with the type `number`
- **THEN** the problem names that definition file

#### Scenario: A component type that is not defined

- **WHEN** an entity in `state.json` uses a component type that no definition file declares
- **THEN** the problem names `state.json`

#### Scenario: Two definition files with the same label

- **WHEN** the definition files `definitions/a.json` and `definitions/b.json` of the model folder have the label `AppBar` and different IDs
- **THEN** the terminal shows a line that starts with `wishem: warning in definitions/b.json:` and holds the text of the warning, and the model is correct

#### Scenario: A problem of an asset

- **WHEN** an asset in `state.json` has a `bytes` field with a value that is not a content hash
- **THEN** the problem names `state.json`

## ADDED Requirements

### Requirement: The terminal line of a problem names its line

The terminal line of a problem or a warning with a line SHALL be `wishem: <problem|warning> in <file>:<line>:<column>: <message>`. A problem with no line SHALL keep the form `wishem: <problem|warning> in <file>: <message>`. The terminal line SHALL show the same line and column as the row of the panel.

#### Scenario: Text in a number field

- **WHEN** a person saves a `state.json` with the text `"ten"` in a `number` field at line 14, column 23
- **THEN** the terminal shows a line that starts with `wishem: problem in state.json:14:23: `

#### Scenario: A problem with no line

- **WHEN** the model folder has no `state.json`
- **THEN** the terminal shows `wishem: problem in state.json: the file does not exist`

### Requirement: The message of text that is not valid JSON has one line

When the parser gives the position of the fault, the message of text that is not valid JSON SHALL be `the text is not valid JSON` with no `(line N)`. The line and the column of the problem SHALL be the position that the parser gives.

#### Scenario: A file that ends early

- **WHEN** `state.json` holds the text `{`
- **THEN** the message is `the text is not valid JSON`, and the terminal shows `wishem: problem in state.json:1:2: the text is not valid JSON`

### Requirement: The location of the problems costs little time

The read of a model folder with a `state.json` of 2 MB and one problem SHALL take no more than 60 % more time with the line and the column than with no location.

#### Scenario: A large state file with one problem

- **WHEN** the timing test reads a model folder with a `state.json` of 2 MB and the text `"ten"` in a `number` field of the last entity
- **THEN** the shortest read with the location takes no more than 1.6 times the shortest read with no location
