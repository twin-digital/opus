## ADDED Requirements

### Requirement: The topic pixellab gives the endpoints of a reference picture and of an edit

The topic `pixellab` SHALL give the endpoints `generate-image-v2` and `edit-images-v2`: the request with a reference picture, the request of an edit by text, the background job and its read, and the keys of the answer. Each fact SHALL have its source and its date, and the topic SHALL record one real answer of each endpoint: the date, the status, and the keys of the JSON answer.

#### Scenario: The recorded answers

- **WHEN** a test reads the table of the sources of the topic
- **THEN** it has one row for a real answer of `generate-image-v2` and one for `edit-images-v2`, each with a date

### Requirement: The topic image-pipeline gives the generate stage

The topic `image-pipeline` SHALL give the settings of `Generate`, the values `refine` and `instructions` of a run, the tool `setReferences` with the two kinds of reference, that `runStage` of a stage that costs money asks the designer, and that the agent reads the price in `readPipeline`. Each example call SHALL pass the schema of its tool.

#### Scenario: The example of a refine

- **WHEN** the test of the guide reads the JSON blocks of the topic
- **THEN** the call of `runStage` with `refine` and `instructions` passes the schema

### Requirement: The topic tasks gives eachImage and its cache

The topic `tasks` SHALL give `eachImage(items, fn, options?)`, its cache, the rule for `fn`, its errors, and the line of a run with the counts. The list of the context in the topic SHALL name `eachImage` and its section.

#### Scenario: The section

- **WHEN** a test reads the topic `tasks`
- **THEN** it has a section `eachImage` with the parts of the cache key and the rule that `fn` depends only on the image and the option fields

## MODIFIED Requirements

### Requirement: guide with no argument gives the list of topics

The tool `guide` with no `topic` SHALL give each topic in the order of the names: the name, the title, and the first paragraph after the title as the summary. It SHALL read the folder at each call.

#### Scenario: The first topics

- **WHEN** a client calls `guide` with no argument
- **THEN** the result names the topics `assets`, `image-pipeline`, `model-contract`, `packages`, `pixellab`, `renderers`, `script-api`, `sidecars`, `stage-types`, `tasks`, `view-api`, and `workbench-and-product`, in that order, each with its title and its summary

### Requirement: guide with a topic gives the text of that topic

The tool `guide` with `topic` SHALL give the full text of the file of that topic as the text content of the result, with no JSON encoding. The `structuredContent` SHALL be `{ topic, text }`. For a topic that does not exist, or a name that is not a topic name, it SHALL give an error result that names each topic.

#### Scenario: One topic

- **WHEN** a client calls `guide` with `topic` set to `script-api`
- **THEN** the result is the text of `guide/script-api.md`

#### Scenario: A topic that does not exist

- **WHEN** a client calls `guide` with `topic` set to `physics`
- **THEN** the result is an error result with the text `No guide topic has the name "physics". The topics are: assets, image-pipeline, model-contract, packages, pixellab, renderers, script-api, sidecars, stage-types, tasks, view-api, workbench-and-product.`

#### Scenario: A name with a path

- **WHEN** a client calls `guide` with `topic` set to `../prompt/system`
- **THEN** the result is the error result for a topic that does not exist, and the tool reads no file outside `guide/`

#### Scenario: A removed topic

- **WHEN** a client calls `guide` with `topic` set to `generators` or to `image-filters`
- **THEN** the result is the error result for a topic that does not exist

## REMOVED Requirements

### Requirement: The topic generators gives the pattern of a generator

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The topic generators gives the calls of a complete example

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The script and the view of the topic generators pass the real check process

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The example of the topic generators follows the rule of the stored wish

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The example of the topic generators runs in the workbench

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The system prompt points to the topic generators

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The topic generators gives the select step latest

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The view of the topic generators uses the toolkit

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The topic image-filters gives the steps of a chain of images

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The topic image-filters gives eachImage and its cache

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The topic `tasks` gives `eachImage` (see the added requirement).

### Requirement: The topic image-filters gives the PNG files of a workbench package

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The topic image-filters gives the rule of an empty list

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The examples of the topic image-filters pass the type check against fast-png

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The examples of the topic image-filters run as a chain against the fake image service

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The stage types and the stage type `Generate` of the image pipeline take the place of this topic.

### Requirement: The topic tasks and the system prompt point to the topic image-filters

**Reason**: The owner decided on 2026-12-13 that the milestone of the image pipeline removes the guide topics that it supersedes.
**Migration**: The topic `tasks` gives `eachImage` (see the added requirement).
