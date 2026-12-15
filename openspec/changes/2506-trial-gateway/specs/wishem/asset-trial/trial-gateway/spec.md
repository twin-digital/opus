# Spec Delta

## Purpose

Defines the gateway of an image trial run: the local service between Wishem and the image service and the model service, the limits of the run that it holds at each request, the criteria that it holds, and its record of the calls.

## ADDED Requirements

### Requirement: The gateway forwards with the real keys

`wishem-image-trial gateway <run> [--port <n>] [--image-service <url>] [--model-service <url>]` SHALL listen on `127.0.0.1` (default port: `gatewayPort` of the run), print `gateway: listening at <url>`, and stop with exit code 0 on `SIGTERM` or `SIGINT`. The defaults of the services SHALL be the PixelLab API and the Anthropic API. A request under `/v2/` SHALL need `Authorization: Bearer <pixellab token of the run>` and SHALL go to the image service with the real key of the secret `pixellab` of the secret store of the user. A request to `/v1/messages` SHALL need `x-api-key: <anthropic token of the run>` and SHALL go to the model service with the real key of the secret `anthropic` of that store. The gateway SHALL give the answer of the service with its status. A wrong token SHALL give 401 and SHALL NOT go on. No output, log, or record SHALL hold a real key or a token.

#### Scenario: A request of Generate

- **WHEN** the base of the service of a `Generate` stage is the URL of the gateway, and the secret `pixellab` of the workbench is the token of the run
- **THEN** the fake image service gets the request with the fake real key, and the stage gets its pictures

#### Scenario: The real key at the stage

- **WHEN** a request comes with the real key in place of the token
- **THEN** the gateway gives 401, and no request goes to the service

### Requirement: The gateway holds the limits of the run

Before it forwards a request, the gateway SHALL refuse it with 402 and the body `{"detail": "<reason>"}` when:

- the run has no `startedAt` in `private/state.json`: `The run has not started.`;
- the time from `startedAt` is more than `minutes`: `The time of the run ended.`;
- for a request under `/v2/` that starts a job: the cost of the run plus the price of the request is more than `runUsd`: `The limit of the run is $<runUsd>: $<spent> is spent, and this request can cost $<price>.`;
- the asset of `x-wishem-asset` is a slot, and the cost of that slot plus the price is more than `slotUsd`: `The limit of the slot <slot> is $<slotUsd>: ...` in the same form;
- a request under `/v2/` that starts a job has no `x-wishem-asset`: `The request names no asset.`;
- for `/v1/messages` with the run token: the count of model calls of the run token is `modelCalls`: `The safety stop of the model calls is <modelCalls>.`

The price of a request SHALL be `generatePrice` of the stage `Generate` for the size, the references, and the endpoint of the body, for one request; with no price, the highest price of the table of that endpoint. The cost SHALL be the `usage.usd` of each answer, or the price when the answer gives none. A request to read a job (`GET /v2/background-jobs/<id>`) SHALL pass with no limit. The time starts at `startedAt`, which the command `start` writes.

#### Scenario: The limit of a slot

- **WHEN** the slot `enemy-a` has a cost of $1.45, `slotUsd` is 1.5, and a request for `enemy-a` has the price $0.08
- **THEN** the gateway gives 402 with `The limit of the slot enemy-a is $1.50: $1.45 is spent, and this request can cost $0.08.`, and the stage shows the text in its problem

#### Scenario: An asset that is not a slot

- **WHEN** a request names an asset that no slot of the run has
- **THEN** only the limit of the run applies, and the record gives the asset with no slot

#### Scenario: A restart of the gateway

- **WHEN** the record holds 3 model calls and a run cost of $0.24, `startedAt` is 90 minutes before the clock, `modelCalls` is 3, `minutes` is 180, and the gateway stops and starts again
- **THEN** the next model call is refused with `The safety stop of the model calls is 3.`, an image request at +91 minutes passes the time limit, and an image request at +181 minutes is refused with `The time of the run ended.`

### Requirement: The record of the calls

The gateway SHALL append one JSON line to `private/gateway.jsonl` for each request: the time, the service, the path, the status, the asset, the slot, the price, the cost, the tokens (`usage.input_tokens` and `usage.output_tokens` of a model answer), and the reason of a refusal. For each answer of `/v1/messages` it SHALL write the text of the answer to `private/model/<number>.json`, with the model and the count of images, and with no image data and no system text. A slot SHALL be the name of the manifest slot whose asset file is the file of the asset in the product model of the project.

#### Scenario: A judge call

- **WHEN** a judge stage calls the model service through the gateway
- **THEN** `gateway.jsonl` has one line with the tokens, and `private/model/1.json` holds the text of the answer and no criteria

### Requirement: The gateway holds the criteria

The gateway SHALL read the criteria from `private/criteria.txt` at its start. For a request to `/v1/messages` with the run token or the operator token, the gateway SHALL put the criteria in place of the marker `{{criteria}}` when the `system` text of the body is byte-equal to a fixed text of the judge in the marker form (the option `fixedTexts`). A marker in any other place of the body SHALL give 403 with `{"detail": "The criteria marker is not in a fixed text."}`, SHALL go to no service, and SHALL give a line with `refused` `criteria-refused` in `gateway.jsonl`. A body with no marker SHALL go to the service unchanged. No record and no answer file SHALL hold the criteria.

#### Scenario: A fixed text

- **WHEN** a judge call sends a fixed text with the marker as its `system` text
- **THEN** the fake model service gets the system text with the criteria in place of the marker

#### Scenario: A marker in a message

- **WHEN** a request holds the marker in a `user` message
- **THEN** the gateway gives 403, the fake gets no request, and `gateway.jsonl` has a line with `criteria-refused`

#### Scenario: No marker

- **WHEN** a request holds no marker
- **THEN** the fake model service gets the body unchanged
