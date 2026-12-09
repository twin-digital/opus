# wishem/bench/full-size-model Specification

## Purpose

Defines the model of the full size of the first game, which the measurements of Wishem use, and the size of the link message of a tick of that model.

## Requirements

### Requirement: The package bench gives the model of the full size

The private package `@thrashplay/wishem-bench` SHALL give a function that makes the model of the full size. The model SHALL have 95 entities: 19 rooms, 9 entities that move (1 hero and 8 creatures), and 67 other things. Each room SHALL hold its tiles as one text field. The largest room SHALL have 40 × 20 tiles, and only that room SHALL have the field `shown` with `true`. The rooms SHALL hold from 6,500 to 6,700 tiles in all. The model SHALL pass the validation of `@thrashplay/wishem-core`.

#### Scenario: The counts

- **WHEN** a test makes the model
- **THEN** the model has 95 entities, 19 components of the type `Room`, 9 components of the type `Mover`, a largest room of 800 tiles that is the only room with `shown` `true`, and from 6,500 to 6,700 tiles in all, and the validation gives no problem

### Requirement: The model of the full size is the same at each call

The function of the model SHALL give an equal model at each call, with the same IDs, so two measurements use the same data.

#### Scenario: Two calls

- **WHEN** a test makes the model two times
- **THEN** the two models are equal

### Requirement: The model of the full size holds no content of a game

The model, its scripts, and its other files SHALL be new content that a program of the package makes. They SHALL hold no file, name, text, or art of a game of the owner.

#### Scenario: The texts of the model

- **WHEN** a person reads the generator of the model
- **THEN** each name and each text comes from a counter or a fixed pattern of the generator, such as `room-3` and `The text of the thing 12.`

### Requirement: The script Mover moves each mover at each tick

The package SHALL give the script `Mover` as a loaded script. At each `time/advance`, it SHALL change the props `x` and `y` of each live component of the type `Mover` whose prop `active` is `true`, at the speed of its prop `speed` (70 logical pixels each second on each axis), and SHALL write no other prop. The position SHALL be a function of the time `now` of the event and of the constant props of the mover. It SHALL stay in the shown room (640 × 320 logical pixels) and SHALL turn at each side.

#### Scenario: A tick of 50 ms

- **WHEN** a construct with the model and the script applies `time/advance` with 50 ms
- **THEN** the part `update` holds 18 writes, and `x` of each mover changes by 3.5

#### Scenario: A mover turns at a side

- **WHEN** a construct applies 400 ticks of 50 ms
- **THEN** `x` of each mover is from 0 to 640 and `y` is from 0 to 320 after each tick, each mover turned one time or more, and each tick wrote exactly 18 fields

### Requirement: A tick of the model can change exactly three fields

With the option `frame`, the script `Mover` SHALL also change the prop `frame` at each tick. A second function SHALL give the model with only the first mover active.

#### Scenario: One mover with a frame

- **WHEN** a construct has the model with one active mover and the script with the option `frame`, and applies a tick
- **THEN** exactly 3 fields of the store change

### Requirement: The link message of a tick of the full size is small

In a construct with the model of the full size and the subsystems `time`, `update`, and `store`, the `applied` message of each `time/advance` SHALL be smaller than 8,000 bytes of UTF-8 when the 9 movers move, and than 1,000 bytes (1 KB) when 3 fields change. The test SHALL use a link of `serveLink` at the steps 50, 33, and 16 ms. It SHALL measure 101 ticks after `update/start`, and a tick after an `update/send` to the handler `ping` of `Mover`, which writes no prop.

#### Scenario: Nine movers

- **WHEN** a client has a link, and the construct applies 101 ticks that move the 9 movers
- **THEN** each of the 101 `applied` messages is smaller than 8,000 bytes, and the state of the remote port has the JSON text of the state of the hub

#### Scenario: Three fields

- **WHEN** a client has a link, and the construct applies 101 ticks that change `x`, `y`, and `frame` of one mover
- **THEN** each of the 101 `applied` messages is smaller than 1,000 bytes

#### Scenario: A tick after an update/send input

- **WHEN** a client has a link, the construct applies an `update/send` with the name `ping`, and then one tick
- **THEN** the `applied` message of the tick is smaller than 8,000 bytes when the 9 movers move, and smaller than 1,000 bytes when the tick changes 3 fields

#### Scenario: A whole part

- **WHEN** a person changes the hub side so that it sends each changed part whole
- **THEN** the two tests fail

### Requirement: The position of a mover is smooth

The fields `x` and `y` of the type `Mover` SHALL have `smooth: true`. No other field of the model of the full size SHALL have the key `smooth`. The key SHALL NOT change the values that the script `Mover` writes.

#### Scenario: The definitions

- **WHEN** a test reads the definition of `Mover` of `fullSizeModel()`
- **THEN** `x` and `y` have `smooth: true`, and `frame`, the fields of `Room`, and the fields of `Thing` have no key `smooth`

#### Scenario: The same writes

- **WHEN** a construct with the model and the script applies `time/advance` with 50 ms
- **THEN** the part `update` holds 18 writes, and `x` of each mover changes by 3.5
