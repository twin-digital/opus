# Spec Delta

## ADDED Requirements

### Requirement: The page reaches the bytes through the workbench process

The workbench process SHALL serve at the address of the page the bytes of the workbench at `/bytes/<hash>`, and the bytes of a running product construct `<id>` at `/constructs/<id>/bytes/<hash>`, with the status, the headers, and the body of the bytes handler. A construct that does not run SHALL get status 404 with `Cache-Control: no-store`. The workbench process SHALL answer for the product constructs from the bytes of the store `product`, with no request to the product construct.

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
