# Design

## Context

See `proposal.md` for the reason. The brief of #954 gives the decisions of the owner. `design-record.md` holds the alternatives, the research of PixelLab, and the split of #956.

Facts of `main` (7045790f): no Wishem package starts a local HTTP service that stands in for an outside service. The guide has seven topics (`agent/guide/`). `listGuideTopics` sorts the names, so a new file adds a topic with no change to code. Three tests hold the list of topics: `agent/src/guide-topics.test.ts` (`TOPICS`), `workbench-app/src/call-tools.guide.test.ts` (the text of an unknown topic), and the spec `wishem/agent/guide`. `docs-check/src/wishem-dependencies.test.ts` fails when `@thrashplay/wishem` does not depend on a Wishem package. `render.mjs --check` fails when a package has no layer, no row in the table, or is not a development dependency of `docs-check`.

## Goals / Non-Goals

**Goals:**

- One fake image service that serves the tests of this change, the generator example of #1258, and the tests of the task runner of #949, with no change.
- One guide topic with the facts of PixelLab that the agent needs to write the call, each with its source and date.

**Non-Goals:**

- The topic `generators`, its example, and its tests (#1258).
- Task handlers, secrets, and the task runner (#949, #950, #951, #952). This change writes no code for their tests.
- A call of the real PixelLab API, and a second service.

## Decisions

### D1: A package of its own, with the request form of PixelLab

The fake service is the package `@thrashplay/wishem-fake-image-service` (folder `nodejs/wishem/fake-image-service`). Its tests and the tests of `agent`, of `update` or `construct-manager` (#949), and of `workbench-app` can each use it as a development dependency. It accepts the request form of PixelLab, so the code that the agent writes for the fake service and for PixelLab differs only in the base URL and the key.

### D2: The order of the checks

For each request, the service reads the body (at most 1 MiB), adds the log entry, and then decides the status in this order: path not `/v2/create-image-pixflux` → 404 `{"detail":"Not Found"}`; method not `POST` → 405 `{"detail":"Method Not Allowed"}`; body larger than 1 MiB → 413 `{"detail":"Request too large"}` (the body is `null` in the log); key missing or wrong → 401 `{"detail":"Invalid API token"}`; body not valid (D3) → 422; a waiting `failNext` → its status and body; else 200 with the known PNG. When `hold()` is on, each response waits after its status is decided. Each body is JSON with `content-type: application/json`.

### D3: The check of the body

The body is JSON text of an object. `description` is a string with at least one character. `image_size` is an object with exactly `width` and `height`, each an integer from 16 to 400, and `width * height` from 1024 to 160000. The optional keys are `no_background` (boolean), `seed` (integer or `null`), and `text_guidance_scale` (number from 1 to 20). Each other key gives 422. The `detail` of a 422 is one line: `Body is not JSON.`, `Body is not an object.`, `Missing key: description.`, `Not a valid value: image_size.width.`, `Not a valid value: image_size.`, or `Unknown key: <key>.` (the first problem in this order). PixelLab accepts more keys (see "PixelLab facts"); the fake service accepts only the keys that the topic tells the agent to use.

### D4: The known PNG

`FAKE_PNG` is one constant PNG of 32 by 32 pixels, RGBA with 8 bits for each channel: a transparent background and an opaque square `#3b82f6` from pixel (8, 8) to pixel (23, 23). The source holds it as base64. `FAKE_PNG_HASH` is `sha256-` and the hexadecimal SHA-256 of the bytes (the form of `contentHash` of `host-nodejs`). The size does not follow the request. A test of #1258 can thus show that the size of a result comes from its PNG (D7).

### D5: The log and the controls

Each request gets a log entry when its body is read: `seq` (from 1), `method`, `path`, `auth`, `body`, and `status` `null`. The entry gets its final status when the response is sent, or `aborted` when the client closes the request first. `requests()` gives copies of the entries. `nextRequest()` resolves with the entry of the first request that arrives after the call. `onLog` is called once for each entry with its final status. `failNext` adds to a queue; only a request that passes the checks of D2 up to 422 takes an item. `release()` sends each waiting response that has a client, and turns `hold` off. `close()` destroys each open connection (`closeAllConnections`), closes the server, and resolves; the next call resolves at once. No entry, line, or message holds the key.

### D6: The bin

`bin/wishem-fake-image-service.js` imports `../dist/cli.js`, as the bin of `command` does. The command reads `WISHEM_FAKE_IMAGE_KEY`, parses `--port` and `--log` with `parseArgs`, starts the service, prints `fake-image-service: listening at <URL>` on stdout, appends one JSON line (the entry of D5) to the log file for each `onLog`, and on `SIGTERM` or `SIGINT` calls `close()` and exits with 0. With no key it prints `fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.` on stderr and exits with 2. With a port that is not an integer from 0 to 65535 it prints `fake-image-service: the port is not correct: <value>.` and exits with 2. A failed start (for example a port in use) prints `fake-image-service: <message>` and exits with 1.

### D7: Decision 1 of #954, the size of an image

A request asks for 64 by 64 pixels by default. Each side is from 32 to 400 pixels. The size of a result is the size of its PNG: the byte index of Wishem records `width` and `height` of each image, and a renderer draws the PNG at that size times the `scale` of a use. No field of the image component holds the size, and the push of #954 writes no size field. Reasons: PixelLab gives the same price for 64 and for 128 pixels, so the price does not decide; at the same drawn size, 64 pixels give larger pixels, which is the look of a pixel-art sprite, and a setting of the generator changes it; one source of the size cannot disagree with a second one. The range 32 to 400 meets both limits of PixelLab (each side 16 to 400, the area from 32 by 32 to 400 by 400).

### D8: Decision 2 of #954, a transparent background

PixelLab gives a transparent background: a request with `no_background: true` gives a PNG with a transparent background. A request for a sprite sets it. No filter is needed for it. It costs a little more ($0.0084 in place of $0.00793 for 64 by 64 pixels). A request for a background image (a floor, a sky) leaves it out.

### D9: The topic pixellab

`agent/guide/pixellab.md` has these sections: the title `# PixelLab` and a summary; "Where the call runs" (a handler has no network and no secret; the call needs a task and a secret of #948; no `ts` example); "The request" (the endpoint, the header, the keys that the agent uses, one `json` block of a request body: `description`, `image_size` 64 by 64, `no_background` `true`); "The response" (one `json` block with a short base64 text, and the rule to take the PNG bytes from the text after `base64,`); "Errors" (a table of the five statuses); "Price"; "Decisions" (D7 and D8, with the reasons in one line each); "Facts" (the table of "PixelLab facts", with the URL and the date or `not verified` in each row). The other keys of PixelLab are in one line with the remark that the agent does not send them.

## Interfaces

Package `@thrashplay/wishem-fake-image-service`, entry `src/index.ts`:

```ts
export const FAKE_IMAGE_PATH = '/v2/create-image-pixflux'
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
  Waiting --> Aborted: client closed first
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
  C->>S: POST /v2/create-image-pixflux (Bearer key)
  S-->>T: entry (status null)
  alt release
    T->>S: release()
    S-->>C: 200, known PNG
  else client aborts
    C->>S: abort
    Note over S: entry status = aborted
  else close
    T->>S: close()
    S-->>C: connection destroyed
  end
```

## Failure Modes

| Failure | Behavior | Recovery |
| The given port is in use | `startFakeImageService` rejects; the bin exits with 1 | Use port 0 |
| Empty key, or no `WISHEM_FAKE_IMAGE_KEY` | The start rejects; the bin exits with 2; no port is open | Give the key |
| The client aborts a held request | Status `aborted`; `release()` skips it | None needed |
| `close()` with held requests | Their connections are destroyed; `close()` resolves | None needed |
| Body over 1 MiB, not JSON, wrong keys | 413 or 422 with `detail`; logged | Fix the body |
| Two requests at the same time | Each gets its own entry in the order of arrival; no shared state but the log and the queue of `failNext` | None needed |

Each request is idempotent for the service: it changes only the log, and the next item of the `failNext` queue.

## Examples

A run of the bin (the base64 text is cut here):

```text
$ WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log /tmp/fake.log
fake-image-service: listening at http://127.0.0.1:39215
$ curl -s -X POST http://127.0.0.1:39215/v2/create-image-pixflux -H 'Authorization: Bearer fake-key-5f2c' -H 'content-type: application/json' -d '{"description":"a green slime","image_size":{"width":64,"height":64},"no_background":true}'
{"usage":{"type":"usd","usd":0},"image":{"type":"base64","base64":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAg..."}}
$ curl -s -X POST http://127.0.0.1:39215/v2/create-image-pixflux -H 'content-type: application/json' -d '{"description":"a green slime","image_size":{"width":64,"height":64}}'
{"detail":"Invalid API token"}
$ cat /tmp/fake.log
{"seq":1,"method":"POST","path":"/v2/create-image-pixflux","auth":"ok","body":{"description":"a green slime","image_size":{"width":64,"height":64},"no_background":true},"status":200}
{"seq":2,"method":"POST","path":"/v2/create-image-pixflux","auth":"missing","body":{"description":"a green slime","image_size":{"width":64,"height":64}},"status":401}
$ WISHEM_FAKE_IMAGE_KEY= node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js
fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.
```

## PixelLab facts

Each fact was read on 2026-12-05. Sources: A = `https://api.pixellab.ai/v2/openapi.json` (the OpenAPI document of the API, version 2), B = `https://www.pixellab.ai/pixellab-api` (the API page with the prices). The planner read them through a page reader that gives a summary, not the raw text. The implementer copies the facts and their marks; it does not read the web. Each item ends with its source and its date, or `not verified`.

- Base URL `https://api.pixellab.ai/v2`; the endpoint `POST /create-image-pixflux` answers with the image (status 200), not with a job (A; 2026-12-05)
- Authentication: HTTP bearer, `Authorization: Bearer <API token>`; the token is in the account settings `https://pixellab.ai/account` (A; 2026-12-05)
- Required keys `description` (string) and `image_size` (`width`, `height`: integers 16 to 400); no other key is accepted (`additionalProperties: false`) (A; 2026-12-05)
- The text of the endpoint: minimum area 32 by 32, maximum area 400 by 400 (A; 2026-12-05)
- `no_background` (boolean, default `false`) gives a transparent background; `background_removal_task` is `remove_simple_background` (default) or `remove_complex_background` (A; 2026-12-05)
- `seed` (integer or null); `text_guidance_scale` (1 to 20, default 8); also `outline`, `shading`, `detail`, `view`, `direction`, `isometric`, `init_image`, `init_image_strength`, `color_image`, and `negative_description` (deprecated) (A; 2026-12-05)
- Response: `image` (`type` `base64`, `base64` a `data:image/png;base64,` URL, `format` default `png`) and `usage` (`type` `usd` or `generations`, `usd`, `generations`); no seed (A; 2026-12-05)
- Statuses: 401 invalid API token, 402 insufficient credits, 422 validation error, 429 too many requests, 529 rate limit exceeded (A; 2026-12-05)
- Price of one image (estimates): 64×64 and 128×128 $0.00793; 320×320 $0.0101; 400×400 $0.0132; with a transparent background 64×64 $0.0084, 128×128 $0.00848 (B; 2026-12-05)
- The JSON form of an error body (for example a key `detail`) (A; not verified)
- The PNG of a result has exactly the size of `image_size` (A; not verified)
- A side under 32 pixels with an area of at least 32 by 32 (for example 16 by 64) is accepted (A; not verified)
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

Two changesets: `956-01-fake-image-service.md` (the first three rows) and `956-02-pixellab-topic.md` (the last two rows). No change is breaking.

## Tests and fixtures

- The tests of the service use the in-process API with port 0 and `fetch`. Each wait has its own limit of at least 3 times the expected time; the sum of the limits is less than the timeout of the test. A held request is found with `nextRequest()` (an event), never with a delay or a poll.
- `src/cli.guide.test.ts` runs the bin from `dist/cli.js` in a real process (`spawn(process.execPath, …)`, `detached: true`), waits for the line with the URL (limit 10 s, expected 1 s), sends the requests (limit 5 s each, expected 0.2 s), sends `SIGTERM`, and waits for the exit (limit 5 s, expected 0.5 s). The test timeout is 40 s. On a pass or a failure the test kills the process group in `afterEach`. It runs with Node.js 24 (`/usr/local/share/nvm/versions/node/v24.16.0/bin`) and Node.js 26 (`~/.nvm/versions/node/v26.13.1/bin`).
- The keys of the tests are `fake-key-5f2c` (the key) and `other-key-91ab` (a wrong key). The key test greps each log text and each output line of the bin for both.
- No test of this change sends an event during a start, and no step restores a value, so no hold point at a start and no restored value apply.
- An implementer that writes a real-process test after its code breaks the code once (for example the exit on `SIGTERM`), shows the failing run, and restores the code.

## The test guide

All results are the results after the change: `main` has no fake image service and no topic `pixellab`. The automated tests are `fake-image-service/src/cli.guide.test.ts` (steps 1 to 5) and `agent/src/guide-pixellab.test.ts` (steps 6 and 7). Limits are in "Tests and fixtures".

1. Build the package, then start `WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log <tmp>/fake.log`. Result: one line `fake-image-service: listening at http://127.0.0.1:<port>`, with a port that is not 0.
2. Send the request of "Examples" with the key. Result: status 200; the text after `base64,` decodes to the bytes of `FAKE_PNG`, whose hash is `FAKE_PNG_HASH`.
3. Send the same request with no key, and with `Bearer other-key-91ab`. Result: 401 and `{"detail":"Invalid API token"}` for each.
4. Send it with the key and `image_size` `{"width":500,"height":64}`. Result: 422 and `{"detail":"Not a valid value: image_size.width."}`.
5. Send `SIGTERM`. Result: exit code 0; the log file holds four JSON lines with the statuses 200, 401, 401, 422 and `auth` `ok`, `missing`, `wrong`, `ok`; no line of the log or of the output holds `fake-key-5f2c` or `other-key-91ab`.
6. Call the tool `guide` with no argument through a client of the tool server (`startToolServer` in the test). Result: the list holds `pixellab` between `model-contract` and `renderers`, with the title `PixelLab`. Call it with `physics`. Result: the error text of the spec, with `pixellab`.
7. Start a fake service with `startFakeImageService({ key: 'fake-key-5f2c' })` and send the request block of `guide/pixellab.md` with the key. Result: status 200. A manual step with the real agent is not part of this change (#957).

## Open work in the same files

See `design-record.md` "Open work in the same files": #971 adds the topic `packages`, and the second change to merge writes the list `assets, model-contract, packages, pixellab, renderers, script-api, sidecars, view-api, workbench-and-product` in `TOPICS`, `call-tools.guide.test.ts`, the README of `agent`, and the two MODIFIED scenarios.
