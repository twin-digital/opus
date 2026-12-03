# Spec Delta

## Purpose

Defines the input subsystem that runs each wish of the workbench through an adapter: the wish session, the reports, the stop, the time limit, the undo of a wish, the state after a rewind, and the scripted adapter for tests.

## ADDED Requirements

### Requirement: The agent subsystem runs each wish through the adapter

For each accepted `agent/wish`, the agent subsystem SHALL open a wish session of the tool server with the wish ID, give the adapter the text, the place, the selection, the turns, the address and the token of the session, and the system prompt file, report each tool call, and report the end of the wish. Each change of a tool SHALL be an input with the wish ID as its source.

#### Scenario: A wish with three changes

- **WHEN** the adapter calls `query`, `setField`, `writeScript`, and `writeScript`, and then gives the reply `The color flickers.`
- **THEN** the record holds three inputs with the wish ID as the source, and the entry has the status `done`, the tools in that order, 3 changes, and the reply `The color flickers.`

#### Scenario: The session closes at the end

- **WHEN** a wish ends with any status
- **THEN** the token of its session gets `401` from the tool server

### Requirement: A stop keeps the changes of the wish

When the status of the running wish becomes `stopping`, the agent subsystem SHALL close the wish session first, then stop the adapter, and SHALL report the status `stopped` with the number of changes. A change that the hub accepted before the close SHALL stay.

#### Scenario: A stop after one write

- **WHEN** a wish writes `Count.ts` and then waits, and a client sends `agent/stop`
- **THEN** the entry has the status `stopped` and 1 change, `Count.ts` keeps the write, and a later `agent/undo` restores its first bytes

### Requirement: A wish has a time limit

The agent subsystem SHALL stop a wish that runs for more than 15 minutes, and SHALL report the status `stopped` with the problem `The wish took more than 15 minutes, so the workbench stopped it. The changes that it made stay.`

#### Scenario: A wish that does not end

- **WHEN** the time limit of a test is 200 ms, and the adapter does not end
- **THEN** the entry has the status `stopped` and that problem

### Requirement: The adapter problems are in the entry

When the adapter gives a problem, the agent subsystem SHALL report the status `failed`, the problem code, and the exact text of the problem. The changes that the wish made before the problem SHALL stay.

#### Scenario: The Claude command is not installed

- **WHEN** the adapter gives the problem `not-installed`
- **THEN** the entry has the status `failed` and the text `The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.`

### Requirement: One undo removes each change of one wish

For a pending undo, the agent subsystem SHALL send one `hub/rewind` to the `seq` before the first input whose source is the wish, and SHALL report the result: `done` with the `seq` of the rewind, or `refused` with a problem. After the rewind, the entry of the wish SHALL keep its end status and SHALL hold the `seq` of the rewind as `undone`.

#### Scenario: An undo of a wish

- **WHEN** a wish wrote `Count.ts`, added the script `Hold`, and set a field, and a client sends `agent/undo`
- **THEN** `Count.ts` has its first bytes, `Hold.ts` and `Hold.script.json` do not exist, the field has its first value, the undo is `done`, and the entry is undone

#### Scenario: A second undo

- **WHEN** two wishes made changes, and a client sends `agent/undo` two times
- **THEN** the first undo removes the changes of the second wish, and the second undo removes the changes of the first wish

### Requirement: An undo does not remove a later change of a person with no sign

An input after the target of the undo that the wish did not send, and whose type starts with `store/`, `product/`, `code/`, or `product-code/`, is a later change. With later changes and no `includeLater`, the undo SHALL be `refused` with a problem that names the code paths and the models, and SHALL send no rewind. With `includeLater`, the undo SHALL go on and SHALL name them in its result.

#### Scenario: A hand edit after the wish

- **WHEN** a wish wrote `Count.ts`, a person then edits `Count.ts`, and a client sends `agent/undo`
- **THEN** the undo is `refused` with `The undo also removes 1 later change that the wish did not make: scripts/Count.ts. Send the undo with includeLater to remove it. A copy of each code file stays in .wishem/replaced/.`, and no file changes

#### Scenario: The same undo with includeLater

- **WHEN** a client then sends `agent/undo` with `includeLater: true`
- **THEN** the undo is `done`, its `later` names `scripts/Count.ts`, `Count.ts` has its first bytes, and `.wishem/replaced/` holds the hand edit

### Requirement: An undo that the record cannot do is refused

When the record no longer holds the first input of the wish, or the hub rejects the rewind, the undo SHALL be `refused` with `The record no longer holds the start of the wish, so the wish cannot be undone.` or with the problems of the hub.

#### Scenario: A record that lost the start

- **WHEN** the start of the record is after the first input of the wish, and a client sends `agent/undo`
- **THEN** the undo is `refused` with that text, and no rewind is sent

### Requirement: A rewind stops the running wish and keeps the part true

At each accepted `hub/rewind`, the agent subsystem SHALL stop a running wish with the problem `The wish stopped because the workbench went back to an earlier point.`, and SHALL then report the true status of each entry whose status in the part differs from the status that the subsystem knows.

#### Scenario: A rewind from the page during a wish

- **WHEN** a wish runs, and a link client sends `hub/rewind` to a position after its `agent/wish`
- **THEN** the session closes, the adapter stops, and the entry has the status `stopped` and that problem

#### Scenario: A rewind to a position where an earlier wish ran

- **WHEN** a wish ended with `done`, and a client rewinds to a position while it ran
- **THEN** the entry has the status `done` and its reply again after the report of the agent subsystem

### Requirement: The agent subsystem stops with the workbench

`close()` SHALL close the open session, stop the adapter, wait for its end, and send no input. No process of the adapter SHALL stay.

#### Scenario: A close during a wish

- **WHEN** a wish runs, and the workbench closes
- **THEN** `close()` resolves, and no process of the adapter is left

### Requirement: The scripted adapter calls a fixed list of tools

The scripted adapter SHALL call each tool of its script in order through the tool server with the token of the session, report each call as a tool event, and then give its reply. It SHALL be able to wait after a given call until the stop. It SHALL call no Claude command.

#### Scenario: A script with a wait

- **WHEN** the script holds `writeScript` and a wait after call 1, and the wish runs
- **THEN** the hub accepts the write, the adapter waits, and a stop ends it with no reply
