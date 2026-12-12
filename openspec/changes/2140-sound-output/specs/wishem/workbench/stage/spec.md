## ADDED Requirements

### Requirement: The stage plays the sound of the product construct

While `play` has the status `running` or `paused` and the stage has its link, the page SHALL attach the sound output to the port of the stage link. The page SHALL detach it when the designer presses `Stop`, when `play` fails, and when the link closes.

#### Scenario: Music by hand

- **WHEN** in a new project the designer imports `theme.wav`, adds an entity, adds a component `Music`, selects the asset `theme` in the field `track`, and presses `Run`
- **THEN** the stage starts the bytes of `theme.wav` one time, in a loop, and the designer wrote no script and no view

#### Scenario: Stop

- **WHEN** music plays on the stage and the designer presses `Stop`
- **THEN** the track stops and the audio closes

#### Scenario: The problem of a track that is not audio

- **WHEN** the track of a music component names an image asset
- **THEN** the problem list of the workbench shows the sound problem of the asset, also while `play` is stopped
