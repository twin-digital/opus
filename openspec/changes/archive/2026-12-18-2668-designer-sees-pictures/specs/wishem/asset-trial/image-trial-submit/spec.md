# Spec Delta

## MODIFIED Requirements

### Requirement: The end of a run

A run SHALL end at a pass of submit (`pass`), when the time `minutes` from `startedAt` of `private/state.json` ends (`time`), when the image cost of the run plus the lowest price of a request is more than `runUsd` (`money`), when the model command refuses a judge call of a submit at the safety stop (`model-calls`), or when the run monitor of `designer` sees a refused Read of a picture in the first 5 minutes (`read-denied`). `status <run>` SHALL print `open`, `ended: pass at submit <n>`, or `ended: <why>` for the other ends, the minutes left, the image money left, the count of submits, and the summary line of the last submit. A message of the designer SHALL NOT end a run.

#### Scenario: The time ends

- **WHEN** the time of the run ends during work
- **THEN** `status` prints `ended: time`, and `submit` refuses

#### Scenario: The safety stop

- **WHEN** the model command refuses a judge call of submit 5 at the safety stop
- **THEN** `status` prints `ended: model-calls`, and the next `submit` prints `submit: the run ended: model-calls.`

#### Scenario: A refused Read of a picture

- **WHEN** the run monitor ends the run at a refused Read of a picture
- **THEN** `status` prints `ended: read-denied`, and the next `submit` prints `submit: the run ended: read-denied.`
