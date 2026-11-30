# Spec Delta

## ADDED Requirements

### Requirement: The page server of the PixiJS page passes the bytes

The page server SHALL pass each request with a path that starts with `/bytes/` to the construct on the hub port, and SHALL give its status, headers, and body.

#### Scenario: A hash of the construct

- **WHEN** a construct that has the bytes of `H1` runs on the hub port, and a client asks the page server for `/bytes/<H1>`
- **THEN** the response has status 200, the bytes of `H1`, and `Cache-Control: public, max-age=31536000, immutable`

#### Scenario: An unknown hash

- **WHEN** a client asks the page server for a hash that the construct does not have
- **THEN** the response has status 404 and `Cache-Control: no-store`
