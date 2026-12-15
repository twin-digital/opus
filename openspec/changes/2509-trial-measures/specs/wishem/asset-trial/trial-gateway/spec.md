# Spec Delta

## ADDED Requirements

### Requirement: The operator token of the gateway

At the first start of the gateway of a run, the gateway SHALL write a new random operator token of 32 hexadecimal characters to `private/operator-token` (mode 0600), and SHALL keep it at a restart. A request to `/v1/messages` with `x-api-key: <operator token>` SHALL pass the time limit of the run, SHALL NOT count against the safety stop (`modelCalls`), and SHALL be recorded with `phase` `operator`. A request under `/v2/` with the operator token SHALL give 401. The secret store of the run SHALL NOT hold the operator token.

#### Scenario: An evaluation after the end of the time

- **WHEN** the time of the run ended, and `evaluate` sends a judge call with the operator token
- **THEN** the call goes to the model service, and the record line has `phase` `operator`

#### Scenario: The run token after the end of the time

- **WHEN** the time of the run ended, and a judge stage sends a call with the run token
- **THEN** the gateway gives 402 with `The time of the run ended.`

#### Scenario: An evaluation after the safety stop

- **WHEN** the count of model calls of the run token is `modelCalls`, and `evaluate` sends a judge call with the operator token
- **THEN** the call goes to the model service, and the count of the run token does not change
