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
} from '@thrashplay/wishem-fake-image-service'

const service = await startFakeImageService({ key: 'fake-key-5f2c' })
// service.url is http://127.0.0.1:<port>
await service.close()
```

- `startFakeImageService({ key, port?, images?, onLog? })`: starts the service. An empty key rejects with `The key of the fake image service is empty.`. The default port 0 gives a free port. `onLog` is called once for each entry, with its final status.
- `FAKE_IMAGE_PATH`: `/v2/create-image-pixen`, the only path that the service serves.
- `FAKE_PNG`, `FAKE_PNG_HASH`, `FAKE_PNG_SIZE`: the known PNG (32 by 32 pixels, RGBA, an opaque square `#3b82f6` on a transparent background), its hash (`sha256-` and the hexadecimal SHA-256), and its size. The requested size does not change the PNG.
- `images`: `same` (default) gives `FAKE_PNG` for each request. `sequence` gives the files of `FAKE_PNGS` in order, then starts again. Only a request that gets an image uses a file, in the order of arrival. A held request that the client stops also uses its file.
- `FAKE_PNGS`, `FAKE_PNG_HASHES`: 8 PNG files and their hashes at the same indexes. Each file has the square of `FAKE_PNG` in one color: `#3b82f6`, `#ef4444`, `#22c55e`, `#eab308`, `#a855f7`, `#f97316`, `#06b6d4`, `#ec4899`. The first file is `FAKE_PNG`.

## The order of the checks

For each request the service reads the body (at most 1 MiB is kept), logs it, and then decides the status in this order:

1. The path is not `/v2/create-image-pixen`: 404 `{"detail":"Not Found"}`.
2. The method is not `POST`: 405 `{"detail":"Method Not Allowed"}`.
3. The body is larger than 1 MiB: 413 `{"detail":"Request too large"}`. The service reads and discards the rest of the body and sends `connection: close`, so the client gets the status and no reset.
4. The header `Authorization: Bearer <key>` is missing or wrong: 401 `{"detail":"Invalid API token"}`.
5. The body is not valid: 422 `{"detail":[{"loc":[...],"msg":"...","type":"..."}]}` with the first problem only.
6. A `failNext` item is waiting: its status and body.
7. Else 200 `{"usage":{"type":"usd","usd":0},"image":{"type":"base64","base64":"data:image/png;base64,<data>"}}`.

A valid body is a JSON object with `description` (a string with at least one character) and `image_size` (`width` and `height`: integers from 16 to 768, multiples of 4, an area of at most 512 by 512, and `width` equal to `height` when a side is below 32). The optional keys are `no_background` (boolean; `true` needs an area of at most 65536) and `seed` (integer or `null`). Each other key gives 422.

## The controls

- `requests()`: copies of the log entries: `seq`, `method`, `path`, `auth` (`ok`, `missing`, or `wrong`), `body`, and `status`. The status is `null` while a response waits, and `aborted` when the client closed first. No entry holds the key.
- `nextRequest()`: resolves with the entry of the first request that arrives after the call.
- `hold()`: each later response waits after its status is decided.
- `release()`: sends each waiting response and turns `hold` off.
- `failNext(status, body)`: the next request that passes the checks up to 422 gets this status and JSON body. The calls make a queue.
- `close()`: gives each held entry the status `aborted` and one `onLog` call, destroys each open connection, frees the port, and resolves. A second call resolves at once.

## The bin

```text
WISHEM_FAKE_IMAGE_KEY=<key> wishem-fake-image-service [--port <n>] [--log <file>] [--sequence]
```

The bin prints `fake-image-service: listening at <URL>`, appends one JSON line (a log entry) to the log file for each request, and stops with code 0 on `SIGTERM` or `SIGINT`. The option `--sequence` sets `images` to `sequence`. With no key it prints `fake-image-service: set WISHEM_FAKE_IMAGE_KEY to the key.` on stderr and exits with 2. With a port that is not an integer from 0 to 65535 it exits with 2. A failed start exits with 1. Build the package first (`pnpm build`).

## Example

```text
$ WISHEM_FAKE_IMAGE_KEY=fake-key-5f2c node nodejs/wishem/fake-image-service/bin/wishem-fake-image-service.js --log /tmp/fake.log
fake-image-service: listening at http://127.0.0.1:39215
$ curl -s -X POST http://127.0.0.1:39215/v2/create-image-pixen -H 'Authorization: Bearer fake-key-5f2c' -H 'content-type: application/json' -d '{"description":"a green slime","image_size":{"width":64,"height":64},"no_background":true}'
{"usage":{"type":"usd","usd":0},"image":{"type":"base64","base64":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAg..."}}
$ curl -s -X POST http://127.0.0.1:39215/v2/create-image-pixen -H 'content-type: application/json' -d '{"description":"a green slime","image_size":{"width":64,"height":64}}'
{"detail":"Invalid API token"}
```
