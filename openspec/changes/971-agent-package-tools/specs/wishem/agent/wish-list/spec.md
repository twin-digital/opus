## ADDED Requirements

### Requirement: agent/ask adds a package request to the running wish

`agent/ask` SHALL add a request with the status `waiting` and its `seq` to `requests` of the running wish. Its payload is the wish ID, `name`, `range`, `side`, `version`, `size` (bytes or `null`), `dependencies`, and `installScript`. The source SHALL be the ID of that wish, and the status of the wish `running`. A wish SHALL hold at most 20 requests.

#### Scenario: A request

- **WHEN** the running wish sends `agent/ask` for `noise` `^1.0.0` on the product, version `1.0.0`, size 120
- **THEN** the entry has one request with these values and the status `waiting`

### Requirement: The part refuses a request that is not correct

The part SHALL refuse `agent/ask` with `Only the running wish can ask for a package.` from another source or while the wish is `stopping`, with `A package request waits for the designer. Wait for its answer.` while a request of the wish waits, with `A wish can ask for at most 20 packages.`, and with the problem of `core` for a name, range, or side.

#### Scenario: A second request

- **WHEN** a request of the running wish waits, and the wish sends `agent/ask` again
- **THEN** the input is rejected with `A package request waits for the designer. Wait for its answer.`, and the part does not change

#### Scenario: A request from a person

- **WHEN** a link client sends `agent/ask` with the ID of the running wish
- **THEN** the input is rejected with `Only the running wish can ask for a package.`

### Requirement: agent/approve answers a waiting request

`agent/approve { wish, seq, answer }` SHALL set the status of the waiting request `seq` of the wish to `allowed` or `denied` for the answer `allow` or `deny`, and to `expired` for `expired`. Only a source that is not a wish ID and not `agent-runner` SHALL send `allow` or `deny`. Only `agent-runner` SHALL send `expired`.

#### Scenario: Allow from the page

- **WHEN** a request waits, and the page sends `agent/approve` with its `seq` and `allow`
- **THEN** the request has the status `allowed`

#### Scenario: A wish answers its own request

- **WHEN** a request waits, and the wish sends `agent/approve` with `allow`
- **THEN** the input is rejected with `Only the designer can answer a package request.`, and the request waits

### Requirement: An answer to a request that does not wait is refused

The part SHALL refuse `agent/approve` with `The package request <seq> does not wait.` when the wish has no request with that `seq` or the request does not have the status `waiting`, and the part SHALL not change.

#### Scenario: A second answer

- **WHEN** a request is `allowed`, and a client sends `agent/approve` with `deny` for it
- **THEN** the input is rejected with `The package request <seq> does not wait.`, and the request stays `allowed`

### Requirement: A stop or an end of a wish ends its waiting request

`agent/stop` of a wish SHALL set its waiting request to `stopped`. A report that sets the status of the wish to `done`, `stopped`, or `failed` SHALL set its waiting request to `stopped`. A report SHALL keep the requests of the entry, and a kept entry of an undo report SHALL keep its requests.

#### Scenario: A stop while a request waits

- **WHEN** a request waits, and a client sends `agent/stop` with the ID of the wish
- **THEN** the wish is `stopping`, and the request is `stopped`

#### Scenario: A tool report while a request waits

- **WHEN** a request waits, and the agent subsystem reports the running wish with one more tool
- **THEN** the request still waits

## MODIFIED Requirements

### Requirement: The part agent holds the wishes of the run

The model subsystem `agent` SHALL hold the wishes in the order of their `agent/wish` inputs, at most 100 (the oldest goes first). Each entry SHALL hold the wish ID, the text, the place, the `seq` of its input, the status, the tool names in call order, the number of changes, the package requests (`requests`), and the reply, the answer, the problem, or the undo `seq`. The part SHALL also hold the IDs of each applied wish, also of an entry that left. The first part SHALL have no wish.

#### Scenario: A new wish

- **WHEN** a client sends `agent/wish` with the wish ID `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73` and the text `make the color fill flicker`
- **THEN** the input is accepted, and the last entry of the part has that ID and text, the place `{ "kind": "wish-box" }`, the status `running`, no tool, no request, and 0 changes

#### Scenario: The 101st wish

- **WHEN** the part holds 100 wishes, and a new wish is accepted
- **THEN** the part holds 100 wishes, and the first wish of the part is the second wish of the run


### Requirement: A report sets the full state

A report of the kind `wish` SHALL set the full state of the entry of its wish, except its requests. A report with no answer SHALL remove the answer of the entry. A report of the kind `undo` SHALL set `undo`, also when no undo is pending, and SHALL set the entry of its wish when it carries one. A report of the kind `undo` with `kept` SHALL add each entry of `kept` that the part lacks after the entries of the part, and the ID of each such entry to the IDs that the part applied.

#### Scenario: A tool call

- **WHEN** the agent subsystem reports the full state of the running wish with the tools of the wish and `writeScript` at the end
- **THEN** the tool names of the wish end with `writeScript`

#### Scenario: A report of an undo after the rewind

- **WHEN** the part has no pending undo, and the agent subsystem reports an `undo` with the status `done` and an entry with the status `done` and `undone`
- **THEN** `undo` holds that result, and the entry holds its end status and `undone`

#### Scenario: A report of an undo with kept entries

- **WHEN** the agent subsystem reports an `undo` with the status `done` and a kept entry that the part lacks
- **THEN** the part holds the kept entry after its other entries, and the wish ID of the kept entry is in the IDs that the part applied

#### Scenario: A stop after the end

- **WHEN** the status of a wish is `stopping`, and the agent subsystem reports the status `done`
- **THEN** the status of the wish is `done`

#### Scenario: A report with no answer after a report with an answer

- **WHEN** an entry holds an answer, and the agent subsystem reports the full state of the wish with no answer
- **THEN** the entry holds no answer

#### Scenario: A report keeps the requests

- **WHEN** an entry holds an `allowed` request, and the agent subsystem reports the status `done`
- **THEN** the entry still holds the `allowed` request
