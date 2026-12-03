# Spec Delta

## ADDED Requirements

### Requirement: The hub side refuses the input types that its server names

A program that serves a link SHALL be able to name input types that the link refuses. For a `submit` with such a type, the hub side SHALL answer with a rejection that has the reason `not-permitted` and a problem that names the type, and SHALL NOT give the input to the hub. The link SHALL stay open. The check SHALL use the type only, and not the ID of the subsystem.

#### Scenario: A refused type

- **WHEN** a server names `code/set-files`, and a client sends it for its input subsystem
- **THEN** the client gets `result` with the reason `not-permitted` and the problem `The link does not permit the input code/set-files.`, the record does not change, and a next input of a different type is accepted

#### Scenario: A subsystem in the process of the hub

- **WHEN** a server names `code/set-files`, and an input subsystem in the process of the hub sends it
- **THEN** the hub accepts it, and each client gets the `applied` message

#### Scenario: No named type

- **WHEN** a server names no type
- **THEN** a client can send each input as before
