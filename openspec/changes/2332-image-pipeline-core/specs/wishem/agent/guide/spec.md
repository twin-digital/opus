## ADDED Requirements

### Requirement: The topic image-pipeline gives the pipeline of an image asset

The guide SHALL have the topic `image-pipeline`. It SHALL give the terms of the pipeline and the ten tools with one example call of each. It SHALL tell the agent to change the picture of an image asset only through the pipeline tools, and SHALL say what the reconciler does with a picture that changes outside its pipeline, and that the stage types of Wishem cannot be changed. Each example call SHALL pass the schema of its tool.

#### Scenario: The list of topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the list has `image-pipeline` with a description of one line

#### Scenario: The terms

- **WHEN** a test reads the topic
- **THEN** it holds the terms pipeline, stage, stage type, result stage, active picture, label, and out of date, and the sentence that the agent does not change the picture of an image asset with `setField` on the asset

#### Scenario: The example calls

- **WHEN** the test of the guide reads the JSON blocks of the topic
- **THEN** each call passes the schema of its tool

### Requirement: The system prompt names the pipeline tools

The system prompt SHALL say that an image asset is a pipeline, SHALL name the tool `readPipeline` and the topic `image-pipeline`, and SHALL tell the agent to read the topic before it changes the picture of an image asset.

#### Scenario: The prompt

- **WHEN** a test reads the system prompt
- **THEN** it holds `readPipeline` and `image-pipeline`
