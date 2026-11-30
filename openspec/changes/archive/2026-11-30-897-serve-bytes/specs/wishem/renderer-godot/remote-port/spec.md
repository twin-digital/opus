# Spec Delta

## ADDED Requirements

### Requirement: The Godot remote port gives the URL of bytes

Each remote port SHALL have `bytes_url(hash)`. It SHALL give the URL that the rule of `LINK.md` makes from the address of the link client and the hash. When the address is not a WebSocket address, it SHALL give an empty text.

#### Scenario: The examples of the document

- **WHEN** a link client has the address of an example of "The bytes" in `LINK.md`
- **THEN** `bytes_url` of each of its ports gives the URL of the example

#### Scenario: An address that is not a WebSocket address

- **WHEN** the address of the link client is `http://127.0.0.1:4749/link`
- **THEN** `bytes_url("sha256-ab")` of a port is an empty text
