## MODIFIED Requirements

### Requirement: The gateway holds the limits of the image calls

Before it forwards a request, the gateway SHALL refuse it with 402 and the body `{"detail": "<reason>"}` when:

- the run has no `startedAt` in `private/state.json`: `The run has not started.`;
- the time from `startedAt` is more than `minutes`: `The time of the run ended.`;
- for a request under `/v2/` that starts a job: the cost of the run plus the price of the request is more than `runUsd`: `The limit of the run is $<runUsd>: $<spent> is spent, and this request can cost $<price>.`;
- the asset that holds the component of `x-wishem-target` is a slot, and the cost of that slot plus the price is more than `slotUsd`: `The limit of the slot <slot> is $<slotUsd>: ...` in the same form;
- that slot is in a group of `limits.groups`, and the cost of the group plus the price is more than `groupUsd`: `The limit of the group <group> is $<groupUsd>: ...` in the same form;
- a request under `/v2/` that starts a job has no `x-wishem-target`: `The request names no target.`

The price of a request SHALL be `generatePrice` of the stage `Generate` for the size, the references, and the endpoint of the body, for one request; with no price, the highest price of the table of that endpoint. The cost SHALL be the `usage.usd` of each answer, or the price when the answer gives none. The cost of a group SHALL be the sum of the costs of its slots. A request to read a job (`GET /v2/background-jobs/<id>`) SHALL pass with no limit. The time starts at `startedAt`, which the command `start` writes. `runUsd`, `slotUsd`, and `groupUsd` SHALL apply to the image calls only. The gateway SHALL check the limits in this order: the start, the time, the slot, the group, the run, the target.

#### Scenario: The limit of a slot

- **WHEN** the slot `enemy-a` has a cost of $1.45, `slotUsd` is 1.5, and a request for `enemy-a` has the price $0.08
- **THEN** the gateway gives 402 with `The limit of the slot enemy-a is $1.50: $1.45 is spent, and this request can cost $0.08.`, and the stage shows the text in its problem

#### Scenario: The limit of a group

- **WHEN** the group `enemy-a` has the slots `enemy-a` ($1.40) and `enemy-a-2` ($1.55), `groupUsd` is 3, `slotUsd` is 3, and a request for `enemy-a-2` has the price $0.08
- **THEN** the gateway gives 402 with `The limit of the group enemy-a is $3.00: $2.95 is spent, and this request can cost $0.08.`, and the request does not go to the service

#### Scenario: A slot with no group

- **WHEN** the run has groups, the slot `player-ship` is in no group and has a cost of $2.95, `slotUsd` is 3, and a request for `player-ship` has the price $0.04
- **THEN** only the limit of the slot and the limit of the run apply, and the request goes to the service

#### Scenario: A run with no groups

- **WHEN** the run has no `limits.groups`
- **THEN** the gateway checks no group limit, and its refusals are the same as for a run of trial 1

#### Scenario: An asset that is not a slot

- **WHEN** a request names an asset that no slot of the run has
- **THEN** only the limit of the run applies, and the record gives the asset with no slot

#### Scenario: A restart of the gateway

- **WHEN** the image record holds a run cost of $0.24, `startedAt` is 90 minutes before the clock, `minutes` is 180, and the gateway stops and starts again
- **THEN** an image request at +91 minutes passes the time limit, and an image request at +181 minutes is refused with `The time of the run ended.`

#### Scenario: The cost of a group after a restart

- **WHEN** the image record holds $1.40 for `enemy-a` and $1.55 for `enemy-a-2` of the group `enemy-a`, `groupUsd` is 3, and the gateway stops and starts again
- **THEN** a request for `enemy-a` with the price $0.08 is refused with `The limit of the group enemy-a is $3.00: $2.95 is spent, and this request can cost $0.08.`

### Requirement: The model command holds the limits of the model calls

The bin `wishem-image-trial-model` SHALL read the run folder of `WISHEM_IMAGE_TRIAL_RUN`. For each call it SHALL refuse with exit code 3, one line on stderr, and a line in `private/model.jsonl` with the reason when the run has no `startedAt` (`The run has not started.`), when the time from `startedAt` is more than `minutes` (`The time of the run ended.`), or when `modelCalls` is a number and the count of the model calls of the phase `run` in `private/model.jsonl` is `modelCalls` (`The safety stop of the model calls is <modelCalls>.`). When `modelCalls` is `null`, no count of model calls SHALL refuse a call. Else it SHALL run `claude` with the same arguments, working folder, and standard input, write the output of `claude` unchanged, and end with the exit code of `claude`. A refused call SHALL NOT count as a model call. No dollar limit SHALL apply to a model call.

#### Scenario: The safety stop

- **WHEN** `private/model.jsonl` holds 3 model calls of the run, `modelCalls` is 3, and the model host runs the model command
- **THEN** the model command ends with exit code 3 and `The safety stop of the model calls is 3.`, and the fake Claude command is not run

#### Scenario: A restart of the workbench

- **WHEN** the model record holds 3 model calls of the run, `modelCalls` is 3, and the workbench of the run stops and starts again
- **THEN** the next call is refused with `The safety stop of the model calls is 3.`

#### Scenario: Before the start

- **WHEN** the run has no `startedAt`, and the model host runs the model command
- **THEN** the model command ends with exit code 3 and `The run has not started.`

#### Scenario: No safety stop

- **WHEN** `modelCalls` is `null`, `private/model.jsonl` holds 500 model calls of the run, and the time of the run has not ended
- **THEN** the model command runs the fake Claude command and ends with its exit code, so `submit` can run its judge calls and the run never ends with `model-calls`

#### Scenario: The time still applies

- **WHEN** `modelCalls` is `null` and the time from `startedAt` is more than `minutes`
- **THEN** the model command ends with exit code 3 and `The time of the run ended.`
