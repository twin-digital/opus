## ADDED Requirements

### Requirement: The page of a build takes the keys of the input maps after Start

The page of a product build SHALL run the player input subsystem on the element of the views with the input maps of its bundle, and send each `update/send` through the input port of its link. The element of the views SHALL get the focus after `Start`, so the keys work with no click. While the cover shows, the page SHALL take no key of an input map.

#### Scenario: The keys after Start

- **WHEN** the end user presses Enter on `Start` of the fixture `input-map`, and then holds the right key
- **THEN** the record of the construct holds an `update/send` with `moveX` `1`, and the field `x` grows

#### Scenario: A pause

- **WHEN** the end user holds the right key, and the time pauses
- **THEN** the cover shows, the `Start` button gets the focus, and the record gets one `update/send` with the released values

### Requirement: The page of a build gives the same fields as the stage

For the same steps of keys and ticks, the page of a build and the stage SHALL give the same fields. The field `x` depends on the real time of the page and is not compared.

#### Scenario: The same steps

- **WHEN** the steps "press the sword key, release it, press it, release it, hold the up key and the right key, release the up key" run on the stage and on the page of a build of the fixture `input-map`
- **THEN** `swings` is `2`, `sword` is `false`, `moveX` is `1`, and `moveY` is `0` on each of the two
