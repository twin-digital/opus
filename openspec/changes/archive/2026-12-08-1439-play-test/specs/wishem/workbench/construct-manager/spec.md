# Spec Delta

## ADDED Requirements

### Requirement: A product construct can start for a play-test

A launch with the option `playTest` SHALL start a product construct with no clock and no watch of the product scripts folder. The launcher SHALL attach the input port with the ID `playTest.input` in place of `construct-manager`. Each other part of the launch SHALL stay: the process, the permission model, the scripts at the start, `update/start` as the first input, the byte index, the bytes, the link, and the reaper. The launch SHALL attach no task runner and SHALL start no task process.

#### Scenario: No clock

- **WHEN** a launcher starts a construct with `playTest`, and its input port sends `time/set-running` with `running` `true`
- **THEN** the part `time` holds `ticks` `0` after 1 second

#### Scenario: The source of the inputs

- **WHEN** a launcher starts a construct with `playTest: { input: 'wish-1' }`, and the input port sends one tick
- **THEN** the record holds `update/start` and then `time/advance` from the source `wish-1`, and no subsystem `construct-manager` is attached

#### Scenario: No reload

- **WHEN** a construct with `playTest` runs, and a person changes the handler of `Count` to add `10`
- **THEN** the record of the construct gets no `update/reload`, and the next tick adds `1`

#### Scenario: No task runs

- **WHEN** a launcher with `productScripts` and `writeBytes` starts a construct with `playTest`, and the input port sends the custom event of a task handler
- **THEN** the entry of the component in the part `tasks` is `working`, no task process starts, and `writeBytes` is not called

#### Scenario: The child process

- **WHEN** `childProcessLauncher` starts a construct with `playTest`
- **THEN** the construct runs in a product construct process with the permission model, and `close()` ends the process
