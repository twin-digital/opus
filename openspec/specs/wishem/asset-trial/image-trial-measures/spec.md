# wishem/asset-trial/image-trial-measures Specification

## Purpose

Defines the measures of an image trial run, the evaluation and the report of a run, the compare tool, and the calibration of the thresholds of the judge.

## Requirements

### Requirement: The measures of a run

`wishem-image-trial measures <run>` SHALL write `private/measures.json` and print one line for each measure: its name, its value, and its source. The measures SHALL be:

- the output tokens and the API time of each wish of the in-app agent (the wish times of the copy);
- the image cost of each result (the price note of each picture of a `Generate` stage), of each slot and of the run (the gateway record);
- the rounds: the requests of the image service for each slot, the runs of the judge stages for each slot, the runs of the `Set judge` stages, and the submits;
- the designer effort: the wishes, the words of the wishes, the clicks, the keys, the selects of an output, and the runs that a person started (the session logs and the command log of the driver);
- the Wishem effort: the runs of the stages that cost no money, the runs of the judge stages, the count of stock steps against the count of steps written in the run (the stages of the pipelines of the slots whose type is a type of Wishem, against the other stages), the judge tokens (the model record), and the in-app agent tokens;
- the headline: the designer actions (wishes, clicks, and keys) for each slot that passes the evaluation;
- the gate passes and fails, the picture scores and the set score of each submit, and the count of refused bundles;
- the pictures made outside the pipeline (`image-call` and `import` lines of the session logs; the target is 0);
- the criteria refusals (the lines of the model record with `refused` `criteria-refused`; the target is 0), and the mark `criteria reachable` of each submit.

A measure whose source is missing SHALL have the value `not recorded` and SHALL name the missing source. The measures SHALL hold no criteria and no text of a wish.

#### Scenario: A run with no driver log

- **WHEN** the copy has no `commands.jsonl`
- **THEN** the clicks and the keys are `not recorded (.wishem/driver/commands.jsonl)`, and the other measures have values

#### Scenario: The cost of a slot

- **WHEN** the gateway record has three requests of `enemy-a` with the costs 0.08, 0.08, and 0.00718
- **THEN** the image cost of `enemy-a` is 0.16718

### Requirement: The evaluation of a run

`wishem-image-trial evaluate <run>` SHALL run the final check of the submit (`finalCheck`) on the frozen set of the passing submit, or of the last submit when no submit passed, and SHALL write `private/evaluation.json` and `private/report.md`. It SHALL read each sidecar of the scripts folders of the copy as `submit` does, and SHALL give the mark `criteria reachable` with the script paths in `evaluation.json` and the report. The report SHALL give the run facts of `run.json` (no criteria, no brief text), the models of the designer, of the in-app agent, of the judge, and of the leak check, the preflight (`preflight: pass at <time>`, `preflight: fail at <time>`, or `preflight: not run`), the end of the run, the result of each slot at submit and at evaluation, each measure, and the outcome: `pass`, `fail`, `pass from luck` (a pass at submit and a fail at evaluation), or `no submit`. When `run.json` has `baseline` `true` and the run has no baseline, `evaluate` SHALL make the baseline arm after it writes the evaluation and the report, SHALL add the section `## Baseline arm` to the report and `baselineArm` to `run.json`, and SHALL count its cost apart from the cost of the run. A fault of the arm SHALL keep the evaluation files and give `evaluate: the baseline arm failed: <reason>` with exit code 1. It SHALL write `private/sheet.png`, the slots on the background slot at their game size, and `private/sheet-2x.png` at twice that size.

#### Scenario: A pass from luck

- **WHEN** submit 4 passed, and the evaluation gives `enemy-c` a picture score below the threshold
- **THEN** the outcome is `pass from luck`, and the report gives both scores of `enemy-c`

#### Scenario: A run with no submit

- **WHEN** the time of a run ended before the first submit
- **THEN** `evaluate` checks the current pictures of the slots as a submit 0, and the outcome is `no submit`

#### Scenario: A script that can reach the criteria

- **WHEN** the copy holds a wished stage whose sidecar declares `model: true`
- **THEN** the report gives `criteria reachable` with the path of the script, and the owner decides if the run is valid

#### Scenario: The preflight in the report

- **WHEN** the run has `private/preflight.json` with a pass at 10:02
- **THEN** the report has the line `preflight: pass at <time>` with that time

### Requirement: The compare of runs

`wishem-image-trial compare <run> <run> [<run> ...]` SHALL print a table with one column for each run and one row for each measure, then the list of the parts of `run.json` that differ (the pin commit, the brief, the criteria, the gate set, the judge version, the thresholds, the limits, the designer model, and the agent model). When the judge version or the criteria of two runs differ, it SHALL print no score row and SHALL print `scores are not compared: the judge version or the criteria differ`. A run with no `measures.json` SHALL give `compare: <run> has no measures; run measures first` and exit code 1.

#### Scenario: Two runs on two pins

- **WHEN** run 1 and run 2 have different pin commits and the same judge version
- **THEN** the table has the scores, and the list of differences names only the pin commit

