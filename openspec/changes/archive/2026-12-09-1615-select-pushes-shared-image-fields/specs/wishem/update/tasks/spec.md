## MODIFIED Requirements

### Requirement: The context of a task

The context SHALL hold `event`, `self`, `entity`, `component`, `components`, `entitiesWith`, `assetComponent`, and `ref`, which read the joined state after the input of the mark, and `bytes`, `signal`, and `progress`. For a promoted pending mark, the joined state SHALL be the state after the input of the promotion, and `event` and the props SHALL be those of the mark. `bytes.put(data, mediaType)` SHALL give the hash after the bytes are stored and the byte index holds the entry. `bytes.get(hash)` SHALL give the bytes, or no value.

#### Scenario: A task stores a PNG

- **WHEN** a task calls `await bytes.put(png, 'image/png')` and returns `{ image: hash }`
- **THEN** the byte index has the entry of the hash before the record holds the task result, and the result applies

#### Scenario: The context has no handle on the hub

- **WHEN** a task reads the keys of its context
- **THEN** the context has no `submit`, no `read`, and no port

#### Scenario: A promoted mark

- **WHEN** a pending mark of `D` (input 55) starts after the result of input 60
- **THEN** the context reads the state after input 60, and `event` and `props` are those of the mark
