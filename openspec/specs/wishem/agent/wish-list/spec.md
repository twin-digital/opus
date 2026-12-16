# wishem/agent/wish-list Specification

## Purpose

Defines the model subsystem `agent` of the workbench construct: the inputs of a wish, a stop, an undo, and a report, the part that holds the wishes of the run, and the refusals.

## Requirements

### Requirement: The part agent holds the wishes of the run

The model subsystem `agent` SHALL hold the wishes in the order of their `agent/wish` inputs, at most 100 (the oldest goes first). Each entry SHALL hold the wish ID, the text, the place, the `seq` of its input, the status, the tool names in call order, the number of changes, the package requests (`requests`), and the reply, the answer, the problem, or the undo `seq`. The part SHALL also hold the IDs of each applied wish, also of an entry that left. The first part SHALL have no wish.

#### Scenario: A new wish

- **WHEN** a client sends `agent/wish` with the wish ID `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73` and the text `make the color fill flicker`
- **THEN** the input is accepted, and the last entry of the part has that ID and text, the place `{ "kind": "wish-box" }`, the status `running`, no tool, no request, and 0 changes

#### Scenario: The 101st wish

- **WHEN** the part holds 100 wishes, and a new wish is accepted
- **THEN** the part holds 100 wishes, and the first wish of the part is the second wish of the run

### Requirement: One wish runs at a time

The part SHALL refuse `agent/wish` while an entry has the status `running` or `stopping` with the problem `A wish runs. Stop it or wait for its reply.`, and while an undo is pending with `An undo runs. Wait for its result.` A refused input SHALL change nothing.

#### Scenario: A second wish

- **WHEN** a wish runs, and a client sends a second `agent/wish`
- **THEN** the input is rejected with the reason `invalid` and the problem `A wish runs. Stop it or wait for its reply.`, and the part does not change

### Requirement: The part refuses a wish that is not correct

The part SHALL refuse `agent/wish` with a problem at the path of the payload key: a wish ID that does not have the form `wish-<UUID in lowercase>`, a wish ID that the part applied before, also of an entry that left (`The wish ID "<id>" is in use.`), an empty text (`The text of a wish is empty.`), a text of more than 20000 characters, a place that is not correct, more than 100 selected IDs, or more than 6 turns (`More than 6 turns are given.`).

#### Scenario: An empty text

- **WHEN** a client sends `agent/wish` with the text `   `
- **THEN** the input is rejected with the problem `The text of a wish is empty.` at the path `payload.text`

#### Scenario: A wish ID of an entry that left

- **WHEN** the part holds 100 wishes, a 101st wish is accepted, and a client sends `agent/wish` with the wish ID of the first wish
- **THEN** the input is rejected with the problem `The wish ID "<id>" is in use.`

#### Scenario: A wish ID that is not correct

- **WHEN** a client sends `agent/wish` with the wish ID `wish-1`
- **THEN** the input is rejected with the problem `The wish ID "wish-1" is not correct. A wish ID has the form wish-<UUID in lowercase>.`

#### Scenario: Seven turns

- **WHEN** a client sends `agent/wish` with 7 turns
- **THEN** the input is rejected with the problem `More than 6 turns are given.` at the path `payload.turns`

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

### Requirement: The undo takes a list of seq numbers

`agent/undo` SHALL take the field `includeLater`, a list of at most 100 integers, empty by default. The part SHALL refuse other values with `The includeLater list is not correct.`

#### Scenario: A value that is not a list

- **WHEN** a client sends `agent/undo` with `includeLater` set to `true`
- **THEN** the input is rejected with the problem `The includeLater list is not correct.`

### Requirement: The part caps the text that a wish carries

The part SHALL refuse `agent/wish` with a turn whose wish or reply has more than 2000 characters (`A turn has a text of more than 2000 characters.` at the path `payload.turns`), a selected ID of more than 200 characters (`A selected ID has more than 200 characters.` at the path `payload.selection`), and a `componentType` of more than 200 characters (`The place is not correct.`).

