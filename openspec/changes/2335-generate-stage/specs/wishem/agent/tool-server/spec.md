## ADDED Requirements

### Requirement: The tool setReferences sets the reference pictures of a stage

The tool `setReferences` SHALL take `asset`, `stage`, the optional `setting`, and `references`, a list of `{ name, asset }` or `{ name, picture }`. It SHALL run the plan of the action `setReferences` with the source of the wish. A problem of the plan SHALL be an error result that names the argument.

#### Scenario: Two references

- **WHEN** a client calls `setReferences` with the asset `hero` and the picture `Generate 1.2`
- **THEN** the hub applies one `store/write-fields` input with the source of the wish, and `readPipeline` gives the two references of the stage

#### Scenario: A loop

- **WHEN** the reference would make a loop
- **THEN** the result is an error result that names `references.0.asset` and gives the loop, and the record holds no new input

### Requirement: runStage asks the designer before a run that costs money

For a stage whose stage type has `cost` `true`, `runStage` SHALL ask the designer before it sends the event, with `Run <stage> of <file of the asset>? The estimated price is $<price>.`, or `The price is not known.` for a stage type with no price function. With no approval, the result SHALL be the error result `The designer did not approve the run.`, and the tool SHALL send no input. Each call SHALL ask.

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
