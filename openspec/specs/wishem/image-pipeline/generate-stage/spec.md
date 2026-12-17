# wishem/image-pipeline/generate-stage Specification

## Purpose

TBD - created by archiving change 2335-generate-stage. Update Purpose after archive.

## Requirements

### Requirement: The stage type Generate comes with Wishem

The package `@thrashplay/wishem-image-pipeline` SHALL hold the stage type `Generate` with a fixed ID, the action `Generate`, the reference setting `references`, and the declared secret `pixellab`, which makes it a stage that costs money. Its settings SHALL be `prompt`, `width`, `height`, `count`, `references`, `transparent`, and `service`. The reconciler SHALL never start it.

#### Scenario: A changed prompt

- **WHEN** a person changes the prompt of a `Generate` stage
- **THEN** the stage is out of date, and no task starts

#### Scenario: A start that is not an action of a person

- **WHEN** a port with the source `reconciler` sends `update/send` with the event `run` to a `Generate` stage
- **THEN** the hub refuses the input, and the service gets no request

#### Scenario: A restart during a run

- **WHEN** the task of a `Generate` stage worked, and a person stops and starts the workbench
- **THEN** the stage is out of date, and no task starts

#### Scenario: A project of before this change

- **WHEN** a person starts the workbench on a project with no definition of `Generate`
- **THEN** the start adds the definition, and `Add step` lists `Generate`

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

### Requirement: The values of a run are checked before the first request

A run SHALL fail before the first request, with no cost, for a `count` that is not an integer from 1 to 8 (`The number of pictures is not an integer from 1 to 8.`), for a size that breaks the size rule of the topic `pixellab`, for more than 4 references, and for an empty prompt in a run that is not a refine (`The prompt is empty.`). With an empty size, the run SHALL use 64 by 64 pixels.

#### Scenario: An empty prompt

- **WHEN** a person runs a `Generate` stage with no prompt
- **THEN** the task fails with `The prompt is empty.`, and the service gets no request

#### Scenario: A size that is not a multiple of 4

- **WHEN** a person runs a `Generate` stage with the size 30 by 64
- **THEN** the task fails with `The size is not valid: each side is from 32 to 400 and a multiple of 4, and the area is at most 65,536 pixels.`, and the service gets no request

#### Scenario: An empty size

- **WHEN** the stage has no size, and the pipeline has the size 32 by 32
- **THEN** each request asks for 64 by 64 pixels, and the active picture is 32 by 32 pixels

### Requirement: A background job

For an answer with `background_job_id`, the run SHALL read `background-jobs/<id>` of the service each 5 seconds until the status is `completed` or `failed`, and SHALL take the pictures of the completed job. A failed job SHALL be a failed request.

#### Scenario: A job that completes at the third read

- **WHEN** the fake service answers `202` with a job ID, then `processing` two times, then `completed` with one picture
- **THEN** the run has that picture, and the service got three reads of the job

### Requirement: Each picture holds what made it

Each new picture of a run SHALL have the notes `prompt` (the prompt, or the instructions of a refine), `references` (the names of the references that the request sent, when there are any), `from` (the labels of the pictures of a refine), and `price` (when the answer gives one).

#### Scenario: A picture with a reference

- **WHEN** a run with the prompt `a red ship` and the reference `hero` makes a picture, and the answer has `usage.usd` `0.08`
- **THEN** the picture has the notes `prompt` `a red ship`, `references` `hero`, and `price` `0.08`

### Requirement: A refine makes new pictures from selected results

A run with the value `refine` SHALL be a refine. `refine` SHALL hold labels of pictures of `runs` of the stage, one label on each line. The run SHALL send the pictures and the value `instructions` to `edit-images-v2`. The request SHALL hold no reference. A label that names no picture SHALL fail the run with `The picture <label> is not a result of this stage.`, and empty instructions SHALL fail it with `The instructions are empty.`, each before the first request.

#### Scenario: A refine of one result

- **WHEN** a person runs the stage with `refine` `Generate 1.2` and `instructions` `longer wings`
- **THEN** the request goes to `edit-images-v2` with the picture `Generate 1.2`, and the new picture has the note `from` `Generate 1.2`

#### Scenario: A refine of a stage with a reference

- **WHEN** the stage has a reference, and a person refines `Generate 1.2`
- **THEN** the request holds no reference, and the new picture has no note `references`

