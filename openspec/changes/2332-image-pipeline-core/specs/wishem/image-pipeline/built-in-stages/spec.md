## ADDED Requirements

### Requirement: The stage types of Wishem are in the package

The package `@thrashplay/wishem-image-pipeline` SHALL hold the definition, the script, and the sidecar of the stage types `File` and `Result`, with fixed IDs. The start of a workbench SHALL add each definition and each field of them that the workbench model does not have. The script host SHALL load their scripts from the package. A project SHALL hold no script file of them.

#### Scenario: A new project

- **WHEN** a person makes a new project and starts the workbench
- **THEN** the workbench model has the component types `File` and `Result`, and the scripts folder of the project holds no file `File.ts` and no file `Result.ts`

#### Scenario: A project of before the pipeline

- **WHEN** a person starts the workbench on a project that has no definition of `File`
- **THEN** the start adds the two definitions, `workbench/model/definitions/` has exactly two new files and no other file of the project changes, and a second start adds nothing

#### Scenario: The package is in node_modules

- **WHEN** the package folder of `image-pipeline` is in a `node_modules` folder, and a process loads the scripts with `builtInScripts` of that folder
- **THEN** the load holds `File` and `Result`, and the load has no problem

#### Scenario: A project script with the name of a built-in script

- **WHEN** the scripts folder of a project holds `File.ts` with a sidecar
- **THEN** the load gives the problem `File: the name is the name of a script that comes with Wishem`, and the script of Wishem runs

### Requirement: The stage type File gives the picture of its file

`File` SHALL have `run` `automatic` and the setting `file`, a `bytes` field that accepts `image/*`. Its output SHALL be the picture of `file`, or no picture when `file` has no value. It SHALL NOT use its input.

#### Scenario: A file

- **WHEN** `file` of a `File` stage gets the hash `H1`
- **THEN** the stage runs, and its `output` holds one picture with the hash `H1`

#### Scenario: No file

- **WHEN** `file` is cleared
- **THEN** the `output` is `[]`

### Requirement: The result stage gives one valid picture

`Result` SHALL have `run` `automatic`, the field `target` (`component`, which requires `bytes`, `width`, and `height`), which is not a setting, the setting `pick` (`string`), and the state `pushed` and `sized` (`string`). With no input, its picture SHALL be opaque magenta (`#ff00ff`) of the size of the asset, or of 32 by 32 pixels with no size. With one input or more, its picture SHALL come from the input whose hash is `pick`, and from the first input when `pick` has no value or names no input.

#### Scenario: No input

- **WHEN** a pipeline has only the result stage, with no size
- **THEN** the active picture is 32 by 32 pixels, and each pixel is `#ff00ff` and opaque

#### Scenario: Three inputs

- **WHEN** the result stage gets three pictures and has no `pick`
- **THEN** the active picture is the first input

#### Scenario: A pick

- **WHEN** `pick` gets the hash of the third input
- **THEN** the stage runs again, and the active picture is the third input

### Requirement: The result stage crops or pads to the size of the asset

The result stage SHALL read `width` and `height` of the asset through `target`. With a value in each, its picture SHALL have that size. A larger picture SHALL be cropped about its centre. A smaller picture SHALL be padded about its centre with transparent pixels. With an odd difference, the extra pixel SHALL be at the right or at the bottom. The stage SHALL NOT scale a picture. With an empty `width` or `height`, the picture SHALL keep the size of the input.

#### Scenario: A crop

- **WHEN** the input is 4 by 2 pixels, and the size is 2 by 2
- **THEN** the active picture is the two middle columns of the input

#### Scenario: A pad

- **WHEN** the input is 2 by 2 pixels, and the size is 4 by 4
- **THEN** the active picture is 4 by 4 pixels with the input in the middle and transparent pixels around it

#### Scenario: A size that is not valid

- **WHEN** `width` is 0 or more than 1024
- **THEN** the run fails with `The size of the asset is not from 1 to 1024 pixels.`

#### Scenario: A picture that is not a PNG file

- **WHEN** the input is a JPEG picture, and the size is set
- **THEN** the run fails with `The picture is not a PNG file.`, and the asset keeps its picture

### Requirement: The result stage writes the active picture into the asset

A successful run of the result stage SHALL put its picture in each byte storage, SHALL write the hash into the field `bytes` of its `target` through the reference, SHALL write the hash into `pushed` and as its one `output`, and SHALL write the size that it read into `sized`. With a `target` that is not valid, the run SHALL write no reference and SHALL give the problem `The asset of this pipeline is gone.`

#### Scenario: The picture reaches the product

- **WHEN** the result stage of the pipeline of `ship` runs with a new input
- **THEN** the image component of `ship` has the new hash, the asset file of `ship` holds the new picture, and `pushed` is the new hash
