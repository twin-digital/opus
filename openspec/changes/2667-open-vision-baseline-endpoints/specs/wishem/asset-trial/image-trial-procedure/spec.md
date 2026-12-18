## MODIFIED Requirements

### Requirement: The example configuration holds no private text

`run-config.example.json` SHALL be a valid configuration of `init` with the gate set of the final check, the limits of image trial 2 (`runUsd` 25, `slotUsd` 3, `groupUsd` 3, `minutes` 300, `modelCalls` `null`), `groups` of fixture slots, `thresholds` `null`, the judge settings with `samples` 5, `leakCheck` `off`, and `baseline` `true`. It SHALL hold no criteria, no brief text, and no path of a machine.

#### Scenario: A check of the example

- **WHEN** a test reads `run-config.example.json` with the schema of `init`
- **THEN** the only fault is the missing `pin` path, and the `null` thresholds stop the final check until the operator writes the thresholds that the owner approved

#### Scenario: The limits of image trial 2

- **WHEN** a test reads `run-config.example.json` with a pin path
- **THEN** the limits are `runUsd` 25, `slotUsd` 3, `groupUsd` 3, `minutes` 300, and `modelCalls` `null`, and each slot of `groups` is a slot of the manifest of the fixture

#### Scenario: The open vision of image trial 2

- **WHEN** a test reads `run-config.example.json` with a pin path
- **THEN** `leakCheck` is `off` and `baseline` is `true`, so that `init` takes `--vision` and `evaluate` makes the baseline arm

### Requirement: The designer agent sees only what it may see

The procedure SHALL start the workbench of the copy, with the secret store, the criteria file, and the model command of the run, and the gateway before the designer agent starts, and SHALL start the designer agent only with `designer <run>`. The designer agent SHALL get only: the text of the designer brief, for a run with an open vision the section `## The vision` with the full text of the vision file, the section `## Your files` (the path of the copy, the path of the work folder, and the path of the run folder for `submit`, `status`, and `pictures`), and the commands of the driver and of `submit`, `status`, and `pictures`. The designer agent SHALL be able to read each file of the copy and of the work folder. `private/designer-settings.json` SHALL refuse each read, search, and shell command of the designer agent that names the private folder of the run, the trial kit folder, a secret store, or the folder of the pin. After the run, `wishem-image-trial scan <run> --transcript <file> --path <path> [--path <path> ...]` SHALL find each line of the transcript of the designer agent that names one of the paths, SHALL write the count and the line numbers (not the text) to `private/scan.json`, and SHALL print `scan: <count> tries`. `evaluate` SHALL put the count in the report. The owner decides at the review if the run is valid.

#### Scenario: A read of the private folder

- **WHEN** the designer agent tries to read `<run>/private/run.json`
- **THEN** the permission settings refuse it, `scan` prints `scan: 1 tries`, and the report of the run gives the count

#### Scenario: The vision of a run with an open vision

- **WHEN** a run has an open vision
- **THEN** the prompt of the designer agent holds the full text of the vision, and the settings refuse a read of the vision file of the trial kit

#### Scenario: A read of a screenshot

- **WHEN** the designer agent runs `wishem-driver shot game.png` and then reads `<run>/work/game.png` with the Read tool
- **THEN** the Read gives the picture, and the run monitor does not end the run
