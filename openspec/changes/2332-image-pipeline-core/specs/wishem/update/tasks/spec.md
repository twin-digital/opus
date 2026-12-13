## ADDED Requirements

### Requirement: A script with a secret gets a task only from an action of a person

The update subsystem SHALL take the option `isPerson`, a function of the source of an input. With the option, it SHALL make a task mark for a script whose sidecar has one secret or more only when the input is `update/send` and `isPerson` gives `true` for the source of the input. It SHALL refuse an `update/send` of each other source for a task handler of such a script with `The script <name> uses a secret. Only an action of a person starts its task.`

#### Scenario: A send of a person

- **WHEN** the script `Generate` has the secret `pixellab` and the task handler `run`, `isPerson` is `true` for the source `page-1-input`, and that source sends `update/send` with the name `run`
- **THEN** the input is accepted, and `marks` holds one mark for the component

#### Scenario: A send of a source that is not a person

- **WHEN** the source `reconciler`, for which `isPerson` is `false`, sends the same `update/send`
- **THEN** the hub refuses the input with `The script Generate uses a secret. Only an action of a person starts its task.`, and `marks` is empty

### Requirement: No other event starts a task of a script with a secret

With the option `isPerson`, for each event but `update/send` that a task handler of a script with a secret handles, the update subsystem SHALL make no mark, SHALL call no handler, and SHALL hold no fault. A script with no secret SHALL get its marks as before. With no option, each script SHALL get its marks as before.

#### Scenario: The event changed

- **WHEN** a script with a secret has a task handler `changed`, and an input of a person changes a prop of its component
- **THEN** the input is accepted, `marks` is empty, and the part `update` holds no fault

#### Scenario: The event start

- **WHEN** a script with a secret has a task handler `start`, and the scripts start
- **THEN** `marks` holds no mark of that script

#### Scenario: The changed of a task result

- **WHEN** a task result writes through a reference into a component whose script has a secret and a task handler `changed`
- **THEN** the result applies its writes, and `marks` holds no mark of that script

#### Scenario: A script with no secret

- **WHEN** the source `reconciler` sends `update/send` with the name `run` to a component whose script has no secret
- **THEN** the input is accepted, and `marks` holds one mark

#### Scenario: No option

- **WHEN** the update subsystem has no `isPerson`, and any source sends `update/send` to a script with a secret
- **THEN** the input is accepted, and `marks` holds one mark

#### Scenario: A replay

- **WHEN** a record holds an accepted `update/send` of a person for a script with a secret, and a hub replays the record with the same `isPerson`
- **THEN** the replay accepts the input, and the task runner runs no task
