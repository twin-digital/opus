# Spec Delta

## MODIFIED Requirements

### Requirement: The fake image service refuses other paths and methods

The service SHALL give 404 for each path other than `/v2/create-image-pixen`, `/v2/generate-image-v2`, `/v2/edit-images-v2`, `/v2/background-jobs/<id>`, and `/v1/messages`, and for a job ID that it did not give. It SHALL give 405 for a method other than `POST` on the three image paths and on `/v1/messages`, and for a method other than `GET` on a job path. A body larger than 1 MiB SHALL give 413 with `{"detail":"Request too large"}`; for `/v1/messages` the limit SHALL be 16 MiB. For that body the service SHALL read and discard the rest of the body and SHALL send `connection: close`, so that the client gets the status. Each of these SHALL be logged.

#### Scenario: Another path or method

- **WHEN** a client sends `POST /v2/create-image-pixflux` with the key, and then `GET /v2/create-image-pixen` with the key
- **THEN** the first status is 404, the second status is 405, and the log holds two entries

#### Scenario: A body larger than 1 MiB

- **WHEN** a client sends with the key a body of 1 MiB and one byte
- **THEN** the client gets the status 413 and the body `{"detail":"Request too large"}` with no network error, and the log entry has `body` `null` and the status 413

#### Scenario: A job that the service did not give

- **WHEN** a client sends `GET /v2/background-jobs/fake-job-99` with the key
- **THEN** the status is 404, and the log holds the entry

## ADDED Requirements

### Requirement: The fake image service answers the messages path of a model service

`POST /v1/messages` SHALL need the key in the header `x-api-key`; with no key or a wrong key it SHALL give 401. A valid request SHALL give 200 with one `text` block and `usage` (`input_tokens` 1000 for each image plus 100, `output_tokens` 50). The text SHALL come from the first entry of the answer queue of the test, or else from the default: for a request whose system text holds `answer form: leak`, `{"leak": false, "reason": ""}`; else `{"score": <s>, "notes": ["fake note"]}`, where `s` is 40 plus the count of images times 10, at most 100. The log entry SHALL hold the count of images and the model, and SHALL NOT hold the image data or the system text.

#### Scenario: A queue of answers

- **WHEN** a test puts `not json` and `{"score": 80, "notes": []}` in the queue, and sends three valid requests with one image each
- **THEN** the texts are `not json`, `{"score": 80, "notes": []}`, and `{"score": 50, "notes": ["fake note"]}`

#### Scenario: No key

- **WHEN** a client sends `POST /v1/messages` with no `x-api-key`
- **THEN** the status is 401, and the log holds the entry
