## ADDED Requirements

### Requirement: The page of a build plays the sound of the construct

The page of a build SHALL attach the sound output to its output port while the link is up, and SHALL detach it when the link goes down. The page SHALL write a warning line to the console for each sound problem of the model, one time for each text.

#### Scenario: The same record on the stage and on the page

- **WHEN** the sound fixture product runs on the stage and in a build with the same steps: start the time, one key press, the run past tick 90, and a pause
- **THEN** the sound output gives the same list of audio calls on the stage and on the page

#### Scenario: Start is the gesture

- **WHEN** the end user opens the page of a build with music and presses `Start`
- **THEN** the page shows no error before the press, and the music sounds after it
