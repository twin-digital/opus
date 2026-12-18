# @thrashplay/wishem-fake-image-service

A local HTTP service that stands in for PixelLab in the tests of Wishem and in test guides. It listens on `127.0.0.1`, needs a key, gives known PNG files, and logs each request. No test calls a real image service. The package is private.

## API

```ts
import {
  startFakeImageService,
  FAKE_PNG,
  FAKE_PNG_HASH,
  FAKE_PNG_SIZE,
  FAKE_PNGS,
  FAKE_PNG_HASHES,
  FAKE_IMAGE_PATH,
  FAKE_GENERATE_PATH,
  FAKE_EDIT_PATH,
  FAKE_JOBS_PATH,
  FAKE_ANIMATE_PATH,
  FAKE_TILESET_PATH,
  FAKE_TILESETS_PATH,
} from '@thrashplay/wishem-fake-image-service'

const service = await startFakeImageService({ key: 'fake-key-5f2c' })
// service.url is http://127.0.0.1:<port>
await service.close()
```

- `startFakeImageService({ key, port?, images?, plain?, job?, pictures?, frames?, dropTile?, jobEnd?, failAt?, hold?, onLog? })`: starts the service. An empty key rejects with `The key of the fake image service is empty.`. The default port 0 gives a free port. `onLog` is called once for each entry, with its final status.
- `FAKE_IMAGE_PATH`, `FAKE_GENERATE_PATH`, `FAKE_EDIT_PATH`: `/v2/create-image-pixen`, `/v2/generate-image-v2`, `/v2/edit-images-v2`, the paths of the image requests.
- `FAKE_JOBS_PATH`: `/v2/background-jobs`. The read of a job is `GET /v2/background-jobs/<id>`.
- `FAKE_ANIMATE_PATH`, `FAKE_TILESET_PATH`: `/v2/animate-with-text-v3` and `/v2/create-tileset`. Both always answer 202 with a job, as the real service does, with no `job` option needed. The first `job` reads (default 0) give `processing`.
- `FAKE_TILESETS_PATH`: `/v2/tilesets`. The read of a tileset is `GET /v2/tilesets/<id>`.
- `FAKE_PNG`, `FAKE_PNG_HASH`, `FAKE_PNG_SIZE`: the known PNG (32 by 32 pixels, RGBA, an opaque square `#3b82f6` on a transparent background), its hash (`sha256-` and the hexadecimal SHA-256), and its size. The requested size does not change the PNG.
- `images`: `same` (default) gives `FAKE_PNG` for each request. `sequence` gives the files of `FAKE_PNGS` in order, then starts again. Only a request that gets an image uses a file, in the order of arrival. A held request that the client stops also uses its file.
- `pictures`: with the mode `job`, a completed job holds this number of pictures in `last_response.images` (default 1). Each picture uses the next file of `images`, so a job of more than 8 pictures starts the files again.
- `frames`: a completed animate job holds this number of pictures in `last_response.images` (default 4). Each picture uses the next file of `images`.
- `dropTile`: the index of a corner pattern that a tileset leaves out (NW 8, NE 4, SW 2, SE 1; a set bit is upper). The default leaves out none.
- `jobEnd`: `failed` ends each job of an animate or tileset request as `{"status":"failed","error":"..."}`. The default is `completed`. A job of an image request does not change.
- `FAKE_PNGS`, `FAKE_PNG_HASHES`: 8 PNG files and their hashes at the same indexes. Each file has the square of `FAKE_PNG` in one color: `#3b82f6`, `#ef4444`, `#22c55e`, `#eab308`, `#a855f7`, `#f97316`, `#06b6d4`, `#ec4899`. The first file is `FAKE_PNG`.

## The modes

| Mode      | API option | Bin option      | Effect                                                                                                                                                                                                                                                                                                             |
| --------- | ---------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `plain`   | `plain`    | `--plain`       | `image` is `{"type":"base64","base64":"<data>","format":"png"}`.                                                                                                                                                                                                                                                   |
| `job`     | `job: <n>` | `--job <n>`     | An image request gets 202 `{"background_job_id":"<id>"}`. The first `n` reads of the job give `{"status":"processing"}`. Each later read gives `{"status":"completed","usage":...,"last_response":{"images":[{"type":"base64","width":32,"height":32,"base64":"<plain base64>"}]}}`, as the real service gives it. |
| `fail-at` | `failAt`   | `--fail-at <n>` | The request with `seq` `n` gets 500 `{}`, when it passes the checks. A job read is also a request with a `seq`.                                                                                                                                                                                                    |
| `hold`    | `hold`     | `--hold`        | The service starts as after `hold()`: each request waits. `release()` sends the waiting responses and turns the mode off. `release()` and then `hold()` lets the waiting requests through and holds the next one. The bin has no release control.                                                                  |

The modes combine.

## The animate and tileset endpoints

- `POST /v2/animate-with-text-v3`: 202 `{"background_job_id":"<id>"}`. The completed job gives `frames` pictures in `last_response.images`. The body needs `first_frame.base64` and `action` (a string with at least one character), else 422 with the first problem. The service checks no other key.
- `POST /v2/create-tileset`: 202 `{"background_job_id":"<id>","tileset_id":"<id>"}`. The body needs `lower_description` and `upper_description`, else 422. The completed job has an empty `last_response`.
- `GET /v2/tilesets/<id>`: 200 `{"tileset":{"total_tiles":16,"tile_size":{"width":32,"height":32},"tiles":[{"id","name","corners","image":{"type":"base64","base64":"<plain base64>","format":"png"}}]},"metadata":{}}`. The tiles are the 16 corner patterns in index order, less `dropTile`. `corners` has `NW`, `NE`, `SW`, and `SE`, each `lower` or `upper`. `tile_size` is the `tile_size` of the request (default 32 by 32). Each tile uses the next file of `images`. An unknown id gives 404.
- A read of a tileset is a request with a `seq`: `fail-at`, `failNext`, and `hold` apply to it.

