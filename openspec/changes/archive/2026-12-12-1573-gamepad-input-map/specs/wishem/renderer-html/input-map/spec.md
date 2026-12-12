# Spec Delta

## MODIFIED Requirements

### Requirement: The three kinds of action

An action SHALL be one of `{ "button": keys }`, `{ "axis": { "negative": keys, "positive": keys } }`, or `{ "direction": { "left": keys, "right": keys, "up": keys, "down": keys } }`, where `keys` is a list of one key name or more, with the optional member `gamepad` of the requirement "An action can name gamepad sources". A button SHALL give the value `<action>` (a boolean). An axis SHALL give the value `<action>` (`-1`, `0`, or `1` from keys and gamepad buttons, or a step of 1/8 from `-1` to `1` from a stick). A direction SHALL give the values `<action>X` and `<action>Y`.

#### Scenario: A button

- **WHEN** the action `sword` is `{ "button": ["Space", "KeyJ"] }`, and the player holds `KeyJ`
- **THEN** the value `sword` is `true`, and it is `false` when no key of the action is held

#### Scenario: An axis with both keys

- **WHEN** the action `turn` is an axis with `negative` `["KeyQ"]` and `positive` `["KeyE"]`, and the player holds the two keys
- **THEN** the value `turn` is `0`, and it is `1` after the release of `KeyQ`

#### Scenario: Left and right together

- **WHEN** the player holds the left key and the right key of the direction `move`
- **THEN** `moveX` is `0`, and after the release of one of the two keys, `moveX` is the value of the other direction (`-1` for left, `1` for right)

#### Scenario: A diagonal

- **WHEN** the player holds the up key and the right key of the direction `move`
- **THEN** `moveX` is `Math.SQRT1_2` and `moveY` is `-Math.SQRT1_2`, so the length is 1

## ADDED Requirements

### Requirement: An action can name gamepad sources

An action SHALL accept the optional member `gamepad` next to its keys. For a button it SHALL be `{ "buttons": names }`. For an axis it SHALL have the optional members `negative`, `positive` (button names), `stick` (`LeftX`, `LeftY`, `RightX`, or `RightY`), and `deadZone`. For a direction it SHALL have the optional members `left`, `right`, `up`, `down` (button names), `stick` (`Left` or `Right`), and `deadZone`. The keys of an action stay required.

#### Scenario: A direction with the D-pad and the left stick

- **WHEN** the action `move` has the keys of the arrows and `"gamepad": { "left": ["DpadLeft"], "right": ["DpadRight"], "up": ["DpadUp"], "down": ["DpadDown"], "stick": "Left", "deadZone": 0.25 }`
- **THEN** the input map is correct, and the action still gives the values `moveX` and `moveY`

#### Scenario: A button with two gamepad buttons

- **WHEN** the action `sword` is `{ "button": ["Space"], "gamepad": { "buttons": ["FaceDown", "FaceLeft"] } }`, and the player presses `FaceLeft`
- **THEN** `sword` is `true`, and it is `false` when no key and no button of the action is pressed

### Requirement: The names of the gamepad buttons

A button name SHALL be one of these names of the standard mapping, in the order of its indexes 0 to 15: `FaceDown`, `FaceRight`, `FaceLeft`, `FaceUp`, `ShoulderLeft`, `ShoulderRight`, `TriggerLeft`, `TriggerRight`, `Select`, `Start`, `StickLeft`, `StickRight`, `DpadUp`, `DpadDown`, `DpadLeft`, `DpadRight`. A button SHALL be pressed when the browser gives `pressed` `true` for it.

#### Scenario: A name that is not known

- **WHEN** an action has the gamepad button `A`
- **THEN** the input map has the problem `The button "A" is not a valid button name.` with the path of the name

### Requirement: The rules of the gamepad sources

The member `gamepad` SHALL hold at least one source and no unknown member. A button and a stick SHALL be in one place of the map only (`Left` uses `LeftX` and `LeftY`). A dead zone SHALL be a number from 0 to less than 1, and SHALL come with a stick. When a map has a gamepad source, no action SHALL have the name `gamepad`, and the value `gamepad` SHALL count in the limit of 16 values.

#### Scenario: A stick that is not valid

- **WHEN** a direction has `"stick": "LeftX"`
- **THEN** the input map has the problem `The stick "LeftX" is not valid. Use one of: Left, Right.` with the path of the stick

#### Scenario: A dead zone that is not valid

- **WHEN** an action has `"deadZone": 1`, or `"deadZone": -0.1`
- **THEN** the input map has the problem `The dead zone 1 is not from 0 to less than 1.` (or `-0.1`) with the path of the dead zone

#### Scenario: A button in two places

