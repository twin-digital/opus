## MODIFIED Requirements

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
