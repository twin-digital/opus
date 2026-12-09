## ADDED Requirements

### Requirement: The stage draws a smooth value between two ticks

The stage SHALL draw a smooth field of the product between two ticks, with the renderer and the frame source of the browser. The controls and the record of `play` SHALL show the values of the model, not the drawn values. A hand edit of the product folder that changes the key `smooth` SHALL change the drawing of `play` while it runs, with no reload of the page and no new start.

#### Scenario: A moving ball

- **WHEN** `play` runs a product whose script moves the smooth field `x` of a ball by 3 at each tick of 50 ms
- **THEN** in one second the stage draws more different values of `x` than the number of ticks in that second, some of them are not a multiple of 3, and each value of `x` in the part `store` of `play` is a multiple of 3

#### Scenario: Pause

- **WHEN** the designer presses `Pause`
- **THEN** within one second the stage draws the value of `x` of the part `store`, and the value does not change while `play` is paused

#### Scenario: Step back

- **WHEN** `play` is paused after 20 ticks or more, and the designer presses `Step back`
- **THEN** the stage draws the value of `x` of the tick before, with no value between the two

#### Scenario: A hand edit of the key smooth

- **WHEN** `play` runs, and a person removes `"smooth": true` from the definition file of the ball in the product folder
- **THEN** within 2 seconds the stage draws only multiples of 3, and the tick of the controls goes on from its value with no new start

#### Scenario: A hand edit of a value while paused

- **WHEN** `play` is paused, and a person sets `x` of the ball to `150` in the `state.json` of the product folder
- **THEN** the stage draws `150` within 2 seconds, with no value between the old value and `150`

#### Scenario: Stop and Run

- **WHEN** `play` ran to a value of `x` greater than `30`, and the designer presses `Stop` and then `Run`
- **THEN** the first picture of the new start draws `x` of the product model, with no value between the old value and that value
