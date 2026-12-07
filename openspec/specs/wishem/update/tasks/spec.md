# wishem/update/tasks Specification

## Purpose

Defines the tasks of a construct: the mark of a task by the update subsystem, the part `tasks` of the joined state, the inputs of a task, the task result, and the task runner that runs a task outside the hub and sends its result as a recorded input.

## Requirements

### Requirement: The update subsystem marks a task and does not run it

When the update subsystem gives an event to a handler that `task()` marks, it SHALL NOT call the handler. It SHALL put a mark in `marks` of the part `update`: the component, the entity, the script, the event, a copy of the props, the version of the scripts, and the sequence number of the input. The input SHALL apply no write of that handler.

#### Scenario: A custom event of a task

- **WHEN** the script `Generator` has `generate: task(async () => ({ image: 'sha256-…' }))`, and the input `update/send` with `{ component: C, name: 'generate' }` has the sequence number 41
- **THEN** the input is accepted, the handler does not run, `marks` of the part `update` holds one mark with the component `C`, the event `{ type: 'generate' }`, the props of `C`, and `seq` `41`, and `writes` is empty

#### Scenario: A pure handler in the same input

- **WHEN** one input gives `changed` to a component of a task handler and to a component of a pure handler
- **THEN** the pure handler runs and writes, and the task gets a mark

### Requirement: The part tasks holds the status of each task by its component

A construct with tasks SHALL have the model subsystem `tasks`, after the update subsystem. Its part SHALL hold one entry for each component that had a task, by the ID of the component. An entry SHALL hold `status` (`working`, `idle`, `failed`, or `interrupted`), `script`, `entity`, `event`, `props`, `version`, `seq` (the input of the mark), `error`, and `progress`. A component with no entry is idle. Only an input SHALL change the part.

#### Scenario: A mark

- **WHEN** the input 41 marks the task of `C`
- **THEN** the entry of `C` has the status `working`, the event and the props of the mark, `seq` `41`, `error` `null`, and `progress` `null`

#### Scenario: A construct starts

- **WHEN** a product construct starts
- **THEN** its part `tasks` is empty

### Requirement: One task runs for each component at a time

While the entry of a component has the status `working`, the update subsystem SHALL refuse an input `update/send` whose handler is a task of that component, with the reason `invalid` and the message `The task of the component <ID> is working.` For each other event of a task handler of that component, it SHALL put no mark and SHALL NOT refuse the input. When one input gives events to more than one task handler of one component, it SHALL put one mark for that component, for the first event.

#### Scenario: A second custom event

- **WHEN** the task of `C` is working, and an input subsystem sends `update/send` with `generate` for `C`
- **THEN** the hub refuses the input with the message `The task of the component C is working.`, and the record does not hold it

#### Scenario: Two task handlers in one input

- **WHEN** one input gives events to two task handlers of the component `C`
- **THEN** `marks` holds one mark for `C`, for the first event

#### Scenario: A change while the task works

- **WHEN** the task of the `changed` handler of `C` is working, and an input changes a mapped prop of `C`
- **THEN** the input is accepted, and the entry of `C` keeps its mark

### Requirement: A task result applies the returned writes with the usual checks

The input `tasks/result` with `{ component, seq, result }` SHALL apply the own props and the writes `through` of `result` with the rules of the result of a pure handler: the prop map, the prop values, the rules of a write through a reference, and the checks of the store. The writes SHALL apply as the writes of one input. The entry SHALL become `idle`. A task result SHALL send no event to a handler.

#### Scenario: A result with an image

- **WHEN** the task of `C` returns `{ image: H }`, the byte index holds `H`, and the runner sends the result
- **THEN** the field `image` of `C` holds `H`, `writes` of the part `update` has the `set-field` with the script `Generator`, and the entry of `C` is `idle` with `error` `null`

#### Scenario: A result that writes through a reference

- **WHEN** the result is `{ through: { target: { image: H } } }`, and `target` refers to a valid target
- **THEN** the field of the target holds `H`

### Requirement: A write problem of a task result fails the task

