## ADDED Requirements

### Requirement: The tool addStageType adds a stage type

The tool `addStageType` SHALL take `label`, the optional `each` and `cost` (a number), and `settings`. It SHALL take no argument `run`. It SHALL send one `store/add-component-type` input of the wish with the standard fields of a stage and then the settings. The result SHALL give the ID of the type, the field IDs by label, and the sidecar argument for `writeScript` with the key `stage`.

#### Scenario: A stage type with one setting

- **WHEN** a client calls `addStageType` with the label `Scale`, `each` `true`, and the setting `factor` of the type `number`
- **THEN** the workbench has the component type `Scale` with ten fields, and the result holds `sidecar` with `stage` `{ "each": true }`

#### Scenario: A price

- **WHEN** a client calls `addStageType` with `cost` `0.02`
- **THEN** the result holds `sidecar` with `stage` `{ "cost": 0.02 }`, and the stage type costs money only when its script has a secret

### Requirement: The refusals of addStageType

`addStageType` SHALL refuse, with no input: a setting with the label of a standard field, a label that a component type of the workbench has, and the label `Result`. The error result SHALL name the argument.

#### Scenario: A standard field as a setting

- **WHEN** a client gives a setting with the label `input`
- **THEN** the result is an error result with `settings.0.label: "input" is a standard field of a stage.`

#### Scenario: The label Result

- **WHEN** a client gives the label `Result`
- **THEN** the result is an error result that names the argument `label`

### Requirement: writeScript accepts the key stage of the sidecar

The argument `sidecar` of `writeScript` SHALL accept the key `stage`. A write with no `stage` SHALL keep the key of the sidecar. The check before the write SHALL give the problems of a stage script, and with a problem nothing SHALL be written.

#### Scenario: A stage script with a handler changed

- **WHEN** a client calls `writeScript` with a sidecar with the key `stage` and code whose default export has only a handler `changed`
- **THEN** the result is an error result with `the script of a stage type is made with stage()`, and no file changes

#### Scenario: A later write

- **WHEN** a client writes the script `Flip` again with no argument `sidecar`
- **THEN** the sidecar keeps `"stage": { "each": true }`

### Requirement: The tool deriveStageType copies a stage type of Wishem

The tool `deriveStageType` SHALL take `from` and `label`. It SHALL add the component type, the script, and the view of the copy as inputs of the wish, through the checks of `writeScript` and `writeView`. It SHALL refuse a `from` that is not a stage type of Wishem, also `Pipeline`, and a `label` that exists, with no input.

#### Scenario: A copy of File

- **WHEN** a client calls `deriveStageType` with `from` `File` and `label` `My file`
- **THEN** the record holds the type input and the code writes with the source of the wish, and the undo of the wish removes each of them

#### Scenario: The type Pipeline

- **WHEN** a client calls `deriveStageType` with `from` `Pipeline`
- **THEN** the result is an error result with `from: Pipeline is not a stage type that comes with Wishem.`

### Requirement: removeComponentType keeps a stage type that a pipeline uses

`removeComponentType` SHALL refuse a stage type that a stage of a pipeline has. The error result SHALL name the files of the assets of these pipelines.

#### Scenario: A used stage type

- **WHEN** the pipeline of `hero` has a stage of the type `Flip`, and a client calls `removeComponentType` for `Flip`
- **THEN** the result is an error result with `The stage type Flip is used by the pipelines of: assets/hero.png. Remove these stages first.`
