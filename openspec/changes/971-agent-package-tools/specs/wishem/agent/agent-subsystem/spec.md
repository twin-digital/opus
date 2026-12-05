## ADDED Requirements

### Requirement: A package request has a limit of 10 minutes

When a request of the running wish waits for 10 minutes, the agent subsystem SHALL send `agent/approve` with `expired` for it. The limit SHALL start at the `agent/ask` that the subsystem sees, and SHALL end at the answer, a stop, a rewind, or the end of the wish. A test can give a shorter limit.

#### Scenario: No answer

- **WHEN** the limit of a test is 300 ms, and a request waits with no answer
- **THEN** the request has the status `expired`, and the tool gives the error of an expired request

### Requirement: Only change inputs are changes of a wish

The number of changes of a wish, the check of the answer, and the removal of the answer SHALL use the live inputs of the wish whose type does not start with `agent/`.

#### Scenario: A request that the designer denies

- **WHEN** a wish sends `agent/ask`, the designer denies it, and the wish ends with no other input
- **THEN** the entry has 0 changes, and `Undo last wish` does not select it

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
