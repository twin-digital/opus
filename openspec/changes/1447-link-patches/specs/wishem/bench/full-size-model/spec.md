## Purpose

Defines the model of the full size of the first game, which the measurements of Wishem use, and the size of the link message of a tick of that model. The measurement of the tick time and the frame time belongs to `wishem/bench/tick-frame-bench`.

## ADDED Requirements

### Requirement: The package bench gives the model of the full size

The private package `@thrashplay/wishem-bench` SHALL give a function that makes the model of the full size. The model SHALL have 95 entities: 19 rooms, 9 entities that move (1 hero and 8 creatures), and 67 other things. Each room SHALL hold its tiles as one text field. The largest room SHALL have 40 × 20 tiles, and the rooms SHALL hold from 6,500 to 6,700 tiles in all. The function SHALL give an equal model at each call. The model SHALL pass the validation of `@thrashplay/wishem-core`.

#### Scenario: The counts

- **WHEN** a test makes the model
- **THEN** the model has 95 entities, 19 components of the type `Room`, 9 components of the type `Mover`, a largest room of 800 tiles, and from 6,500 to 6,700 tiles in all, and the validation gives no problem

#### Scenario: Two calls

- **WHEN** a test makes the model two times
- **THEN** the two models are equal

### Requirement: The model of the full size holds no content of a game

The model, its scripts, and its other files SHALL be new content that a program of the package makes. They SHALL hold no file, name, text, or art of a game of the owner.

#### Scenario: The texts of the model

- **WHEN** a person reads the generator of the model
- **THEN** each name and each text comes from a counter or a fixed pattern of the generator, such as `room-3` and `The text of the thing 12.`

### Requirement: The script Mover moves each mover at each tick

The package SHALL give the script `Mover` as a loaded script. At each `time/advance`, the script SHALL change the props `x` and `y` of each live component of the type `Mover` whose prop `active` is `true`, at the speed of its prop `speed` (70 logical pixels each second in the model). With the option `frame`, it SHALL also change the prop `frame`. A second function SHALL give the model with only the first mover active.

#### Scenario: A tick of 50 ms

- **WHEN** a construct with the model and the script applies `time/advance` with 50 ms
- **THEN** the part `update` holds 18 writes, and `x` of each mover is 3.5 more than before

#### Scenario: One mover with a frame

- **WHEN** a construct has the model with one active mover and the script with the option `frame`, and applies a tick
- **THEN** exactly 3 fields of the store change

### Requirement: The link message of a tick of the full size is small

With the model of the full size in a construct with the subsystems `time`, `update`, and `store`, the `applied` message of each `time/advance` SHALL be smaller than 8,000 bytes of UTF-8 when the 9 movers move, and smaller than 1,000 bytes when the tick changes 3 fields. The test SHALL measure each of 100 ticks that follow `update/start` and one first tick, at the steps 50 ms, 33 ms, and 16 ms, on a link of `serveLink`. The first tick is not measured, because its list of writes is new.

#### Scenario: Nine movers

- **WHEN** a client has a link, and the construct applies one tick and then 100 ticks that move the 9 movers
- **THEN** each of the 100 `applied` messages is smaller than 8,000 bytes, and the state of the remote port has the JSON text of the state of the hub

#### Scenario: Three fields

- **WHEN** a client has a link, and the construct applies one tick and then 100 ticks that change `x`, `y`, and `frame` of one mover
- **THEN** each of the 100 `applied` messages is smaller than 1,000 bytes

#### Scenario: A whole part

- **WHEN** a person changes the hub side so that it sends each changed part whole
- **THEN** the two tests fail
