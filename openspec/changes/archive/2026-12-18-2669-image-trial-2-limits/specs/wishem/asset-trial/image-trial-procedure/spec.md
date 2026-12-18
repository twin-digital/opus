## MODIFIED Requirements

### Requirement: The example configuration holds no private text

`run-config.example.json` SHALL be a valid configuration of `init` with the gate set of the final check, the limits of image trial 2 (`runUsd` 25, `slotUsd` 3, `groupUsd` 3, `minutes` 300, `modelCalls` `null`), `groups` of fixture slots, `thresholds` `null`, and the judge settings with `samples` 5. It SHALL hold no criteria, no brief text, and no path of a machine.

#### Scenario: A check of the example

- **WHEN** a test reads `run-config.example.json` with the schema of `init`
- **THEN** the only fault is the missing `pin` path, and the `null` thresholds stop the final check until the operator writes the thresholds that the owner approved

#### Scenario: The limits of image trial 2

- **WHEN** a test reads `run-config.example.json` with a pin path
- **THEN** the limits are `runUsd` 25, `slotUsd` 3, `groupUsd` 3, `minutes` 300, and `modelCalls` `null`, and each slot of `groups` is a slot of the manifest of the fixture

## ADDED Requirements

### Requirement: The README names the limits of image trial 2

The README of `@thrashplay/wishem-image-trial` SHALL name the limits of `run-config.example.json` as the limits of image trial 2, and SHALL say that the operator writes the slot groups of the fixture of the trial into `limits.groups` of each run configuration.

#### Scenario: An operator prepares a run of trial 2

- **WHEN** an operator reads "The example files" of the README
- **THEN** the section gives 25 USD for the run, 3 USD for one slot group, 300 minutes, and no safety stop of the model calls, and says where the slot groups go
