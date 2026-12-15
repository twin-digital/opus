## ADDED Requirements

### Requirement: The topic image-pipeline gives the pipeline of an image asset

The guide SHALL have the topic `image-pipeline`. It SHALL give the terms of the pipeline and the eleven tools with one example call of each. It SHALL tell the agent to change the picture of an image asset only through the pipeline tools, and SHALL say what the reconciler does with a picture that changes outside its pipeline. It SHALL say that no tool changes a type of Wishem, and that `runStage` asks the designer before a run that costs money. Each example call SHALL pass the schema of its tool.

#### Scenario: The list of topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the list has `image-pipeline` with a description of one line

#### Scenario: The terms

- **WHEN** a test reads the topic
- **THEN** it holds the terms pipeline, pipeline component, stage, stage type, active picture, label, source hash, out of date, and costs money, and the sentence that the agent does not change the picture of an image asset with `setField` on the asset

#### Scenario: The tool keepOutput

- **WHEN** a test reads the topic
- **THEN** it holds the sentence that `keepOutput` starts no run, and that the agent calls it only when the wish asks to keep the output of a stage

#### Scenario: No automatic and no manual stage

- **WHEN** a test reads the topic
- **THEN** it holds no text `result stage`, `automatic`, or `manual`

#### Scenario: The example calls

- **WHEN** the test of the guide reads the JSON blocks of the topic
- **THEN** each call passes the schema of its tool

### Requirement: The system prompt names the pipeline tools

The system prompt SHALL say that an image asset is a pipeline, SHALL name the tool `readPipeline` and the topic `image-pipeline`, and SHALL tell the agent to read the topic before it changes the picture of an image asset.

#### Scenario: The prompt

- **WHEN** a test reads the system prompt
- **THEN** it holds `readPipeline` and `image-pipeline`

## MODIFIED Requirements

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `generators`, `image-filters`, `image-pipeline`, `model-contract`, `packages`, `pixellab`, `renderers`, `script-api`, `sidecars`, `tasks`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, generators, image-filters, image-pipeline, model-contract, packages, pixellab, renderers, script-api, sidecars, tasks, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`