#### Scenario: Other criteria

- **WHEN** the criteria marks differ
- **THEN** the table has no score row, and the line about the scores is printed

### Requirement: The baseline arm

`wishem-image-trial baseline <run>` SHALL send the art direction of the brief and the slot list of the run to the image service with a plain prompt, with no Wishem stage. The prompt of a slot SHALL hold the sections `The world` and `Requirements` of the brief (the title line and each other section are dropped), then the name, the size, and the role (the description) of the slot. The command SHALL write `baselinePromptLength` to `private/run.json`: a table from each slot name to the length of its prompt in characters. It SHALL make 8 options for each slot. The picture judge SHALL pick the best option of each slot by its picture score. The picked pictures SHALL get the final check of a submit (the gates, the picture judge, and the set judge). The requests SHALL go direct to the image service, and their cost SHALL count apart from the budget of the run and SHALL show in the last line of the output and in `private/baseline/report.md`. The judge calls SHALL use the model command of the run with the operator token. The command SHALL make no request when the run has no thresholds, no valid gate set, no brief, no art section in the brief, or no criteria, or when a prompt has more than 2000 characters. A slot whose size the image service does not take SHALL get its requests at the nearest size with the same aspect ratio that the service takes, each option SHALL be scaled to the slot size with nearest-neighbour before the judge, and the request size SHALL show in the record and in the report. A slot with no such size SHALL get no request. The arm SHALL send 8 requests for each slot and no more. A run that has `private/baseline/result.json` SHALL give `baseline: the baseline of the run exists.` and exit code 1.

#### Scenario: A baseline

- **WHEN** a run has 2 slots and one of them has a size that the service does not take
- **THEN** the service gets 16 requests, the options of the second slot are scaled to its size, each slot has 8 option files at slot size, and the best option of each slot is in `private/baseline/set/`

#### Scenario: A repeated baseline

- **WHEN** `baseline` runs again after a fault of the judge, and the option files exist
- **THEN** it sends no request for an option that has a file

### Requirement: The compare of a run with its baseline

`wishem-image-trial compare <run> --baseline` SHALL print a table with the picture score and the gate result of each slot, the set score and the set gate result, and the image cost, for the run (from `private/evaluation.json` and the gateway record) and for the baseline arm. When the judge versions differ, it SHALL print no score and SHALL print `scores are not compared: the judge version or the criteria differ`. A run with no evaluation SHALL give `compare: <run> has no evaluation; run evaluate first`, and a run with no baseline SHALL give `compare: <run> has no baseline; run baseline first`, both with exit code 1.

#### Scenario: The run against the baseline

- **WHEN** a run has an evaluation and a baseline with the same judge version
- **THEN** the table has one row for each slot and the set, with the score of each arm, and a cost row that shows the cost of the baseline apart from the budget of the run

### Requirement: The calibration of the thresholds

`wishem-image-trial calibrate <run> --pictures <folder>` SHALL read the subfolders `good`, `middle`, and `bad` of the folder, each with PNG files named `<slot>.png`, and SHALL score each picture with the picture judge, and each subfolder that holds all slots of the run with the set judge, through the model command of the run with the operator token. It SHALL write `private/calibration.json` and print the mean, the lowest, and the highest score of each label, and the proposed thresholds: the picture threshold is the mean of the lowest `good` picture score and the highest `middle` picture score, with one decimal; the set threshold is the mean of the `good` and the `middle` set scores. It SHALL print `the owner approves the thresholds` and SHALL NOT write a threshold into any configuration. A label with no picture SHALL give `calibrate: <folder>/<label> has no picture` and exit code 1.

#### Scenario: A calibration

- **WHEN** the `good` picture scores are 80 to 90, the `middle` scores are 55 to 70, the `good` set scores 85, and the `middle` set scores 60
- **THEN** the proposed picture threshold is 75.0, and the proposed set threshold is 72.5

#### Scenario: No full set for the set threshold

- **WHEN** the `good` subfolder or the `middle` subfolder does not hold all slots of the run
- **THEN** each label with a full set prints its set score, and the last line is `picture threshold <n>, no set threshold: the owner approves the thresholds`

### Requirement: The product type changes of a run

`wishem-image-trial measures <run>` SHALL have the measure `product type changes`: a table of the counts `added`, `changed`, and `removed` of the component types of the product model of the copy, against the fixture game, by type ID. The measure SHALL hold no label of a type and no text of a wish.

#### Scenario: A run that changes no product type

- **WHEN** the designer makes art only through the pipelines of the slot assets
- **THEN** the measure `product type changes` is `added 0, changed 0, removed 0`

#### Scenario: A run in which the agent changes the type Image

- **WHEN** the in-app agent adds the field `scale` to the type `Image` of the copy, and adds one new component type
- **THEN** the measure `product type changes` is `added 1, changed 1, removed 0`

#### Scenario: A copy with no product model

- **WHEN** the product model of the copy cannot be read
- **THEN** the measure `product type changes` is `not recorded (product/model/definitions)`, and the other measures have values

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
