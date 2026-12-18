# wishem/image-pipeline/results Specification

## Purpose

TBD - created by archiving change 2336-image-history. Update Purpose after archive.

## Requirements

### Requirement: A picked picture has the note picked

The action `selectOutput` SHALL give the note `picked` `true` to each picture that it puts into an output. The reconciler SHALL give the note to the picture of `runs` of the last enabled stage whose hash is the input that gives the result. No action and no rule SHALL remove the note.

#### Scenario: A selected output

- **WHEN** a caller selects `Generate 1.2` as the output of its stage, and then selects `Generate 1.3` only
- **THEN** the two pictures have the note `picked`

#### Scenario: The input of the result

- **WHEN** the pipeline component takes the first of three inputs with no `pick`
- **THEN** that picture has the note `picked` in `runs` of its stage

### Requirement: removePictures removes pictures of a stage

The action `removePictures` SHALL remove the named pictures from `runs` of one stage in one `store/write-fields` input. It SHALL refuse a picture of the `output` of its stage (`The picture <label> is in the output.`) and a picture that a reference of a pipeline of the project holds (`The picture <label> is a reference of <file>.`).

#### Scenario: A removal

- **WHEN** a caller removes `Generate 1.1`, which nothing uses
- **THEN** `runs` no longer holds it, the byte file of its hash is gone when no other value names the hash, and the hidden store holds the bytes

#### Scenario: A picture of the output

- **WHEN** a caller removes a picture of the output of its stage
- **THEN** the plan is the problem `The picture Generate 2.1 is in the output.`

### Requirement: A removal of a kept picture needs force

`removePictures` SHALL refuse a picture with the note `picked`, and a picture that a state of the history of the asset names, unless the caller gives `force`. The page SHALL ask `Remove <label>? A restore of an earlier state can need it.` and SHALL give `force` after the confirmation.

#### Scenario: A picked picture

- **WHEN** a caller removes a picked picture with no `force`
- **THEN** the plan is the problem `The picture Generate 1.2 is picked. Give force to remove it.`

#### Scenario: A confirmed removal

- **WHEN** the designer selects `Remove` in the menu of a picked picture, and confirms
- **THEN** the hub records one `store/write-fields` input, and the picture is gone

### Requirement: The garbage plan keeps each picture that something needs

`garbagePlan` SHALL give each picture of `runs` of a stage that is not needed. A picture SHALL be needed when it is in the `input` or the `output` of a stage or of a pipeline component; in `runs` of a pipeline component; picked; a reference of a stage of a pipeline of the project; a picture of a state of the history of its asset; or named by the note `from` of a needed picture of its stage. The plan SHALL also give each pipeline entity whose asset is gone.

#### Scenario: One picture for each rule

- **WHEN** a pipeline has one picture that only one of the rules keeps, for each rule, and three pictures that no rule keeps
- **THEN** the plan holds the three pictures and no other

#### Scenario: A chain of refines

- **WHEN** `Generate 3.1` is picked and has `from` `Generate 2.1`, which has `from` `Generate 1.4`
- **THEN** the plan holds none of the three

#### Scenario: A pipeline whose asset is gone

- **WHEN** the asset of a pipeline entity was removed
- **THEN** the plan of the project holds that entity

### Requirement: The garbage collect removes only after a confirmation

The action `collectGarbage` SHALL give one `store/write-fields` input for each pipeline of the plan and one `store/remove-entity` input for each entity of the plan, and SHALL refuse while a pipeline of its scope is not settled. The page SHALL show the count (`Remove <n> pictures that nothing uses?`) and SHALL send the inputs only after the confirmation. With an empty plan, the page SHALL show `Nothing to remove.` and SHALL send no input.

#### Scenario: A confirmed collect

- **WHEN** the designer presses `Collect garbage...` for an asset whose plan holds 23 pictures, and confirms
- **THEN** the 23 pictures are gone, and each state of `Earlier states` still restores

#### Scenario: A cancel

- **WHEN** the designer cancels the dialog
- **THEN** the record holds no new input

#### Scenario: The undo

- **WHEN** the designer presses `Undo: collect garbage` after a collect of one pipeline
- **THEN** `runs` holds the pictures again, and their byte files exist again

### Requirement: promotePicture makes a picture its own asset

The action `promotePicture` SHALL give a plan that copies the bytes of the picture into the product byte storage and adds an image asset with the picture, and its pipeline entity with one file stage, as `newImageAsset` with the source `file` does. The name SHALL be the name of the argument or the label of the picture. The picture SHALL stay in its stage.

#### Scenario: A promoted result

- **WHEN** the designer selects `Make its own asset` in the menu of `Generate 1.3`
- **THEN** the product has a new asset with that picture, the assets section shows it, and its pipeline reads as one file stage
