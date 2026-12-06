## ADDED Requirements

### Requirement: A successful task result records what it was made from

When a task result applies with no error and no write problem, the update subsystem SHALL put `made` in `taskResult` of the part `update`: `fields`, the sorted field IDs of the props of the mark that the result does not write on its own component, and `hash`, `propsHash` of the values of these props in the mark. The model subsystem `tasks` SHALL set `made` of the entry to it. An error, a stop, an interrupt, and a write problem SHALL keep `made`.

#### Scenario: A result that writes its own image

- **WHEN** the mark of `C` holds the props `prompt` `a red ring`, `service`, and `image` `H1`, and the result `{ image: H2 }` applies
- **THEN** `made` of the entry of `C` has the field IDs of `prompt` and `service` and not of `image`, and `outOfDate` is `false`

#### Scenario: A failed run after a successful run

- **WHEN** the entry of `C` has `made` from a successful result, and the next task of `C` fails with `The service answered 500.`
- **THEN** the entry is `failed` and keeps the same `made`

### Requirement: The hash of the props

`propsHash(fields, values)` SHALL give `fnv1a64-` and 16 lowercase hexadecimal digits: FNV-1a with 64 bits over the UTF-16 code units of `JSON.stringify` of the list of the pairs of a field ID and its value, with `null` for no value. It SHALL use no Node.js API. The same fields and values SHALL give the same hash in each process.

#### Scenario: Two equal lists

- **WHEN** `propsHash` gets the same field IDs and the same values two times
- **THEN** it gives the same text two times, and the text matches `^fnv1a64-[0-9a-f]{16}$`

#### Scenario: A different value

- **WHEN** one value of the list changes from `a red ring` to `a blue ring`
- **THEN** the hash differs

### Requirement: An entry is out of date when a prop of its result changes

After each input that it applies, the model subsystem `tasks` SHALL set `outOfDate` of each entry with `made`: `true` when the component is in the store and `propsHash` of its current values of `made.fields` differs from `made.hash`, else `false`. An entry with no `made` SHALL have `outOfDate` `false`. The subsystem SHALL give the same part object when no entry changes.

#### Scenario: A change of the prompt

- **WHEN** the entry of `C` has `made`, and `store/set-field` sets `prompt` of `C` to `a blue ring`
- **THEN** `outOfDate` of the entry of `C` is `true`

#### Scenario: The old value again

- **WHEN** `prompt` of `C` gets back its value of the mark
- **THEN** `outOfDate` is `false`

#### Scenario: A change of a field that the result wrote

- **WHEN** `store/set-field` sets `image` of `C`, and `image` is not in `made.fields`
- **THEN** `outOfDate` stays `false`

#### Scenario: An input that changes no entry

- **WHEN** `time/advance` applies and no field of a component with an entry changes
- **THEN** the part `tasks` is the same object as before

#### Scenario: A working entry

- **WHEN** `outOfDate` of `C` is `true`, and a new mark makes the entry `working`
- **THEN** the entry keeps `made` and `outOfDate` `true` until the next successful result

### Requirement: Out of date follows a rewind and a replay

`made` and `outOfDate` SHALL be a function of the record. A rewind SHALL restore them, and a replay of the record SHALL give the same values.

#### Scenario: A rewind to before the change of a prop

- **WHEN** a result set `made` of `C`, a later input set `prompt` (so `outOfDate` is `true`), and a person rewinds to the input after the result
- **THEN** `outOfDate` is `false`, and a new hub that replays the full record gives `outOfDate` `true` and the same `made`

#### Scenario: A rewind to before the result

- **WHEN** a person rewinds to an input after the mark and before the result of the first task of `C`
- **THEN** `made` of the entry of `C` is `null`

### Requirement: The input tasks/restore sets the facts of a start

The model subsystem `tasks` SHALL apply `tasks/restore` with `{ facts }`, a map from a component ID to `{ fields, hash }`. It SHALL refuse the input with the reason `invalid` when its source is not `task-storage`, with the message `The input tasks/restore comes only from the task storage.`, and when a fact does not have that form. A fact for a component that the store does not hold SHALL be ignored.

#### Scenario: A restore at the start

- **WHEN** the part `tasks` is empty, the store holds `C`, and `task-storage` sends `tasks/restore` with a fact for `C` whose hash differs from the current values
- **THEN** the entry of `C` is `idle`, `event` is `null`, `made` is the fact, and `outOfDate` is `true`

#### Scenario: A restore from a client of the link

- **WHEN** a client of the link sends `tasks/restore`
- **THEN** the hub refuses it with the message `The input tasks/restore comes only from the task storage.`, and the record does not hold it

#### Scenario: A fact of a component that is gone

- **WHEN** the restore holds a fact for a component that the store does not hold
- **THEN** the part `tasks` gets no entry for it
