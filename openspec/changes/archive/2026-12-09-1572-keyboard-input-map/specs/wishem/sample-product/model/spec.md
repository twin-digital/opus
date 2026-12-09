## ADDED Requirements

### Requirement: The sample product holds the fixture input-map

The package SHALL hold the fixture product `fixtures/input-map/` with `model/`, `scripts/`, and `views/`. The model SHALL hold the component type `Runner` with the fields `moveX`, `moveY`, `x` (numbers), `sword` (a boolean), and `swings` (a number), and one entity with one enabled `Runner` component. The views folder SHALL hold a React view of `Runner` and `Runner.input.json` with the direction `move` (the arrow keys) and the button `sword` (`Space`), for the event `player-input`.

#### Scenario: The fixture is correct

- **WHEN** a test validates the model of the fixture and reads `Runner.input.json`
- **THEN** the model is correct with no warning, and the input map names `RUNNER_TYPE`, the event `player-input`, and the values `moveX`, `moveY`, and `sword`

### Requirement: The root entry exports the IDs of the fixture

The root entry SHALL export `RUNNER_TYPE`, `RUNNER_ENTITY`, `RUNNER_COMPONENT`, and the IDs of the five fields of the fixture, and no view and no Node.js API.

#### Scenario: The IDs

- **WHEN** a test compares the exported IDs with the files of the fixture
- **THEN** each ID is equal to the ID in the file

### Requirement: The script of the fixture puts the values into the fields

The script `Runner` of the fixture SHALL write `moveX`, `moveY`, and `sword` from the values of the event `player-input`, add 1 to `swings` when `sword` changes from `false` to `true`, and add `70 × moveX × ms / 1000` to `x` at each `time/advance`.

#### Scenario: 900 ms

- **WHEN** a hub with the scripts of the fixture gets `update/send` with `moveX` `1`, then 18 ticks of 50 ms, then `update/send` with `moveX` `0`
- **THEN** `x` is `63`

#### Scenario: A replay with no keyboard

- **WHEN** a test makes a new hub from the record of that hub with `createHub({ record })`
- **THEN** the fields of the `Runner` component are the same as in the first hub
