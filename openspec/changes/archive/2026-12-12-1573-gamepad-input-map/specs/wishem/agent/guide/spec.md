# Spec Delta

## ADDED Requirements

### Requirement: The topic sidecars gives the gamepad sources

The topic `sidecars` SHALL give the member `gamepad` of each kind of action, the list of button names with the Xbox and the PlayStation label of each, the sticks, the dead zone and its default, the rule of the stick value (scale and steps of 1/8), the order of the sources, the value `gamepad`, and the rules of the check. It SHALL say that a browser gives a gamepad to the page only after the player presses a button of it.

#### Scenario: The example of the topic

- **WHEN** a test reads the topic `sidecars`
- **THEN** it holds an input map example with gamepad sources for a direction and a button, and the example passes the rules of an input map

#### Scenario: The button names

- **WHEN** a test reads the topic `sidecars`
- **THEN** the text holds each of the 16 button names, the default dead zone `0.25`, and the value `gamepad`

#### Scenario: The send step with a gamepad

- **WHEN** a test reads the topic `sidecars`
- **THEN** it holds `{ "send": { "component": "<component ID>", "name": "player-input", "values": { "moveX": 0.5, "moveY": 0, "sword": false, "gamepad": true } } }`
