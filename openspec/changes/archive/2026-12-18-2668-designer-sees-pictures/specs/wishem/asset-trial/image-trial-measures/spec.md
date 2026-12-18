# Spec Delta

## MODIFIED Requirements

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
