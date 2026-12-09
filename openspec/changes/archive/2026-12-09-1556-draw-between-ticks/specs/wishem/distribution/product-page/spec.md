## ADDED Requirements

### Requirement: The page of a build draws a smooth value between two ticks

The page of a product build SHALL draw a smooth field of the product between two ticks, with the renderer and the frame source of the browser. After a loss of the link and a new link, the page SHALL draw the first value of the new link at once.

#### Scenario: A moving ball in a build

- **WHEN** the end user opens the page of a running build of a product whose script moves the smooth field `x` of a ball by 3 at each tick of 50 ms, and the end user pressed Start
- **THEN** in one second the page draws more different values of `x` than the number of ticks in that second, and some of them are not a multiple of 3

#### Scenario: The product process starts again

- **WHEN** the product process stops and starts again on the same port, and the page opens the link again
- **THEN** the page draws `x` of the new start at once, with no value between the old value and that value
