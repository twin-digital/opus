# wishem/agent/wish-list Specification

## Purpose

Defines the model subsystem `agent` of the workbench construct: the inputs of a wish, a stop, an undo, and a report, the part that holds the wishes of the run, and the refusals.

## Requirements

### Requirement: The part agent holds the wishes of the run

The model subsystem `agent` SHALL hold the wishes in the order of their `agent/wish` inputs, at most 100 (the oldest goes first). Each entry SHALL hold the wish ID, the text, the place, the `seq` of its input, the status, the tool names in the order of the calls, the number of changes, and the reply, the problem, or the `seq` of the undo when it has one. The part SHALL also hold the IDs of each wish that it applied, also of an entry that left. The first part SHALL have no wish.

#### Scenario: A new wish

- **WHEN** a client sends `agent/wish` with the wish ID `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73` and the text `make the color fill flicker`
- **THEN** the input is accepted, and the last entry of the part has that ID and text, the place `{ "kind": "wish-box" }`, the status `running`, no tool, and 0 changes

#### Scenario: The 101st wish

- **WHEN** the part holds 100 wishes, and a new wish is accepted
- **THEN** the part holds 100 wishes, and the first wish of the part is the second wish of the run

### Requirement: One wish runs at a time

The part SHALL refuse `agent/wish` while an entry has the status `running` or `stopping` with the problem `A wish runs. Stop it or wait for its reply.`, and while an undo is pending with `An undo runs. Wait for its result.` A refused input SHALL change nothing.

#### Scenario: A second wish

- **WHEN** a wish runs, and a client sends a second `agent/wish`
- **THEN** the input is rejected with the reason `invalid` and the problem `A wish runs. Stop it or wait for its reply.`, and the part does not change

### Requirement: The part refuses a wish that is not correct

The part SHALL refuse `agent/wish` with a problem at the path of the payload key: a wish ID that does not have the form `wish-<UUID in lowercase>`, a wish ID that the part applied before, also of an entry that left (`The wish ID "<id>" is in use.`), an empty text (`The text of a wish is empty.`), a text of more than 20000 characters, a place that is not correct, more than 100 selected IDs, or more than 20 turns.

#### Scenario: An empty text

- **WHEN** a client sends `agent/wish` with the text `   `
- **THEN** the input is rejected with the problem `The text of a wish is empty.` at the path `payload.text`

#### Scenario: A wish ID of an entry that left

- **WHEN** the part holds 100 wishes, a 101st wish is accepted, and a client sends `agent/wish` with the wish ID of the first wish
- **THEN** the input is rejected with the problem `The wish ID "<id>" is in use.`

#### Scenario: A wish ID that is not correct

- **WHEN** a client sends `agent/wish` with the wish ID `wish-1`
- **THEN** the input is rejected with the problem `The wish ID "wish-1" is not correct. A wish ID has the form wish-<UUID in lowercase>.`

### Requirement: A stop marks the running wish

`agent/stop` with the ID of the running wish SHALL set its status to `stopping`. The part SHALL refuse `agent/stop` with `No wish runs.` when no wish runs, and with `The wish <id> does not run.` for a different ID.

#### Scenario: A stop

- **WHEN** a wish runs, and a client sends `agent/stop` with its ID
- **THEN** the status of the wish is `stopping`

#### Scenario: A stop with no wish

- **WHEN** no wish runs, and a client sends `agent/stop`
- **THEN** the input is rejected with the problem `No wish runs.`

### Requirement: An undo selects the last wish that has changes

`agent/undo` SHALL select the last entry that has 1 or more changes and is not undone, and SHALL set the pending undo with the `seq` of the input, that wish ID, and the value of `includeLater` (a list of `seq` numbers, empty by default). The part SHALL refuse it while a wish runs, while an undo is pending, and when no entry fits.

#### Scenario: Two wishes, the second with no change

- **WHEN** the first wish made 3 changes, the second wish made 0 changes, and a client sends `agent/undo`
- **THEN** the pending undo names the first wish

#### Scenario: An undo while a wish runs

- **WHEN** a wish runs, and a client sends `agent/undo`
- **THEN** the input is rejected with the problem `Stop the wish before you undo it.`

#### Scenario: An undo while an undo is pending

- **WHEN** an undo is pending, and a client sends `agent/undo`
- **THEN** the input is rejected with the problem `An undo runs. Wait for its result.`

#### Scenario: An undo with no change to undo

- **WHEN** no entry has a change, and a client sends `agent/undo`
- **THEN** the input is rejected with the problem `No wish of this run has a change to undo.`

### Requirement: Only the agent subsystem reports

The part SHALL apply `agent/report` only from the source `agent-runner`, and SHALL refuse it from each other source with `Only the agent subsystem can report a wish.` The part SHALL refuse a report for a wish that it does not hold with `The wish <id> is not in the part.`

#### Scenario: A report from a page

- **WHEN** a link client sends `agent/report`
- **THEN** the input is rejected with the problem `Only the agent subsystem can report a wish.`, and the part does not change

### Requirement: A report sets the full state

A report of the kind `wish` SHALL set the full state of the entry of its wish: the status, the tool names, the number of changes, the reply, the problem, and the `seq` of the undo. A report of the kind `undo` SHALL set `undo`, also when no undo is pending, and SHALL set the entry of its wish when it carries one.

#### Scenario: A tool call

- **WHEN** the agent subsystem reports the full state of the running wish with the tools of the wish and `writeScript` at the end
- **THEN** the tool names of the wish end with `writeScript`

#### Scenario: A report of an undo after the rewind

- **WHEN** the part has no pending undo, and the agent subsystem reports an `undo` with the status `done` and an entry with the status `done` and `undone`
- **THEN** `undo` holds that result, and the entry holds its end status and `undone`

#### Scenario: A stop after the end

- **WHEN** the status of a wish is `stopping`, and the agent subsystem reports the status `done`
- **THEN** the status of the wish is `done`

### Requirement: The undo takes a list of seq numbers

`agent/undo` SHALL take the field `includeLater`, a list of at most 100 integers, empty by default. The part SHALL refuse other values with `The includeLater list is not correct.`

#### Scenario: A value that is not a list

- **WHEN** a client sends `agent/undo` with `includeLater` set to `true`
- **THEN** the input is rejected with the problem `The includeLater list is not correct.`
