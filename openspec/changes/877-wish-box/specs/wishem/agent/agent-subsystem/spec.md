# Spec Delta

## ADDED Requirements

### Requirement: The end report carries the answer of the session

The end report of a wish SHALL carry the answer that its session keeps at the end, for each end status. With no answer, the report SHALL carry no answer. A report after a rewind SHALL keep the answer of the entry.

#### Scenario: A wish that calls reply

- **WHEN** the adapter calls `setField` and then `reply` with a change of the target `product`, and gives the reply `Done.`
- **THEN** the entry has the status `done`, the reply `Done.`, and the answer of the call of `reply`

#### Scenario: A stop after the reply

- **WHEN** the adapter calls `writeScript` and `reply`, and then waits, and a client sends `agent/stop`
- **THEN** the entry has the status `stopped` and the answer of the call of `reply`

#### Scenario: A rewind to a position where the wish ran

- **WHEN** a wish ended with an answer, and a client rewinds to a position while it ran
- **THEN** the entry has the status `done`, its reply, and its answer again after the report of the agent subsystem

### Requirement: An undo keeps the entries of the later wishes

After the rewind of an undo, the agent subsystem SHALL report again each entry that the rewind removed from the part, except the entry of the undone wish. The report SHALL keep the entries in the order of the part. An entry that was undone SHALL keep `undone`, and any other kept entry SHALL have no change.

#### Scenario: A later wish that made no change

- **WHEN** a wish with changes is followed by a wish with no change, and an undo of the first wish ends
- **THEN** the part holds the entries of both wishes in the same order, and only the entry of the first wish has `undone`
