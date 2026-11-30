# Design

## Context

This plan is for `main` at cdbdc124, with #895 and #896 merged. Paths are relative to `nodejs/wishem/`. The names that the plan uses:

- `host-nodejs`: `serveHub(hub, { port, handleRequest? })` (`src/serve-hub.ts`; a throw or a rejection of the handler gives status 500), `isAllowedOrigin` and `respondNotFound` (`src/link-server.ts`), `startConstruct` (`src/start-construct.ts`; the two calls `serveHub(hub, { port })`, and `Construct.bytes`), `StoredBytes` and `createByteStore` (`src/byte-store.ts`), `contentHash` (`src/describe-bytes.ts`, a module that imports `image-size`), `readModelBytes` (`src/model-bytes.ts`), `assetValues` and `parseAssetFileMap` (`src/asset-files.ts`). `package.json` exports each `./*`.
- `core`: `ByteIndexPart`, `ByteEntry`, `isBytesHash`, `normalizeMediaType` (needs a text), `validateModel`.
- `hub`: `openLink`, `RemoteLink`, `OpenLinkOptions` (`src/link/open-link.ts`), `connectLink`, `ConnectLinkOptions` (`src/link/connect-link.ts`), `LINK.md`.
- `construct-manager`: `startProductConstruct` (`src/product-construct.ts`), `product-construct-process.ts`, `childProcessLauncher`, `inProcessLauncher`, `LaunchedConstruct.reader` (`src/launchers.ts`), `ConstructManager.running`.
- `product-build`: `startProductProcess` (`src/run/product-process.ts`; its local function `readBytes` reads `bytes.json`), `checkBytes` and `writeBuild` (`src/build/build-product.ts`). The module check permits only `product-construct`, `ids`, and `reaper` of `construct-manager` in a bundle.

Settled in #894 (**Agreed**): `port.bytesUrl(hash)` gives a URL that works for that reader; the byte index holds no address; no URL scheme for bytes; a response is cached with no limit; the remote ports of TypeScript and GDScript each give it.

## Goals / Non-Goals

**Goals:** each construct with a link serves its bytes; each remote port gives the URL; the page of the workbench, the page servers, and a product build give the same result; a build holds the bytes of each hash.

