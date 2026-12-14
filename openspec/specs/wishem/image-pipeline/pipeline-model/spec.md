# wishem/image-pipeline/pipeline-model Specification

## Purpose

This specification gives the data of an image pipeline: the pipeline component, its list of stages, the standard fields, and the source hash.

## Requirements

### Requirement: A pipeline is a component with an ordered list of stages

A pipeline SHALL be an enabled component of the type `Pipeline` on an entity of the workbench model. The field `stages` of the component SHALL hold the IDs of its stage components, and the order of the stages SHALL be the order of that list. The order of the components of an entity SHALL have no meaning. The pipeline SHALL belong to the product asset that has the component that the field `target` of the pipeline component names. The pipeline component SHALL NOT be a stage.

#### Scenario: A pipeline of two stages

- **WHEN** an entity of the workbench has the components `Flip`, `Pipeline`, and `File`, in this order, the `stages` of the pipeline component names `File` and then `Flip`, and its `target` names the image component of the product asset `ship`
- **THEN** `readPipeline` for `ship` gives a pipeline with the stages `File` and `Flip`, in this order

#### Scenario: A changed order

- **WHEN** an input writes `stages` with `Flip` and then `File`
- **THEN** `readPipeline` gives the stages `Flip` and `File`, and no component of the entity moved

#### Scenario: A pipeline whose asset is gone

- **WHEN** the `target` of a pipeline component names no component of the product
- **THEN** `readPipelines` does not list the pipeline, and the entity stays in the model

### Requirement: The list skips an item that is gone or disabled

`readPipeline` SHALL skip an item of `stages` that names no component of the workbench model, with no problem. A stage whose component is disabled SHALL be in `stages` of the view with `enabled` `false`, and the feed SHALL skip it.

#### Scenario: A removed component

- **WHEN** a person removes the component of the second stage of three, and `stages` still names it
- **THEN** `readPipeline` gives two stages and no problem, and the third stage gets the output of the first

#### Scenario: A disabled stage

- **WHEN** a person disables the second stage of three
- **THEN** `readPipeline` gives three stages, the second with `enabled` `false`, and the third stage gets the output of the first

### Requirement: The list accepts only a stage component

`readPipeline` SHALL skip an item of `stages` that names a component of the product, with the problem `The stage list names a component of the product.` It SHALL skip a component of the type `Pipeline`, also the pipeline component itself, with `The stage list names a pipeline.` It SHALL skip a component that a pipeline before this one, in the order of the entities of the model, has as a stage, with `The stage <name> is a stage of the pipeline of <file> too.`

#### Scenario: A component of the product

- **WHEN** `stages` names the image component of an asset of the product
- **THEN** `readPipeline` gives no stage for the item, and the problem `The stage list names a component of the product.`

#### Scenario: The pipeline itself

- **WHEN** `stages` names the pipeline component that holds the list
- **THEN** `readPipeline` gives no stage for the item, and the problem `The stage list names a pipeline.`

#### Scenario: A stage in two pipelines

- **WHEN** the pipelines of `hero` and of `ship` each name the stage component `Flip`, and the entity of `hero` is before the entity of `ship`
- **THEN** the pipeline of `hero` has the stage, and the pipeline of `ship` skips it with the problem `The stage Flip is a stage of the pipeline of assets/hero.png too.`

### Requirement: A pipeline of a gone asset does not hold a stage

`readPipeline` skips a stage that a pipeline before, in the order of the entities of the model, has as a stage. For this rule, `readPipeline` SHALL NOT count a pipeline whose `target` names no component of the product.

#### Scenario: A stage of a pipeline whose asset is gone

- **WHEN** the pipeline of a gone asset and, after it, the pipeline of `ship` each name the stage component `Flip`
- **THEN** the pipeline of `ship` has the stage `Flip`, with no problem

### Requirement: A stage is a component with the standard fields

`readPipeline` SHALL skip an item of `stages` whose component type has no standard field of the correct type, with the problem `The stage type <label> has no field "<name>" of the type <type>.` A component whose type has each standard field SHALL be a stage, also when the sidecar of its script has no key `stage`. `readPipeline` SHALL skip an item whose component type has each standard field and no script, with the problem `The stage <name> has no stage type. Its script is gone.`

#### Scenario: A type with a missing field

