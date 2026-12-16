# wishem/image-generation/fake-image-service Specification

## Purpose

Defines the fake image service: a local HTTP service that stands in for PixelLab in the automatic tests and in a test guide. It needs a key, returns known PNG files, and logs each request, so that no test calls a real image service.

## Requirements

### Requirement: The fake image service listens on the loopback address

The package `@thrashplay/wishem-fake-image-service` SHALL start the service on `127.0.0.1`. The port SHALL be 0 (a free port) when the caller gives no port. The service SHALL give its base URL `http://127.0.0.1:<port>`. The caller SHALL give the key. A start with an empty key SHALL fail.

#### Scenario: A start with no port

- **WHEN** a test starts the service with the key `test-key` and no port
- **THEN** the service listens on `127.0.0.1` at a port that is not 0, and its URL is `http://127.0.0.1:<that port>`

#### Scenario: A start with an empty key

- **WHEN** a test starts the service with the key `""`
- **THEN** the start fails with the message `The key of the fake image service is empty.`, and no port is open

### Requirement: A request to the fake image service needs the key

The service SHALL accept a request only with the header `Authorization: Bearer <key>` that holds the key of the start. For a request with no such header, or with a different key, it SHALL give the status 401 with the JSON body `{"detail":"Invalid API token"}`, and SHALL NOT give an image.

#### Scenario: No key

- **WHEN** a client sends `POST /v2/create-image-pixen` with a valid body and no `Authorization` header
- **THEN** the status is 401, the body is `{"detail":"Invalid API token"}`, and the log entry of the request has `auth` `missing`

#### Scenario: A wrong key

- **WHEN** a client sends the same request with `Authorization: Bearer other-key`
- **THEN** the status is 401, and the log entry has `auth` `wrong`

### Requirement: A valid request gives the known PNG

For `POST /v2/create-image-pixen`, `POST /v2/generate-image-v2`, and `POST /v2/edit-images-v2` with the key and a valid body, the service SHALL give the status 200 and the JSON body `{"usage":{"type":"usd","usd":0.08},"image":{"type":"base64","base64":"data:image/png;base64,<data>"}}`. The data SHALL be the base64 of a known PNG. In the mode `plain`, `image` SHALL be `{"type":"base64","base64":"<data>","format":"png"}`. In the mode `job`, the answer SHALL be the status 202 with `background_job_id`, and the completed job SHALL hold `usage` and `last_response` with `images`: a list with one picture `{"type":"base64","width":32,"height":32,"base64":"<data>"}` with plain base64 and no `format`, as the real service gives it.

#### Scenario: The known PNG

- **WHEN** a client sends a valid request with the key, `image_size` `{"width":64,"height":64}`, and `no_background` `true`
- **THEN** the status is 200, the decoded data equals the exported known PNG, its hash is the exported hash, and its size is 32 by 32 pixels

#### Scenario: The fixed price

- **WHEN** a client sends a valid request with the key to `generate-image-v2`
- **THEN** the status is 200, and `usage` is `{"type":"usd","usd":0.08}`

### Requirement: The mode of the images selects the known PNG

With `images` `same` (the default), the data SHALL be `FAKE_PNG`, the same bytes for each request and each size. With `images` `sequence`, the data SHALL be the files of `FAKE_PNGS` in order, then again from the first file. Only a request that gets an image SHALL use a file, in the order of arrival. A held request that the client stops SHALL also use its file.

#### Scenario: A batch in the mode sequence

- **WHEN** a test starts the service with `images` `sequence` and a client sends 10 valid requests with the key
- **THEN** the decoded data of request n equals `FAKE_PNGS[(n-1) % 8]`

### Requirement: The fake image service checks the body like PixelLab

A valid body of `POST /v2/create-image-pixen` SHALL be a JSON object with `description` (a string that is not empty) and `image_size` (`width` and `height`: integers from 16 to 768 and multiples of 4, an area of at most 512 by 512, and `width` equal to `height` when a side is below 32). The service SHALL also accept the optional keys `no_background` (boolean; `true` needs an area of at most 65,536 pixels) and `seed` (integer or null), and no other key. A different body to `create-image-pixen` SHALL give 422. The service SHALL NOT check the body of `generate-image-v2` and `edit-images-v2`.

#### Scenario: A body that is not valid

- **WHEN** a client sends with the key a body with `image_size` `{"width":1000,"height":64}`, or `{"width":62,"height":64}`, or with `no_background` `true` and `image_size` `{"width":300,"height":300}`, or with no `description`, or with the key `style`, or text that is not JSON
- **THEN** the status is 422, the body is a JSON object whose `detail` is a list with one object that has `loc`, `msg`, and `type` and names the key or the problem, and no image is given

### Requirement: A 422 body has the form of FastAPI

The body of a 422 SHALL be `{"detail":[{"loc":[...],"msg":"<text>","type":"<type>"}]}` with the first problem only.

#### Scenario: A first problem only

- **WHEN** a client sends with the key a body with no `description` and the key `style`
- **THEN** the `detail` list has one object, with `loc` `["body","description"]` and `type` `missing`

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

### Requirement: The fake image service logs each request

