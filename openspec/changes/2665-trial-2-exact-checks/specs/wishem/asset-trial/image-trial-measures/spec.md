## ADDED Requirements

### Requirement: The calibration proposes the gate settings

`calibrate` SHALL also run the gates of the final check on the pictures of each label, with no model call. It SHALL write the lowest and the highest measured value of each label for each gate setting to `gates` of `private/calibration.json`. A gate whose member slots are not all in a label SHALL give no value for that label.

#### Scenario: The measures of a label

- **WHEN** the `bad` subfolder holds each slot of the run
- **THEN** `gates` of `private/calibration.json` has the lowest and the highest `bad` value of each gate setting

### Requirement: The calibration proposes a number for each gate setting

`calibrate` SHALL propose each gate setting from the `good` values: the lowest value, rounded down to one decimal, for a lower limit; the highest value, rounded up to one decimal, for an upper limit; `none` when `good` has no value. It SHALL print one line for each setting before the last line, and SHALL NOT write a setting into any configuration.

#### Scenario: The proposal of a lower limit

- **WHEN** the lowest `contrast` lightness of the `good` pictures is 18.46, and the lowest of the `middle` pictures is 9.2
- **THEN** a line is `gate contrast.lightness: good 18.46 to 41.3, middle 9.2 to 30.1, bad 1.05 to 12, proposed 18.4`

#### Scenario: The proposal of an upper limit

- **WHEN** the highest `seams` ratio of the `good` pictures is 1.62
- **THEN** the line of `seams.ratio` ends with `proposed 1.7`

#### Scenario: A gate with no full set of good pictures

- **WHEN** the `good` subfolder has `explosion` and `explosion-2` only
- **THEN** the lines of `frames.differMin`, `frames.differMax`, and `growth.grow` have `good no value` and end with `proposed none`
