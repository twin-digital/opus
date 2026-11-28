## MODIFIED Requirements

### Requirement: The three renderers draw one fallback color

For no value of the field `color`, and for a value that is not a color, the `ClearColor` view of the React page, of the PixiJS page, and of the Godot application SHALL fill the full viewport with the fallback color `#ff00ff`. The prop map of each sidecar gives the name of the prop, so a new label of the field `color` SHALL NOT change the picture. No view SHALL be hidden, and no error SHALL occur.

#### Scenario: No value

- **WHEN** the `Color` component of the sample entity has no value for the field `color`
- **THEN** each pixel of the picture of each of the three renderers is `#ff00ff`

#### Scenario: A value that is not a color

- **WHEN** the color of the sample entity is `red`
- **THEN** each pixel of the picture of each of the three renderers is `#ff00ff`

#### Scenario: A label that gives an empty name

- **WHEN** the label of the field `color` is `???`, and the color of the sample entity is `#1d4ed8`
- **THEN** each view gets the prop `color`, and each pixel of the picture of each of the three renderers is `#1d4ed8`

#### Scenario: A color after a value that is not a color

- **WHEN** the color of the sample entity is `red` and then `#15803d`
- **THEN** each pixel of the picture of each of the three renderers is `#15803d`