When a write of a task result breaks a rule of a write, the input SHALL be accepted with no write, and the entry SHALL become `failed` with the text of the problem as `error`. The part `update` SHALL hold no fault, and the time SHALL NOT pause.

#### Scenario: A hash that the byte index does not hold

- **WHEN** the result of the task of `C` is `{ image: H }`, and the byte index has no entry for `H`
- **THEN** `C` keeps its old `image`, the entry of `C` is `failed` with an error that names the hash, `fault` of the part `update` is `null`, and `running` of the part `time` does not change

#### Scenario: A prop that is not in the prop map

- **WHEN** the result is `{ colour: 'red' }`, and the prop map has no `colour`
- **THEN** the entry is `failed` with the error `The prop "colour" is not in the prop map.`

### Requirement: A task result while a fault is held applies no write

While the part `update` holds a fault, a task result SHALL be accepted with no write, and the entry SHALL become `failed` with the error `A fault of the script <name> holds the construct.`

#### Scenario: The script process ends while a task works

- **WHEN** the workbench script process ends while the task of `C` works, and the result of the task arrives at the update proxy that is down
- **THEN** the entry of `C` is `failed` with the text of the fault, `fault` of the part `update` holds that fault, and the entry does not stay `working`

#### Scenario: A fault of a different script

- **WHEN** the script `Count` holds a fault, and the result of the task of `C` arrives
- **THEN** no field changes, the entry of `C` is `failed` with `A fault of the script Count holds the construct.`, and the fault stays

### Requirement: A result of a task that is not working is refused

The construct SHALL refuse `tasks/result`, `tasks/progress`, and `tasks/interrupt` with the reason `invalid` when the entry of the component is not `working` or its `seq` differs from the `seq` of the payload. It SHALL refuse a payload that has no string `component`, or no number `seq` where the input needs it.

#### Scenario: A result after a stop

- **WHEN** the task of `C` with `seq` `41` was stopped, and its result arrives later
- **THEN** the hub refuses the result, and no field changes

#### Scenario: The text of the refusal of a result

- **WHEN** the entry of `C` is not `working` with `seq` `41`, and `tasks/result`, `tasks/progress`, or `tasks/interrupt` arrives with `seq` `41`
- **THEN** the message is `The component C has no working task with the sequence number 41.`, and `tasks/stop` for `C` gets `The component C has no working task.`

#### Scenario: A payload that is not correct

- **WHEN** a task input has no string `component`, or no number `seq`, or `tasks/progress` has no string `message`
- **THEN** the message is `The payload of <type> has no string component.`, `The payload of <type> has no number seq.`, or `The payload of tasks/progress has no string message.`

### Requirement: An error, a stop, and the time limit end a task with no writes

A task result with `error` SHALL apply no write and SHALL make the entry `failed` with the error. The input `tasks/stop` with `{ component }` SHALL end a working task as a result with the error `The task was stopped.` and no writes. A `tasks/stop` for a component that is not working SHALL be refused. A task that does not end in its time limit SHALL end with the error `The task did not end in <n> seconds.`

#### Scenario: The service gives an error

- **WHEN** the handler of a task throws `Error('The service answered 500.')`
- **THEN** the runner sends a result with that error, the entry is `failed` with `The service answered 500.`, and no field changes

#### Scenario: A person stops a task

- **WHEN** a task works, and an input subsystem sends `tasks/stop` for its component
- **THEN** the entry is `failed` with `The task was stopped.`, the signal of the task is aborted, and no write of the task applies

#### Scenario: The time limit

- **WHEN** a task with `{ timeLimit: 1 }` does not end in 1 second
- **THEN** the signal is aborted, and the entry is `failed` with `The task did not end in 1 seconds.`

### Requirement: The progress of a task is a recorded input

`progress(message)` SHALL make the runner send the input `tasks/progress` with `{ component, seq, message }`, which sets `progress` of the working entry. The runner SHALL send at most one for each task in each second, and SHALL send the last message of that second. A message SHALL be a string of at most 200 characters, and a longer message SHALL be cut.

#### Scenario: Many messages in one second

