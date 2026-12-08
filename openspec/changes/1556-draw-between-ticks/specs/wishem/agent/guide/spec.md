## ADDED Requirements

### Requirement: The guide gives the key smooth

The topic `model-contract` SHALL name the key `smooth` of a `number` field: only a `number` field has it, a renderer draws a smooth value between two ticks, one tick late, and each other field jumps. It SHALL say when to use it: a position or another value that moves at each tick. It SHALL say that a value that a tick moves far (a jump to a different place) belongs in a field that is not smooth.

#### Scenario: The topic model-contract

- **WHEN** a person reads `model-contract`
- **THEN** the topic names `smooth`, the type `number`, the draw between two ticks, and the case of a far jump

### Requirement: The guide says what a view gets for a smooth field

The topic `view-api` SHALL say that a view gets a smooth value that is not a value of the model at most frames, and that a view gets the value of the model at the end of each tick.

#### Scenario: The topic view-api

- **WHEN** a person reads `view-api`
- **THEN** the topic says that the prop of a smooth field can hold a value between two values of the model
