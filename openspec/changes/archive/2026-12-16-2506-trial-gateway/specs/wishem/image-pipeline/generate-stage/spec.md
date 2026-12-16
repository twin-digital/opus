# Spec Delta

## MODIFIED Requirements

### Requirement: A run asks the service for the pictures

A run SHALL send requests to the service of `service` with the key of the secret `pixellab`, until it has `count` pictures. With no `service`, the service SHALL be `image` of the first enabled component of the type `Services` of the workbench model, and with no such value the PixelLab API. Each request that starts a job SHALL have the header `x-wishem-target` with the `target` of the pipeline whose list of stages holds the stage; a stage in no pipeline SHALL send no such header. With no reference and no refine, it SHALL use `create-image-pixen`. With one reference or more, it SHALL use `generate-image-v2` and SHALL give each reference with its picture, its size, and its name. It SHALL take each picture of an answer, as a `data:` URL or as plain base64, from `image`, from `images`, or, for a completed job, from `last_response.images`. It SHALL keep at most the number of pictures still missing from an answer.

#### Scenario: Four pictures with no reference

- **WHEN** a run has `count` 4, the prompt `a red ship`, and no reference, and the fake image service gives one picture for each request
- **THEN** the service gets four requests to `create-image-pixen`, and `output` holds four pictures with the labels `Generate 1.1` to `Generate 1.4`

#### Scenario: An answer with more pictures than count

- **WHEN** `count` is 4 and one answer holds 16 pictures
- **THEN** the service gets one request, and `output` holds four pictures

#### Scenario: A reference

- **WHEN** the setting `references` holds one item with the name `hero`
- **THEN** each request goes to `generate-image-v2` and holds one reference picture with the usage description `hero`

#### Scenario: Plain base64

- **WHEN** the answer holds `image.base64` as plain base64 with `format` `png`
- **THEN** the picture of the run is the decoded PNG picture

#### Scenario: The service of the project

- **WHEN** a `Generate` stage has no `service`, and the workbench model has a `Services` component with `image` `http://127.0.0.1:40213/v2`
- **THEN** the requests go to `http://127.0.0.1:40213/v2`

#### Scenario: The target of the request

- **WHEN** a `Generate` stage of the pipeline of the asset `hero` runs
- **THEN** each request to the fake image service has the header `x-wishem-target` with the ID of the target component of the pipeline of `hero`

## ADDED Requirements

### Requirement: The service bases of a project

The package SHALL hold the type `Services` of Wishem, with a fixed ID in `builtInDefinitions` and the field `image` (a string). It is not a stage type. The package SHALL hold a script of `Services` with no handler and the prop `image`. A stage type of Wishem that calls a service SHALL use its own setting `service` first, then the field of the first enabled `Services` component of the workbench model in the order of the entities, then its default.

#### Scenario: A setting wins

- **WHEN** a `Generate` stage has `service` `http://127.0.0.1:5000/v2`, and a `Services` component has another `image`
- **THEN** the requests go to `http://127.0.0.1:5000/v2`
