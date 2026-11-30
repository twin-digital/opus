# Spec Delta

## ADDED Requirements

### Requirement: The page server of the React page passes the bytes

The page server SHALL pass each request with a path that starts with `/bytes/` to the sample construct on the hub port, and SHALL give its status, headers, and body. When no construct runs, the request SHALL get status 502 and the page server SHALL continue.

#### Scenario: A hash of the construct

- **WHEN** a construct that has the bytes of `H1` runs on the hub port, and a client asks the page server for `/bytes/<H1>`
- **THEN** the response has status 200, the bytes of `H1`, and `Cache-Control: public, max-age=31536000, immutable`

#### Scenario: No construct

- **WHEN** no construct runs on the hub port, and a client asks the page server for `/bytes/<H1>`
- **THEN** the response has status 502, the terminal shows at most the line that a lost link shows, and the page server still gives the page

### Requirement: The sample construct serves the bytes of its model folder

The sample construct SHALL have the part `bytes` with the entries of the hashes of its model, and SHALL serve their bytes at `/bytes/<hash>` on the port of its link. A model with no `bytes` value SHALL give a part `bytes` with no entry.

#### Scenario: A model folder with an asset

- **WHEN** the sample construct starts for a model folder with an asset that has `H1`
- **THEN** `/bytes/<H1>` at its address gets status 200 and the bytes of `H1`

#### Scenario: The sample product

- **WHEN** the sample construct starts for the sample product, which has no asset
- **THEN** it starts as before, and `/bytes/<H1>` gets status 404
