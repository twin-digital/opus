## ADDED Requirements

### Requirement: A pipeline is an entity of the workbench model

A pipeline SHALL be an entity of the workbench model that has exactly one enabled component of the stage type `Result`. Each component of the entity whose component type is a stage type SHALL be a stage. The order of the stages SHALL be the order of the components. The pipeline SHALL belong to the product asset that has the component that the field `target` of its result stage names.

#### Scenario: A pipeline of two stages

- **WHEN** an entity of the workbench has a `File` component and then a `Result` component whose `target` names the image component of the product asset `ship`
- **THEN** `readPipeline` for `ship` gives a pipeline with the stages `File` and `Result`, in this order

#### Scenario: A pipeline whose asset is gone

- **WHEN** the `target` of the result stage of an entity names no component of the product
- **THEN** `readPipelines` does not list the entity, and the entity stays in the model

### Requirement: Each stage type has the standard fields

A stage type SHALL have the fields `name` (`string`), `input`, `output`, `runs`, and `taken` (`image-list`), `run` and `spent` (`number`), and `made` and `problem` (`string`), found by their labels. Each other field that the key `state` of the sidecar does not name SHALL be a setting, except the field `target` of the result stage. That field SHALL NOT be a setting, but the mark of the settings SHALL hold its value. `readPipeline` SHALL give the problem `The stage type <label> has no field "<name>" of the type <type>.` for a stage type with a missing standard field.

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

### Requirement: An image asset has an image type and a size

An image type SHALL be a component type of the product with a `bytes` field that accepts an image and the `number` fields `width` and `height`. An image asset SHALL be an asset of the product with a component of an image type. The size of the asset SHALL be the values of `width` and `height` of that component. `readPipeline` SHALL give the size, and SHALL give no pipeline for an asset that is not an image asset.

#### Scenario: A size

- **WHEN** the image component of `ship` has `width` 16 and `height` 16
- **THEN** `readPipeline` gives `size` with `width` 16 and `height` 16

#### Scenario: An asset with no image type

- **WHEN** an asset has only a component of a type with no `bytes` field
- **THEN** `readPipeline` gives no pipeline for it

### Requirement: The type Image of a new project is an image type

`wishem new` SHALL write the type `Image` of the product with the fields `bytes` (accepts `image/*`), `width`, and `height`.

#### Scenario: A new project

- **WHEN** a person makes a new project
- **THEN** the definition of `Image` has the three fields, and an import of a PNG file gives an image asset

### Requirement: A build holds only the active picture

A build of the product SHALL hold the picture of each image asset and SHALL hold no entity, no setting, and no other picture of a pipeline.

#### Scenario: A pipeline with four results

- **WHEN** the pipeline of `ship` holds four pictures in the `runs` of its stages, and a person builds the product
- **THEN** the build holds one image file for `ship`, with the active picture, and no file of the three other pictures
