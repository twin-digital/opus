## ADDED Requirements

### Requirement: A package request has a limit of 10 minutes

When a request of the running wish waits for 10 minutes, the agent subsystem SHALL send `agent/approve` with `expired` for it. The limit SHALL start at the `agent/ask` that the subsystem sees, and SHALL end at the answer, a stop, a rewind, or the end of the wish. A test can give a shorter limit.

#### Scenario: No answer

- **WHEN** the limit of a test is 300 ms, and a request waits with no answer
- **THEN** the request has the status `expired`, and the tool gives the error of an expired request

### Requirement: A stop or a rewind during a request

A stop of a wish while a request waits SHALL end the tool call with the error of a closed session and send no `packages/add`. A rewind while a request waits SHALL stop the wish with the problem of a rewind. A rewind to a position where a request waits SHALL give the entry the status of its end and the request the status `stopped`.

#### Scenario: Stop during the wait

- **WHEN** a request waits, and the designer selects **Stop**
- **THEN** the wish ends with the status `stopped`, the request is `stopped`, and the record holds no `packages/add` of the wish

#### Scenario: A rewind into a wait

- **WHEN** a wish asked for `noise`, the designer allowed it, the wish ended, and a client rewinds to the position after `agent/ask` and before `agent/approve`
- **THEN** the entry has its end status, and the request has the status `stopped` and shows no **Allow**

## MODIFIED Requirements

### Requirement: A wish has a time limit

The agent subsystem SHALL stop a wish that runs for more than 15 minutes, and SHALL report the status `stopped` with the problem `The wish took more than 15 minutes, so the workbench stopped it. The changes that it made stay.` The time while a package request of the wish waits SHALL not count.

#### Scenario: A wish that does not end

- **WHEN** the time limit of a test is 200 ms, and the adapter does not end
- **THEN** the entry has the status `stopped` and that problem

#### Scenario: A wait does not count

- **WHEN** the time limit of a test is 600 ms, the limit of a request is 5 s, a request waits for 1 s, and the adapter then ends at once after the answer
- **THEN** the entry has the status `done`

### Requirement: A rewind keeps the part true

After the stop, the agent subsystem SHALL report the true state of each entry and of the undo whose state in the part differs from the state that the subsystem knows: one `agent/report` for each, where the report of the undo carries the entry of its wish. The `changes` of a reported entry SHALL be the number of live inputs of the wish after its `agent/wish` whose type does not start with `agent/`. It SHALL forget a wish whose entry the part lacks.

#### Scenario: A rewind to before a wish

- **WHEN** a wish ended with `done`, and a link client rewinds to a position before its `agent/wish`
- **THEN** the part has no entry of the wish, the agent subsystem reports nothing for it, and a later `agent/wish` with a new wish ID runs

#### Scenario: A rewind to between the start of a wish and its first change

- **WHEN** two wishes ended with changes, a client rewinds to the `agent/wish` of the second wish, and a client sends `agent/undo`
- **THEN** the entry of the second wish has 0 changes, and the undo removes the changes of the first wish

#### Scenario: A rewind to a position where an earlier wish ran

- **WHEN** a wish ended with `done`, and a client rewinds to a position while it ran
- **THEN** the entry has the status `done` and its reply again after the report of the agent subsystem

#### Scenario: A request that the designer denies

- **WHEN** a wish sends `agent/ask`, the designer denies it, and the wish ends with no other input
- **THEN** the entry has 0 changes, and `Undo last wish` does not select it

### Requirement: One undo removes each change of one wish

For a pending undo, the agent subsystem SHALL send one `hub/rewind` to the `seq` before the first live input whose source is the wish, and then one report that sets the undo result (`done` with the `seq` of the rewind) and the entry of the wish. The entry SHALL keep its end status, tools, changes, and reply, SHALL hold the `seq` of the rewind as `undone`, and SHALL hold no requests, because the rewind removes `agent/ask` and `agent/approve`.

#### Scenario: An undo of a wish

- **WHEN** a wish wrote `Count.ts`, added the script `Hold`, and set a field, and a client sends `agent/undo`
- **THEN** `Count.ts` has its first bytes, `Hold.ts` and `Hold.script.json` do not exist, the field has its first value, the undo is `done`, and the entry has its end status and `undone`

#### Scenario: An undo of a wish with an allowed package

- **WHEN** a wish asked for `noise`, the designer allowed it, the install ended, and a client sends `agent/undo`
- **THEN** `product/package.json` does not name `noise`, the undo is `done`, and the entry has its end status, `undone`, and no request
