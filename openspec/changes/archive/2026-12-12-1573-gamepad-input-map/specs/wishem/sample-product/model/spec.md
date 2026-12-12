# Spec Delta

## MODIFIED Requirements

### Requirement: The sample product holds the fixture input-map

The package SHALL hold the fixture product `fixtures/input-map/` with `model/`, `scripts/`, and `views/`. The model SHALL hold the component type `Runner` with the fields `moveX`, `moveY`, `x` (numbers), `sword` (a boolean), `swings` (a number), and `pad` (a boolean), and one entity with one enabled `Runner` component. The views folder SHALL hold a React view of `Runner` and `Runner.input.json` with the direction `move` (the arrow keys; the D-pad and the left stick with the dead zone 0.25) and the button `sword` (`Space`; `FaceDown` and `FaceLeft`), for the event `player-input`. The view SHALL show `Controller ready` when `pad` is `true`.

#### Scenario: The fixture is correct

- **WHEN** a test validates the model of the fixture and reads `Runner.input.json`
- **THEN** the model is correct with no warning, and the input map names `RUNNER_TYPE`, the event `player-input`, and the values `moveX`, `moveY`, `sword`, and `gamepad`

### Requirement: The root entry exports the IDs of the fixture

The root entry SHALL export `RUNNER_TYPE`, `RUNNER_ENTITY`, `RUNNER_COMPONENT`, and the IDs of the six fields of the fixture, and no view and no Node.js API.

#### Scenario: The IDs

- **WHEN** a test compares the exported IDs with the files of the fixture
- **THEN** each ID is equal to the ID in the file

### Requirement: The script of the fixture puts the values into the fields

The script `Runner` of the fixture SHALL write `moveX`, `moveY`, and `sword` from the values of the event `player-input`, write `pad` as `true` only when the value `gamepad` is `true`, add 1 to `swings` when `sword` changes from `false` to `true`, and add `70 × moveX × ms / 1000` to `x` at each `time/advance`.

#### Scenario: 900 ms

- **WHEN** a hub with the scripts of the fixture gets `update/send` with `moveX` `1`, then 18 ticks of 50 ms, then `update/send` with `moveX` `0`
- **THEN** `x` is `63`

#### Scenario: A replay with no keyboard

- **WHEN** a test makes a new hub from the record of that hub with `createHub({ record })`
- **THEN** the fields of the `Runner` component are the same as in the first hub

#### Scenario: A replay of gamepad values

- **WHEN** a hub gets `update/send` with `{ moveX: 0.5, moveY: 0, sword: false, gamepad: true }`, ticks, `{ moveX: -1, moveY: 0, sword: true, gamepad: true }`, ticks, and `{ moveX: 0, moveY: 0, sword: false, gamepad: false }`, and a test makes a new hub from its record with no gamepad
- **THEN** the fields of the `Runner` component are the same as in the first hub, and `pad` is `false`
