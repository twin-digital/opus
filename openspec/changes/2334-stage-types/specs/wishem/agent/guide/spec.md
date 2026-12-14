## ADDED Requirements

### Requirement: The topic stage-types gives how to write a stage type

The guide SHALL have the topic `stage-types`. It SHALL give the two tool calls that make a stage type, `stage()` with its request and its context, the standard fields, the reserved notes, when a stage runs, what makes a stage cost money, the view of a stage type, a derived stage type, and the complete example `Flip`. Each code example SHALL pass the type check of the guide tests, and each example call SHALL pass the schema of its tool.

#### Scenario: The example Flip

- **WHEN** the guide tests check the code blocks of the topic
- **THEN** the script of `Flip` passes the type check with the generated type `Settings`

#### Scenario: The list of topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the list has `stage-types` with a description of one line

### Requirement: The system prompt points to the stage types

The system prompt SHALL say that a wish for a step, a filter, or a stage of an image makes a stage type, SHALL name the topic `stage-types` and the tool `addStageType`, and SHALL tell the agent not to build a chain of targets for an image asset.

#### Scenario: The prompt

- **WHEN** a test reads the system prompt
- **THEN** it holds `stage-types` and `addStageType`, in a rule about a step of an image

## MODIFIED Requirements

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `generators`, `image-filters`, `image-pipeline`, `model-contract`, `packages`, `pixellab`, `renderers`, `script-api`, `sidecars`, `stage-types`, `tasks`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, generators, image-filters, image-pipeline, model-contract, packages, pixellab, renderers, script-api, sidecars, stage-types, tasks, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`
