## ADDED Requirements

### Requirement: The tool setReferences sets the reference pictures of a stage

The tool `setReferences` SHALL take `asset`, `stage`, the optional `setting`, and `references`, a list of `{ name, asset }`, `{ name, asset, stage }`, `{ name, picture }`, or `{ name, keep }`, which replaces the list of the setting. It SHALL run the plan of the action `setReferences` with the source of the wish. A problem of the plan SHALL be an error result that names the argument.

#### Scenario: Two references

- **WHEN** a client calls `setReferences` with the asset `hero` and the picture `Generate 1.2`
- **THEN** the hub applies one `store/write-fields` input with the source of the wish, and `readPipeline` gives the two references of the stage

#### Scenario: A loop

- **WHEN** the reference would make a loop
- **THEN** the result is an error result that names `references.0.asset` and gives the loop, and the record holds no new input

### Requirement: The question of runStage gives the price of a Generate stage

For a `Generate` stage, the question of `runStage` before a run that costs money SHALL give the estimate of `generatePrice` for the settings and the values of the run: `Run <stage> of <file of the asset>? This stage costs money. The price is about $<price>.` For a size with no row in the price table, it SHALL say `The price is not known.` in the place of the price.

#### Scenario: An approved run

- **WHEN** a client calls `runStage` for a `Generate` stage, and the designer approves
- **THEN** the hub applies `update/send` with the event `run`, and the result holds the pipeline after the run

#### Scenario: A refused run

- **WHEN** the designer does not approve
- **THEN** the result is the error result, and the service gets no request

### Requirement: readPipeline gives the costs and the references

The result of `readPipeline` for an asset SHALL hold `cost`, `spent` of each stage, the references of each reference setting with their names and kinds, and the note `price` of each picture. The result with no `asset` SHALL hold `cost` of each line and the total of the project.

#### Scenario: The total

- **WHEN** two pipelines have the costs `0.40` and `1.52`, and a client calls `readPipeline` with no argument
- **THEN** the result holds `total` `1.92`

## MODIFIED Requirements

### Requirement: runStage asks the designer before a run that costs money

For a stage whose stage type has a secret, `runStage` SHALL ask the designer before it sends the event: `Run <stage> of <file of the asset>? This stage costs money.`, and with a price sentence: for a `Generate` stage, `The price is about $<price>.` with the estimate of `generatePrice`, or `The price is not known.` for a size with no row in the price table; for each other stage type, `The price is about $<price>.` with `cost` of the sidecar, and no price sentence when the stage type has no `cost`. With no approval, the result SHALL be an error result with `The designer did not approve the run.`, and the tool SHALL send no input. Each run SHALL ask. No other tool SHALL send the event `run`.

#### Scenario: An approval

- **WHEN** a client calls `runStage` for a stage whose script has the secret `pixellab`, and the designer approves
- **THEN** the record holds one `update/send` input of the wish, and the task of the stage starts

#### Scenario: A refusal

- **WHEN** the designer does not approve
- **THEN** the result is the error result, and the record holds no new input

#### Scenario: A stage that does not cost money

- **WHEN** a client calls `runStage` for a `File` stage
- **THEN** the tool asks no question
