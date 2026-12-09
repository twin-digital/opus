# Spec Delta

## ADDED Requirements

### Requirement: The stage reads the gamepad of the input maps

While the stage frame has the focus and an input map of the product has a gamepad source, the stage SHALL read the gamepad with the player input subsystem and send each change of a value as `update/send` to `play`. A write of the agent or a hand edit of a map that adds or changes gamepad sources SHALL apply with no reload of the page.

#### Scenario: The stick on the stage

- **WHEN** the agent writes the input map of the fixture with gamepad sources, the person clicks the stage, and a gamepad pushes the left stick to `(0.6, 0)`
- **THEN** the stage shows `move 0.5,0` and `Controller ready`

#### Scenario: A hand edit of the dead zone

- **WHEN** the person changes the dead zone of `move` to `0.7` in the file of the input map, and the stick stays at `(0.6, 0)`
- **THEN** the stage shows `move 0,0` with no reload of the page

#### Scenario: The focus leaves the stage

- **WHEN** the stick is at `(1, 0)`, and the person clicks the wish box
- **THEN** the record gets one `update/send` with the released values, and a later move of the stick sends nothing