- **WHEN** a person removes the field `runs` of a stage type of the project, and a pipeline names a stage of that type
- **THEN** `readPipeline` gives the problem `The stage type Flip has no field "runs" of the type image-list.`

#### Scenario: A type with no key stage

- **WHEN** `stages` names a component whose type has the nine standard fields and a script with no key `stage`
- **THEN** `readPipeline` gives the component as a stage

#### Scenario: A type with no script

- **WHEN** `stages` names a component whose type has the nine standard fields and no script
- **THEN** `readPipeline` gives no stage for the item, and the problem `The stage <name> has no stage type. Its script is gone.`

### Requirement: Each stage type has the standard fields

A stage type, and the type `Pipeline`, SHALL have the fields `name` (`string`), `input`, `output`, `runs`, and `taken` (`image-list`), `run` and `spent` (`number`), and `made` and `problem` (`string`), found by their labels. Each other field that the key `state` of the sidecar does not name SHALL be a setting. A stage type SHALL be a component type of the workbench with these fields whose script sidecar has the key `stage`.

#### Scenario: A setting

- **WHEN** the stage type `Scale` has the standard fields and the field `factor`
- **THEN** `readPipeline` gives `factor` in `settings` of a stage of that type, and gives no standard field in `settings`

### Requirement: A picture has a label

Each item of `runs` SHALL have the notes `run` and `number`. The label of a picture SHALL be `<name of the stage> <run>.<number>`. `runs` SHALL hold each hash one time. The name of a stage SHALL be unique in its pipeline, and SHALL NOT be `Result`.

#### Scenario: The second picture of the third run

- **WHEN** the third run of the stage `Generate` makes two new pictures
- **THEN** the second picture has the label `Generate 3.2`

#### Scenario: A picture that a later run makes again

- **WHEN** run 2 of a stage makes a picture with the hash of the picture `Flip 1.1`
- **THEN** `runs` holds one item of that hash, its label is `Flip 1.1`, and `output` holds that item

### Requirement: The source hash of a stage tells if it is out of date

The source hash of a stage, and of a pipeline component, SHALL be the hash of its settings, `/`, the hash of its input, `/`, and the code hash of the script of its type. The source hash SHALL NOT hold a value of a run event. A stage SHALL be out of date when its field `made` is not its source hash. The model SHALL hold no other flag for this.

#### Scenario: A changed setting

- **WHEN** a stage has `made` equal to its source hash, and an input changes one of its settings
- **THEN** `readPipeline` gives `outOfDate` `true` for that stage

#### Scenario: The setting gets its old value

- **WHEN** a second input gives the setting the value that it had
- **THEN** `outOfDate` is `false`

### Requirement: The parts of the source hash

The settings part and the input part of a source hash SHALL each be an FNV-1a hash of 64 bits as `fnv1a64-` and 16 lowercase hexadecimal digits: of the JSON text of the pairs of a prop name and its value in the order of the prop names, and of the JSON text of the hashes of `input`. A prop that the key `state` names, and a standard field, SHALL NOT be in the settings part. The run, the page, the tools, and the reconciler SHALL compute the source hash with the function `stageMark`.

#### Scenario: A field of state

- **WHEN** the pipeline component writes its field `pushed`, which the key `state` of its sidecar names
- **THEN** its source hash does not change

#### Scenario: A setting with no value

- **WHEN** a stage has a setting with no value, and a run writes `made` from the props that the task got
- **THEN** `made` is the source hash that `readPipeline` computes, and the stage is not out of date

#### Scenario: A changed code of a stage type

- **WHEN** a stage is not out of date, and a write changes the script of its stage type
- **THEN** `readPipeline` gives `outOfDate` `true` and `codeChanged` `true` for that stage

#### Scenario: A changed size

- **WHEN** a pipeline component is not out of date, and an input sets its `width` and `height`
- **THEN** `readPipeline` gives `result.outOfDate` `true`

### Requirement: An image asset has an image type, and the pipeline has the size

An image type SHALL be a component type of the product with a `bytes` field that accepts an image and the `number` fields `width` and `height`. An image asset SHALL be an asset of the product with a component of an image type. The size of an image SHALL be the values of `width` and `height` of its pipeline component. `readPipeline` SHALL give that size, SHALL NOT read the size of the component of the product, and SHALL give no pipeline for an asset that is not an image asset.

#### Scenario: A size

- **WHEN** the pipeline component of `ship` has `width` 16 and `height` 16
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