The service SHALL log each request in the order of arrival: a sequence number from 1, the method, the path, `auth` (`ok`, `missing`, or `wrong`), the parsed JSON body (or the text, or `null`), and the status (`null` while the response waits, or `aborted` when the client closed the request). The log SHALL NOT hold the key.

#### Scenario: The log of three requests

- **WHEN** a client sends a valid request with the key, one with a wrong key, and one with no key
- **THEN** the log has three entries with the sequence numbers 1, 2, 3, `auth` `ok`, `wrong`, `missing`, the statuses 200, 401, 401, and the body of each request

#### Scenario: The key is not in the log

- **WHEN** the key of the start is `fake-key-5f2c` and a client sends a request with that key and one with the key `other-key-91ab`
- **THEN** no text of the log, and no line that the bin prints or writes, holds `fake-key-5f2c` or `other-key-91ab`

### Requirement: A test can hold the responses and wait for a request

The service SHALL give a test these controls: `hold()` makes each later response wait, `release()` sends each waiting response, and `nextRequest()` gives a promise that resolves with the log entry of the next request when it arrives. A request that waits SHALL already be in the log with the status `null`.

#### Scenario: A held response

- **WHEN** a test calls `hold()`, a client sends a valid request, and the promise of `nextRequest()` resolves
- **THEN** the log entry has the status `null` and the client has no response; after `release()`, the client gets the status 200 and the log entry has the status 200

#### Scenario: A client stops a held request

- **WHEN** a test holds the responses, a client sends a valid request with an abort signal, and aborts it after the promise of `nextRequest()` resolves
- **THEN** the log entry gets the status `aborted`, and a later `release()` sends nothing for it

### Requirement: A test can make the next response an error

The service SHALL give a test the control `failNext(status, body)`. The next request that has the key and a valid body SHALL get that status and that JSON body in place of the image. Each later request SHALL get the image again.

#### Scenario: One error

- **WHEN** a test calls `failNext(529, { detail: 'Rate limit exceeded' })`, and a client sends two valid requests with the key
- **THEN** the first status is 529 with the body `{"detail":"Rate limit exceeded"}`, and the second status is 200 with the known PNG

### Requirement: The close of the fake image service leaves nothing open

`close()` SHALL give each held request the status `aborted` and one log call, end each open connection, free the port, and resolve. A second call of `close()` SHALL resolve with no error.

#### Scenario: A close with a held request

- **WHEN** a test holds the responses, a client sends a request, and the test calls `close()`
- **THEN** `close()` resolves, the log entry of the held request has the status `aborted` and `onLog` was called once for it, the request of the client fails with a network error, and a new connection to the port is refused

### Requirement: The bin starts the fake image service in a process

The bin `wishem-fake-image-service` SHALL read the key from the variable `WISHEM_FAKE_IMAGE_KEY`, take `--port <n>` (default 0), `--log <file>`, and `--sequence` (sets `images` to `sequence`), print `fake-image-service: listening at <URL>` when it listens, write one JSON line for each request to the log file (each line is on disk before the process exits), and stop with code 0 on `SIGTERM` or `SIGINT`.

#### Scenario: A run of the bin

- **WHEN** a test starts the bin with `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c`, `--log <file>`, and no port, sends a valid request with the key and one with no key, and then sends `SIGTERM`
- **THEN** the bin prints the line with the URL, the log file holds two JSON lines with the statuses 200 and 401, and the process ends with code 0

#### Scenario: The bin with no key

- **WHEN** a test starts the bin with no `WISHEM_FAKE_IMAGE_KEY`
- **THEN** the bin prints `fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.` on stderr and ends with code 2, and opens no port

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

### Requirement: The fake model command

The package SHALL have the bin `wishem-fake-claude`. It SHALL take the arguments of the model host (`wishem/update/task-model`), count the files `*.png` of its working folder, and print one JSON result `{"type": "result", "is_error": false, "result": <text>, "usage": {"input_tokens": <1000 for each image plus 100>, "output_tokens": 50, "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0}}`. The text SHALL come from the first entry of the queue file that `WISHEM_FAKE_CLAUDE_QUEUE` names (one JSON string for each line; the fake removes the line), or else from the default: for a system text that holds `answer form: leak`, `{"leak": false, "reason": ""}`; else `{"score": <s>, "notes": ["fake note"]}`, where `s` is 40 plus the count of images times 10, at most 100. A queue entry `{"exit": <code>, "stderr": <text>}` SHALL make the fake write the text to stderr and end with the code. When `WISHEM_FAKE_CLAUDE_LOG` names a file, the fake SHALL append one JSON line for each run with the model, the count of images, and the sha256 of the system text, and with no image data and no system text.

#### Scenario: A queue of answers

- **WHEN** a test puts `not json` and `{"score": 80, "notes": []}` in the queue, and runs the fake three times with one image each
- **THEN** the texts are `not json`, `{"score": 80, "notes": []}`, and `{"score": 50, "notes": ["fake note"]}`

#### Scenario: An exit of the queue

- **WHEN** the queue holds `{"exit": 3, "stderr": "The time of the run ended."}`
- **THEN** the fake writes the text to stderr and ends with exit code 3
