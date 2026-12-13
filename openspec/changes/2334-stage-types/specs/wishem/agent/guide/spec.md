## ADDED Requirements

### Requirement: The topic stage-types gives how to write a stage type

The guide SHALL have the topic `stage-types`. It SHALL give the two tool calls that make a stage type, `stage()` with its request and its context, the standard fields, the reserved notes, the rules of `run` and `cost`, the view of a stage type, a derived stage type, and the complete example `Flip`. Each code example SHALL pass the type check of the guide tests, and each example call SHALL pass the schema of its tool.

#### Scenario: The example Flip

- **WHEN** the guide tests check the code blocks of the topic
- **THEN** the script of `Flip` passes the type check with the generated type `Settings`

#### Scenario: The list of topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the list has `stage-types` with a description of one line

### Requirement: The old topics and the system prompt point to the stage types

The topics `image-filters` and `generators` SHALL start with a section that says that a step or a generator of an image asset is a stage type of the topic `stage-types`. The system prompt SHALL say that a wish for a step, a filter, or a stage of an image makes a stage type, and SHALL name the topic.

#### Scenario: The first section

- **WHEN** a test reads the topic `image-filters` and the topic `generators`
- **THEN** the first section of each has the heading `An image asset uses a stage type` and names `stage-types`

#### Scenario: The prompt

- **WHEN** a test reads the system prompt
- **THEN** it holds `stage-types` and `addStageType`
