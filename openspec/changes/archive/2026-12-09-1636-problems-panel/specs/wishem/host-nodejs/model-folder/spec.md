# Spec Delta

## ADDED Requirements

### Requirement: The storage subsystem gives its problems to the caller

With the option `onProblems`, the storage subsystem SHALL give the caller the problems of the model files after each read that ends: each problem and each warning of `state.json` and of the definition files, as problems of the source `model`. It SHALL call `onProblems` only when the problems differ from the last call. The terminal lines SHALL NOT change.

#### Scenario: A state.json that is not JSON

- **WHEN** the construct runs, and a person saves a `state.json` of the product that is not valid JSON
- **THEN** `onProblems` gets an error with the file `state.json` and the line of the fault, and the message `The last correct model stays.`, and the terminal shows the same lines as before this change

#### Scenario: The repair

- **WHEN** the files were not correct, and a person saves correct files with no warning
- **THEN** `onProblems` gets an empty list

#### Scenario: A warning

- **WHEN** a person adds a definition file with the label of a different component type
- **THEN** `onProblems` gets a problem of the severity `warning` with that definition file and the component type

### Requirement: The problems say that the last correct model stays

When the model on the disk is not correct, the problems that the storage subsystem gives SHALL hold one problem of the severity `message`: `The last correct model stays.` While saves wait, its text SHALL be `The last correct model stays. Saves wait until <file> is fixed.`

#### Scenario: Saves wait

- **WHEN** a person saves a `state.json` that is not valid, and an input changes the store
- **THEN** `onProblems` gets the message `The last correct model stays. Saves wait until state.json is fixed.`

### Requirement: A problem of a model file has its place

The file of a problem SHALL be relative to the model folder, also for the product. A problem of text that is not valid JSON SHALL have the line and the column of the fault when the parser gives its position. A problem of the check of the model SHALL have the line and the column of the value that its path names, or of the nearest value that holds it.

#### Scenario: A missing comma

- **WHEN** a person saves a `state.json` with no comma between two entities
- **THEN** the problem has the file `state.json` and the line and the column of the start of the second entity

### Requirement: A problem of a model file has its thing

A problem of the check of the model SHALL have the thing that its path names: an entity, a component, a field of a component, a component type with its field, or an asset. The IDs and the labels SHALL come from the files that the read got.

#### Scenario: Text in a number field

- **WHEN** a person saves a `state.json` with the text `"ten"` in the `number` field `Max` of the component type `Health` of the entity `e_1a2b3c4d5e…`
- **THEN** the problem has the file `state.json`, the line of `"ten"`, and the thing of the kind `field` with the label `Entity e_1a2b3c4d · Health · Max`

#### Scenario: A field type that does not exist

- **WHEN** a person saves `definitions/coin.json` with a field of the type `money`
- **THEN** the problem has the file `definitions/coin.json`, the line of the type, and the thing of the kind `component-type` with the label of the component type and of the field

### Requirement: A problem of a model file holds no path in its message

The message of a problem that the storage subsystem gives SHALL hold no path. A file that cannot be read SHALL give `the file cannot be read (<error code>)`, and a model folder that does not exist SHALL give `the model folder does not exist`. The terminal lines SHALL keep their text.

#### Scenario: A file that cannot be read

- **WHEN** `state.json` cannot be read because of its permissions
- **THEN** the message of the problem is `the file cannot be read (EACCES)`, and the terminal line names the path as before this change

### Requirement: The workbench construct reports the problems of the product

With the option `problems`, the workbench construct SHALL mount the subsystem `problems`, attach the problem list, and give the problems of the storage subsystem of the product to the key `model`. It SHALL give the problem list to the caller. The storage subsystem of the store `store` SHALL give no problem to the list.

#### Scenario: A fault in the product

- **WHEN** the workbench construct runs with a product and the option `problems`, and a person saves a definition file of the product with a field type that does not exist
- **THEN** the part `problems` holds under `model` the error with that file, and the message of the last correct model

#### Scenario: A fault in the model of the workbench

- **WHEN** a person saves a `state.json` of the model folder of the workbench that is not valid JSON
- **THEN** the part `problems` does not change
