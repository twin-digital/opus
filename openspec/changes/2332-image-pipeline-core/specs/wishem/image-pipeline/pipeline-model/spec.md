## ADDED Requirements

### Requirement: A pipeline is an entity of the workbench model

A pipeline SHALL be an entity of the workbench model that has exactly one enabled component of the stage type `Result`. Each component of the entity whose component type is a stage type SHALL be a stage. The order of the stages SHALL be the order of the components. The pipeline SHALL belong to the product asset that has the component that the field `target` of its result stage names.

#### Scenario: A pipeline of two stages

- **WHEN** an entity of the workbench has a `File` component and then a `Result` component whose `target` names the image component of the product asset `ship`
- **THEN** `readPipeline` for `ship` gives a pipeline with the stages `File` and `Result`, in this order, and `virtual` is `false`

#### Scenario: A pipeline whose asset is gone

- **WHEN** the `target` of the result stage of an entity names no component of the product
- **THEN** `readPipelines` does not list the entity, and the entity stays in the model

### Requirement: Each stage type has the standard fields

A stage type SHALL have the fields `name` (`string`), `input`, `output`, `runs`, and `taken` (`image-list`), `run` and `spent` (`number`), and `made` and `problem` (`string`), found by their labels. Each other field that the key `state` of the sidecar does not name SHALL be a setting. `readPipeline` SHALL give the problem `The stage type <label> has no field "<name>" of the type <type>.` for a stage type with a missing standard field.

#### Scenario: A type with a missing field

- **WHEN** a person removes the field `runs` of a stage type of the project, and a pipeline has a stage of that type
- **THEN** `readPipeline` gives the problem `The stage type Flip has no field "runs" of the type image-list.`

### Requirement: A picture has a label

Each item of `runs` SHALL have the notes `run` and `number`. The label of a picture SHALL be `<name of the stage> <run>.<number>`. `runs` SHALL hold each hash one time. The name of a stage SHALL be unique in its pipeline.

#### Scenario: The second picture of the third run

- **WHEN** the third run of the stage `Generate` makes two new pictures
- **THEN** the second picture has the label `Generate 3.2`

#### Scenario: A picture that a later run makes again

- **WHEN** run 2 of a stage makes a picture with the hash of the picture `Flip 1.1`
- **THEN** `runs` holds one item of that hash, its label is `Flip 1.1`, and `output` holds that item

### Requirement: The mark of a stage tells if it is out of date

The mark of a stage SHALL be the mark of its settings, `/`, and the mark of its input. Each part SHALL be an FNV-1a hash of 64 bits as `fnv1a64-` and 16 lowercase hexadecimal digits: of the JSON text of the pairs of a prop name and its value in the order of the prop names, and of the JSON text of the hashes of `input`. A stage SHALL be out of date when its field `made` is not its mark. The run, the page, the tools, and the reconciler SHALL compute the mark with the function `stageMark`.

#### Scenario: A changed setting

- **WHEN** a stage has `made` equal to its mark, and an input changes one of its settings
- **THEN** `readPipeline` gives `outOfDate` `true` for that stage

#### Scenario: The setting gets its old value

- **WHEN** a second input gives the setting the value that it had
- **THEN** `outOfDate` is `false`

#### Scenario: A field of state

- **WHEN** the result stage writes its field `pushed`, which the key `state` of its sidecar names
- **THEN** its mark does not change

### Requirement: An image asset with no pipeline entity reads as a virtual pipeline

For an asset of the product whose picture is a `bytes` value in a field that accepts an image, and that no pipeline belongs to, `readPipeline` SHALL give a pipeline with `virtual` `true` and two stages: `File` with the picture of the asset as `file` and as its output, and `Result` with that picture as its output. No stage of a virtual pipeline SHALL be out of date. A read SHALL send no input.

#### Scenario: A project of before the pipeline

- **WHEN** a project has the image asset `hero` and no pipeline entity, and a client calls `readPipeline` for `hero`
- **THEN** the result has `virtual` `true`, the stages `File` and `Result`, the picture of `hero` as `active`, and the record holds no new input

#### Scenario: An asset with no picture

- **WHEN** an asset has no `bytes` field that accepts an image
- **THEN** `readPipeline` gives no pipeline for it

### Requirement: A pipeline says when its picture changed outside it

`readPipeline` SHALL give `mismatch` `true` when the picture of the asset is not the value `pushed` of the result stage of its pipeline. A virtual pipeline SHALL have `mismatch` `false`.

#### Scenario: A hand edit of the asset file

- **WHEN** the pipeline of `ship` pushed `H2`, and a person saves a different picture in the asset file of `ship`
- **THEN** `readPipeline` gives `mismatch` `true`, and no stage runs

### Requirement: A build holds only the active picture

A build of the product SHALL hold the picture of each image asset and SHALL hold no entity, no setting, and no other picture of a pipeline.

#### Scenario: A pipeline with four results

- **WHEN** the pipeline of `ship` holds four pictures in the `runs` of its stages, and a person builds the product
- **THEN** the build holds one image file for `ship`, with the active picture, and no file of the three other pictures
