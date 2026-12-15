# Spec Delta

## MODIFIED Requirements

### Requirement: A stage gives the reason of a picture that it drops

For each item of `dropped` of the result of `make`, with the hash of an input picture and a reason, the handler SHALL keep an item of that hash in `runs` with the note `dropped` and the reason, and SHALL NOT put it into `output`. A dropped picture that `runs` does not hold SHALL get a new item with only the notes `run`, `number` (after the new pictures of `make`), and `dropped`. When `make` gives a picture whose item in `runs` has the note `dropped`, the handler SHALL remove the note `dropped` and SHALL add the notes of `make` to the item, and the item SHALL keep its other notes.

#### Scenario: A filter drops one of two pictures

- **WHEN** `make` gives one picture and `dropped` with the other input and the reason `fills 40 % of the frame`
- **THEN** `output` holds one picture, and `runs` holds the other with the note `dropped` `fills 40 % of the frame`

#### Scenario: A dropped picture that the stage did not get

- **WHEN** `make` gives `dropped` with a hash that is not in `input`
- **THEN** the run fails with `The picture <hash> is not a picture of this stage.` and writes nothing

#### Scenario: A picture that passes after a drop

- **WHEN** a run drops a picture, and a later run puts the same hash into `output`
- **THEN** its item in `runs` keeps its label, has no note `dropped`, and has the notes that `make` gives in the later run
