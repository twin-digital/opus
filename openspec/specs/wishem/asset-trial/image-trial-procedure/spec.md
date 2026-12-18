# wishem/asset-trial/image-trial-procedure Specification

## Purpose

Defines the procedure of an image trial run: the order of the owner steps and the agent steps, the example configuration, and what the designer agent can see.

## Requirements

### Requirement: The procedure names each step in order

The README of `@thrashplay/wishem-image-trial` SHALL hold the section "The procedure of a trial" with these steps in order, each marked `owner` or `agent`: log in with `claude` on the machine that runs the workbench of the runs and the harness (owner); pin the release (agent); make the calibration pictures with an image budget that the owner sets (agent); approve the calibration pictures (owner); run `calibrate` (agent); approve the thresholds (owner); prepare the dry run with 2 slots and `runUsd` 2 (agent); approve the start of the dry run (owner); run the dry run and `evaluate` (agent); review the dry run (owner); and for each run: prepare (agent), approve the start (owner), run and `evaluate` (agent), review (owner). A run SHALL start only after the approval of the owner for that run. The preparation of a run SHALL open the driver session of the copy with `--work <run>/work` and SHALL end with `preflight <run>`; a preparation whose preflight does not pass SHALL stop and report the lines of the preflight. Each run SHALL start with `start <run>` just before `designer <run>` starts the designer agent. The operator SHALL run `status` at least every 5 minutes and SHALL stop the designer agent when `status` prints `ended`. The operator SHALL give `private/designer.jsonl` to `scan` as the transcript. The section SHALL name the slots that the image service cannot make at slot size and the wished scale stage that the designer needs for them. The section SHALL give the environment of the workbench of a run: `WISHEM_SECRETS_FILE`, `WISHEM_JUDGE_CRITERIA`, `WISHEM_MODEL_LOG`, `WISHEM_MODEL_COMMAND`, and `WISHEM_IMAGE_TRIAL_RUN` (#2506). No step SHALL ask for an API key of a model.

#### Scenario: A reader looks for the next step

- **WHEN** an operator reads the section after the review of run 1
- **THEN** the next step is "prepare run 2 (agent)", and the step after it is "approve the start of run 2 (owner)"

#### Scenario: A preflight that fails

- **WHEN** an operator reads the preparation step, and `preflight` prints `preflight: fail`
- **THEN** the step says to stop and report the lines of the preflight, and the run does not start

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

### Requirement: The README names the limits of image trial 2

The README of `@thrashplay/wishem-image-trial` SHALL name the limits of `run-config.example.json` as the limits of image trial 2, and SHALL say that the operator writes the slot groups of the fixture of the trial into `limits.groups` of each run configuration.

#### Scenario: An operator prepares a run of trial 2

- **WHEN** an operator reads "The example files" of the README
- **THEN** the section gives 25 USD for the run, 3 USD for one slot group, 300 minutes, and no safety stop of the model calls, and says where the slot groups go

### Requirement: The example groups are the groups of the fixture

The `groups` of `run-config.example.json` SHALL be one group for each animation of the manifest of the fixture, with its frames; one group `shield-block` with `shield-block`, `shield-block-2`, and `shield-block-3`; and one group `floor` with the 12 floor tiles of the manifest. The README of `@thrashplay/wishem-image-trial` SHALL name these groups.

#### Scenario: The groups of the fixture of image trial 2

- **WHEN** a test reads the groups of `run-config.example.json` and the manifest of the fixture
- **THEN** the groups are `enemy-a`, `enemy-b`, `enemy-c`, and `explosion` with the frames of their animation, `shield-block` with its three slots, and `floor` with the 12 floor tiles of the manifest
