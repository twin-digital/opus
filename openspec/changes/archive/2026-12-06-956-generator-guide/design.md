# Design

## Context

See `proposal.md` for the reason. The brief of #954 gives the decisions of the owner. `design-record.md` holds the alternatives, the research of PixelLab, and the split of #956.

Facts of `main` (7045790f): no Wishem package starts a local HTTP service that stands in for an outside service. The guide has seven topics (`agent/guide/`). `listGuideTopics` sorts the names, so a new file adds a topic with no change to code. Three tests hold the list of topics: `agent/src/guide-topics.test.ts` (`TOPICS`), `workbench-app/src/call-tools.guide.test.ts` (the text of an unknown topic), and the spec `wishem/agent/guide`. `docs-check/src/wishem-dependencies.test.ts` fails when `@thrashplay/wishem` does not depend on a Wishem package. `render.mjs --check` fails when a package has no layer, no row in the table, or is not a development dependency of `docs-check`.

## Goals / Non-Goals

**Goals:**

- One fake image service that serves the automatic tests of this change, of #1258, and of the task runner of #949, with no change. A person who runs the bin cannot hold a response, so a person-run step of the test guide of #948 that needs a held response uses the in-process service.
- One guide topic with the facts of PixelLab that the agent needs to write the call, each with its source and date.

**Non-Goals:**

