# Spec Delta

## ADDED Requirements

### Requirement: The operator token of the model command

`evaluate` and `calibrate` SHALL write a new random operator token of 32 hexadecimal characters to `private/operator-token` (mode 0600) when the file is missing, and SHALL keep it when it exists. They SHALL run the model command of the run with `WISHEM_IMAGE_TRIAL_OPERATOR` set to the token. A call of the model command with the operator token SHALL pass the start check and the time limit of the run, SHALL NOT count against the safety stop (`modelCalls`), and SHALL be recorded with `phase` `operator`. A call with a wrong token SHALL be refused with exit code 3 and `The operator token is not correct.` The secret store of the run and the environment of the workbench of the run SHALL NOT hold the operator token.

#### Scenario: An evaluation after the end of the time

- **WHEN** the time of the run ended, and `evaluate` makes a judge call with the operator token
- **THEN** the model command runs the fake Claude command, and the record line has `phase` `operator`

#### Scenario: A call of the run after the end of the time

- **WHEN** the time of the run ended, and a judge stage of the workbench of the run asks the model service
- **THEN** the model command ends with exit code 3 and `The time of the run ended.`

#### Scenario: An evaluation after the safety stop

- **WHEN** the count of model calls of the run is `modelCalls`, and `evaluate` makes a judge call with the operator token
- **THEN** the model command runs the fake Claude command, and the count of the run does not change
