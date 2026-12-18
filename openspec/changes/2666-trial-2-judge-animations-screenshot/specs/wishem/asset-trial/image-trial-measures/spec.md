## MODIFIED Requirements

### Requirement: The evaluation of a run

`wishem-image-trial evaluate <run>` SHALL run the final check of the submit (`finalCheck`) on the frozen set of the passing submit, or of the last submit when no submit passed, and SHALL write `private/evaluation.json` and `private/report.md`. It SHALL read each sidecar of the scripts folders of the copy as `submit` does, and SHALL give the mark `criteria reachable` with the script paths in `evaluation.json` and the report. The report SHALL give the run facts of `run.json` (no criteria, no brief text), the models of the designer, of the in-app agent, of the judge, and of the leak check, the preflight (`preflight: pass at <time>`, `preflight: fail at <time>`, or `preflight: not run`), the end of the run, the result of each slot at submit and at evaluation, the score of each animation and of the screenshot at submit and at evaluation, each measure, and the outcome: `pass`, `fail`, `pass from luck` (a pass at submit and a fail at evaluation), or `no submit`. When `run.json` has `baseline` `true` and the run has no baseline, `evaluate` SHALL make the baseline arm after it writes the evaluation and the report, SHALL add the section `## Baseline arm` to the report and `baselineArm` to `run.json`, and SHALL count its cost apart from the cost of the run. A fault of the arm SHALL keep the evaluation files and give `evaluate: the baseline arm failed: <reason>` with exit code 1. It SHALL write the contact sheets of the evaluated set into `private/`.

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

#### Scenario: The judges of trial 2 in the report

- **WHEN** a run of all slots has an evaluation
- **THEN** the report has one row for each of the four animations and one row for the screenshot, each with the score at submit and at evaluation

### Requirement: The compare of a run with its baseline

`wishem-image-trial compare <run> --baseline` SHALL print a table with the picture score and the gate result of each slot, the score of each animation, the score of the screenshot, the set score and the set gate result, and the image cost, for the run (from `private/evaluation.json` and the gateway record) and for the baseline arm. When the judge versions differ, it SHALL print no score and SHALL print `scores are not compared: the judge version or the criteria differ`. A run with no evaluation SHALL give `compare: <run> has no evaluation; run evaluate first`, and a run with no baseline SHALL give `compare: <run> has no baseline; run baseline first`, both with exit code 1.

#### Scenario: The run against the baseline

- **WHEN** a run has an evaluation and a baseline with the same judge version
- **THEN** the table has one row for each slot, each animation, the screenshot, and the set, with the score of each arm, and a cost row that shows the cost of the baseline apart from the budget of the run

### Requirement: The calibration of the thresholds

`wishem-image-trial calibrate <run> --pictures <folder>` SHALL read the subfolders `good`, `middle`, and `bad` of the folder, each with PNG files named `<slot>.png`, and SHALL score each picture with the picture judge, each animation whose frames are all in the subfolder with the animation judge, and each subfolder that holds all slots of the run with the set judge and the screenshot judge, through the model command of the run with the operator token. It SHALL write `private/calibration.json` and print the mean, the lowest, and the highest score of each label, and the proposed thresholds: the picture threshold is the mean of the lowest `good` picture score and the highest `middle` picture score, with one decimal; the animation threshold is the mean of the lowest `good` animation score and the highest `middle` animation score; the set threshold and the screenshot threshold are each the mean of the `good` and the `middle` score. It SHALL print `the owner approves the thresholds` and SHALL NOT write a threshold into any configuration. A label with no picture SHALL give `calibrate: <folder>/<label> has no picture` and exit code 1.

#### Scenario: A calibration

- **WHEN** the `good` picture scores are 80 to 90, the `middle` scores are 55 to 70, the `good` set scores 85, and the `middle` set scores 60
- **THEN** the proposed picture threshold is 75.0, and the proposed set threshold is 72.5

#### Scenario: No full set for the set threshold

- **WHEN** the `good` subfolder or the `middle` subfolder does not hold all slots of the run
- **THEN** each label with a full set prints its set score and its screenshot score, and the last line has `no set threshold` and `no screenshot threshold`

#### Scenario: The thresholds of the animations and the screenshot

- **WHEN** the `good` animation scores are 70 to 82, the `middle` animation scores are 50 to 62, the `good` screenshot scores 80, and the `middle` screenshot scores 64
- **THEN** the proposed animation threshold is 66.0, and the proposed screenshot threshold is 72.0

#### Scenario: A label with no full animation

- **WHEN** the `middle` subfolder has no full animation
- **THEN** the line of `middle` has no animation score, and the last line has `no animation threshold`

## ADDED Requirements

### Requirement: The owner sees the contact sheets

`evaluate`, `baseline`, and `calibrate` SHALL write, with mode 0600, the contact sheets of each set that they judge: `sheet.png` and `sheet-2x.png` (each slot on the base floor tile, at scale 1 and 2), `animation-<name>.png` for each judged animation (its frames in order, at scale 2), and `screenshot.png` (the screenshot that the judge scored). The folder SHALL be `private/`, `private/baseline/`, or `private/calibration/<label>/`.

#### Scenario: The sheets of an evaluation

- **WHEN** `evaluate` checks a submit of all slots
- **THEN** `private/` has `sheet.png`, `sheet-2x.png`, the four files `animation-enemy-a.png`, `animation-enemy-b.png`, `animation-enemy-c.png`, and `animation-explosion.png`, and `screenshot.png`

#### Scenario: The screenshot is the picture of the judge

- **WHEN** `evaluate` writes `screenshot.png`
- **THEN** the file has the same pixels as the picture that the screenshot judge of that evaluation saw

#### Scenario: The sheets of a calibration

- **WHEN** `calibrate` reads a `bad` subfolder that holds all slots of the run
- **THEN** `private/calibration/bad/` has `sheet.png`, `sheet-2x.png`, one animation file for each animation, and `screenshot.png`
