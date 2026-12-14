## MODIFIED Requirements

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