#### Scenario: A turn with a long text

- **WHEN** a client sends `agent/wish` with a turn whose reply has 2001 characters
- **THEN** the input is rejected with the problem `A turn has a text of more than 2000 characters.`

#### Scenario: A turn with a text of 2000 characters

- **WHEN** a client sends `agent/wish` with a turn whose reply has 2000 characters
- **THEN** the input is accepted

#### Scenario: A long selected ID

- **WHEN** a client sends `agent/wish` with a selected ID of 201 characters
- **THEN** the input is rejected with the problem `A selected ID has more than 200 characters.`

### Requirement: An undo can name the wish

The input `agent/undo` MAY carry the field `wish`. When it does, the wish ID SHALL be the ID of the entry that the undo selects, else the part SHALL refuse it with `The wish <id> is not the last wish that has changes.` at the path `payload.wish`, and the part SHALL NOT change.

#### Scenario: An undo that names the last wish

- **WHEN** the second wish made 1 change, and a client sends `agent/undo` with the wish ID of the second wish
- **THEN** the pending undo names the second wish

#### Scenario: An undo that names an earlier wish

- **WHEN** the first and the second wish made changes, and a client sends `agent/undo` with the wish ID of the first wish
- **THEN** the input is rejected with the problem `The wish <id> is not the last wish that has changes.`, and the part does not change

### Requirement: The entry holds the answer of the agent

A report of the kind `wish` SHALL be able to carry an answer: a text, the changes (each with the target `product` or `workbench` and a text), and the assumptions, within the limits of the tool `reply`. The entry SHALL then hold the answer. A report whose answer is not correct SHALL be refused with `The report is not correct.`, and the part SHALL NOT change.

#### Scenario: A report with an answer

- **WHEN** the agent subsystem reports the status `done` with the answer `{ "text": "The color fill flickers.", "changes": [{ "target": "product", "text": "The script Color picks a warm color." }], "assumptions": ["Two times a second."] }`
- **THEN** the entry holds that answer

#### Scenario: An answer with an unknown target

- **WHEN** the agent subsystem reports an answer with a change of the target `game`
- **THEN** the input is rejected with the problem `The report is not correct.`

### Requirement: The last turns of a new wish

The last turns SHALL be the last 6 entries of the part with the status `done`, `stopped`, or `failed`, oldest first. The wish of a turn SHALL be the text of the entry. Each text of a turn SHALL be cut at 2000 characters, with `…` as the last character.

#### Scenario: Eight ended wishes

- **WHEN** the part holds 8 ended entries
- **THEN** the last turns are the entries 3 to 8, in that order

#### Scenario: A long text

- **WHEN** the text of an entry has 2500 characters
- **THEN** the wish of its turn has the first 1999 characters and `…`

### Requirement: The reply of a turn

The reply of a turn SHALL be the text of the answer, with a line `[game] <text>` or `[workbench] <text>` for each change and a line `Assumptions: <a>; <b>` when it has assumptions. With no answer, it SHALL be the reply, else `The wish failed: <problem>` or `The wish stopped: <problem>`. A stopped entry with no problem SHALL add the line `The designer stopped this wish.`, and an undone entry the line `The designer undid this wish.`

#### Scenario: An undone wish with an answer

- **WHEN** an entry has the answer with the text `The color fill flickers.`, one change of the target `product` with the text `Color flickers.`, and no assumption, and it has `undone`
- **THEN** its reply in the turns is `The color fill flickers.\n[game] Color flickers.\nThe designer undid this wish.`

#### Scenario: A failed wish

- **WHEN** an entry has the status `failed`, no reply, and the problem `The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`
- **THEN** its reply in the turns is `The wish failed: The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`

### Requirement: agent/ask adds a package request to the running wish