- The topic `generators`, its example, and its tests (#1258).
- Task handlers, secrets, and the task runner (#949, #950, #951, #952). This change writes no code for their tests.
- A call of the real PixelLab API, and a second service.

## Decisions

### D1: A package of its own, with the request form of PixelLab

The fake service is the package `@thrashplay/wishem-fake-image-service` (folder `nodejs/wishem/fake-image-service`). Its tests and the tests of `agent`, of `update` or `construct-manager` (#949), and of `workbench-app` can each use it as a development dependency. It accepts the request form of PixelLab, so the code that the agent writes for the fake service and for PixelLab differs only in the base URL and the key.

### D2: The order of the checks

For each request, the service reads the body (it keeps at most 1 MiB), adds the log entry, and then decides the status in this order: path not `/v2/create-image-pixen` → 404 `{"detail":"Not Found"}`; method not `POST` → 405 `{"detail":"Method Not Allowed"}`; body larger than 1 MiB → 413 `{"detail":"Request too large"}` (the body is `null` in the log); key missing or wrong → 401 `{"detail":"Invalid API token"}`; body not valid (D3) → 422; a waiting `failNext` → its status and body; else 200 with the known PNG. When `hold()` is on, each response waits after its status is decided. Each body is JSON with `content-type: application/json`. For a body over 1 MiB the service reads and discards the rest of the body, then sends 413 with `connection: close`, so that the client gets the status and no reset.

### D3: The check of the body

The body is JSON text of an object. `description` is a string with at least one character. `image_size` is an object with exactly `width` and `height`, each an integer from 16 to 768 and a multiple of 4, with `width * height` at most 262144 (512 by 512), and with `width` equal to `height` when a side is below 32. The optional keys are `no_background` (boolean; `true` needs `width * height` at most 65536) and `seed` (integer or `null`). Each other key gives 422. The fake service accepts only the keys that the topic tells the agent to use: `description`, `image_size`, `no_background`, and `seed`. PixelLab accepts more keys (see "PixelLab facts").

The body of a 422 has the form of FastAPI: `{"detail":[{"loc":[...],"msg":"<text>","type":"<type>"}]}` with the first problem only, in this order:

| Problem               | `loc`                                                                                               | `msg`                            | `type`                  |
| --------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------- | ----------------------- |
| Not JSON              | `["body"]`                                                                                          | `Body is not JSON.`              | `json_invalid`          |
| Not an object         | `["body"]`                                                                                          | `Body is not an object.`         | `model_attributes_type` |
| `description` missing | `["body","description"]`                                                                            | `Field required`                 | `missing`               |
| `image_size` missing  | `["body","image_size"]`                                                                             | `Field required`                 | `missing`               |
| A value is not valid  | `["body","image_size","width"]` (or `height`, `description`, `no_background`, `seed`, `image_size`) | `Not a valid value.`             | `value_error`           |
| An unknown key        | `["body","<key>"]`                                                                                  | `Extra inputs are not permitted` | `extra_forbidden`       |

The values are checked in this order: `description`; `image_size` (the object and its keys, `width`, `height`, then the area and the square rule, with `loc` `["body","image_size"]`); `no_background` (the type, then the area); `seed`. An unknown key comes after the values.

The form follows `HTTPValidationError` of other v2 endpoints. The exact `msg` and `type` of `create-image-pixen` are not verified. The topic tells the agent to show `detail` as JSON text when it is not a string.

### D4: The known PNG

`FAKE_PNG` is one constant PNG of 32 by 32 pixels, RGBA with 8 bits for each channel: a transparent background and an opaque square `#3b82f6` from pixel (8, 8) to pixel (23, 23). The source holds it as base64. `FAKE_PNG_HASH` is `sha256-` and the hexadecimal SHA-256 of the bytes (the form of `contentHash` of `host-nodejs`). The size does not follow the request. A test of #1258 can thus show that the size of a result comes from its PNG (D7).

### D5: The log and the controls

Each request gets a log entry when its body is read: `seq` (from 1), `method`, `path`, `auth`, `body`, and `status` `null`. The entry gets its final status when the response is sent, or `aborted` when the client closes the request first. `requests()` gives copies of the entries. `nextRequest()` resolves with the entry of the first request that arrives after the call. `onLog` is called once for each entry with its final status. `failNext` adds to a queue; only a request that passes the checks of D2 up to 422 takes an item. `release()` sends each waiting response that has a client, and turns `hold` off. `close()` gives each held entry the status `aborted` and one `onLog` call, destroys each open connection (`closeAllConnections`), closes the server, and resolves; the next call resolves at once. No entry, line, or message holds the key.

### D6: The bin

`bin/wishem-fake-image-service.js` imports `../dist/cli.js`, as the bin of `command` does. The command reads `WISHEM_FAKE_IMAGE_KEY`, parses `--port` and `--log` with `parseArgs`, starts the service, prints `fake-image-service: listening at <URL>` on stdout, appends one JSON line (the entry of D5) to the log file for each `onLog` with `appendFileSync`, so that no line is lost at the exit, and on `SIGTERM` or `SIGINT` calls `close()` and exits with 0. With no key it prints `fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.` on stderr and exits with 2. With a port that is not an integer from 0 to 65535 it prints `fake-image-service: the port is not correct: <value>.` and exits with 2. A failed start (for example a port in use) prints `fake-image-service: <message>` and exits with 1.

### D7: Decision 1 of #954, the size of an image

A request asks for 64 by 64 pixels by default. Each side is from 32 to 400 pixels and a multiple of 4. The size of a result is the size of its PNG: the byte index of Wishem records `width` and `height` of each image, and a renderer draws the PNG at that size times the `scale` of a use. No field of the image component holds the size, and the push of #954 writes no size field. The range is inside the limits of PixelLab (see "PixelLab facts"). The reasons are in `design-record.md`.

### D8: Decision 2 of #954, a transparent background

A request for a sprite sets `no_background: true`. PixelLab then gives a transparent background, and the topic names no filter. The area of a transparent image is at most 65,536 pixels (256 by 256); PixelLab refuses a larger one. A request for a background image (a floor, a sky) leaves `no_background` out and can use each side up to 400. The price of 64 by 64 pixels is $0.00718. The price with a transparent background is not published (not verified). The reasons are in `design-record.md`.

### D9: The topic pixellab

`agent/guide/pixellab.md` has these sections: the title `# PixelLab` and a summary; "Where the call runs" (a handler has no network and no secret; the call needs a task and a secret of #948; no `ts` example); "The request" (the endpoint, the header, the keys that the agent uses (`description`, `image_size`, `no_background`, `seed`), a time limit of some minutes for the call, one `json` block of a request body: `description`, `image_size` 64 by 64, `no_background` `true`); "The response" (one `json` block with a short base64 text, and the rule to take the PNG bytes from the text after `base64,`); "Errors" (a table of the five statuses, and the body of a 422 as a list in `detail`); "Price"; "Decisions" (D7 and D8, with the reason in one line each); "Facts" (the table of "PixelLab facts", with the URL and the date or `not verified` in each row). The other keys of PixelLab are in one line with the remark that the agent does not send them.

## Interfaces

Package `@thrashplay/wishem-fake-image-service`, entry `src/index.ts`:

```ts
export const FAKE_IMAGE_PATH = '/v2/create-image-pixen'
export const FAKE_PNG: Uint8Array
export const FAKE_PNG_HASH: string // `sha256-${hex}`
export const FAKE_PNG_SIZE: { readonly width: 32; readonly height: 32 }

export type FakeAuth = 'ok' | 'missing' | 'wrong'

export interface FakeRequest {
  readonly seq: number
  readonly method: string
  readonly path: string
  readonly auth: FakeAuth
  readonly body: unknown // parsed JSON, the text when it is not JSON, or null
  readonly status: number | 'aborted' | null
}

export interface FakeImageServiceOptions {
  readonly key: string
  readonly port?: number // default 0
  readonly onLog?: (entry: FakeRequest) => void
}

export interface FakeImageService {
  readonly url: string // http://127.0.0.1:<port>
  readonly port: number
  requests(): readonly FakeRequest[]
  nextRequest(): Promise<FakeRequest>
  hold(): void
  release(): void
  failNext(status: number, body: unknown): void
  close(): Promise<void>
}

export const startFakeImageService: (options: FakeImageServiceOptions) => Promise<FakeImageService>
```

## Data Model

New type: `FakeRequest`. No persisted data.

```mermaid
classDiagram
  class FakeImageService {
    url
    port
    requests()
    nextRequest()
    hold()
    release()
    failNext()
    close()
  }
  class FakeRequest {
    seq
    method
    path
    auth
    body
    status
  }
  FakeImageService "1" --> "0..*" FakeRequest : logs
```

```mermaid
stateDiagram-v2
  [*] --> Waiting: body read, entry logged (status null)
  Waiting --> Sent: response sent (status = code)
  Waiting --> Aborted: client closed first, or close()
  Sent --> [*]
  Aborted --> [*]
```

## The path of a held request

```mermaid
sequenceDiagram
  participant T as Test
  participant S as Fake image service
  participant C as Client (a task later)
  T->>S: hold()
  T->>S: nextRequest()
  C->>S: POST /v2/create-image-pixen (Bearer key)
  S-->>T: entry (status null)
  alt release
    T->>S: release()
    S-->>C: 200, known PNG
  else client aborts
    C->>S: abort
    Note over S: entry status = aborted
  else close
    T->>S: close()
    Note over S: entry status = aborted, one onLog call
    S-->>C: connection destroyed
  end
```

## Failure Modes

| Failure | Behavior | Recovery |
| The given port is in use | `startFakeImageService` rejects; the bin exits with 1 | Use port 0 |
| Empty key, or no `WISHEM_FAKE_IMAGE_KEY` | The start rejects; the bin exits with 2; no port is open | Give the key |
| The client aborts a held request | Status `aborted`; `release()` skips it | None needed |
| `close()` with held requests | Each gets the status `aborted` and one `onLog` call; the connections are destroyed; `close()` resolves | None needed |
| Body over 1 MiB | The rest is discarded; 413 with `connection: close`; logged | Send a smaller body |
| Body not JSON, wrong keys | 422 with a `detail` list; logged | Fix the body |
| Two requests at the same time | Each gets its own entry in the order of arrival; no shared state but the log and the queue of `failNext` | None needed |

Each request is idempotent for the service: it changes only the log, and the next item of the `failNext` queue.

## Examples

A run of the bin (the base64 text is cut here):

```text
$ WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log /tmp/fake.log
fake-image-service: listening at http://127.0.0.1:39215
$ curl -s -X POST http://127.0.0.1:39215/v2/create-image-pixen -H 'Authorization: Bearer fake-key-5f2c' -H 'content-type: application/json' -d '{"description":"a green slime","image_size":{"width":64,"height":64},"no_background":true}'
{"usage":{"type":"usd","usd":0},"image":{"type":"base64","base64":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAg..."}}
$ curl -s -X POST http://127.0.0.1:39215/v2/create-image-pixen -H 'content-type: application/json' -d '{"description":"a green slime","image_size":{"width":64,"height":64}}'
{"detail":"Invalid API token"}
$ cat /tmp/fake.log
{"seq":1,"method":"POST","path":"/v2/create-image-pixen","auth":"ok","body":{"description":"a green slime","image_size":{"width":64,"height":64},"no_background":true},"status":200}
{"seq":2,"method":"POST","path":"/v2/create-image-pixen","auth":"missing","body":{"description":"a green slime","image_size":{"width":64,"height":64}},"status":401}
$ WISHEM_FAKE_IMAGE_KEY= node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js
fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.
```

## PixelLab facts

Each fact was read on 2026-12-05. Sources: A = `https://api.pixellab.ai/v2/openapi.json`, B = `https://www.pixellab.ai/pixellab-api` (the prices), C = `https://www.pixellab.ai/llms.txt`. A page reader gave the text in parts. The implementer copies the facts and their marks, and writes the full URL in each row of the topic. It does not read the web.

- Base URL `https://api.pixellab.ai/v2`; `POST /create-image-pixen` answers with the image (status 200, "Successfully generated image"), not with a job (A; 2026-12-05)
- Authentication: HTTP bearer, `Authorization: Bearer <API token>`; the token is in the account settings `https://pixellab.ai/account` (A; 2026-12-05)
- Required keys `description` (string) and `image_size` (`width`, `height`); no other key is accepted (`additionalProperties: false`) (A; 2026-12-05)
- `image_size`: `width` and `height` are integers from 16 to 768 and multiples of 4; the maximum area is 512 by 512; a side below 32 needs `width` equal to `height` (A; 2026-12-05)
- `no_background` (boolean, default `false`) gives a transparent background up to 65,536 pixels of area (for example 256 by 256); a larger canvas is refused when it is on; `background_removal_task` is `remove_simple_background` (default) or `remove_complex_background` (A; 2026-12-05)
- Other keys: `outline`, `detail` (default `highly detailed`), `view`, `direction`, `seed` (integer or null), and `enhance_prompt` (boolean, default `false`, costs 0.05 generations more); there is no `text_guidance_scale` (A; 2026-12-05)
- Response: `image` (`type` `base64`, `base64` a `data:image/png;base64,` URL), `usage` (optional; `type` `usd` or `generations`, `usd`, `generations`), `enhanced_prompt`, and `enhance_usage`; no seed (A; 2026-12-05)
- Statuses: 401 invalid API token, 402 insufficient credits, 422 validation error, 429 too many requests, 529 rate limit exceeded (A; 2026-12-05)
- A generation takes from a few seconds to a few minutes (A; 2026-12-05)
- The 422 body of other v2 endpoints is `HTTPValidationError`: `detail` is a list of objects with `loc`, `msg`, and `type` (A; 2026-12-05)
- The 422 body of `create-image-pixen` (A; not verified)
- Price of one image (estimates): `create-image-pixen` 64×64 $0.00718, 128×128 $0.00793 (B; 2026-12-05)
- Price of `create-image-pixen` with a transparent background (B; not verified: the page lists no row)
- Defaults of the docs: the first endpoint of each section is the one to reach for by default; the section Images lists `generate-image-v2` (Pro), then `create-image-pixen`, then `create-image-pixflux` (C; 2026-12-05)
- `generate-image-v2` returns a job, not the image (A; not verified); its lowest price row is up to 256×256 $0.08 (B; 2026-12-05)
- The JSON form of the 401 body (A; not verified)
- The PNG of a result has exactly the size of `image_size` (A; not verified)
- Whether a transparent request of `create-image-pixen` can come back with no transparent pixel (A; not verified)
- The limits of 429 and 529 (requests in each minute, jobs at the same time) (A; not verified)
- Which plan of PixelLab is necessary for the API, and the price of the plans (B; not verified)

## Package Impact

| Package                                 | Published | Bump  | Why                                                        |
| --------------------------------------- | --------- | ----- | ---------------------------------------------------------- |
| `@thrashplay/wishem-fake-image-service` | no        | minor | New package                                                |
| `@thrashplay/wishem`                    | no        | patch | Depends on the new package (`wishem-dependencies.test.ts`) |
| `@thrashplay/wishem-docs-check`         | no        | patch | Tests with the new package (`render.mjs --check`)          |
| `@thrashplay/wishem-agent`              | no        | minor | The topic `pixellab`; tests with the new package           |
| `@thrashplay/wishem-workbench-app`      | no        | patch | The text of an unknown topic in `call-tools.guide.test.ts` |

Four changesets, one for each change: `956-01-fake-image-service.md` (minor, the new package), `956-02-fake-image-service-deps.md` (patch, `@thrashplay/wishem` and `docs-check`), `956-03-pixellab-topic.md` (minor, `agent`), and `956-04-unknown-topic-text.md` (patch, `workbench-app`). No change is breaking.

## Tests and fixtures

- The tests of the service use the in-process API with port 0 and `fetch`. Each in-process test closes its service in `afterEach`, also after a failure. Each wait has its own limit of at least 3 times the expected time; the sum of the limits is less than the timeout of the test. A held request is found with `nextRequest()` (an event), never with a delay or a poll.
- `src/cli.guide.test.ts` runs the bin from `dist/cli.js` in a real process (`spawn(process.execPath, …)`, `detached: true`), waits for the line with the URL (limit 10 s, expected 1 s), sends the requests (limit 5 s each, expected 0.2 s), sends `SIGTERM`, and waits for the exit (limit 5 s, expected 0.5 s). The test timeout is 40 s. The test "The bin with no key" waits for the exit with a limit of 5 s (expected 0.5 s) and kills the process group in `afterEach`. On a pass or a failure the test kills the process group in `afterEach`. It runs with Node.js 24 (`/usr/local/share/nvm/versions/node/v24.16.0/bin`) and Node.js 26 (`~/.nvm/versions/node/v26.13.1/bin`).
- The keys of the tests are `fake-key-5f2c` (the key) and `other-key-91ab` (a wrong key). The key test greps each log text and each output line of the bin for both.
- No test of this change sends an event during a start, and no step restores a value, so no hold point at a start and no restored value apply.
- An implementer that writes a real-process test after its code breaks the code once (for example the exit on `SIGTERM`), shows the failing run, and restores the code.

## The test guide

All results are the results after the change: `main` has no fake image service and no topic `pixellab`. The automated tests are `fake-image-service/src/cli.guide.test.ts` (steps 1 to 5) and `agent/src/guide-pixellab.test.ts` (steps 6 and 8) and `fake-image-service/src/service.test.ts` (step 7). Limits are in "Tests and fixtures".

1. Build the package, then start `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log <tmp>/fake.log`. Result: one line `fake-image-service: listening at http://127.0.0.1:<port>`, with a port that is not 0.
2. Send the request of "Examples" with the key. Result: status 200; the text after `base64,` decodes to the bytes of `FAKE_PNG`, whose hash is `FAKE_PNG_HASH`.
3. Send the same request with no key, and with `Bearer other-key-91ab`. Result: 401 and `{"detail":"Invalid API token"}` for each.
4. Send it with the key and `image_size` `{"width":1000,"height":64}`. Result: 422 and `{"detail":[{"loc":["body","image_size","width"],"msg":"Not a valid value.","type":"value_error"}]}`.
5. Send `SIGTERM`. Result: exit code 0; the log file holds four JSON lines with the statuses 200, 401, 401, 422 and `auth` `ok`, `missing`, `wrong`, `ok`; no line of the log or of the output holds `fake-key-5f2c` or `other-key-91ab`.
6. Call the tool `guide` with no argument through a client of the tool server (`startToolServer` in the test). Result: the list holds `pixellab` between `model-contract` and `renderers`, with the title `PixelLab`. Call it with `physics`. Result: the error text of the spec, with `pixellab`.
7. In the test of the service, send a body of 1 MiB and one byte with the key. Result: the client gets 413 and no reset.
8. Start a fake service with `startFakeImageService({ key: 'fake-key-5f2c' })` and send the request block of `guide/pixellab.md` with the key. Result: status 200. A manual step with the real agent is not part of this change (#957). A person who runs the bin cannot hold a response.

## Open work in the same files

See `design-record.md` "Open work in the same files". A conflict in these files is a text conflict only: keep both sides. #971 and #1253 share files with this change: `agent/src/guide-topics.test.ts`, `agent/README.md`, `nodejs/wishem/CLAUDE.md`, `docs/architecture/README.md`, `render.mjs`, `workbench-archive/package.json`, `pnpm-lock.yaml`, and the guide spec. The archive copies the MODIFIED requirements from `main` again after #1253 and #971.

## Size of this document

This document has about 23 KB for two tasks. The lead agent accepted this size (limit 45 KB).
