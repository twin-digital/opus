# Spec Delta

## ADDED Requirements

### Requirement: The rewind of a wish undo carries the undo mark

The `hub/rewind` of a wish undo SHALL carry `step: 'undo'` and `redo`, the `seq` of the input `agent/undo` minus 1. A rewind to that `redo` target SHALL give the entry of the wish with no `undone`, and a later `agent/undo` SHALL undo the wish again.

#### Scenario: The mark of the rewind

- **WHEN** a wish wrote `Count.ts`, and a client sends `agent/undo` with the `seq` 12
- **THEN** the rewind of the undo has the payload `{ seq: <first input of the wish minus 1>, step: 'undo', redo: 11 }`

#### Scenario: A redo of a wish undo

- **WHEN** the undo of the wish is done, and the change runner sends `hub/rewind` with `{ seq: 11, step: 'redo' }`
- **THEN** `Count.ts` has the text of the wish, the entry of the wish has no `undone`, and `Undo last wish` can undo it again