**Non-Goals:** the draw of an image (#898, #899); the assets section (#900); a write of bytes over HTTP; a token (#916); range requests (no reader needs them now); a removal of old bytes.

## Approaches

- **Path of the bytes.** (a) `/bytes/<hash>` beside `/link` (chosen): the URL comes from the address of the link, also behind `/constructs/<id>/`. (b) An address in the `welcome` message: the hub does not know the address that a proxy gives. (c) A message of the link with the bytes: no browser cache, and no `<img src>`. #894 rejects it.
- **Bytes of a product construct process.** (a) IPC to the parent (chosen). (b) A redirect to the workbench: a cross-origin redirect sets `Origin: null`, and the link rule refuses it. (c) `--allow-fs-read` of the hidden store: it makes the isolation weaker.
- **Bytes of a product construct for the page of the workbench.** (a) The workbench process answers (chosen). (b) It passes the request to the product construct process, which asks the workbench process over IPC: two more hops, and a script that blocks the event loop of the construct also blocks each image.

## Decisions

### D1 The path

`/bytes/<hash>`. The last segment of the path of the link becomes `bytes/<hash>`. A server compares the path before `?`; it starts with `/bytes/`. The rest is decoded one time with `decodeURIComponent`; a decode error is a text that is not a hash. Only `isBytesHash` text is read, so no path leaves a folder.

### D2 The handler

`host-nodejs/src/bytes-handler.ts` gives `createBytesHandler`. It imports no `image-size`, so `contentHash` moves from `describe-bytes.ts` to `content-hash.ts`; `describe-bytes.ts` exports it no more, and each import changes.

Order of the checks: not `/bytes/` → `false` (the caller goes on). Method → 405. `Origin` → 403. Hash → 404. Then each source in order: the entry of the hash, and with an entry, `read(hash)`. A source has an entry when `entries()` is an object, its own key `hash` has an object, and `typeof mediaType === 'string' && normalizeMediaType(mediaType) === mediaType`; a different value is no entry. A source can be untrusted (D10), and a media type with a line break makes `writeHead` throw. The first bytes win, with the media type of the entry of that source. A source whose `entries()` throws, or whose `read` rejects, is skipped and remembered; at the end, 503 when a source failed, else 404. `Content-Length` is the length of the bytes. The handler writes no header before the read ends. Each response has `Vary: Origin`. When the client closed the connection during the read, it writes nothing.

| Status | Body                                       | Headers (more than `Content-Type: application/json` and `Vary: Origin`) |
| ------ | ------------------------------------------ | ----------------------------------------------------------------------- |
| 200    | the bytes                                  | the list of D3                                                          |
| 403    | `{"error":"This origin is not allowed"}`   | `Cache-Control: no-store`                                               |
| 404    | `{"error":"No bytes for this hash"}`       | `Cache-Control: no-store`                                               |
| 405    | `{"error":"Use GET or HEAD"}`              | `Cache-Control: no-store`, `Allow: GET, HEAD`                           |
| 503    | `{"error":"The bytes cannot be read now"}` | `Cache-Control: no-store`                                               |

A `HEAD` request gets no body for each status.

### D3 The headers of a response with bytes

`Content-Type` of the entry, `Content-Length`, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox`, `Access-Control-Allow-Origin: *`, and `Vary: Origin`.

Reasons, each probed in Chromium (Playwright image v1.65.1): the policy stops a script of an SVG that a person opens (without it the script runs), and an SVG in `<img>` keeps its `<style>`. With `*`, a WebGL texture of a page at a different local port works (`fetch` and `createImageBitmap`, and `<img crossOrigin>`). A second page load has `transferSize` 0 and sends no request. There is no `ETag`: the response never becomes stale. There is no `Cross-Origin-Resource-Policy`: a page at a different local port must load it.

### D4 The `Origin`

The handler uses `isAllowedOrigin`, the rule of the link. The status depends on the `Origin`, so each response has `Vary: Origin`: without it, a page of a different site could load the URL with an `<img>` (which sends no `Origin`) and then read the cached 200 with `fetch`. A load with an `Origin` after a load with none sends one more request. The Vite server adds `Vary: Origin` too; the headers of the handler replace it, so a response has one value.

### D5 `bytesUrl`

`RemotePort extends Port` with `bytesUrl(hash)`. `openLink` gets the option `url`; `connectLink` gives its `url`. The base comes from:

```ts
const match = /^ws(s?):\/\/([^/?#]+)([^?#]*)/i.exec(url)
// `http${s}://${host}` + (path up to its last `/`, or `/`) + 'bytes/' + encodeURIComponent(hash)
```

`s` is made lowercase. With no match, or no `url`, `bytesUrl` throws `new Error('This link has no address, so it gives no URL of bytes.')` on the call. The function is pure and stays after the end of the link. `hub` uses no `URL` global, as its other code.

`webSocketChannel` does not give its address, so a program that calls `openLink` itself gives `url`. The `onLink` of `connectLink` gives `readonly RemotePort[]`. A `RemotePort` is a `Port`, so each caller compiles with no change. `hub` exports the type `RemotePort`.

### D6 `bytes_url` in GDScript

`link_client.gd` makes the base one time from `_url` with the `RegEx` `^(?i:(ws)(s?))://([^/?#]+)([^?#]*)`, `rfind("/")`, and gives it to `RemotePort.new(...)` as the last parameter `bytes_base: String = ""`. `bytes_url(hash)` gives `_bytes_base + hash.uri_encode()`, or `""` with an empty base. Probed in Godot 4.7.2: the five addresses of "Examples" give the same URLs as TypeScript.

### D7 `startConstruct`

Both calls of `serveHub` get `handleRequest`: the bytes handler, then `respondNotFound`. Sources: (`bytes`, `store`), then (`product-bytes`, `product`) when the store `product` is mounted. `entries` reads `hub.read()[partId]`; the sources use the storages, which exist before the server.

### D8 A product construct

`ProductConstructOptions.readBytes?` and, in `product-construct-process.ts`, a request over IPC. With `readBytes`, `handleRequest` of the server is the bytes handler with the one source (`hub.read().bytes`, `readBytes`), then the `handleRequest` of the options, then 404. A construct with no part `bytes` has a source with no entry, so each hash gets the 404 of D2. The composition is one exported function of `host-nodejs` (`withBytes`), so `product-construct.ts` imports no new module of `construct-manager` (module check).

### D9 Bytes over IPC

The child sends `{ t: 'bytes', request, hash }`; the parent answers `{ t: 'bytes-answer', request, base64 }`, with no `base64` for "no bytes", or `error: true`. `request` is a number that the child increases. The child keeps one entry for each open request, and removes it at the answer or after `answerMs` (the start message gets `answerMs` and `readsBytes`); then the read rejects and the response is 503. A late answer and an answer with no open request do nothing.

The parent listens from the fork to the `close` of the child. It checks that `request` is a number and `isBytesHash(hash)`; else it ignores the message. It answers with a send whose error it ignores: `sendToChild` kills the child after a failed send, and a closed channel during a stop is usual. The listener stays during `close()`. A `readBytes` that throws or rejects gives `error: true`.

Limits of the parent, for each child:

- At most 4 requests are active. A request is active from the call of `readBytes` to the callback of the send of its answer.
- At most 256 requests wait in a queue, first in, first out. The parent answers the next request (the 261st) with `error: true` at once.
- A read that does not end in `answerMs` gets the answer `error: true`, and its slot is free after the callback of that send. The later end of the read does nothing.
- The `close` of the child drops the queue.

The parent holds at most 4 answers and 260 hashes for one child. A child that does not read its channel answers no ping, so the ping limit stops it.

A script of the product can send `bytes` on the channel too. The bytes of the product are not secret to its scripts, and the parent reads only by hash from the store `product`.

Probed (JSON, base64): 1 MiB 29 ms, 8 MiB 68 ms, 32 MiB 257 ms, 128 MiB 963 ms with the longest block of the parent 473 ms. Each is less than the 5000 ms of the limit; 4 answers of 128 MiB (3852 ms) also are.

`wishem start` and the workbench `start` script give `readBytes: construct.bytes.product.read` to the launcher, when a product is mounted.

### D10 The workbench process

`/bytes/<hash>` goes through the Vite proxy to the workbench construct: the proxy key becomes `'^/(?:link$|bytes/)'`. `/constructs/<id>/bytes/<hash>` gets a middleware of a Vite plugin `productBytesPlugin(() => manager)` (`configureServer`, with no path argument, so `request.url` is full). It matches `^/constructs/([^/]+)/bytes/`, decodes the ID with the function of `passProductLinks` (moved out so that both use it). No running construct, or an ID that does not decode → the 404 of D2. Else the bytes handler runs with the request path `/bytes/<rest>` and two sources, each with the read of the store `product`:

1. The part `product-bytes` of the workbench hub. It is the trusted source, so its media type wins. It also has a new hash before the reader of `play` has it.
2. The part `bytes` of `construct.reader.read()`. It is necessary: after a `hub/rewind` of the workbench, `play` can hold a hash that `product-bytes` does not. It is untrusted: a script of the product can send link texts on the IPC channel, so a part and an entry can have any shape (D2 checks them).

Vite does not catch a rejection of an async middleware, and an unhandled rejection ends the process. The middleware catches each error: it answers the 503 of D2, or destroys the response when its headers are sent.

Probed: the Vite proxy passes status, headers, and body of `GET` and `HEAD`, and adds `vary: Origin`; a middleware of `configureServer` gets the path before Vite.

### D11 The page servers

`browser-server` changes its one proxy key to `'^/(?:link$|bytes/)'`, with the same `quietLinkErrors`: with no construct, a request gets 502 and the one line of a lost link.

### D12 The sample construct

`startSampleConstruct` gets `modelFolder?` (only the tests set it), checks the model with `validateModel`, reads `readModelBytes(folder, model)`, and gives `bytes: read.entries` and `readBytes` from a source of D13's function `createModelBytesReader` with `files: read.files`, which needs no hidden store for an asset with a file (also with a lost map or a renamed file), and from `createByteStore` for the other hashes. A problem of `validateModel`, or a problem, an edit, or a restore of `readModelBytes`, rejects the start with a message, as `checkBytes` of the product build does: the sample construct writes no file. The part `bytes` always exists.

### D13 The bytes of a folder

`host-nodejs/src/model-files.ts` (no `image-size`): `assetFilesByHash(folder, model)` reads `asset-files.json` and gives `Map<hash, path[]>` of the entries whose value has that hash; `readVerified(file, hash)` gives the bytes only when `contentHash` agrees, and `undefined` when the file does not exist or differs; `createModelBytesReader({ folder, model, bytesFolder?, files? })` gives `(hash) => Promise<Uint8Array | undefined>`: each asset file of the hash in the map, then each file of `files` (path to hash, as `readModelBytes` finds them by content, also with no map entry) with that hash, then `<bytesFolder>/<hash>`. A read error other than `ENOENT` and `ENOTDIR` rejects.

### D14 The product build

After the copy of the model, `writeBuild` uses `createModelBytesReader` of the **copied** folder, with no `files`: it gives what the product process reads. For each hash of `bytes` that it does not give, it writes `bytes/<hash>`: from `readVerified` of the copy of the file of `read.files` with that hash (so a lost map or a renamed file needs no hidden store), or else from `createByteStore(product).read`. Each written file thus holds the bytes of its hash. With no bytes, or with a read error of the copy or of the hidden store, the build stops with the `BuildError` of the reason `model` and the line `wishem: the bytes of <hash> cannot be read`. `bytes/` is made only for the first such file. `checkBytes` checks the model bytes with `readModelBytes` and gives `{ entries, files }`.

`startProductProcess` gives `readBytes: createModelBytesReader({ folder: join(root, 'model'), model, bytesFolder: join(root, 'bytes') })`, also with no `bytes.json`, and keeps `pageHandler` as `handleRequest`. Its local function that reads `bytes.json` gets the name `readByteEntries`. The map is read one time at the start; each file is read and checked at each request, so a changed file gives 404 and never wrong bytes under an old hash.

### D15 No cache in the servers

A server reads the file for each request. A browser asks one time for each hash, so a cache in the process is not necessary.

## Interfaces

```ts
// @thrashplay/wishem-host-nodejs — bytes-handler.ts
export interface BytesSource {
  /** The entries of the byte index now. */
  entries(): ByteIndexPart | undefined
  read(hash: string): Promise<Uint8Array | undefined>
}
export type RequestHandler = (request: IncomingMessage, response: ServerResponse) => void | Promise<void>
/** Answers a request for `/bytes/<hash>`. Gives false, and does nothing, for a different path. */
export const createBytesHandler: (
  sources: readonly BytesSource[],
) => (request: IncomingMessage, response: ServerResponse, path?: string) => Promise<boolean>
/** The bytes handler, then `next`. Default of `next`: status 404. */
export const withBytes: (sources: readonly BytesSource[], next?: RequestHandler) => RequestHandler

// @thrashplay/wishem-host-nodejs — content-hash.ts
export const contentHash: (data: Uint8Array) => string
// @thrashplay/wishem-host-nodejs — model-files.ts
export const assetFilesByHash: (folder: string, model: Model) => Promise<ReadonlyMap<string, readonly string[]>>
export const readVerified: (file: string, hash: string) => Promise<Uint8Array | undefined>
export interface ModelBytesReaderOptions {
  folder: string
  model: Model
  bytesFolder?: string
  files?: ReadonlyMap<string, string> // path -> hash, as `readModelBytes` finds them
}
export const createModelBytesReader: (
  options: ModelBytesReaderOptions,
) => Promise<(hash: string) => Promise<Uint8Array | undefined>>

// @thrashplay/wishem-hub
export interface RemotePort extends Port {
  /** The URL of the bytes of a content hash, for the reader of this link. Throws when the link has no WebSocket address. */
  bytesUrl(hash: string): string
}
export interface RemoteLink {
  readonly ports: Readonly<Record<string, RemotePort>> // closed, close: no change
}
export interface OpenLinkOptions {
  onError?: (error: unknown) => void
  /** The address of the link, for `bytesUrl`. Default: the link has no address. */
  url?: string
}

// @thrashplay/wishem-construct-manager
export type ReadBytes = (hash: string) => Promise<Uint8Array | undefined>
// ProductConstructOptions, ChildProcessLauncherOptions, InProcessLauncherOptions each get:
//   /** Reads the bytes of a hash of the product. Default: the construct serves no bytes. */
//   readBytes?: ReadBytes

// @thrashplay/wishem-three-renderers — SampleConstructOptions gets modelFolder?: string
```

```gdscript
# renderer-godot: remote_port.gd
## The URL of the bytes of a content hash, or "" when the link has no WebSocket address.
func bytes_url(hash: String) -> String
```

## Data Model

No domain type changes. A product build gets the optional folder `bytes/` (one file for each hash, with the hash as its name).

## Sequence

```mermaid
sequenceDiagram
  participant R as Page (stage)
  participant W as Workbench process
  participant P as Product construct process
  R->>W: GET /constructs/play/bytes/<H1>
  W->>W: product-bytes, then the part bytes of play, with the read of the store product
  W-->>R: 200, bytes, immutable
  Note over R: a client at the port of play
  R->>P: GET /bytes/<H1>
  P->>P: part bytes has H1
  P->>W: IPC {t: bytes, request: 1, hash}
  W-->>P: IPC {t: bytes-answer, request: 1, base64}
  P-->>R: 200, bytes, immutable
```

## Container diagram

The set of containers (twenty-eight) does not change. Labels change. The containers that this change touches, after the change:

```mermaid
flowchart LR
  subgraph workbench[Workbench]
    page[Page] -->|"Gets page code and bytes [HTTP]"| wp[Workbench process]
    page -->|"Connects to the hub and to each product construct [WebSocket]"| wp
    wp -->|"Starts, stops, reaches the hub, and gives bytes [child process, link and bytes over IPC]"| pcp[Product construct process]
    wp -->|"Passes the product links [WebSocket]"| pcp
    cmd[Wishem command process] -->|"Starts, stops, reaches the hub, and gives bytes [child process, link and bytes over IPC]"| pcp
    wp -->|"Reads, watches, and writes [file system]"| pm[(Product model folder)]
  end
  subgraph pages[Other renderers]
    rp[React page] -->|"Gets page code and bytes [HTTP]"| rs[React page server]
    xp[PixiJS page] -->|"Gets page code and bytes [HTTP]"| xs[PixiJS process]
    rs -->|"Passes the link and bytes [WebSocket, HTTP]"| sc[Sample construct process]
    xs -->|"Passes the link and bytes [WebSocket, HTTP]"| sc
    sc -->|"Reads [file system]"| spm[(Sample product model folder)]
  end
  subgraph build[Product build]
    pp[Product page] -->|"Gets page code and bytes [HTTP]"| cp[Construct process]
    pp -->|"Connects to the hub [WebSocket link]"| cp
    prp[Product process] -->|"Starts [child process]"| cp
    cp -->|"Reads [file system]"| bf[(Build folder)]
  end
```

New directions in the relations: the product construct process asks its parent for bytes (one relation, both directions, IPC). The first page calls come with #898; the diagrams show what each server serves. Where `render.mjs` has no arrow from a process to a folder, the responsibility row of the process names the bytes and no arrow is added. In the component diagram of the workbench process, the page to the Vite development server gets "Gets page code and bytes [HTTP]", the Vite development server to the workbench construct gets "Passes the link and bytes [WebSocket, HTTP]", and the launcher to the product construct process gets the IPC label. Task 4 changes the IPC labels (the component diagram too), Task 5 the other labels and the components of the workbench process, Task 6 the labels of the page servers, Task 7 the label of the product build. Packages: no dependency between Wishem packages is added (`host-nodejs` is a dependency of `construct-manager`, `workbench-app`, `product-build`, and `three-renderers` on `main`); each such task runs `render.mjs --check`.

## Examples

`H1`, `RING`, `H2`, and `RING2` are the values of `command/src/test/bytes-guide.ts`.

| Address of the link                       | `bytesUrl('sha256-ab')`                         |
| ----------------------------------------- | ----------------------------------------------- |
| `ws://127.0.0.1:4749/link`                | `http://127.0.0.1:4749/bytes/sha256-ab`         |
| `WSS://example.com`                       | `https://example.com/bytes/sha256-ab`           |
| `ws://h:1/constructs/pl%20ay/link?x=/a#b` | `http://h:1/constructs/pl%20ay/bytes/sha256-ab` |
| `http://h/link`                           | TypeScript: error; GDScript: `""`               |
| no address                                | TypeScript: error; GDScript: `""`               |

```
GET /bytes/sha256-e105…d228 HTTP/1.1

HTTP/1.1 200 OK
Content-Type: image/png
Content-Length: 75
Cache-Control: public, max-age=31536000, immutable
X-Content-Type-Options: nosniff
Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox
Access-Control-Allow-Origin: *
Vary: Origin
```

```
GET /bytes/sha256-0000…0000 HTTP/1.1

HTTP/1.1 404 Not Found
Content-Type: application/json
Cache-Control: no-store
Vary: Origin

{"error":"No bytes for this hash"}
```

IPC: `{"t":"bytes","request":1,"hash":"sha256-e105…"}` → `{"t":"bytes-answer","request":1,"base64":"iVBORw0…"}`, `{"t":"bytes-answer","request":1}` (no bytes), or `{"t":"bytes-answer","request":1,"error":true}`.

## UI

None. No page shows something new, and no style guide change is necessary.

## Failure Modes

Each request is a read and idempotent: a reader can send it again.

| Failure                                             | Result                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Unknown hash, text that is not a hash               | 404, `no-store`; a later request after the entry exists gets 200                     |
| Entry with no correct file (edited or removed blob) | 404; the hidden store gives its warning line, as on `main`                           |
| A disk error in a read of `createModelBytesReader`  | 503, `no-store`; the process continues                                               |
| A disk error in a read of a store                   | 404: `read` of a byte store gives no bytes for each error                            |
| A wrong part or entry of `play`                     | no entry of that source: 404, or the bytes of `product-bytes`; the process continues |
| An error in the middleware of the workbench         | 503, or the connection closes when headers are sent; the process continues           |
| More than 260 requests of one child at a time       | 503 for each request above; the other requests get their bytes                       |
| The parent does not answer over IPC in `answerMs`   | 503; `play` continues                                                                |
| `play` stops or crashes during a request            | the connection closes; the workbench route gives 404 after the stop                  |
| A send of an answer to a child that ended           | ignored                                                                              |
| The event loop of `play` blocked                    | the workbench route still gives bytes; `/bytes/` at the port of `play` waits         |
| No construct behind a page server                   | 502 and at most one line                                                             |
| The client leaves during a read                     | nothing is written; no error                                                         |
| A hub that stops                                    | the server closes its connections, as on `main`                                      |
| A map of a build that is not correct                | the reader uses only `bytes/`; the builder made its copies with the same rule        |

## Package Impact

All packages are private at 0.1.0 (`browser-server` 0.0.1), scope `@thrashplay/wishem-*`.

| Package             | Bump  | Why                                                        |
| ------------------- | ----- | ---------------------------------------------------------- |
| `hub`               | minor | `RemotePort.bytesUrl`, `OpenLinkOptions.url`               |
| `host-nodejs`       | minor | a construct serves bytes; new modules; `contentHash` moves |
| `renderer-godot`    | minor | `bytes_url`                                                |
| `construct-manager` | minor | `readBytes`; a product construct serves bytes              |
| `command`           | minor | `wishem start` serves the bytes of `play`                  |
| `workbench-app`     | minor | the two routes                                             |
| `browser-server`    | minor | the proxy of `/bytes/`                                     |
| `three-renderers`   | minor | the sample construct serves bytes                          |
| `product-build`     | minor | the build holds and serves bytes                           |
| `pixi-page`         | patch | gets the proxy through `browser-server`                    |

`renderer-react`, `workbench`, `agent`, and other dependents of `hub` and `host-nodejs` get a `patch` in one combined changeset; Task 8 reads the list with `grep -l` on the `package.json` files.

## Meets #911

#911 is deferred. This list is for the later check of its plan; this plan is not shaped by it.

- Shared files: `construct-manager/src/launchers.ts` (the launcher and its listeners), `product-construct-process.ts` (start message, `serveHub`), `product-construct.ts`, `script-process.ts` (no change here), `workbench-app/scripts/start.ts`, `command/src/cli.ts`, `product-build/src/run/product-process.ts`, `docs/architecture/render.mjs`.
- Requirements to check: "A product construct can serve other requests on the port of its link" (MODIFIED here); "The product construct process gets bytes through its IPC channel" (the channel carries `bytes` and `bytes-answer`; a script can send `bytes`); the flags of the process do not change; "The construct process serves only the bytes of the build" (reads `model/assets/` and `bytes/` of the build).

## Issues of the same files

Open Bugs: #943 (the label "Starts [child process, detached]" in `docs/architecture/render.mjs`): Tasks 4 to 7 change the same file; they do not move that label and do not correct it. #979 and #941 touch no file of this change. Tasks: #916 (a token for the link server of the workbench) touches `link-server.ts` and must decide about `/bytes/`; #829, #889, and #912 touch none of the changed lines.

## The test guide

The results are the results after the change. On `main`, each `/bytes/` path gives 404 (a page server gives its page instead).

Setup, from the root of the worktree after a build: `G=$(mktemp -d)`, `RAW=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs`; make `$G/model` and `$G/product` with the asset product of `bytes-guide.ts` (`makeFolders`, `writeProduct(product, H1)`, `writeMap`, `save(assets/ring.png, RING)`). `H1` and `H2` as above, `B="curl -s -o $G/out -D $G/head -w '%{http_code}\n'"`.

1. Start: `node nodejs/wishem/command/dist/cli.js start "$G/model" --product "$G/product" --port 4747`. The output has `wishem: link at ws://127.0.0.1:4747/link`.
2. `$B http://127.0.0.1:4747/bytes/$H1` → `200`; `$G/head` has the status line, the seven headers of "Examples", and the `Date`, `Connection`, and `Keep-Alive` headers of Node.js; `sha256sum $G/out` is the hex of `H1`. With `$H2` → `404` and `{"error":"No bytes for this hash"}`.
3. Hand edit: write `RING2` to `assets/ring.png` (temporary file, rename). After the part `product-bytes` has `H2`: `$H2` → `200`, and `$H1` → `200` still.
4. `curl -H 'Origin: https://example.com'` for `$H2` → `403`; `-X POST` → `405`; `--path-as-is …/bytes/..%2f..%2fstate.json` → `404`; `/snapshot` → `404`.
5. Start `play` (`node $RAW --once --send '{"type":"constructs/start","payload":{"construct":"play","running":false}}'`). At the port of its link line: `$H1` and `$H2` → `200` with the headers of step 2 (`play` gets each entry of `product-bytes` at its start); the hash of 64 zeros → `404`. The port is in the line `wishem: construct play runs, link at ws://127.0.0.1:<port>/link`; a line `ExperimentalWarning` of the process of `play` can follow it.
6. Save `RING` again while `play` runs, then read both hashes at `play` → `200`, `200`. The value of the asset is `H1` again.
7. Stop `play` (`constructs/stop`, payload `{"construct":"play"}`): the port refuses the connection (`curl` gives code `000`). Start it again: both hashes → `200` at the new port.
8. Stop the command with `Ctrl+C` (exit code 0, no process stays), and start it again: `$H1` → `200`; `$H2` → `404` (the byte index of a start holds only the hashes of the model), and the blob of `H2` is still in `.wishem/blobs/`. This result needs step 6: the value of the asset is `H1`. A run of steps 1 to 4 and 8 with no step 6 has the value `H2`, and then `$H2` → `200` and `$H1` → `404`.
9. Workbench: `pnpm --filter @thrashplay/wishem-workbench-app start --model "$G/model" --product "$G/product"` (the options of its `README.md`). In the page console, with `play` running: `fetch('/bytes/'+H1)` and `fetch('/constructs/play/bytes/'+H1)` → 200; `/constructs/other/bytes/…` → 404. `new Image()` with each URL loads 2 by 2. A reload shows `(disk cache)` or `(memory cache)` for both.
   - 9a. Keep the page open and `play` running. Run `node $RAW --once` and note `seq` of `welcome` as `SEQ`. Save `RING2` (temporary file, rename). After `product-bytes` has `H2` (a `node $RAW --once` shows it): `fetch` of both routes with `H2` → 200, `new Image()` with each URL loads 3 by 1, and both routes with `H1` → 200.
   - 9b. `node $RAW --once --send '{"type":"hub/rewind","payload":{"seq":SEQ}}'` → `ok` (the workbench hub accepts a rewind from each source). With `cache: 'reload'`: `/bytes/<H2>` → 404, `/constructs/play/bytes/<H2>` → 200, `/bytes/<H1>` → 200. The file `assets/ring.png` holds `RING` again (the storage subsystem writes the bytes of the model after a rewind).
   - 9c. Keep the page open. Save `RING2`, wait for `H2` in `product-bytes`, save `RING`, and wait for `H1` as the value of the asset. Stop the workbench with `Ctrl+C` and start it again with the same command: the page connects again. `fetch` with `cache: 'reload'`: `/bytes/<H1>` → 200, `/bytes/<H2>` → 404. Start `play` again.
10. Stop `play` in the run controls, and read `/constructs/play/bytes/<H1>` with `fetch(…, {cache:'reload'})` → 404. Start it → 200.
11. An asset with an SVG that holds a style and a script: `<img>` shows the colour; opened in a tab, the script does not run.
12. Page servers: start the sample construct and the React page; `/bytes/<H2>` at the page → 404 with `no-store` (the sample product has no asset). Stop the sample construct → 502 and one line; start it → 404 again.
13. Product build: `wishem build --product "$G/product" --product-views nodejs/wishem/sample-product/views/react --out "$G/build1"` → no `bytes/` folder, and the `bytes.json` file. `node $G/build1/run.mjs --port 0` gives the port in its line `wishem: link at`. Run it: `/bytes/<H1>` → 200. Write `RING2` in `model/assets/ring.png` of the build → 404 for `H1`. Restore it → 200. Remove `asset-files.json` from the product and build again → `bytes/<H1>` exists, and the run gives 200.
    - 13a. Run the build at `--port <P>` with its page open. Stop `run.mjs` with `Ctrl+C` and start it again with the same port: the page connects again, and in its console `fetch('/bytes/'+H1, {cache:'reload'})` → 200 and `new Image()` with the URL loads 2 by 2.

Automated (each step with a program has a test):

| Steps   | Test file                                                                                                                                                                               |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–8     | `command/src/cli.serve-bytes.guide.test.ts` (1–4, 8), `cli.serve-bytes-play.guide.test.ts` (5–7)                                                                                        |
| 9–11    | `workbench-app/src/start.bytes.guide.test.ts` (routes, and 9a to 9c with a `connectLink` client as the page), `workbench-app/tests/bytes.guide.spec.ts` (browser: draw, 9a, cache, SVG) |
| 12      | `browser-server/src/link-page.bytes.test.ts`, `three-renderers/src/sample-construct.bytes.test.ts`                                                                                      |
| 13, 13a | `product-build/src/build/build-product.bytes.test.ts`, `product-build/src/run/main.serve-bytes.test.ts` (13a with a `connectLink` client as the page)                                   |

Only a person checks the text of the developer tools in step 9 (a run by hand with no browser uses these tests as the evidence); the browser test reads `transferSize` and the requests that the server gets. The result of step 9b for the file is the behavior that `model-folder-storage.assets.test.ts` tests on `main`; Task 8 runs the step.

## Limits of the result

- After a restart of a construct, an old hash gets 404. The byte index of a start has only the hashes of the model. The blob stays in the hidden store, and a browser can still have the bytes in its cache. Steps 8 and 9c show it.
- A `hub/rewind` of the workbench can remove an entry from `product-bytes` that `play` holds. `/bytes/<hash>` of the workbench then gets 404, and the route and the port of `play` still give the bytes. Step 9b shows it.

## Risks / Trade-offs

- A page that uses DNS rebinding sends no `Origin` for a same-origin `GET`. It must know a content hash, which it cannot guess, and the link refuses its `Origin`. The Vite server checks the `Host`. Accepted.
- A script can flood its parent with `bytes` requests. The limits of D9 keep the memory of the parent bounded: 4 answers and 260 hashes for each child. A refused request gets one short answer. A flood gives 503 to the other requests of the same construct.
- Several very large answers can delay a ping in the channel. 4 answers of 128 MiB take less than the 5000 ms of the limit; 4 larger answers at a time can stop a correct construct. Accepted: assets of a product are images now.
- A large file is in memory one time in the parent and one time in the child, as base64 in the message. Accepted; a stream is a later change.
- `GET` with no `Range` support: audio seek in a browser needs it. It is a later change with the first audio view.
- A wrong media type in a byte index stays: the entry of a hash does not change. The cache also keeps it.
- A future change of the path breaks a Godot build and a page that are not updated together with their construct; `LINK.md` fixes the path.

## Migration Plan

None for data. A product build of `main` has no `bytes/`; its process of `main` does not read it. A build is complete with its own process, so no version mix exists. Rollback: revert the change.

## Blueprint changes

- `docs/glossary.md`: **Bytes URL** (the URL that a remote port gives for a content hash), and **Remote port** names it.
- `docs/concepts.md`: the section of the bytes tells how a renderer gets them: the hash through the link, the bytes over HTTP, cached with no limit.
- `docs/architecture/README.md`: rows of the workbench process, the product construct process, the command process, the two page servers, the sample construct process, the construct process, the product build, and the component rows Vite development server, Workbench construct, and Launcher.

## Open Questions

None.

## Follow-up

- #898 and #900 use `bytesUrl`; the pages use it with `<img src>` or a texture load with `crossOrigin`.
- #899: the relay of the Godot runner carries one TCP connection, so a Godot program in the container cannot open an HTTP request beside the link. #899 must let the relay take more connections. The URL of `bytes_url` is correct for the port of the relay.
- #916: decide whether `/bytes/` needs the token.