`agent/ask` SHALL add a request with the status `waiting` and its `seq` to `requests` of the running wish. Its payload is the wish ID, `name`, `range`, `side`, `version`, `size` (bytes or `null`), `dependencies`, and `installScript`. The source SHALL be the ID of that wish, and the status of the wish `running`. A wish SHALL hold at most 20 requests.

#### Scenario: A request

- **WHEN** the running wish sends `agent/ask` for `noise` `^1.0.0` on the product, version `1.0.0`, size 120
- **THEN** the entry has one request with these values and the status `waiting`

### Requirement: The part refuses a request that is not correct

The part SHALL refuse `agent/ask` with `Only the running wish can ask for a package.` from another source or while the wish is `stopping`, with `A package request waits for the designer. Wait for its answer.` while a request of the wish waits, with `A wish can ask for at most 20 packages.`, and with the problem of `core` for a name, range, or side. A payload whose wish ID is not the source SHALL get `Only the running wish can ask for a package.` The part SHALL refuse a version, a size, a number of dependencies, or an install script flag that is not correct with `The version is not correct.`, `The size is not correct.`, `The number of dependencies is not correct.`, or `The install script flag is not correct.`

#### Scenario: A second request

- **WHEN** a request of the running wish waits, and the wish sends `agent/ask` again
- **THEN** the input is rejected with `A package request waits for the designer. Wait for its answer.`, and the part does not change

#### Scenario: A request from a person

- **WHEN** a link client sends `agent/ask` with the ID of the running wish
- **THEN** the input is rejected with `Only the running wish can ask for a package.`

### Requirement: agent/approve answers a waiting request

`agent/approve { wish, seq, answer }` SHALL set the status of the waiting request `seq` of the wish to `allowed` or `denied` for the answer `allow` or `deny`, and to `expired` for `expired`. Only a source that is not a wish ID and not `agent-runner` SHALL send `allow` or `deny`. Only `agent-runner` SHALL send `expired`. The part SHALL refuse a different answer with `The answer is not correct.`, `allow` or `deny` from a wish ID or `agent-runner` with `Only the designer can answer a package request.`, and `expired` from a different source with `Only the agent subsystem can expire a package request.`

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

### Requirement: The entry holds the time totals of the wish

A wish report MAY hold `times`: whole numbers of 0 or more for `totalMs`, `modelMs`, `toolMs`, `checkMs`, `calls`, and `turns`, and the optional `apiMs` and `outputTokens`. The part SHALL refuse a report whose `times` does not have that form. A report SHALL set or remove `times` of the entry, like each other field of the full state.

#### Scenario: A report with totals

- **WHEN** the agent subsystem reports the status `done` with `times` `{ totalMs: 446000, modelMs: 301200, toolMs: 144800, checkMs: 92300, calls: 22, turns: 31 }`
- **THEN** the entry holds that `times`

#### Scenario: A report with totals that are not correct

- **WHEN** the agent subsystem reports `times` with `totalMs` -1
- **THEN** the part refuses the report, and the entry does not change

#### Scenario: An undo keeps the totals

- **WHEN** an undo of a wish with `times` is done
- **THEN** the entry of the wish still holds the same `times`

### Requirement: agent/ask can ask for a run

`agent/ask` with `kind` `run` SHALL add a run request with `stage`, `file`, `price` (a number or `null`), the status `waiting`, and its `seq` to `requests` of the running wish. The source, the waiting request, the answer, the expiry, and the stop SHALL follow the rules of a package request. The part SHALL refuse a stage, a file, or a price that is not correct with `The stage is not correct.`, `The file is not correct.`, or `The price is not correct.` The limit of 20 requests SHALL count both kinds, and a run request over the limit SHALL get `A wish can ask the designer at most 20 questions.`

#### Scenario: A run request

- **WHEN** the running wish sends `agent/ask` with `kind` `run`, `stage` `Generate`, `file` `assets/ship.png`, and `price` 0.02
- **THEN** the entry has one run request with these values and the status `waiting`
