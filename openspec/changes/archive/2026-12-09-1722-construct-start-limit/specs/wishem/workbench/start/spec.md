## MODIFIED Requirements

### Requirement: An item input of call-tools waits for the construct

For `constructs/start`, an item `input` SHALL wait until the entry has `startSeq` equal to the `seq` and the status `running` or `failed` (`failed` gives an error line with the message); when the applied entry has a different `startSeq`, the line is at once `error: The construct play already runs.` For `constructs/stop`, it SHALL wait until the status is `stopped` or `failed`. Each wait SHALL have a limit of 40 seconds.

#### Scenario: A construct that does not start in time

- **WHEN** the entry of `play` does not have the status `running` or `failed` 40 seconds after an item `constructs/start`
- **THEN** the line of the item is an error that names the construct, and the next items are sent

#### Scenario: A stop waits for the construct

- **WHEN** the calls file holds the item `constructs/start` of `play`, the item `constructs/stop` of `play`, and a call of `readGame`
- **THEN** the line of `readGame` is the error `The game does not run. Ask the designer to press Run, and then call readGame again.`

### Requirement: An item input of call-tools waits for the send

For `constructs/send`, an item `input` SHALL wait for the `lastSend` of that input, and print an error line when its result is not `ok`. The wait SHALL have a limit of 40 seconds.

#### Scenario: A start, ticks, and a pause

- **WHEN** the calls file holds `{"input":{"type":"constructs/start","payload":{"construct":"play","running":false}}}` and then three items `constructs/send` with `time/advance`
- **THEN** each line is `ok`, and after the last line the state of `play` has `ticks` `3`

#### Scenario: A send that the construct refuses

- **WHEN** an item `constructs/send` holds an input that `play` refuses
- **THEN** the line of the item starts with `wishem: call <n> input: error:` and holds the problem, and the next items are sent
