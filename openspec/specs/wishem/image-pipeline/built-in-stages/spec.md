# wishem/image-pipeline/built-in-stages Specification

## Purpose

This specification gives the types that come with Wishem: the stage type `File` and the type `Pipeline`.

## Requirements

### Requirement: The types of Wishem are in the package

The package `@thrashplay/wishem-image-pipeline` SHALL hold the definition, the script, and the sidecar of the stage types `File`, `Asset`, and `Generate`, and of the type `Pipeline`, with fixed IDs. The start of a workbench SHALL add each definition and each field of them that the workbench model does not have. The script host SHALL load their scripts from the package. A project SHALL hold no script file of them.

#### Scenario: A new project

- **WHEN** a person makes a new project and starts the workbench
- **THEN** the workbench model has the component types `File`, `Asset`, `Generate`, and `Pipeline`, and the scripts folder of the project holds no file `File.ts`, `Asset.ts`, `Generate.ts`, or `Pipeline.ts`

#### Scenario: A project of before the pipeline

- **WHEN** a person starts the workbench on a project that has no definition of `File`
- **THEN** the start adds the four definitions, `workbench/model/definitions/` has exactly four new files and no other file of the project changes, and a second start adds nothing

#### Scenario: The package is in node_modules

- **WHEN** the package folder of `image-pipeline` is in a `node_modules` folder, and a process loads the scripts with `builtInScripts` of that folder
- **THEN** the load holds `File`, `Asset`, `Generate`, and `Pipeline`, and the load has no problem

#### Scenario: A project script with the name of a built-in script

- **WHEN** the scripts folder of a project holds `File.ts` with a sidecar
- **THEN** the load gives the problem `File: the name is the name of a script that comes with Wishem`, and the script of Wishem runs

### Requirement: A start of a checkout changes no file of the repository

The workbench model of the repository SHALL hold the definition files of the types of Wishem, equal to `builtInDefinitions`.

#### Scenario: A start with the product of a project

- **WHEN** a person starts the workbench of a checkout with the product of a project, and stops it
- **THEN** `git status` of the workbench model of the repository shows no change

#### Scenario: A changed definition

- **WHEN** a field is added to `builtInDefinitions`, and the definition file of the repository is not changed
- **THEN** a test of the package `image-pipeline` fails and names the file

### Requirement: The stage type File gives the picture of its file

`File` SHALL have the setting `file`, a `bytes` field that accepts `image/*`, and no secret. Its output SHALL be the picture of `file`, or no picture when `file` has no value. It SHALL NOT use its input.

#### Scenario: A file

- **WHEN** `file` of a `File` stage gets the hash `H1`
- **THEN** the stage runs, and its `output` holds one picture with the hash `H1`

#### Scenario: No file

- **WHEN** `file` is cleared
- **THEN** the `output` is `[]`

### Requirement: The pipeline component gives one valid picture

The type `Pipeline` SHALL have the standard fields, the settings `stages` (`component-list`, which requires the standard fields), `target` (`component`, which requires `bytes`, `width`, and `height`), `width` and `height` (`number`), `blank` and `pick` (`string`), and the state `pushed` (`string`). Its script SHALL be made with `stage()` and SHALL have no secret.

#### Scenario: The definition

- **WHEN** a test reads `builtInDefinitions`
- **THEN** the type `Pipeline` has the nine standard fields and the seven other fields, each with its type, and the sidecar of its script names only `pushed` in `state` and has no `secrets`

### Requirement: The blank picture and the pick

With no input, the picture of the pipeline component SHALL be opaque, of the color `blank`, or `#ff00ff` when `blank` has no value, and of the size of the pipeline, or of 32 by 32 pixels with no size. With one input or more, its picture SHALL come from the input whose hash is `pick`, and from the first input when `pick` has no value or names no input.

#### Scenario: No input

- **WHEN** a pipeline has no stage, no size, and no `blank`
- **THEN** the active picture is 32 by 32 pixels, and each pixel is `#ff00ff` and opaque

#### Scenario: A different blank color

- **WHEN** `blank` of a pipeline with no stage gets `#00ff00`
- **THEN** the pipeline component runs again, and each pixel of the active picture is `#00ff00` and opaque

#### Scenario: A blank color that is not valid

- **WHEN** `blank` is `green`
- **THEN** the run fails with `The color of the blank picture is not of the form #rrggbb.`

#### Scenario: Three inputs

- **WHEN** the pipeline component gets three pictures and has no `pick`
- **THEN** the active picture is the first input

#### Scenario: A pick

- **WHEN** `pick` gets the hash of the third input
- **THEN** the pipeline component runs again, and the active picture is the third input

### Requirement: The pipeline component crops or pads to its size

With a value in each of its props `width` and `height`, the picture of the pipeline component SHALL have that size. A larger picture SHALL be cropped about its centre. A smaller picture SHALL be padded about its centre with transparent pixels. With an odd difference, the extra pixel SHALL be at the right or at the bottom. The run SHALL NOT scale a picture. With an empty `width` or `height`, the picture SHALL keep the size of the input. The run SHALL NOT read the size of the asset of the product.

#### Scenario: A crop

- **WHEN** the input is 4 by 2 pixels, and the size is 2 by 2
- **THEN** the active picture is the two middle columns of the input

#### Scenario: A pad

- **WHEN** the input is 2 by 2 pixels, and the size is 4 by 4
- **THEN** the active picture is 4 by 4 pixels with the input in the middle and transparent pixels around it

#### Scenario: A size that is not valid

- **WHEN** `width` is 0 or more than 1024
- **THEN** the run fails with `The size is not from 1 to 1024 pixels.`

#### Scenario: A picture that is not a PNG file

- **WHEN** the input is a JPEG picture, and the size is set
- **THEN** the run fails with `The picture is not a PNG file.`, and the asset keeps its picture

#### Scenario: A size of the asset that a person changed

- **WHEN** the pipeline has the size 8 by 8, and a person sets `width` of the image component of the asset to 99
- **THEN** no run starts, the active picture stays 8 by 8 pixels, and the next run of the pipeline component writes `width` 8 into the asset

### Requirement: The pipeline component writes the active picture and the size into the asset

A successful run of the pipeline component SHALL put its picture in each byte storage, and SHALL write the hash into `pushed`, as its one `output`, and into the field `bytes` of its `target` through the reference. It SHALL write its `width` and `height` into the same fields of the target, or SHALL clear them when the pipeline has no size. With a `target` that is not valid, the run SHALL write no reference and SHALL give the problem `The asset of this pipeline is gone.`

#### Scenario: The picture reaches the product

- **WHEN** the pipeline component of `ship` runs with a new input
- **THEN** the image component of `ship` has the new hash, the asset file of `ship` holds the new picture, and `pushed` is the new hash

#### Scenario: The size reaches the product

- **WHEN** the pipeline of `ship` has the size 16 by 16, and its pipeline component runs
- **THEN** the image component of `ship` has `width` 16 and `height` 16

#### Scenario: A cleared size

- **WHEN** the size of the pipeline of `ship` is cleared, and its pipeline component runs
- **THEN** the image component of `ship` has no `width` and no `height`

### Requirement: The output of a pipeline has the shape of the output of a stage

The pipeline component SHALL have the field `output` of the type `image-list`, with the active picture as its one item, and the fields `runs`, `run`, and `made`, as a stage has. The name of a pipeline component in a label SHALL be `Result`.

#### Scenario: The first run

- **WHEN** the pipeline component of a new pipeline runs for the first time
- **THEN** its `output` holds one item with the label `Result 1.1`
