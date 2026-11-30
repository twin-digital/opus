# Spec Delta

## MODIFIED Requirements

### Requirement: A product construct can serve other requests on the port of its link

The function that starts a product construct SHALL take an optional request handler, and SHALL give it to the server of its link. The product construct SHALL give the HTTP address of that server. The construct manager SHALL start each product construct with no handler except the bytes handler.

#### Scenario: A handler

- **WHEN** a program starts a product construct on port 0 with a handler that answers `GET /` with status 200
- **THEN** `GET /` at the HTTP address of the construct gets status 200, and the link at the same port gives `welcome`

#### Scenario: The construct manager

- **WHEN** the construct manager starts the construct `play`
- **THEN** `GET /` at the address of its link gets status 404

## ADDED Requirements

### Requirement: A product construct serves the bytes of the product

A launcher SHALL take an optional function that reads the bytes of a hash. With it, each product construct that the launcher starts SHALL answer `/bytes/<hash>` on the port of its link, for each hash that its part `bytes` has. With no function, or with no part `bytes`, the path SHALL get status 404. With a function, that answer SHALL be the answer of the bytes handler. `wishem start` and the workbench process SHALL give the function that reads the bytes of the store `product`.

#### Scenario: The bytes of play

- **WHEN** `wishem start` runs with a product that has an asset with `H1`, and `play` is `running`
- **THEN** a request for `/bytes/<H1>` at the address of the link of `play` gets status 200, the 75 bytes, and the headers of the bytes handler

#### Scenario: New bytes while play runs

- **WHEN** a person saves the bytes of `H2` in the asset file, and the part `bytes` of `play` has the entry of `H2`
- **THEN** a request for `/bytes/<H2>` at `play` gets the bytes of `H2`

#### Scenario: A hash that play does not have

- **WHEN** a client asks `play` for a hash that its part `bytes` does not have
- **THEN** the response has status 404, and the launcher gets no request for the hash

### Requirement: The product construct process gets bytes through its IPC channel

The product construct process SHALL ask its parent for the bytes of a hash through its IPC channel and SHALL read no file of the product model folder for them. Two requests at the same time SHALL each get their own bytes. When the parent gives an error, or gives no answer in the answer limit, the request SHALL get status 503 and the construct SHALL continue. The parent SHALL read only a content hash.

#### Scenario: The permission model stays

- **WHEN** the launcher starts a product construct process with the function that reads bytes
- **THEN** the flags of the process are the flags of a start with no function

#### Scenario: Two hashes at the same time

- **WHEN** a client asks `play` for `H1` and `H2` at the same time, and the read of `H1` ends after the read of `H2`
- **THEN** each response holds the bytes of its own hash

#### Scenario: A read that fails

- **WHEN** the function that reads bytes rejects
- **THEN** the response has status 503, `play` is still `running`, and a next request with a read that resolves gets status 200

#### Scenario: A read that does not end

- **WHEN** the function that reads bytes never settles
- **THEN** the response has status 503 after the answer limit, the read uses no place of the 4 active requests after that limit, and `play` is still `running`

#### Scenario: A stop during a read

- **WHEN** the construct manager stops `play` while a read of bytes is not complete
- **THEN** the process of `play` ends, the request of the client ends, and the later end of the read causes no error in the parent

### Requirement: The parent limits the requests for bytes

For each product construct, the parent SHALL have at most 4 requests active and at most 256 requests in a queue, and SHALL give an error for each request above.

#### Scenario: Many requests at the same time

- **WHEN** a product construct sends 261 requests and no read ends
- **THEN** the function that reads bytes gets 4 calls, request 261 gets an error at once, and the end of one read gives the fifth call