- **WHEN** a task calls `progress` with `1/10` to `10/10` in 100 milliseconds, and then works for 2 more seconds
- **THEN** the record holds at most two `tasks/progress` inputs for the task, and the last holds `10/10`

### Requirement: The task runner runs each new task

The task runner SHALL attach the input subsystem `task-runner` and the output subsystem `task-runner-reader`. Each construct SHALL attach it before `update/start`. For each applied input that is not a rewind, it SHALL start each entry whose status is `working` and whose `seq` is the sequence number of that input. It SHALL run the handler of the version of the mark with the props of the mark and the task context, and send the task result.

#### Scenario: A custom event starts a task

- **WHEN** a view sends `update/send` with `generate` for `C`
- **THEN** the runner runs the handler one time, and the next input of the runner is `tasks/result` for `C`

#### Scenario: A task on start

- **WHEN** the script of `C` has `start: task(...)`, and the runner attaches before `update/start`
- **THEN** the runner runs the task of `start` one time, sends no `tasks/interrupt`, and the entry of `C` becomes `idle` after the result

### Requirement: The task runner adds the bytes of a put

`addBytes(payload)` of the runner SHALL submit `bytes/add` from the port `task-runner`, SHALL resolve after the hub applies it, and SHALL reject with the text of the problems when the hub refuses it.

#### Scenario: The bytes of a product place

- **WHEN** a parent calls `addBytes` with the entry of a hash `H`
- **THEN** the record holds `bytes/add` with the source `task-runner`, and the byte index holds `H` when the promise resolves

### Requirement: The context of a task

The context SHALL hold `event`, `self`, `entity`, `component`, `components`, `entitiesWith`, and `ref`, which read the joined state after the input of the mark, and `bytes`, `signal`, and `progress`. `bytes.put(data, mediaType)` SHALL give the hash after the bytes are stored and the byte index holds the entry. `bytes.get(hash)` SHALL give the bytes, or no value.

#### Scenario: A task stores a PNG

- **WHEN** a task calls `await bytes.put(png, 'image/png')` and returns `{ image: hash }`
- **THEN** the byte index has the entry of the hash before the record holds the task result, and the result applies

#### Scenario: The context has no handle on the hub

- **WHEN** a task reads the keys of its context
- **THEN** the context has no `submit`, no `read`, and no port

### Requirement: A rewind and a replay never run a task again

The runner SHALL start a task only for an applied input that is not a rewind. A rewind and a replay SHALL apply the marks and the task results of the record again and SHALL start no task.

#### Scenario: A rewind and a replay

- **WHEN** a task called the service one time and its result changed `image` from `H1` to `H2`, a person rewinds the construct to an input after the mark and before the result, and a new hub replays the full record
- **THEN** the service gets no new request, `image` is `H1` after the rewind, and the replayed part `tasks` equals the part `tasks` of the first hub after the rewind

### Requirement: A task that no runner runs becomes interrupted

After each rewind, the runner SHALL send `tasks/interrupt` with `{ component, seq }` for each `working` entry that it does not run. Each `tasks/interrupt` SHALL make the entry `interrupted` with the error `The task was interrupted.` After a rewind, the runner SHALL abort the signal of each task whose entry is no longer `working` with its `seq`.

#### Scenario: A rewind to a point between the mark and the result

- **WHEN** a task ended with its result at the input 45, and a person rewinds to the input 43, after the mark 41
- **THEN** the runner sends `tasks/interrupt` for that component, and the entry is `interrupted`

#### Scenario: A rewind to before the mark of a running task

- **WHEN** a task works, and a person rewinds to before its mark
- **THEN** the signal of the task is aborted, and the runner sends no result for it

### Requirement: The attach of the runner interrupts the working entries of a record

At its attach, the runner SHALL send `tasks/interrupt` for each `working` entry of the state at the attach. Such an entry comes only from a record, because the runner attaches before `update/start`.

#### Scenario: A restart with a working entry

- **WHEN** a new hub replays a record whose last part `tasks` has a `working` entry for `C`, and the runner attaches
- **THEN** the runner sends `tasks/interrupt` for `C` before `update/start`, and runs no task for that entry
