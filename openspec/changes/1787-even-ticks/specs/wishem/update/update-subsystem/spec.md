## MODIFIED Requirements

### Requirement: The scripts port starts the scripts and pauses at a fault

`attachScripts(hub)` SHALL attach the input subsystem `scripts` and send `update/start` before each other input of the process after the start of the hub. After each applied event or rewind with a fault in the part `update` and `running` `true` in the part `time`, it SHALL send `time/set-running` with `running` `false`. When a fault clears and `begun` is `false`, it SHALL send `update/start` again. `onFault` SHALL call its listeners one time for each fault with a new sequence number.

#### Scenario: The start

- **WHEN** a product construct starts with the scripts of the sample product
- **THEN** the first input of its record is `update/start` from the source `scripts`

#### Scenario: A fault pauses the time

- **WHEN** the handler of `time/advance` of `Color` throws at the third tick of a running construct
- **THEN** the record holds three ticks and then `time/set-running` with `running` `false` from the source `scripts`, and the part `time` has `ticks` `3` and `running` `false`

#### Scenario: More ticks of the clock in one call

- **WHEN** the clock is five step lengths late, and the handler throws at the first tick that it sends
- **THEN** the record holds one tick and one `time/set-running`, and the clock sends no more ticks

#### Scenario: A rewind to a held fault

- **WHEN** a fault came at the third tick of a running construct, and `hub/rewind` returns to the sequence number of that tick, at which the part `update` holds the fault and the part `time` has `running` `true`
- **THEN** the port sends `time/set-running` with `running` `false`, and the listeners of `onFault` get no call
