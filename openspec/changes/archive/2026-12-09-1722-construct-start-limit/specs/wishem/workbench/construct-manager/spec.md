# Spec Delta

## MODIFIED Requirements

### Requirement: A product construct process that does not answer is a failed construct

The construct manager SHALL end a product construct process with `SIGKILL` and report `failed` when the process does not start in 20 seconds, does not start its link 10 seconds after it starts the construct, or does not answer a check or an input in 5 seconds. The message SHALL be `The process of the construct did not start in 20 seconds.`, `The construct did not start in 10 seconds.`, or `The construct did not answer in 5 seconds.` The workbench and other constructs SHALL continue.

#### Scenario: A behavior that does not end

- **WHEN** a handler of a script of `play` does not end at a tick
- **THEN** at most 7 seconds later the part holds `play` with the status `failed` and the message `The construct did not answer in 5 seconds.`, the process of `play` ended, and an input to `check` gives its result

#### Scenario: The workbench answers during the fault

- **WHEN** a handler of a script of `play` does not end at a tick, and a client of the workbench link sends `product/set-field`
- **THEN** the client gets the result in less than 1 second

#### Scenario: A slow start of the process

- **WHEN** the process of `play` needs more than 10 seconds and less than 20 seconds to start, and then starts the construct at once
- **THEN** the part holds `play` with the status `running`
