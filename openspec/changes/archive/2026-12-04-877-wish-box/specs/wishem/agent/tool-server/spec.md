# Spec Delta

## MODIFIED Requirements

### Requirement: The tool server is an MCP endpoint on the loopback address

The workbench process SHALL serve the tool server with the MCP transport Streamable HTTP at the path `/mcp`. The tool server SHALL listen only on `127.0.0.1`, on a port that the system selects. It SHALL accept a client of the MCP revision 2026-07-28 and a client of a 2025 revision.

#### Scenario: The address

- **WHEN** the workbench starts
- **THEN** the tool server listens on `127.0.0.1` and on no other address, and its address has the form `http://127.0.0.1:<port>/mcp`

#### Scenario: A connection from a different computer

- **WHEN** the tool server runs, and a program connects to its port on a network address of the computer that is not the loopback address
- **THEN** the connection is refused

#### Scenario: The list of the tools

- **WHEN** a client with the token of an open wish session sends `tools/list`
- **THEN** the result names `guide`, `query`, `readScript`, `readView`, `checkScript`, `checkView`, `writeScript`, `writeView`, `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addEntity`, `removeEntity`, `addComponent`, `removeComponent`, `setField`, `clearField`, `setEnabled`, `putImage`, `addAsset`, `removeAsset`, and `reply` in that order, and no other tool

#### Scenario: A client of a 2025 revision

- **WHEN** a client starts with the `initialize` request of the revision 2025-06-18, with the token of an open wish session, and then calls `guide`
- **THEN** the tool server gives the result of `initialize` and the result of `guide`

## ADDED Requirements

### Requirement: The tool reply keeps the answer of the agent

The tool `reply` SHALL take `text` (1 to 4000 characters), `changes` (at most 50 items, each with `target` `product` or `workbench` and `text` of 1 to 500 characters), and `assumptions` (at most 20 texts of 1 to 500 characters). It SHALL send no input. When the wish session is closed, it SHALL give the error result `The wish session is closed.` and keep no answer. When its check passes, the wish session SHALL keep the answer in place of an earlier answer, and the result SHALL give the answer.

#### Scenario: An answer of a wish that changed the product

- **WHEN** a wish set a field of the product, and the agent calls `reply` with the text `The color fill flickers.`, one change with the target `product`, and the assumption `Two times a second.`
- **THEN** the result is not an error, the session keeps that answer, and the record holds no new input

#### Scenario: A reply after the session closed

- **WHEN** a wish session is closed, and the agent calls `reply` with a correct answer
- **THEN** the result is the error `The wish session is closed.`, and the session keeps no answer

#### Scenario: Arguments that are not correct

- **WHEN** the agent calls `reply` with an empty text, or with 21 assumptions
- **THEN** the result is an error with the problem of the argument, and the session keeps no answer

### Requirement: The tool reply checks the targets against the changes of the wish

The check SHALL use the live inputs whose source is the wish. A change with a target on which the wish made no change SHALL give the error `The reply tags a change "<tag>", but the wish made no change of the target <target>.` A target on which the wish made a change and that no change of the answer names SHALL give the error `The wish changed the target <target>, but the reply tags no change "<tag>".` The tag of `product` is `game`, and the tag of `workbench` is `workbench`.

#### Scenario: A tag with no change

- **WHEN** a wish changed only the product, and the agent calls `reply` with a change of the target `workbench`
- **THEN** the result is the error `The reply tags a change "workbench", but the wish made no change of the target workbench.`, and the session keeps no answer

#### Scenario: A change with no tag

- **WHEN** a wish wrote a script of the workbench and set a field of the product, and the agent calls `reply` with one change of the target `product`
- **THEN** the result is the error `The wish changed the target workbench, but the reply tags no change "workbench".`

#### Scenario: A wish with no change

- **WHEN** a wish made no change, and the agent calls `reply` with no change
- **THEN** the result is not an error

### Requirement: A change after the reply removes the answer

When the hub accepts an input of the wish after the session kept an answer, the session SHALL remove the answer. The session SHALL also give no answer when the live inputs of the wish no longer pass the check of the targets for that answer (for example after a rewind). The agent SHALL then call `reply` again to give an answer.

#### Scenario: A write after the reply

- **WHEN** the agent calls `reply`, and then calls `writeScript`, which the hub accepts
- **THEN** the session keeps no answer

#### Scenario: A rewind after the reply

- **WHEN** the agent calls `reply` with a change of the target `product`, and a rewind then removes the input of the wish that changed the product
- **THEN** the session keeps no answer
