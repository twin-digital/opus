# wishem/asset-trial/image-trial-run Specification

## Purpose

Defines the run folder of an image trial run: the command `init`, the run configuration, the private part of the folder, the secret store of the run, and the command `start`.

## Requirements

### Requirement: init makes the run folder

`wishem-image-trial init <run> --project <copy> --config <file> --brief <file> --criteria <file> [--vision <file>]` SHALL make the empty folder `<run>` with the subfolder `private/` (mode 0700) and the work folder `work/` (mode 0700). Each path SHALL be absolute. The configuration file, the brief, the criteria file, and the vision file SHALL be outside `<run>` and outside `<copy>`. `<run>` and `<copy>` SHALL each be outside the folder of the configuration file, of the brief, of the criteria file, and of the vision file, and outside the folder of the pin. `init` SHALL write `private/run.json`, `private/brief.md` (a copy of the brief), `private/secrets.json`, `private/criteria.txt`, and `private/designer-settings.json`, and SHALL print `init: <run>` and nothing else. A folder that exists and is not empty SHALL give `init: <run> exists and is not empty` and exit code 1, and SHALL change no file. A run folder or a copy inside a private place SHALL give `init: the <run folder|project> must be outside <folder>` and exit code 1, and SHALL change no file.

#### Scenario: A new run

- **WHEN** an operator runs `init` with a valid configuration, brief, and criteria file
- **THEN** the run folder holds `private/run.json`, `private/brief.md`, `private/secrets.json`, `private/criteria.txt`, `private/designer-settings.json`, and the empty folder `work/`, and `private/` has the mode 0700

#### Scenario: A brief inside the copy

- **WHEN** `--brief` names a file inside `<copy>`
- **THEN** `init` prints `init: the brief must be outside the run folder and the project` and ends with exit code 1

#### Scenario: A run folder inside the trial kit

- **WHEN** the brief is `/k/brief.md` and the run folder is `/k/runs/1`
- **THEN** `init` prints `init: the run folder must be outside /k` and ends with exit code 1, and makes no folder

#### Scenario: A vision inside the copy

- **WHEN** `--vision` names a file inside `<copy>`
- **THEN** `init` prints `init: the vision must be outside the run folder and the project` and ends with exit code 1

### Requirement: The run configuration

The configuration file SHALL be JSON with `trial`, `run` (a number), `pin` (the absolute path of a trial pin folder), `gatewayPort` (a whole number from 1024 to 65535), `limits` (`runUsd`, `slotUsd`, `minutes`, `modelCalls` (a whole number above 0, or `null` for no safety stop), and the optional `groups` and `groupUsd`), `slots` (a list of slot names of the manifest of the copy, or `all`), `thresholds` (`picture`, `animation`, `screenshot`, `set`, each from 0 to 100, or `null` before the calibration), `gates` (the settings of each check), `judge` (`samples`, default 5, `model`, `checkModel`), `baseline` (`true` or `false`, default `false`), `designerModel`, and `agentModel`. Each of the four models (`designerModel`, `agentModel`, `judge.model`, `judge.checkModel`) is a text; the text `none` records a role with no model call. `run.json` SHALL hold each of these, and also `project`, the sha256 of the brief and of the criteria, the criteria mark of the judge version, `createdAt`, and the commit and the sha256 of `trial-pin.json` from the pin check of the pin. `run.json` SHALL hold no criteria text and no brief text. `run.json` SHALL also hold `baseline` and, after `evaluate` makes the baseline arm, `baselineArm` (`at`, `options`, `requests`, `failed`, `usd`). A missing key or a wrong value SHALL give `init: <file>: <key> <fault>` and exit code 1.

#### Scenario: A pin that does not agree

- **WHEN** the pin check of `pin` fails
- **THEN** `init` prints the fault lines of the check and ends with exit code 1, and makes no folder

#### Scenario: No text of the brief

- **WHEN** a test runs `init` with a brief that holds `fake-brief-7c1d` and criteria that hold `fake-criteria-2b9e`
- **THEN** `run.json` holds neither text

#### Scenario: No safety stop

- **WHEN** a configuration has `limits.modelCalls` `null`
- **THEN** `init` makes the run, and `run.json` holds `modelCalls` `null`

#### Scenario: A missing safety stop

- **WHEN** a configuration has no `limits.modelCalls`
- **THEN** `init` prints `init: <file>: limits.modelCalls is missing` and ends with exit code 1

#### Scenario: A configuration of trial 1

- **WHEN** `init` reads a configuration whose `thresholds` has only `picture` and `set`
- **THEN** `init` ends with `init: <file>: thresholds.animation is missing` and exit code 1

### Requirement: The secret store of the run

`private/secrets.json` (mode 0600) SHALL be a secret store of Wishem (`wishem/host-nodejs/secret-store`) with `pixellab`, a new random gateway token of 32 hexadecimal characters, and no other secret. `init` SHALL write the criteria text, with each line break and each run of white space replaced by one space, to `private/criteria.txt` (mode 0600). The workbench of the run SHALL start with `WISHEM_SECRETS_FILE` set to the store, `WISHEM_JUDGE_CRITERIA` set to `private/criteria.txt`, `WISHEM_MODEL_LOG` set to `private/model.jsonl`, `WISHEM_MODEL_COMMAND` set to the path of `wishem-image-trial-model`, and `WISHEM_IMAGE_TRIAL_RUN` set to the run folder. `init` SHALL print none of these values. The store SHALL hold no real key and no criteria.

