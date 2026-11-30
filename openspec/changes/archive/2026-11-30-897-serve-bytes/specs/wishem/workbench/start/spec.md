# Spec Delta

## MODIFIED Requirements

### Requirement: The page address also carries the link

The address that serves the page SHALL pass a WebSocket at the path `/link` and the HTTP requests whose path starts with `/bytes/` to the server of the construct. The page server SHALL pass no other path to the server of the construct.

#### Scenario: A link through the address of the page

- **WHEN** the workbench runs and a client opens a link at `/link` of the address of the page
- **THEN** the client gets the `welcome` message of the hub, and an input that the client sends changes `state.json`

#### Scenario: A path that only starts with /link

- **WHEN** the workbench runs and a client asks for `/linkx` at the address of the page
- **THEN** the server of the construct does not get the request

#### Scenario: A path that starts with /bytes and not with /bytes/

- **WHEN** the workbench runs and a client asks for `/bytesx` at the address of the page
- **THEN** the server of the construct does not get the request
