# wishem/host-nodejs/bytes-server Specification

## Purpose

A construct gives the bytes of a content hash to a reader over HTTP, on the port of its link. This capability covers the path, the responses, the cache, and the checks of a request.

## Requirements

### Requirement: A bytes handler answers the path of a hash

For a `GET` request with the path `/bytes/<hash>`, the bytes handler SHALL send the bytes of the hash with status 200 when the byte index of one of its sources has an entry for the hash and that source has the bytes. A value that is not an object, or that has no normalized media type, is not an entry. The sources have an order, and the handler SHALL use the first source with an entry and bytes. For a `HEAD` request, it SHALL send the same status and headers with no body.

#### Scenario: The bytes of a hash

- **WHEN** the byte index has the entry of `H1` with the media type `image/png` and the size 75, and a client asks for `/bytes/<H1>`
- **THEN** the response has status 200, `Content-Type: image/png`, `Content-Length: 75`, and the 75 bytes of the hash

#### Scenario: A HEAD request

- **WHEN** a client sends `HEAD /bytes/<H1>`
- **THEN** the response has status 200, `Content-Length: 75`, and no body

#### Scenario: The second source

- **WHEN** only the second source has an entry for `H2`, and a client asks for `/bytes/<H2>?x=1`
- **THEN** the response has status 200 and the bytes of `H2` from the second source

#### Scenario: A first source with an entry and no bytes

- **WHEN** each of two sources has an entry for `H1`, and only the second source has the bytes
- **THEN** the response has status 200 and the bytes of the second source

#### Scenario: An entry that is not correct

- **WHEN** the byte index gives `null`, `{ "mediaType": 5 }`, or a media type with a line break for `H1`, and a client asks for `/bytes/<H1>`
- **THEN** the response has status 404, and the next request for a hash with a correct entry gets status 200

### Requirement: The bytes handler reads only its own path

The bytes handler SHALL decode the hash of the path one time, and it SHALL ignore a query. A path that does not start with `/bytes/` is not a request for the bytes handler, and the program SHALL give it to its other request handler.

#### Scenario: A percent-encoded hash

- **WHEN** a client asks for the path of `H1` with one letter in percent-encoding
- **THEN** the response has status 200 and the bytes of `H1`

#### Scenario: A path of the other handler

- **WHEN** a client asks for `/bytes` or `/x/bytes/<H1>`
- **THEN** the other request handler gives the response

### Requirement: A response with bytes permits a cache with no limit

Each response with status 200 SHALL have `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, `Access-Control-Allow-Origin: *`, and a `Content-Security-Policy` that permits no script and no request to a different address. Each response with a different status SHALL have `Cache-Control: no-store`. Each response SHALL have `Vary: Origin`.

#### Scenario: The headers of a cache

- **WHEN** a client asks for a hash with bytes, and then for a hash with no entry
- **THEN** the first response has `Cache-Control: public, max-age=31536000, immutable`, the second response has `Cache-Control: no-store`, and each response has `Vary: Origin`

#### Scenario: A second read of a browser

- **WHEN** a page in a web browser reads the URL of a hash, and then a second page of the same origin reads the same URL
- **THEN** the second read sends no request to the construct

#### Scenario: An SVG with a script

- **WHEN** a person opens the URL of an SVG that holds a `<script>` in a web browser
- **THEN** the script does not run

#### Scenario: An SVG with a style

- **WHEN** a page shows an SVG with a `<style>` in an `<img>` from the URL of its hash
- **THEN** the picture has the colour of the style

### Requirement: A request with no bytes gets an error

The bytes handler SHALL answer with a JSON body with an `error` message: status 404 when the text is not a content hash, when no byte index has an entry for the hash, or when no source with an entry has the bytes; status 405 with `Allow: GET, HEAD` for a different method; status 503 when the index of a source or the read of a source with an entry fails, and no other source has the bytes. It SHALL read no file for a text that is not a content hash.

#### Scenario: An unknown hash

- **WHEN** a client asks for `/bytes/sha256-` and 64 zeros
- **THEN** the response has status 404 and the body `{"error":"No bytes for this hash"}`

#### Scenario: A text that is not a hash

- **WHEN** a client asks for `/bytes/..%2f..%2fstate.json`, `/bytes/%zz`, or `/bytes/`
- **THEN** each response has status 404, and the handler reads no source

#### Scenario: Bytes with no entry

- **WHEN** the hidden store has the bytes of `H2`, and the byte index has no entry for `H2`
- **THEN** a request for `/bytes/<H2>` gets status 404

#### Scenario: A source that cannot read

- **WHEN** the read of the only source with an entry rejects
- **THEN** the response has status 503 and `Cache-Control: no-store`

#### Scenario: A different method

- **WHEN** a client sends `POST /bytes/<H1>`
- **THEN** the response has status 405 and `Allow: GET, HEAD`

### Requirement: The bytes handler refuses a page of a different site

The bytes handler SHALL answer status 403 to a request whose `Origin` header the link refuses. It SHALL accept a request with no `Origin` header.

#### Scenario: An origin of a different site

- **WHEN** a request for `/bytes/<H1>` has `Origin: https://example.com` or `Origin: null`
- **THEN** the response has status 403, and it holds no bytes

#### Scenario: A local origin

- **WHEN** a request for `/bytes/<H1>` has `Origin: http://localhost:5173`
- **THEN** the response has status 200

### Requirement: startConstruct serves the bytes of its stores

A construct of `startConstruct` SHALL serve on the port of its link the bytes of the byte index of the store `store`, and then of the store `product` when a product is mounted. It SHALL serve new bytes after the event that adds their entry. Each other path SHALL get the answer that it gets with no bytes handler.

#### Scenario: An asset file of the product

- **WHEN** `wishem start <model> --product <product>` runs, and the product has the asset file `assets/iron-ring.png`
- **THEN** a request for the hash of that file at the HTTP address of the construct gets the bytes of the file

#### Scenario: A new version

- **WHEN** a person saves new bytes in the asset file, and the byte index has the entry of the new hash
- **THEN** a request for the new hash gets the new bytes, and a request for the old hash gets the old bytes

#### Scenario: A path that is not known

- **WHEN** a client asks for `/snapshot`
- **THEN** the response has status 404 and a JSON body with an `error` message