- **WHEN** `FaceDown` is a gamepad button of the actions `jump` and `sword`
- **THEN** the input map has the problem `The button "FaceDown" is in more than one place.`

#### Scenario: An action with the name of the gamepad value

- **WHEN** a map with a gamepad source has the button action `gamepad`
- **THEN** the input map has one problem `The action name "gamepad" is the name of the gamepad value.` with the path `actions.gamepad`, and no other problem for that name

### Requirement: The value of a stick

A stick value SHALL be 0 inside the dead zone (default 0.25). Outside it, the value SHALL be scaled from the edge of the dead zone to 1, and rounded to the nearest step of 1/8. A direction SHALL use the length of the stick vector for the dead zone and the scale. A step SHALL change only when the scaled value is more than 5/64 from the last step of that stick. The last step of a stick SHALL be 0 when the stick is in the dead zone, at each release, and when the gamepad goes away. The keys and the gamepad buttons SHALL NOT change it.

#### Scenario: The dead zone

- **WHEN** the dead zone is 0.25, and the stick of the direction `move` is at `(0.2, 0)`, then at `(1, 0)`
- **THEN** `moveX` is `0`, then `1`

#### Scenario: A stick at 0.6

- **WHEN** the dead zone is 0.25, and the stick is at `(0.6, 0)`
- **THEN** `moveX` is `0.5`, because `(0.6 - 0.25) / 0.75` is about 0.467 and the nearest step is 4/8

#### Scenario: A slow move

- **WHEN** the stick moves from 0 to 1 in small changes at each frame
- **THEN** the subsystem sends at most one event for each step

#### Scenario: A release of the keys with the stick pushed

- **WHEN** the player holds `ArrowUp` and `ArrowRight`, the stick of `move` is at a scaled `(0.72, 0)` and its last step is `0.75`, and the player releases the keys
- **THEN** `moveX` is `0.75`

### Requirement: The order of the sources of a value

For an axis and a direction, the value SHALL come from the first source that gives a value that is not zero, in this order: the keys, the gamepad buttons, the stick. A button value SHALL be `true` when one of its keys or gamepad buttons is pressed. For a direction, both values SHALL come from the first source whose vector is not (0, 0).

#### Scenario: A direction takes both values from one source

- **WHEN** the player holds `ArrowUp` and the stick of `move` is at `(1, 0)`
- **THEN** `moveX` is `0` and `moveY` is `-1`

#### Scenario: The D-pad wins over the stick

- **WHEN** the stick of `move` is at `(1, 0)` and the player presses `DpadLeft`
- **THEN** `moveX` is `-1`

#### Scenario: A key wins over the gamepad

- **WHEN** the player holds the right key and presses `DpadLeft`
- **THEN** `moveX` is `1`

### Requirement: The value gamepad

When an input map has a gamepad source, each event of the map SHALL hold the boolean value `gamepad` after the values of the actions. It SHALL be `true` while the subsystem reads a gamepad. Its released value SHALL be `false`. A map with no gamepad source SHALL NOT give the value.

#### Scenario: The values of a map with a gamepad source

- **WHEN** the input map of the fixture `input-map` has gamepad sources
- **THEN** its values are `moveX`, `moveY`, `sword`, and `gamepad`, in this order

### Requirement: The player input subsystem reads the gamepad

When a map has a gamepad source, the subsystem SHALL read the gamepads at each animation frame while its element holds the focus and the page is visible. It SHALL read the connected gamepad with the standard mapping that has the lowest index. It SHALL send an event only when a value changes. It SHALL not read a gamepad with another mapping, and SHALL write one warning line for each such gamepad.

#### Scenario: A held stick

- **WHEN** the player holds the stick at one position for 2 seconds
- **THEN** the record holds one `update/send` for that position, and no other

#### Scenario: No gamepad

- **WHEN** no gamepad is connected, and the player uses the keys of the fixture
- **THEN** the values of the actions are the same as with a map with no gamepad source, and `gamepad` is `false`

#### Scenario: A gamepad with another mapping

- **WHEN** the only gamepad has the mapping `""`
- **THEN** `gamepad` stays `false`, and the console gets one line `wishem: the gamepad "<id>" has no standard mapping. The player input does not read it.`

#### Scenario: The focus is outside

- **WHEN** the element does not hold the focus, and the player pushes the stick
- **THEN** the subsystem sends nothing

### Requirement: The player input subsystem sends the released values when the gamepad goes away

When the gamepad that the subsystem reads goes away, the subsystem SHALL send one event with the values of the keys that are held, the released values of the gamepad sources, and `gamepad` `false`.

#### Scenario: The gamepad goes away while the stick is pushed

- **WHEN** the stick of `move` is at `(1, 0)`, and the gamepad goes away
- **THEN** the record gets one `update/send` with `moveX` `0` and `gamepad` `false`, and no other
