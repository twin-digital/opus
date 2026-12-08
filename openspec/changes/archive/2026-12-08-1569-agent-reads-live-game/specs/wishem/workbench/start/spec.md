# Spec Delta

## ADDED Requirements

### Requirement: The tool server of the start script reads the game

With `--product`, the `start` script SHALL give the tool server a reader of the state of the product construct `play`, from the construct manager. The reader SHALL give the state only while the construct manager has `play` live. Without `--product`, the tool server SHALL have no reader.

#### Scenario: A read of the game through call-tools

- **WHEN** a person runs `call-tools.ts` with the sample product and a calls file that starts `play` paused, sends 35 ticks to it, and calls `readGame` with the component of `Count`
- **THEN** the line of `readGame` starts with `wishem: call <n> readGame: ok` and holds `"construct":"play"`, `"ticks":35`, and the `count` value `35`

#### Scenario: No product

- **WHEN** a person runs `call-tools.ts` with no `--product` and a call of `readGame` with `read` `[]`
- **THEN** the line of the call is `wishem: call 1 readGame: error: This workbench cannot read the game.`

### Requirement: An item of call-tools can send an input to the workbench

An item of the calls file of `call-tools.ts` SHALL be a tool call or `{ "input": <input> }`. An item `input` SHALL submit the input to the workbench construct through its own input port, and SHALL print `wishem: call <n> input: ok {"seq":<seq>}`, or an error line with the problems.

#### Scenario: An input that the hub refuses

- **WHEN** an item `input` holds an input of a type that the workbench construct does not have
- **THEN** the line of the item starts with `wishem: call <n> input: error:` and holds the problem, and the next items are sent

### Requirement: An item input of call-tools waits for the construct

For `constructs/start`, an item `input` SHALL wait until the entry has `startSeq` equal to the `seq` and the status `running` or `failed` (`failed` gives an error line with the message); when the applied entry has a different `startSeq`, the line is at once `error: The construct play already runs.` For `constructs/stop`, it SHALL wait until the status is `stopped` or `failed`. Each wait SHALL have a limit of 30 seconds.

#### Scenario: A construct that does not start in time

- **WHEN** the entry of `play` does not have the status `running` or `failed` 30 seconds after an item `constructs/start`
- **THEN** the line of the item is an error that names the construct, and the next items are sent

#### Scenario: A stop waits for the construct

- **WHEN** the calls file holds the item `constructs/start` of `play`, the item `constructs/stop` of `play`, and a call of `readGame`
- **THEN** the line of `readGame` is the error `The game does not run. Ask the designer to press Run, and then call readGame again.`

### Requirement: An item input of call-tools waits for the send

For `constructs/send`, an item `input` SHALL wait for the `lastSend` of that input, and print an error line when its result is not `ok`. The wait SHALL have a limit of 30 seconds.

#### Scenario: A start, ticks, and a pause

- **WHEN** the calls file holds `{"input":{"type":"constructs/start","payload":{"construct":"play","running":false}}}` and then three items `constructs/send` with `time/advance`
- **THEN** each line is `ok`, and after the last line the state of `play` has `ticks` `3`

#### Scenario: A send that the construct refuses

- **WHEN** an item `constructs/send` holds an input that `play` refuses
- **THEN** the line of the item starts with `wishem: call <n> input: error:` and holds the problem, and the next items are sent