## The order of the checks

For each request the service reads the body (at most 1 MiB is kept), logs it, and then decides the status in this order:

1. The path is not an image path, not a job path, and not a tileset path: 404 `{"detail":"Not Found"}`.
2. The method is not `POST` for an image path, or not `GET` for a job path or a tileset path: 405 `{"detail":"Method Not Allowed"}`.
3. The body is larger than 1 MiB: 413 `{"detail":"Request too large"}`. The service reads and discards the rest of the body and sends `connection: close`, so the client gets the status and no reset.
4. The header `Authorization: Bearer <key>` is missing or wrong: 401 `{"detail":"Invalid API token"}`.
5. The path is `/v2/create-image-pixen` and the body is not valid: 422 `{"detail":[{"loc":[...],"msg":"...","type":"..."}]}` with the first problem only. The path `/v2/animate-with-text-v3` and `/v2/create-tileset` check only their required keys (above). The service does not check the body of `generate-image-v2` or `edit-images-v2`.
6. The job of a job path, or the tileset of a tileset path, does not exist: 404 `{"detail":"Not Found"}`.
7. The mode `fail-at` names this request: 500 `{}`.
8. A `failNext` item is waiting: its status and body.
9. Else the answer of the job, of the tileset, or of the request. With no mode, an image request gets 200 `{"usage":{"type":"usd","usd":0.08},"image":{"type":"base64","base64":"data:image/png;base64,<data>"}}`.

A valid body is a JSON object with `description` (a string with at least one character) and `image_size` (`width` and `height`: integers from 16 to 768, multiples of 4, an area of at most 512 by 512, and `width` equal to `height` when a side is below 32). The optional keys are `no_background` (boolean; `true` needs an area of at most 65536) and `seed` (integer or `null`). Each other key gives 422.

## The controls

- `requests()`: copies of the log entries: `seq`, `method`, `path`, `auth` (`ok`, `missing`, or `wrong`), `body`, and `status`. The status is `null` while a response waits, and `aborted` when the client closed first. No entry holds the key.
- `nextRequest()`: resolves with the entry of the first request that arrives after the call.
- `hold()`: each later response waits after its status is decided.
- `release()`: sends each waiting response and turns `hold` off.
- `failNext(status, body)`: the next request that passes the checks up to step 7 gets this status and JSON body. The calls make a queue.
- `close()`: gives each held entry the status `aborted` and one `onLog` call, destroys each open connection, frees the port, and resolves. A second call resolves at once.

## The bin

```text
WISHEM_FAKE_IMAGE_KEY=<key> wishem-fake-image-service [--port <n>] [--log <file>] [--sequence] [--plain] [--job <n>] [--fail-at <n>] [--hold]
```

The bin prints `fake-image-service: listening at <URL>`, appends one JSON line (a log entry) to the log file for each request, and stops with code 0 on `SIGTERM` or `SIGINT`. The option `--sequence` sets `images` to `sequence`. With no key it prints `fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.` on stderr and exits with 2. With a port that is not an integer from 0 to 65535 it exits with 2. It also exits with 2 for a `--job` value that is not an integer of 0 or more, and for a `--fail-at` value that is not an integer of 1 or more. A failed start exits with 1. Build the package first (`pnpm build`).

## The fake model command

The bin `wishem-fake-claude` stands in for the model command (`claude -p`) of the model host in the tests of Wishem. It takes the arguments of the host, counts the files `*.png` of its working folder, and prints one JSON result on stdout:

```json
{"type":"result","is_error":false,"result":"<text>","usage":{"input_tokens":<1000 for each image plus 100>,"output_tokens":50,"cache_creation_input_tokens":0,"cache_read_input_tokens":0}}
```

The tokens of a host are the sum of the four `usage` fields. Set `WISHEM_MODEL_COMMAND` (or the option `command` of the host) to the path of the bin. Build the package first (`pnpm build`).

### The queue: `WISHEM_FAKE_CLAUDE_QUEUE`

The variable names a file with one JSON value for each line. Each run removes the first line and uses it:

- A JSON string is the text of the result, for example `"not json"`.
- An object `{"exit": <code>, "stderr": <text>}` makes the fake write the text and a new line to stderr, print nothing on stdout, and end with the code.

With no variable, a missing file, or an empty file, the text is the default:

- The system text (`--system-prompt`) holds `answer form: leak`: `{"leak": false, "reason": ""}`.
- Else `{"score": <s>, "notes": ["fake note"]}`, where `s` is 40 plus 10 for each image, at most 100.

### The log: `WISHEM_FAKE_CLAUDE_LOG`

The variable names a file. For each run the fake appends one JSON line: `{"model": <the value of --model>, "images": <count>, "system": <sha256 of the system text>}`. The line holds no image data and no system text. The fake also logs a run that ends with an exit entry.

## Example

```text
$ WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log /tmp/fake.log
fake-image-service: listening at http://127.0.0.1:39215
$ curl -s -X POST http://127.0.0.1:39215/v2/create-image-pixen -H 'Authorization: Bearer fake-key-5f2c' -H 'content-type: application/json' -d '{"description":"a green slime","image_size":{"width":64,"height":64},"no_background":true}'
{"usage":{"type":"usd","usd":0.08},"image":{"type":"base64","base64":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAg..."}}
$ curl -s -X POST http://127.0.0.1:39215/v2/create-image-pixen -H 'content-type: application/json' -d '{"description":"a green slime","image_size":{"width":64,"height":64}}'
{"detail":"Invalid API token"}
```
