# Spec Delta

## ADDED Requirements

### Requirement: A remote port gives the URL of bytes

Each remote port SHALL have `bytesUrl(hash)`, which gives the URL of the bytes of a content hash for the reader of that port. The URL SHALL come only from the address of the link and the hash: `ws` becomes `http`, `wss` becomes `https`, the query and the fragment go away, and the last segment of the path becomes `bytes/<hash>` with the hash in percent-encoding.

#### Scenario: The link of a construct

- **WHEN** a client opens `ws://127.0.0.1:4747/link` and calls `bytesUrl('sha256-ab')` on a port
- **THEN** the URL is `http://127.0.0.1:4747/bytes/sha256-ab`

#### Scenario: The link of a product construct through the workbench

- **WHEN** a client opens `ws://127.0.0.1:5173/constructs/pl%20ay/link?x=/a#b`
- **THEN** `bytesUrl('sha256-ab')` is `http://127.0.0.1:5173/constructs/pl%20ay/bytes/sha256-ab`

#### Scenario: A secure address with no path

- **WHEN** the address of the link is `WSS://example.com`
- **THEN** `bytesUrl('sha256-ab')` is `https://example.com/bytes/sha256-ab`

#### Scenario: A hash with other characters

- **WHEN** a client calls `bytesUrl('a/b c')` on a port of `ws://127.0.0.1:4747/link`
- **THEN** the URL is `http://127.0.0.1:4747/bytes/a%2Fb%20c`

### Requirement: The URL of bytes needs no open link

`bytesUrl` SHALL send no request and SHALL not check the hash. It SHALL give the same URL after the link ends. When the link has no WebSocket address, the call SHALL throw an error. A port in the process of the hub has no `bytesUrl`.

#### Scenario: A link with no address

- **WHEN** a client opens a link in memory or over an IPC channel with no address, and calls `bytesUrl`
- **THEN** the call throws an error, and the port still reads and sends

#### Scenario: A new link

- **WHEN** the link ends and `connectLink` opens a new link
- **THEN** the ports of the new link and of the old link give the same URL for a hash

### Requirement: The document of the protocol gives the path of the bytes

The document of the protocol SHALL give the rule that makes the URL of bytes from the address of the link, with one example for each scenario that has an address, the responses of the request, and the rule of the cache. The examples of the document SHALL be the values that the tests of the package use.

#### Scenario: A client in a different language

- **WHEN** a person writes a client with only the document
- **THEN** the client makes the same URL as the TypeScript remote port for each example of the document
