# wishem/renderer-html/input-map Specification

## Purpose

Defines the input map, a sidecar that names the keys of the actions of a component type, and the player input subsystem of a page, which reads the keys and sends the values of the actions as one custom event.

## Requirements

### Requirement: An input map is a sidecar of the product views folder

An input map SHALL be the file `<Name>.input.json` in the product views folder, where `<Name>` matches `^[A-Za-z][A-Za-z0-9]*$`. It SHALL be a JSON object with the keys `componentType` (the ID of a component type), `event` (a custom name), and `actions` (an object from an action name to an action). A component type SHALL have at most one input map.

#### Scenario: A correct input map

- **WHEN** the product views folder holds `Runner.input.json` with `{ "componentType": "ct_…", "event": "player-input", "actions": { "move": { "direction": { "left": ["ArrowLeft"], "right": ["ArrowRight"], "up": ["ArrowUp"], "down": ["ArrowDown"] } }, "sword": { "button": ["Space"] } } }`
- **THEN** the input map is correct, and its values are `moveX`, `moveY`, and `sword`

#### Scenario: Two input maps for one component type

- **WHEN** `A.input.json` and `B.input.json` name the same component type
- **THEN** the second one in the order of the names has the problem `The component type ct_… already has the input map A.`

### Requirement: The three kinds of action

An action SHALL be one of `{ "button": keys }`, `{ "axis": { "negative": keys, "positive": keys } }`, or `{ "direction": { "left": keys, "right": keys, "up": keys, "down": keys } }`, where `keys` is a list of one key name or more. A button SHALL give the value `<action>` (a boolean). An axis SHALL give the value `<action>` (`-1`, `0`, or `1`). A direction SHALL give the values `<action>X` and `<action>Y`.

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

### Requirement: The rules of an input map

A key name SHALL be a `KeyboardEvent.code` of this list of valid key names:

```text
KeyA–KeyZ Digit0–Digit9 Numpad0–Numpad9 ArrowUp ArrowDown ArrowLeft ArrowRight
Space Enter NumpadEnter Backspace ShiftLeft ShiftRight ControlLeft ControlRight AltLeft AltRight
Minus Equal BracketLeft BracketRight Backslash Semicolon Quote Backquote Comma Period Slash
NumpadAdd NumpadSubtract NumpadMultiply NumpadDivide NumpadDecimal
```

`Tab` and `Escape` SHALL NOT be valid. A key SHALL be in one place of the map only. A value name SHALL be in one action only. A map SHALL have one action or more. A value name SHALL match `^[A-Za-z][A-Za-z0-9]*$` with at most 32 characters. A map SHALL give at most 16 values.

#### Scenario: A key that is not valid

- **WHEN** an action has the key `Tab`, or the key `w`
- **THEN** the input map has the problem `The key "Tab" is not a valid key name.` with the path of the key

#### Scenario: Too many values

- **WHEN** an input map has 9 direction actions
- **THEN** it has the problem `The input map gives 18 values. The limit is 16.`

#### Scenario: A key in two places

- **WHEN** `Space` is a key of the actions `jump` and `sword`
- **THEN** the input map has the problem `The key "Space" is in more than one place.`

#### Scenario: A value name in two actions

- **WHEN** the action `moveX` is a button and the action `move` is a direction
- **THEN** the input map has the problem `The value name "moveX" is in more than one action.` with the path `actions.move`

#### Scenario: No action

- **WHEN** the input map has `"actions": {}`
- **THEN** it has the problem `The input map has no action.`

### Requirement: The player input subsystem sends the values when a value changes

The player input subsystem SHALL read the keys while its element has the focus. When a key of an input map changes a value of that map, it SHALL send one `update/send` with the event name and all the values of the map, to each enabled component of the component type in the part `store`. A key that changes no value, and a keydown of a key that is already held, SHALL send nothing.

#### Scenario: A held key

- **WHEN** the player holds the right key for 2 seconds and then releases it
- **THEN** the record holds one `update/send` with `moveX` `1` at the press and one with `moveX` `0` at the release, and no other `update/send`

#### Scenario: No component

- **WHEN** the store has no enabled component of the component type, and the player presses a key of the map
- **THEN** the subsystem sends nothing

### Requirement: The player input subsystem sends the released values when the focus leaves

When the element loses the focus, the window loses the focus, or the subsystem stops, the subsystem SHALL forget the held keys. If a value was not at its released value (`false` or `0`), it SHALL send one `update/send` with the released values.

#### Scenario: The focus leaves

- **WHEN** the player holds the right key, and the focus moves out of the element
- **THEN** the record gets one `update/send` with `moveX` `0`, and a later release of the key sends nothing

### Requirement: The player input subsystem keeps the other keys

The subsystem SHALL prevent the default action of a keydown and a keyup of a key of an input map. It SHALL leave each other key alone. It SHALL ignore a key event whose target is a text control or an element that a person can edit, and a key event whose default action a view prevented. A keyup of a key that the subsystem holds SHALL release the key in each case. It SHALL ignore a keydown with the Control or the Meta modifier, except a keydown of `ControlLeft` or `ControlRight`.

#### Scenario: No scroll

- **WHEN** the element is in a page that scrolls, and the player presses `Space` and `ArrowDown` of the input map
- **THEN** the page does not scroll

#### Scenario: Tab

- **WHEN** the element has the focus and the player presses `Tab`
- **THEN** the focus moves to the next element, and the subsystem sends the released values when a value was not released

#### Scenario: A view that reads a key

- **WHEN** a view calls `preventDefault` in its own handler of `KeyJ`, and `KeyJ` is a key of the input map
- **THEN** the subsystem sends nothing for that key, and the view works as before

#### Scenario: A release in a text box

- **WHEN** the player holds `ArrowRight` on the element, the focus moves to a text box inside the element, and the player releases `ArrowRight` there
- **THEN** the subsystem sends the released values, and it does not prevent the keyup

#### Scenario: A shortcut of the browser

- **WHEN** the input map has `KeyR`, and the player presses Ctrl+R while the element has the focus
- **THEN** the subsystem sends nothing, and it does not prevent the keydown
