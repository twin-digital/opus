# Spec Delta

## ADDED Requirements

### Requirement: A rewind can carry the mark of an undo control

The hub SHALL accept an optional `step` in the payload of `hub/rewind`. With `step: 'undo'` it SHALL also hold `redo`, an integer from the start of the record to the `seq` of the rewind minus 1. With `step: 'redo'` it SHALL hold no `redo`. The hub SHALL reject another form with the reason `invalid` and a problem at `payload.step` or `payload.redo`. The hub SHALL keep the mark in the record and SHALL use only `seq` for the state.

#### Scenario: An undo mark

- **WHEN** a hub accepted the inputs 1 to 5, and an input subsystem sends `hub/rewind` with `{ seq: 2, step: 'undo', redo: 4 }`
- **THEN** the result is accepted with the sequence number 6, the joined state is equal to the joined state after the input 2, and the recorded payload is `{ seq: 2, step: 'undo', redo: 4 }`

#### Scenario: A redo mark

- **WHEN** after that rewind the input subsystem sends `hub/rewind` with `{ seq: 4, step: 'redo' }`
- **THEN** the joined state is equal to the joined state after the input 4

#### Scenario: An undo mark with no redo target

- **WHEN** an input subsystem sends `hub/rewind` with `{ seq: 2, step: 'undo' }`
- **THEN** the result is a rejection with the reason `invalid` and a problem at the path `payload.redo`, and the record does not change

#### Scenario: An unknown mark

- **WHEN** an input subsystem sends `hub/rewind` with `{ seq: 2, step: 'back' }`
- **THEN** the result is a rejection with the reason `invalid` and a problem at the path `payload.step`
