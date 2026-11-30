# Spec Delta

## MODIFIED Requirements

### Requirement: The product process serves only the files of the page

For a `GET` request, the product process SHALL send the file of `page/` that the path names, with the content type of its extension, and `page/index.html` for `/`. For a path that starts with `/bytes/`, it SHALL give the answer of the bytes handler for the bytes of the build. Each other request that does not open the link SHALL get status 404. A path that leaves `page/` SHALL get status 404.

#### Scenario: A path that leaves the page folder

- **WHEN** a client asks for `/../model/state.json` or `/%2e%2e/run.mjs`
- **THEN** the response has status 404

#### Scenario: A file of the page

- **WHEN** a client asks for `/`
- **THEN** the response has status 200, the content type `text/html`, and the content of `page/index.html`

#### Scenario: The bytes of a hash

- **WHEN** a client asks a product build whose model has an asset with `H1` for `/bytes/<H1>`
- **THEN** the response has status 200, the bytes of `H1`, and the headers of the bytes handler

## ADDED Requirements

### Requirement: The construct process serves only the bytes of the build

The construct process SHALL serve the bytes of a hash that `bytes.json` has an entry for, from the asset file of `model/assets/` that the map of the asset files ties to the hash, or else from `bytes/<hash>` of the build. It SHALL read a file again at each request, and SHALL serve it only when its bytes have the hash of the path. It SHALL serve the bytes also in a build with no page. It SHALL keep its flags of the permission model.

#### Scenario: A build with no page

- **WHEN** a product build with no `page/` runs, and a client asks for `/bytes/<H1>` and for `/`
- **THEN** the first response has status 200 and the bytes of `H1`, and the second response has status 404

#### Scenario: A changed asset file

- **WHEN** a person writes other bytes in the asset file of `H1` while the product process runs
- **THEN** a request for `/bytes/<H1>` gets status 404

#### Scenario: A build with no bytes

- **WHEN** a product build with no `bytes.json` runs
- **THEN** a request for `/bytes/<H1>` gets status 404 with `Cache-Control: no-store`, and the page and the link work

#### Scenario: A hash of an entity

- **WHEN** an entity of the model has the only `bytes` value with `H2`
- **THEN** a request for `/bytes/<H2>` gets status 200 and the bytes of `H2` from `bytes/<H2>` of the build
