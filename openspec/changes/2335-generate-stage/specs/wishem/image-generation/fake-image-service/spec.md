## ADDED Requirements

### Requirement: The fake image service answers the endpoints of the generate stage

The fake image service SHALL answer `POST /v2/generate-image-v2` and `POST /v2/edit-images-v2` as it answers `create-image-pixen`: it needs the key, gives the next known PNG picture, and logs the request with its endpoint and its body. An answer SHALL hold `usage` with `type` `usd` and a fixed `usd`.

#### Scenario: A request with a reference

- **WHEN** a client sends `generate-image-v2` with one reference picture
- **THEN** the answer is `200` with one picture, and the log entry holds the endpoint and the usage description of the reference

### Requirement: The modes of the fake image service for the generate stage

The service SHALL have these modes, each by an option of `startFakeImageService` and of the bin: `plain` (the picture is plain base64 with `format`), `job` (the answer is `202` with `background_job_id`, and `GET /v2/background-jobs/<id>` gives `processing` a set number of times and then `completed` with the picture), `fail-at` (the request with that number gets `500`), and `hold` (a request waits until the test releases it).

#### Scenario: A background job

- **WHEN** the mode is `job` with two reads of `processing`, and a client sends a request and reads the job three times
- **THEN** the third read gives `completed` with one picture

#### Scenario: The third request fails

- **WHEN** the mode is `fail-at` 3
- **THEN** the first two requests get `200`, and the third gets `500`
