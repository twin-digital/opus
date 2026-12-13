## ADDED Requirements

### Requirement: stage makes the script of a stage type

`stage(make, options?)` of `@thrashplay/wishem-scripts` SHALL give a script with one task handler, for the custom event `run`. The handler SHALL call `make` with the request (`input`, `settings`, `values`, `runs`, `run`) and the stage context. `settings` SHALL hold each prop that is not a standard field. `values` SHALL hold the values of the event. `options.timeLimit` SHALL be the time limit of the task.

#### Scenario: A stage that flips each picture

- **WHEN** the event `run` comes to a stage whose `input` holds two pictures, and `make` gives two new pictures
- **THEN** the result of the task writes `output` with two items, `runs` with the same two items, `run` `1`, and `made` with the mark of the props that the task got

#### Scenario: A run with no stage sidecar

- **WHEN** the task context has no `sidecar.stage`
- **THEN** the run fails with `The script has no key stage in its sidecar.` and writes nothing

#### Scenario: No handler for changed

- **WHEN** an input changes a setting of a stage
- **THEN** no handler of the stage script runs

### Requirement: The result of a run

For each picture of `make`, the handler SHALL put new bytes with `bytes.put`, or SHALL take a hash. A hash that `runs` holds SHALL keep its item. Each other picture SHALL get a new item with the notes of `make` and the notes `run` and `number` (from 1, in the order of the new items of the run). The result SHALL write `output` (the items of the run in the order of `make`), `runs`, `run`, and `made`.

#### Scenario: A hash that the stage did not get

- **WHEN** `make` gives a hash that is not a picture of `input` or of `runs`
- **THEN** the run fails with `The picture <hash> is not a picture of this stage.`

#### Scenario: The same picture two times

- **WHEN** `make` gives the same picture two times
- **THEN** `runs` and `output` each hold one item of that hash

### Requirement: A run replaces the output or adds to it

A run of a stage with no `each` and the event value `add` `true` SHALL write `output` as the old output and then the new pictures of the run. Each other run of a stage with no `each` SHALL give `make` the full input and SHALL replace `output`. Each successful run SHALL write `taken` with its full input, less each hash of `failed`.

#### Scenario: One more batch of a source stage

- **WHEN** the output of a source stage holds four pictures, and the event `run` with `add` `true` makes four pictures
- **THEN** `output` holds the eight pictures, the four old pictures first

### Requirement: A stage that works on each picture gets only the new pictures

A run of a stage whose sidecar has `each` `true` SHALL add when the settings part of `made` is the settings part of its mark and `input` holds each picture of `taken`. `make` SHALL then get only the pictures of `input` that `taken` does not hold, with `add` `true`, and `output` SHALL be the old output and then the new pictures. Each other run of the stage SHALL replace. The event value `add` SHALL NOT change a run of a stage with `each`.

#### Scenario: A filter gets only the new pictures

- **WHEN** a stage with `each` passed two of four pictures, and its input then holds the same four pictures and four new pictures, and the stage runs
- **THEN** `make` gets the four new pictures, and `output` holds the two old pictures and then the new pictures that pass

#### Scenario: A changed setting of a filter

- **WHEN** a setting of the stage with `each` changes, and the stage runs, also with `add` `true`
- **THEN** `make` gets each picture of the input, and `output` holds only the pictures of this run

#### Scenario: A picture that leaves the input

- **WHEN** the input of the stage with `each` no longer holds a picture of `taken`
- **THEN** the run gives `make` the full input and replaces `output`

#### Scenario: A stage with no each

- **WHEN** the input of a stage with no `each` grows by four pictures
- **THEN** `make` gets the full input

### Requirement: The other writes of a run

The result of a run SHALL write `problem`, or SHALL clear it when `make` gives none. It SHALL add `spent` of `make` to the field `spent`. It SHALL write each prop of `write` and each write of `through`. `made` SHALL be the mark of the props after the writes of `write`.

#### Scenario: A price

- **WHEN** the field `spent` holds `0.16`, and `make` gives `spent` `0.08`
- **THEN** the result writes `spent` `0.24`

### Requirement: A stage gives the reason of a picture that it drops