#### Scenario: The output after a refine

- **WHEN** the refine makes one picture
- **THEN** `output` holds that one picture, and `runs` holds each earlier picture and the new picture

### Requirement: A run keeps the pictures that it has

A request that fails after the run has one picture or more SHALL end the run with these pictures and the problem `<n> of <count> pictures were made: <error>`. A stop and the time limit SHALL end the run in the same way, with the error `The task was stopped.` or the text of the time limit. A request that fails with no picture SHALL fail the task.

#### Scenario: The third request fails

- **WHEN** the fake service answers the third of four requests with `500`
- **THEN** the task is `idle`, `output` holds two pictures, `problem` is `2 of 4 pictures were made: The service answered 500.`, and `spent` holds the price of two pictures

#### Scenario: A stop after two pictures

- **WHEN** a person stops the run after the second picture
- **THEN** `output` holds two pictures, and `problem` is `2 of 4 pictures were made: The task was stopped.`

#### Scenario: A refused request gives its reason

- **WHEN** the service answers the first request with `422` and `detail` `[{"msg":"description too long"}]`
- **THEN** the task is `failed` with `The service answered 422: [{"msg":"description too long"}]`

#### Scenario: The first request fails

- **WHEN** the service answers the first request with `401`
- **THEN** the task is `failed` with `The service answered 401.`, and no field of the stage changes

### Requirement: The progress of a run

The run SHALL call `progress` before each request and at each read of a job, with `Picture <k> of <count>, <seconds> s`.

#### Scenario: The second picture

- **WHEN** the run starts its second request of four, 37 seconds after its start
- **THEN** the entry of the task shows `Picture 2 of 4, 37 s`

### Requirement: The view of Generate

The view SHALL have the fields `Prompt`, `Width`, `Height`, `Number of pictures`, and `Transparent background`, and the price line. Its part `Refine` SHALL show the pictures of `runs`, each with the check box `Refine from <label>`, the field `Instructions`, and the button `Refine`, which sends the event `run` with `refine` and `instructions`. `Refine` SHALL be disabled with no selected picture or no instructions. The view file SHALL pass the check of a project view.

#### Scenario: A refine from the view

- **WHEN** the designer sets `Refine from Generate 1.2`, types `longer wings`, and presses `Refine`
- **THEN** the hub records `update/send` with the event `run` and the values `refine` `Generate 1.2` and `instructions` `longer wings`

#### Scenario: A field of the view

- **WHEN** the designer types a prompt and leaves the field
- **THEN** the hub records one `store/set-field` input for the setting `prompt`

### Requirement: Generate more adds one batch

The view SHALL show the button `Generate more` when the output of the stage holds a picture. The button SHALL send the event `run` with `add` `true`. The new pictures SHALL be added to the output, and each stage with `each` after the stage SHALL work only on the new pictures.

#### Scenario: Three rounds through a filter

- **WHEN** a pipeline has a `Generate` stage with `count` 4, a filter stage with `each` that passes one picture of each batch, and no other stage, and a person presses `Generate` and then `Generate more` two times
- **THEN** the output of `Generate` holds twelve pictures, the output of the filter holds three pictures, `make` of the filter got four pictures in each of its three runs, and the service got twelve requests

### Requirement: The panel says when the key is missing

When the secret store does not hold a declared secret of the stage type of the selected stage, the panel SHALL show the callout `<type> needs the key <name>. Add it in Settings.`, and the run button SHALL be disabled.

#### Scenario: No key

- **WHEN** the secret store has no `pixellab`, and the designer selects a `Generate` stage
- **THEN** the panel shows `Generate needs the key pixellab. Add it in Settings.`, and `Generate` is disabled

### Requirement: The service bases of a project

The package SHALL hold the type `Services` of Wishem, with a fixed ID in `builtInDefinitions` and the field `image` (a string). It is not a stage type. The package SHALL hold a script of `Services` with no handler and the prop `image`. A stage type of Wishem that calls a service SHALL use its own setting `service` first, then the field of the first enabled `Services` component of the workbench model in the order of the entities, then its default.

#### Scenario: A setting wins

- **WHEN** a `Generate` stage has `service` `http://127.0.0.1:5000/v2`, and a `Services` component has another `image`
- **THEN** the requests go to `http://127.0.0.1:5000/v2`