#### Scenario: Line breaks

- **WHEN** the criteria file holds three lines
- **THEN** `private/criteria.txt` is one line with single spaces, and the store has only the name `pixellab`

#### Scenario: No criteria in the store

- **WHEN** a test runs `init` with criteria that hold `fake-criteria-2b9e`
- **THEN** no file of the run folder other than `private/criteria.txt` holds the text, and no file of the copy holds it

### Requirement: init points the copy at the gateway

`init` SHALL add one entity with one component of the type `Services` to the workbench model of the copy, with `image` `http://127.0.0.1:<gatewayPort>/v2`, and SHALL change no other file of the copy. A copy that has a `Services` component SHALL give `init: the project has a Services component` and exit code 1.

#### Scenario: A new stage of the designer

- **WHEN** the designer adds a `Generate` stage with no `service` to a pipeline of the copy
- **THEN** its requests go to the gateway of the run

### Requirement: start begins the time of the run

`wishem-image-trial start <run>` SHALL write `startedAt` (the time now) to `private/state.json` and SHALL print `start: <run> at <time>`. The time limit of the run SHALL count from `startedAt`. A run that has `startedAt` SHALL give `start: the run started at <time>.` and exit code 1, and SHALL change no file.

#### Scenario: Work before the first paid request

- **WHEN** the operator runs `start`, and the first request of the run comes 30 minutes later
- **THEN** the minutes of the run count from `startedAt`, not from the first request

#### Scenario: A second start

- **WHEN** the operator runs `start` two times
- **THEN** the second one ends with exit code 1, and `startedAt` does not change

### Requirement: The slot groups of a run

`limits.groups` SHALL be an object: each key is the name of a slot group, and each value is a list of one or more slot names of the manifest of the copy. A slot SHALL be in one group at most. A group can name a slot that is not in `slots` of the run. A slot of a group that is not in `slots` of the run gets no request of the run, so it adds no cost to its group. With one group or more, `limits.groupUsd` (a number above 0) SHALL be present. A configuration with no `groups` SHALL have no slot group. Each fault SHALL give `init: <file>: <key> <fault>` and exit code 1.

#### Scenario: Two groups

- **WHEN** a configuration has `limits.groups` `{"enemy-a": ["enemy-a", "enemy-a-2"], "shield-block": ["shield-block", "shield-block-2", "shield-block-3"]}` and `limits.groupUsd` 3
- **THEN** `init` makes the run, and `run.json` holds both keys with these values

#### Scenario: A group with no limit

- **WHEN** a configuration has one group in `limits.groups` and no `limits.groupUsd`
- **THEN** `init` prints `init: <file>: limits.groupUsd is missing` and ends with exit code 1

#### Scenario: A slot that the manifest does not have

- **WHEN** `limits.groups` has the group `floor` with the slot `floor-13`, and the manifest has no slot `floor-13`
- **THEN** `init` prints `init: <file>: limits.groups names no slot of the manifest: floor-13` and ends with exit code 1

#### Scenario: A slot in two groups

- **WHEN** `limits.groups` has the slot `enemy-a-2` in the groups `enemy-a` and `frames`
- **THEN** `init` prints `init: <file>: limits.groups puts the slot enemy-a-2 in two groups` and ends with exit code 1

#### Scenario: An empty group

- **WHEN** `limits.groups` has the group `floor` with the list `[]`
- **THEN** `init` prints `init: <file>: limits.groups.floor is not a list of one or more slot names` and ends with exit code 1

#### Scenario: A run of trial 1

- **WHEN** a configuration has no `limits.groups`, no `limits.groupUsd`, and `limits.modelCalls` 200
- **THEN** `init` makes the run with no slot group and the safety stop 200

### Requirement: An open vision

A run that `init` makes with `--vision` SHALL have an open vision. `init` SHALL copy the vision file, byte for byte, to `private/vision.md` (mode 0600), and SHALL write `visionSha256`, the sha256 of the file, to `run.json`. `run.json` SHALL hold no text of the vision. A run with no `--vision` SHALL have a hidden vision: no `private/vision.md` and no `visionSha256`.

#### Scenario: A run with an open vision

- **WHEN** an operator runs `init` with `--vision /k/vision.md` that holds `fake-vision-5e2a`, and the configuration has `leakCheck` `off`
- **THEN** `private/vision.md` has the bytes of `/k/vision.md`, `run.json` has `visionSha256`, and `run.json` does not hold `fake-vision-5e2a`

#### Scenario: The designer cannot read the vision file

- **WHEN** a run has an open vision, and the designer agent tries to read the vision file of the trial kit
- **THEN** `private/designer-settings.json` refuses the read, because the folder of the vision file is a private place

### Requirement: An open vision needs the leak check off

`init` SHALL refuse `--vision` when the configuration has no `leakCheck` `off`, with `init: an open vision needs leakCheck off`, exit code 1, and no folder.

#### Scenario: An open vision with the leak check on

- **WHEN** an operator runs `init` with `--vision`, and the configuration has no `leakCheck`
- **THEN** `init` prints `init: an open vision needs leakCheck off`, ends with exit code 1, and makes no folder
