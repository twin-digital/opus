## ADDED Requirements

### Requirement: The topic pixellab gives the endpoints of a reference picture and of an edit

The topic `pixellab` SHALL give the endpoints `generate-image-v2` and `edit-images-v2`: the request with a reference picture, the request of an edit by text, the background job and its read, and the keys of the answer. Each fact SHALL have its source and its date, and the topic SHALL record one real answer of each endpoint: the date, the status, and the keys of the JSON answer.

#### Scenario: The recorded answers

- **WHEN** a test reads the table of the sources of the topic
- **THEN** it has one row for a real answer of `generate-image-v2` and one for `edit-images-v2`, each with a date

### Requirement: The topic pixellab gives the forms of the picture data

The topic SHALL say that a picture of an answer is in `image` or in `images`, and that its `base64` is a `data:` URL or plain base64 with a `format`. The code example of the topic SHALL decode the two forms.

#### Scenario: The example decodes plain base64

- **WHEN** the test of the request example gets an answer of the fake image service in the mode `plain`
- **THEN** the example gives the bytes of the PNG picture

### Requirement: The topic image-pipeline gives the generate stage

The topic `image-pipeline` SHALL give the settings of `Generate`, the values `refine` and `instructions` of a run, the tool `setReferences` with the two kinds of reference, that `runStage` of a stage that costs money asks the designer, and that the agent reads the price in `readPipeline`. Each example call SHALL pass the schema of its tool.

#### Scenario: The example of a refine

- **WHEN** the test of the guide reads the JSON blocks of the topic
- **THEN** the call of `runStage` with `refine` and `instructions` passes the schema
