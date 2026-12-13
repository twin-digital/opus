## ADDED Requirements

### Requirement: The run report records the pin

The guide of the trial game SHALL have a template of the run report of a trial run. The template SHALL have the fields trial, tag, commit, and sha256 of `trial-pin.json`, and SHALL say how to copy each value from the output line of `trial-pin check`.

#### Scenario: A reader fills the pin fields

- **WHEN** `trial-pin check` prints `trial-pin: ok asset-trial-1 <commit> <sha256>`
- **THEN** the guide gives trial `asset-trial-1`, tag `wishem/trial/asset-trial-1`, the commit, and the sha256 as the values of the four pin fields
