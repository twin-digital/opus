## ADDED Requirements

### Requirement: The fake image service answers the endpoints of the generate stage

The fake image service SHALL answer `POST /v2/generate-image-v2` and `POST /v2/edit-images-v2` as it answers `create-image-pixen`: it needs the key, gives the next known PNG picture, and logs the request with its endpoint and its body. An answer SHALL hold `usage` with `type` `usd` and a fixed `usd`.

#### Scenario: A request with a reference

- **WHEN** a client sends `generate-image-v2` with one reference picture
- **THEN** the answer is `200` with one picture, and the log entry holds the endpoint and the usage description of the reference

### Requirement: The modes of the fake image service for the generate stage

The service SHALL have these modes, each by an option of `startFakeImageService` and of the bin: `plain` (the picture is plain base64 with `format`), `job` (the answer is `202` with `background_job_id`, and `GET /v2/background-jobs/<id>` gives `processing` a set number of times and then `completed` with the picture), `fail-at` (the request with that number gets `500`), and `hold` (a request waits until the test releases it). The option `pictures` of the mode `job` SHALL set the number of pictures of a completed job (default 1).

#### Scenario: A background job

- **WHEN** the mode is `job` with two reads of `processing`, and a client sends a request and reads the job three times
- **THEN** the third read gives `completed` with one picture

#### Scenario: A job with many pictures

- **WHEN** the mode is `job` and the option `pictures` is 16, and a client reads the completed job
- **THEN** `last_response.images` holds 16 pictures

#### Scenario: The third request fails

- **WHEN** the mode is `fail-at` 3
- **THEN** the first two requests get `200`, and the third gets `500`

## MODIFIED Requirements

### Requirement: A valid request gives the known PNG

For `POST /v2/create-image-pixen`, `POST /v2/generate-image-v2`, and `POST /v2/edit-images-v2` with the key and a valid body, the service SHALL give the status 200 and the JSON body `{"usage":{"type":"usd","usd":0.08},"image":{"type":"base64","base64":"data:image/png;base64,<data>"}}`. The data SHALL be the base64 of a known PNG. In the mode `plain`, `image` SHALL be `{"type":"base64","base64":"<data>","format":"png"}`. In the mode `job`, the answer SHALL be the status 202 with `background_job_id`, and the completed job SHALL hold `usage` and `last_response` with `images`: a list with one picture `{"type":"base64","width":32,"height":32,"base64":"<data>"}` with plain base64 and no `format`, as the real service gives it.

#### Scenario: The known PNG

- **WHEN** a client sends a valid request with the key, `image_size` `{"width":64,"height":64}`, and `no_background` `true`
- **THEN** the status is 200, the decoded data equals the exported known PNG, its hash is the exported hash, and its size is 32 by 32 pixels

#### Scenario: The fixed price

- **WHEN** a client sends a valid request with the key to `generate-image-v2`
- **THEN** the status is 200, and `usage` is `{"type":"usd","usd":0.08}`

### Requirement: The fake image service checks the body like PixelLab

A valid body of `POST /v2/create-image-pixen` SHALL be a JSON object with `description` (a string that is not empty) and `image_size` (`width` and `height`: integers from 16 to 768 and multiples of 4, an area of at most 512 by 512, and `width` equal to `height` when a side is below 32). The service SHALL also accept the optional keys `no_background` (boolean; `true` needs an area of at most 65,536 pixels) and `seed` (integer or null), and no other key. A different body to `create-image-pixen` SHALL give 422. The service SHALL NOT check the body of `generate-image-v2` and `edit-images-v2`.

#### Scenario: A body that is not valid

- **WHEN** a client sends with the key a body with `image_size` `{"width":1000,"height":64}`, or `{"width":62,"height":64}`, or with `no_background` `true` and `image_size` `{"width":300,"height":300}`, or with no `description`, or with the key `style`, or text that is not JSON
- **THEN** the status is 422, the body is a JSON object whose `detail` is a list with one object that has `loc`, `msg`, and `type` and names the key or the problem, and no image is given

### Requirement: The fake image service refuses other paths and methods

The service SHALL give 404 for each path other than `/v2/create-image-pixen`, `/v2/generate-image-v2`, `/v2/edit-images-v2`, and `/v2/background-jobs/<id>`, and for a job ID that it did not give. It SHALL give 405 for a method other than `POST` on the three image paths, and for a method other than `GET` on a job path. A body larger than 1 MiB SHALL give 413 with `{"detail":"Request too large"}`. For that body the service SHALL read and discard the rest of the body and SHALL send `connection: close`, so that the client gets the status. Each of these SHALL be logged.

#### Scenario: Another path or method

- **WHEN** a client sends `POST /v2/create-image-pixflux` with the key, and then `GET /v2/create-image-pixen` with the key
- **THEN** the first status is 404, the second status is 405, and the log holds two entries

#### Scenario: A body larger than 1 MiB

- **WHEN** a client sends with the key a body of 1 MiB and one byte
- **THEN** the client gets the status 413 and the body `{"detail":"Request too large"}` with no network error, and the log entry has `body` `null` and the status 413

#### Scenario: A job that the service did not give

- **WHEN** a client sends `GET /v2/background-jobs/fake-job-99` with the key
- **THEN** the status is 404, and the log holds the entry
