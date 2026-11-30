# Spec Delta

## ADDED Requirements

### Requirement: The page reaches the bytes through the workbench process

The workbench process SHALL serve at the address of the page the bytes of the workbench at `/bytes/<hash>`, and the bytes of a running product construct `<id>` at `/constructs/<id>/bytes/<hash>`, with the status, the headers, and the body of the bytes handler. A construct that does not run SHALL get status 404 with `Cache-Control: no-store`.

#### Scenario: The bytes of the stage

- **WHEN** `play` runs, and the page opens the link at `/constructs/play/link` and reads `bytesUrl(<H1>)` of its port
- **THEN** the response has status 200 and the bytes of `H1`

#### Scenario: The bytes of the workbench

- **WHEN** the page reads `bytesUrl(<H1>)` of a port of its link at `/link`, and the product has `H1`
- **THEN** the response has status 200 and the bytes of `H1`

#### Scenario: A construct that does not run

- **WHEN** a client asks for `/constructs/other/bytes/<H1>`, or for the bytes of `play` after `play` stops
- **THEN** the response has status 404

#### Scenario: An ID with other characters

- **WHEN** a client asks for `/constructs/%zz/bytes/<H1>`
- **THEN** the response has status 404, and the workbench process continues

#### Scenario: A workbench with no product

- **WHEN** the workbench process runs with no product
- **THEN** `/constructs/play/bytes/<H1>` gets status 404

#### Scenario: A source file of the page

- **WHEN** the page asks for a file of its code
- **THEN** the development server gives the file as before

### Requirement: The workbench process answers for the product constructs

The workbench process SHALL answer for the product constructs from the bytes of the store `product`, with no request to the product construct. It SHALL use the byte index of the product in the workbench first, and then the byte index of the product construct. A wrong byte index of a product construct, or an error in the answer, SHALL NOT stop the workbench process.

#### Scenario: The media type of both indexes

- **WHEN** the part `product-bytes` has `H1` with `image/png`, and the part `bytes` of `play` has `H1` with `text/html`
- **THEN** `/constructs/play/bytes/<H1>` gets `Content-Type: image/png`

#### Scenario: A wrong index of a product construct

- **WHEN** the part `bytes` of `play`, as the workbench process reads it, holds a value that is not an entry for a hash that the part `product-bytes` does not have
- **THEN** a request for that hash at `/constructs/play/bytes/` gets status 404, and the workbench process continues

#### Scenario: A rewind of the workbench

- **WHEN** `play` runs and holds `H2`, and a client rewinds the workbench hub to before the entry of `H2`
- **THEN** `/bytes/<H2>` gets status 404, and `/constructs/play/bytes/<H2>` gets status 200 and the bytes of `H2`
