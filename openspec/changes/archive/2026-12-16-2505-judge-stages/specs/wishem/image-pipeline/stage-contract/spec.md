## MODIFIED Requirements

### Requirement: The result of a run

For each picture of `make`, the handler SHALL put new bytes with `bytes.put`, or SHALL take a hash. A hash that `runs` holds SHALL keep its item. When the outcome has `renote` `true`, that item SHALL keep its reserved notes (`RESERVED_NOTES` less `dropped`) and SHALL get the notes of `make` in place of each other note. Each other picture SHALL get a new item with the notes of `make` and the notes `run` and `number` (from 1, in the order of the new items of the run). The result SHALL write `output` (the items of the run in the order of `make`), `runs`, `run`, and `made`.

#### Scenario: A hash that the stage did not get

- **WHEN** `make` gives a hash that is not a picture of `input` or of `runs`
- **THEN** the run fails with `The picture <hash> is not a picture of this stage.`

#### Scenario: The same picture two times

- **WHEN** `make` gives the same picture two times
- **THEN** `runs` and `output` each hold one item of that hash

#### Scenario: New notes for a held picture

- **WHEN** `runs` holds the item of a hash with the notes `run` 1, `number` 7, `name` `hero`, and `score` 50, and `make` gives that hash with `score` 80 and the outcome has `renote` `true`
- **THEN** `runs` and `output` hold the item with `run` 1, `number` 7, `name` `hero`, `score` 80, and no other note
