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