For each item of `dropped` of the result of `make`, with the hash of an input picture and a reason, the handler SHALL keep an item of that hash in `runs` with the note `dropped` and the reason, and SHALL NOT put it into `output`. A dropped picture that `runs` does not hold SHALL get a new item with only the notes `run`, `number` (after the new pictures of `make`), and `dropped`.

#### Scenario: A filter drops one of two pictures

- **WHEN** `make` gives one picture and `dropped` with the other input and the reason `fills 40 % of the frame`
- **THEN** `output` holds one picture, and `runs` holds the other with the note `dropped` `fills 40 % of the frame`

#### Scenario: A dropped picture that the stage did not get

- **WHEN** `make` gives `dropped` with a hash that is not in `input`
- **THEN** the run fails with `The picture <hash> is not a picture of this stage.` and writes nothing

#### Scenario: A picture that passes after a drop

- **WHEN** a run drops a picture, and a later run puts the same hash into `output`
- **THEN** its item in `runs` keeps its label and has no note `dropped`

### Requirement: The outcomes of make

The handler SHALL accept a result of `make` with no picture, and a result with a part of the pictures and a problem. A note of `PIPELINE_NOTES` and an error of `make` SHALL fail the run with no write. A hash of `failed` that is not in the request `input` SHALL fail the run with `The picture <hash> is not a picture of this stage.` and no write.

#### Scenario: No picture

- **WHEN** `make` gives `{ pictures: [] }`
- **THEN** the result writes `output` `[]`, and `run` and `made`

#### Scenario: A part of the pictures

- **WHEN** `make` gives one picture and `problem` `1 of 2 pictures was made: The service answered 500.`
- **THEN** the task is `idle`, `output` has one item, and the field `problem` holds the text

#### Scenario: A filter retries the pictures that failed

- **WHEN** a stage with `each` gets the pictures a and b, and `make` passes a, gives `failed` [b] and a problem
- **THEN** `taken` holds only a, and the next run gives `make` only b, with `add` `true`, and `output` keeps a

#### Scenario: A reserved note

- **WHEN** `make` gives a picture with the note `run`
- **THEN** the run fails with `The note "run" is reserved.`

#### Scenario: A note with a fixed meaning

- **WHEN** `make` gives a picture with the notes `prompt` `a red ship` and `price` `0.08`
- **THEN** the new item has the two notes

#### Scenario: An error of make

- **WHEN** `make` throws `Error('The file is not a PNG.')`
- **THEN** the task is `failed` with that text, and no field of the stage changes

### Requirement: The stage context

The stage context SHALL give `self`, the lookups, `ref`, `bytes`, `fetch`, `secrets`, `signal`, `progress`, and `png`. `png.decode` SHALL give the width, the height, and the RGBA data of a PNG picture, 8 bits for each channel. `png.encode` SHALL give the bytes of a PNG picture. `png.decode` of bytes that are not a PNG picture SHALL throw `The picture is not a PNG file.`

#### Scenario: Decode and encode

- **WHEN** a stage decodes a PNG picture of 4 by 2 pixels, reverses each row, and encodes it
- **THEN** the new picture is a PNG picture of 4 by 2 pixels whose rows are reversed

### Requirement: The key stage of a sidecar

The key `stage` of a script sidecar SHALL be an object with `run` (`automatic` or `manual`), and the optional keys `cost` (a boolean), `each` (a boolean), `state` and `references` (lists of prop names of the prop map), `from` (a text), and `action` (a text of at most 24 characters). A sidecar with `cost` `true` and `run` `automatic` SHALL be a problem. A sidecar with the key `stage` whose script has no task handler `run` SHALL be a problem of the check.

#### Scenario: A stage that costs money and runs automatically

- **WHEN** a sidecar has `"stage": { "run": "automatic", "cost": true }`
- **THEN** the load of the script gives the problem `<file>: a stage that costs money runs by hand ("run": "manual")`

#### Scenario: A stage script with no handler run

- **WHEN** a sidecar has the key `stage`, and the default export of its script has no task handler `run`
- **THEN** the check gives the problem `<name>: the script of a stage type is made with stage()`

#### Scenario: A name of state that is not a prop

- **WHEN** `state` names `pushed`, and the prop map has no prop `pushed`
- **THEN** the load gives the problem `<file>: the entry "stage.state" names "pushed", which is not a prop`
