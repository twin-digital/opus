## ADDED Requirements

### Requirement: A wish makes a stage type in the project

A stage type of the project SHALL be a component type of the workbench model of the project with the standard fields, a script of the scripts folder of the project made with `stage()`, a sidecar with the key `stage`, and an optional view of the views folder of the project. The actions, the reconciler, and `Add step` SHALL have a new stage type after the write of its script, with no restart of the workbench.

#### Scenario: The stage type Flip

- **WHEN** a wish calls `addStageType` with the label `Flip` and then `writeScript` with the script of the flip and the sidecar of the result
- **THEN** `readPipeline` of a pipeline with a stage of that type gives the stage with `run` `automatic`, and the action `addStage` accepts the type `Flip`

#### Scenario: A type with no script

- **WHEN** a component type has the standard fields and no script
- **THEN** it is not a stage type, and the action `addStage` refuses it with `Flip is not a stage type.`

### Requirement: A flipped picture

A pipeline with a file stage, a stage of the type `Flip` of the wish, and the result stage SHALL give the mirror of the file as the active picture.

#### Scenario: The proof of the wish

- **WHEN** the scripted adapter does the calls of the wish, adds an image asset from `arrow.png`, adds the stage `Flip`, and the pipeline is settled
- **THEN** each row of pixels of the picture of the asset is the reversed row of `arrow.png`

### Requirement: A derived stage type is a copy in the project

A derived stage type SHALL be a stage type of the project whose definition, script, and view are copies of a stage type of Wishem, with new IDs, and whose sidecar has `stage.from` with the label of the original. A change of the derived type SHALL NOT change the original. The result stage SHALL have no derived stage type.

#### Scenario: A derived file stage

- **WHEN** a wish calls `deriveStageType` with `from` `File` and the label `My file`
- **THEN** the project has the component type `My file`, the script `MyFile.ts` with a sidecar that has `"from": "File"`, and the view `MyFile.tsx`, and the files of the package do not change

#### Scenario: A change of the derived type

- **WHEN** the agent then writes the script `MyFile` with new code
- **THEN** the write is applied, and a stage of the type `File` runs the code of Wishem

### Requirement: A stage whose stage type is gone

When the script of a stage type is removed, `readPipeline` SHALL give each stage of that type with the problem `The stage <name> has no stage type. Its script is gone.` The reconciler SHALL skip that stage in the feed, as a disabled stage.

#### Scenario: The undo of the wish that made the type

- **WHEN** a pipeline has a stage of the type `Flip`, and the designer undoes the wish that made `Flip`
- **THEN** the pipeline gives the problem for that stage, and the result stage gets the output of the stage before it
