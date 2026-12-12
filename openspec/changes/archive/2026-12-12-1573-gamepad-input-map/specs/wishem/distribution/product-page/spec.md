# Spec Delta

## ADDED Requirements

### Requirement: The page of a build reads the gamepad after Start

When an input map of the bundle has a gamepad source, the page of a product build SHALL read the gamepad after `Start` while the element of the views has the focus. While the cover shows, the page SHALL send no value of the gamepad.

#### Scenario: The stick after Start

- **WHEN** the end user presses Enter on `Start` of the fixture `input-map`, and a gamepad pushes the left stick to `(1, 0)`
- **THEN** the record of the construct holds an `update/send` with `moveX` `1` and `gamepad` `true`, and the field `x` grows

#### Scenario: The cover

- **WHEN** the cover shows, and a gamepad pushes the left stick
- **THEN** the record gets no `update/send`

### Requirement: The page of a build gives the same gamepad fields as the stage

For the same steps of a gamepad, the page of a build and the stage SHALL give the same fields. The field `x` depends on the real time of the page and is not compared.

#### Scenario: The same gamepad steps

- **WHEN** the steps "connect a gamepad, push the left stick to `(0.6, 0)`, press `DpadLeft`, release it, press `FaceDown`, release it, press `FaceLeft`, release it, push the stick to `(0, 0)`" run on the stage and on the page of a build of the fixture `input-map`
- **THEN** `pad` is `true`, `swings` is `2`, `sword` is `false`, `moveX` is `0`, and `moveY` is `0` on each of the two

#### Scenario: The gamepad goes away

- **WHEN** after those steps the stick is at `(1, 0)` and the gamepad goes away, on the stage and on the page of a build
- **THEN** `pad` is `false` and `moveX` is `0` on each of the two
