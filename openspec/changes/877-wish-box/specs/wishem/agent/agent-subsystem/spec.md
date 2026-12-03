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
