# wishem/update/tasks Specification

## Purpose

Defines the tasks of a construct: the mark of a task by the update subsystem, the part `tasks` of the joined state, the inputs of a task, the task result, and the task runner that runs a task outside the hub and sends its result as a recorded input.

## Requirements

### Requirement: The update subsystem marks a task and does not run it

When the update subsystem gives an event to a handler that `task()` marks, it SHALL NOT call the handler. It SHALL put a mark in `marks` of the part `update`: the component, the entity, the script, the event, a copy of the props, the version of the scripts, and the sequence number of the input. With the option `isPerson`, it SHALL put a mark for a script with a secret only for an `update/send` input of a person. The input SHALL apply no write of that handler.

#### Scenario: A custom event of a task

- **WHEN** the script `Generator` has `generate: task(async () => ({ image: 'sha256-…' }))`, and the input `update/send` with `{ component: C, name: 'generate' }` has the sequence number 41
- **THEN** the input is accepted, the handler does not run, `marks` of the part `update` holds one mark with the component `C`, the event `{ type: 'generate' }`, the props of `C`, and `seq` `41`, and `writes` is empty

#### Scenario: A pure handler in the same input

- **WHEN** one input gives `changed` to a component of a task handler and to a component of a pure handler
- **THEN** the pure handler runs and writes, and the task gets a mark

#### Scenario: A script with a secret and an event that is not of a person

- **WHEN** the update subsystem has the option `isPerson`, and an input gives `changed` to a component whose script has a secret and a task handler `changed`
- **THEN** the handler does not run, and `marks` holds no mark of that script

### Requirement: The part tasks holds the status of each task by its component

A construct with tasks SHALL have the model subsystem `tasks`, after the update subsystem. Its part SHALL hold one entry for each component that had a task, one entry for each target of a refused write, and one entry for each component of a fact of a restore of the task storage, by the ID of the component. An entry SHALL hold `status` (`working`, `idle`, `failed`, or `interrupted`), `script`, `entity`, `event` (`null` for an entry of a target with no task and for an entry that a restore made), `props`, `version`, `digest`, `timeLimit`, `seq` (the input of the mark, of the promotion of a pending mark, or of the restore), `path`, `pending`, `cycle`, `error`, `progress`, `made` (what the last successful result was made from, or `null`), and `outOfDate`. A component with no entry is idle. Only an input SHALL change the part.

#### Scenario: A mark

- **WHEN** the input 41 marks the task of `C`, and `C` has no entry
- **THEN** the entry of `C` has the status `working`, the event and the props of the mark, `seq` `41`, the path `[C]`, `pending` empty, `cycle` `null`, `error` `null`, `progress` `null`, `made` `null`, and `outOfDate` `false`

#### Scenario: A construct starts

- **WHEN** a product construct starts
- **THEN** its part `tasks` is empty

#### Scenario: A target with no entry

- **WHEN** a refused write names a target that never had a task
- **THEN** the part `tasks` has an entry for it with the status `idle`, `entity` and `script` empty text, `event` `null`, `pending` empty, the `cycle` of the refusal, `made` `null`, and `outOfDate` `false`

#### Scenario: An entry from a restore

- **WHEN** `task-storage` sends `tasks/restore` with a fact for `C`, and `C` has no entry
- **THEN** the entry of `C` has the status `idle`, `event` `null`, the path `[C]`, `pending` empty, `cycle` `null`, `error` `null`, `progress` `null`, and `made` set

### Requirement: One task runs for each component at a time

While the entry of a component has the status `working`, the update subsystem SHALL refuse an input `update/send` whose handler is a task of that component, with the reason `invalid` and the message `The task of the component <ID> is working.` For a `changed` from a task result to a task handler of that component, it SHALL put a mark, and the mark SHALL wait as a pending mark. For each other event of a task handler of that component, it SHALL put no mark and SHALL NOT refuse the input. When one input gives events to more than one task handler of one component, it SHALL put one mark for that component, for the first event.

#### Scenario: A second custom event

- **WHEN** the task of `C` is working, and an input subsystem sends `update/send` with `generate` for `C`
- **THEN** the hub refuses the input with the message `The task of the component C is working.`, and the record does not hold it

#### Scenario: Two task handlers in one input

- **WHEN** one input gives events to two task handlers of the component `C`
- **THEN** `marks` holds one mark for `C`, for the first event

#### Scenario: A change while the task works

- **WHEN** the task of the `changed` handler of `C` is working, and an input changes a mapped prop of `C`
- **THEN** the input is accepted, and the entry of `C` keeps its mark

#### Scenario: A change from a task result while the task works

- **WHEN** the task of the `changed` handler of `D` is working, and a task result writes a mapped prop of `D` through a reference
- **THEN** the input is accepted, the entry of `D` stays `working` with its `seq`, and `pending` of the entry holds one mark with the path of that result and `D`

### Requirement: A task result applies the returned writes with the usual checks

The input `tasks/result` with `{ component, seq, result, path }` SHALL apply `newAssets` of `result` first. It SHALL then apply the own props and the writes `through` of `result` with the rules of the result of a pure handler: the prop map, the prop values, the rules of a write through a reference, and the checks of the store. The writes SHALL apply as the writes of one input. The entry SHALL become `idle`.

#### Scenario: A result with an image

- **WHEN** the task of `C` returns `{ image: H }`, the byte index holds `H`, and the runner sends the result
- **THEN** the field `image` of `C` holds `H`, `writes` of the part `update` has the `set-field` with the script `Generator`, and the entry of `C` is `idle` with `error` `null`

#### Scenario: A result that writes through a reference

- **WHEN** the result is `{ through: { target: { image: H } } }`, and `target` refers to a valid target
- **THEN** the field of the target holds `H`

#### Scenario: No changed to the own component

- **WHEN** the result of the task of `C` writes `image` of `C`, and the script of `C` has a handler of `changed` that maps `image`
- **THEN** the handler of `changed` of `C` does not run for that input

#### Scenario: Changed only to the targets

- **WHEN** a task result writes own props and writes `through` a reference
- **THEN** it sends `changed` only to the targets of its writes `through`, as "A task result sends changed to its targets" says

### Requirement: A write problem of a task result fails the task

When a write of a task result breaks a rule of a write, the input SHALL be accepted with no write, and the entry SHALL become `failed` with the text of the problem as `error`. The part `update` SHALL hold no fault, and the time SHALL NOT pause. A bad reference that a handler makes while a task result runs it, under `invalidReference: 'refuse'`, SHALL be such a problem: all writes of that input roll back, and the `error` SHALL hold the text of the refusal.

#### Scenario: A hash that the byte index does not hold

- **WHEN** the result of the task of `C` is `{ image: H }`, and the byte index has no entry for `H`
- **THEN** `C` keeps its old `image`, the entry of `C` is `failed` with an error that names the hash, `fault` of the part `update` is `null`, and `running` of the part `time` does not change

#### Scenario: A prop that is not in the prop map

- **WHEN** the result is `{ colour: 'red' }`, and the prop map has no `colour`
- **THEN** the entry is `failed` with the error `The prop "colour" is not in the prop map.`

#### Scenario: A bad reference in a handler of a target under refuse

- **WHEN** `invalidReference` is `'refuse'`, the result of the task of `A` writes `{ image: 'own', through: { next: { image: 'new' } } }`, and the `changed` handler of the target `B` writes through a reference of `B` that is not valid
- **THEN** no field changes (also not the `image` of `A`), the entry of `A` is `failed` with `The script <name> cannot write through the reference "<prop>" of the component B: <reason>.`, `fault` of the part `update` is `null`, and `running` of the part `time` does not change

#### Scenario: The same under the hold mode

- **WHEN** `invalidReference` is `'fault'`, and the case of the scenario above occurs
- **THEN** the writes of the result stay, `fault` of the part `update` holds the problem with `reference`, and the entry of `A` is `idle`

### Requirement: A task result while a fault is held applies no write

While the part `update` holds a fault, a task result SHALL be accepted with no write, the entry SHALL become `failed` with the error `A fault of the script <name> holds the construct.`, and `pending` of the entry SHALL become empty.

#### Scenario: The script process ends while a task works

- **WHEN** the workbench script process ends while the task of `C` works, and the result of the task arrives at the update proxy that is down
- **THEN** the entry of `C` is `failed` with the text of the fault, `fault` of the part `update` holds that fault, and the entry does not stay `working`

#### Scenario: A fault of a different script

- **WHEN** the script `Count` holds a fault, and the result of the task of `C` arrives
- **THEN** no field changes, the entry of `C` is `failed` with `A fault of the script Count holds the construct.`, and the fault stays

#### Scenario: A held fault with a pending mark

- **WHEN** the entry of `D` has one pending mark, a fault is held, and the result of `D` arrives
- **THEN** the entry of `D` is `failed`, `pending` is empty, and the runner starts no task for `D`

#### Scenario: A fault of a target in the input of the result

- **WHEN** the entry of `D` has one pending mark, and the result of `D` is successful, and a handler of a target faults in the same input
- **THEN** the writes of the result stay, `fault` of the part `update` holds the fault, the entry of `D` is `idle` with `error` `null`, `pending` is empty, and the runner starts no task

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

A task result with `error` SHALL apply no write and SHALL make the entry `failed` with the error. The input `tasks/stop` with `{ component }` SHALL end a working task as a result with the error `The task was stopped.` and no writes. A `tasks/stop` for a component that is not working SHALL be refused. A task that does not end in its time limit SHALL end with the error `The task did not end in <n> seconds.` The option `partial` changes a stop.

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

The context SHALL hold `event`, `self`, `entity`, `component`, `components`, `entitiesWith`, `assetComponent`, and `ref`, which read the joined state after the input of the mark, and `bytes`, `signal`, and `progress`. For a promoted pending mark, the joined state SHALL be the state after the input of the promotion, and `event` and the props SHALL be those of the mark. `bytes.put(data, mediaType)` SHALL give the hash after the bytes are stored and the byte index holds the entry. `bytes.get(hash)` SHALL give the bytes, or no value.

#### Scenario: A task stores a PNG

- **WHEN** a task calls `await bytes.put(png, 'image/png')` and returns `{ image: hash }`
- **THEN** the byte index has the entry of the hash before the record holds the task result, and the result applies

#### Scenario: The context has no handle on the hub

- **WHEN** a task reads the keys of its context
- **THEN** the context has no `submit`, no `read`, and no port

#### Scenario: A promoted mark

- **WHEN** a pending mark of `D` (input 55) starts after the result of input 60
- **THEN** the context reads the state after input 60, and `event` and `props` are those of the mark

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

### Requirement: A task result sends changed to its targets

For each started, enabled component of the own store that a write `through` of a task result changed, except the component of the task, the update subsystem SHALL send `changed` with the names of the changed props in the order of the map, in the input of the task result. A pure handler of `changed` SHALL run. A task handler of `changed` SHALL get a mark. A target in a different store SHALL get no event.

#### Scenario: The target has a task

- **WHEN** the task result of `A` (input 50) writes `image` and `round` of `B` through `next`, and the script of `B` has `changed: task(...)`
- **THEN** `marks` of the part `update` holds one mark for `B` with the event `{ type: 'changed', props: ['image', 'round'] }` and `seq` `50`, and the entry of `B` is `working`

#### Scenario: The target has a pure handler

- **WHEN** the task result of `A` writes `image` of `B` through `next`, and the handler of `changed` of `B` returns `{ seen: 1 }`
- **THEN** `seen` of `B` is `1` after the input of the task result

#### Scenario: The same value

- **WHEN** the task result of `A` writes through `next` the value that `image` of `B` holds
- **THEN** `B` gets no `changed`

### Requirement: A mark holds its path

Each task mark and each entry of the part `tasks` SHALL hold `path`, a list of component IDs. A mark from a `changed` of a task result SHALL have the path of that task result followed by its own component. Each other mark SHALL have the path that holds only its own component. A chain SHALL have no limit of the length of a path.

#### Scenario: A chain of three

- **WHEN** a person sends `generate` to `A`, the result of `A` writes into `B`, and the result of `B` writes into `C`
- **THEN** the path of `A` is `[A]`, the path of `B` is `[A, B]`, and the path of `C` is `[A, B, C]`

### Requirement: The record holds the path of a task result

The runner SHALL send the path of the entry in the payload of `tasks/result`. The construct SHALL refuse with the reason `invalid` a `tasks/result` whose `path` differs from the path of the entry. A payload with no `path` SHALL use the path of the entry.

#### Scenario: The payload

- **WHEN** the task of `B` with the path `[A, B]` ends
- **THEN** the record holds `tasks/result` with `path` `[A, B]`

#### Scenario: A different path

- **WHEN** the entry of `B` has the path `[A, B]`, and an input `tasks/result` for `B` with the `seq` of the entry has `path` `[B]`
- **THEN** the hub refuses the input, and no field changes

### Requirement: A write into a component on the path fails the task result

When a write `through` of a task result changes a field of a component that is on the path of the result, the input SHALL apply no write of the result, and the entry of the task component SHALL become `failed` with the error `The write through the reference "<prop>" enters a cycle: <cycle>.` and with `cycle`, the path followed by that component. `fault` SHALL stay `null`.

#### Scenario: A cycle of two

- **WHEN** `next` of `A` refers to `B`, `next` of `B` refers to `A`, the task result of `A` writes into `B`, and the task of `B` (path `[A, B]`) returns `{ seen: 2, through: { next: { round: 3 } } }`
- **THEN** `seen` of `B` and `round` of `A` do not change, the entry of `B` is `failed` with `The write through the reference "next" enters a cycle: A -> B -> A.`, and `cycle` of `B` is `[A, B, A]`

#### Scenario: A write of the same value

- **WHEN** the task result of `B` (path `[A, B]`) writes through `next` the value that a field of `A` already holds
- **THEN** the write is not refused, and `A` gets no `changed`

#### Scenario: A write into the own component

- **WHEN** `next` of `A` refers to `A`, and the task result of `A` (path `[A]`) changes `round` through `next`
- **THEN** no field changes, and the entry of `A` is `failed` with `cycle` `[A, A]`

### Requirement: The target of a refused write shows the cycle

When a write enters a cycle, the entry of the target SHALL get `cycle`, the same list as the entry of the task component, and SHALL keep its status. A target with no entry SHALL get an entry with the status `idle`, `entity` and `script` empty text, `event` `null`, its own component as its path, `pending` empty, and that `cycle`. The next mark of a component that is not a promotion SHALL set its `cycle` to `null`.

#### Scenario: The first component of the cycle

- **WHEN** the write of `B` into `A` enters the cycle `[A, B, A]`, and the entry of `A` is `idle`
- **THEN** the entry of `A` is `idle` with `cycle` `[A, B, A]`

#### Scenario: A target with no entry

- **WHEN** the task result of `B` (path `[A, B]`) writes into `A`, which never had a task
- **THEN** the part `tasks` has an entry for `A` with the status `idle`, `entity` and `script` empty text, `event` `null`, and `cycle` `[A, B, A]`

### Requirement: Two paths to one component run two times

The rule SHALL use the path, not each component that the chain reached. When a task result ends a task, with success, an error, a write problem, or a cycle, the first pending mark of that entry SHALL become the working task in the same input, with the `seq` of that input. The promotion SHALL keep `cycle` of the entry. The runner SHALL start it as a new task. A mark that is not a promotion SHALL set `cycle` to `null`.

#### Scenario: A diamond

- **WHEN** the result of `A` writes into `B` and `C`, the results of `B` and `C` each write into `D`, and the task of `D` works when the second result comes
- **THEN** the task of `D` runs two times, one time with the path `[A, B, D]` and one time with the path `[A, C, D]`

#### Scenario: A result with a cycle and a pending mark

- **WHEN** the first result of `D` writes into `A` (a cycle), and `D` has a pending mark with the path `[A, C, D]`
- **THEN** the write is refused, `A` shows the cycle, the pending mark starts, and the entry of `D` is `working` with `cycle` `[A, B, D, A]`

#### Scenario: A result with an error and a pending mark

- **WHEN** the task of `D` ends with an error, and `D` has a pending mark
- **THEN** the record holds the failed result, the pending mark starts, and the entry of `D` is `working` with `error` `null`

#### Scenario: A result with a write problem and a pending mark

- **WHEN** the result of `D` has a write problem, and `D` has a pending mark
- **THEN** no write applies, the pending mark starts, and the entry of `D` is `working` with `error` `null`

#### Scenario: A result while a fault is held

- **WHEN** a fault is held at the end of the input of the result of `D`, and `D` has a pending mark
- **THEN** `pending` is empty, no task starts, and the entry of `D` is `failed` for a fault that was held before the input, or `idle` for a fault that a handler of a target made in the input

### Requirement: A stop, an interrupt, and a rewind that ends the run drop the pending marks

`tasks/interrupt`, and a `tasks/stop` of an input subsystem other than the task runner, SHALL make the `pending` list of the entry empty. The `tasks/stop` that the task runner sends at the end of the time limit of a task with `partial` SHALL keep `pending`: the first pending mark starts one time when the run ends with a result or with the error of the time limit. A rewind that ends the run of the entry SHALL make the runner send `tasks/interrupt`, so no pending mark of that entry starts. A rewind that keeps the run of the entry SHALL keep the pending marks of the restored state. No pending mark SHALL start after a start from a record. A pending mark SHALL never call its service two times.

#### Scenario: A stop with a pending mark

- **WHEN** the task of `D` works with one pending mark, and a person sends `tasks/stop` for `D`
- **THEN** the entry of `D` is `failed` with `The task was stopped.`, `pending` is empty, and the runner starts no task for `D`

#### Scenario: The time limit of a partial task with a pending mark

- **WHEN** the task of `D` with `{ timeLimit: 1, partial: true }` works with one pending mark, and it reaches its time limit
- **THEN** `pending` keeps the mark, and when the run ends with a result or with `The task did not end in 1 seconds.`, the pending mark starts one time

#### Scenario: A rewind to the input of the pending mark

- **WHEN** the task of `D` (run 1, mark at input 50) works, the input 55 gives it a pending mark, run 1 ends and the pending mark starts as run 2, and a rewind goes to input 55
- **THEN** the restored entry of `D` is `working` with the `seq` of run 1 and holds the pending mark, the runner (which runs run 2) sends `tasks/interrupt` for `D`, the entry of `D` is `interrupted`, `pending` is dropped, and no task starts

#### Scenario: A rewind that keeps the running task

- **WHEN** the task of `D` (mark at input 50) works, a pending mark came at input 55, and a rewind goes to an input after 55
- **THEN** the run of input 50 continues, `pending` keeps the mark, and the pending mark starts one time after the result of that run

### Requirement: A fault of a target keeps the writes of the task result

When a pure handler of a target that got `changed` from a task result throws, the update subsystem SHALL hold the fault as for each other input. The writes of the task result SHALL stay, `writes` of the part `update` SHALL hold the writes of the result, and the entry of the task component SHALL become `idle`. A `changed` that `missed` keeps SHALL start a new path with the target only at the resume.

#### Scenario: The handler of the target throws

- **WHEN** the task result of `A` writes `image` of `B`, and the handler of `changed` of `B` throws
- **THEN** `image` of `B` holds the new hash, `fault` names the script of `B`, and the entry of `A` is `idle`

### Requirement: A replay gives the same refusal of a cycle

A rewind and a replay SHALL give the same marks, paths, pending marks, cycles, and fields as the first run, and SHALL start no task.

#### Scenario: A replay of a cycle

- **WHEN** a new hub replays the record of the scenario "A cycle of two"
- **THEN** the part `tasks` and the fields equal those of the first hub, and the executor runs no task

### Requirement: A successful task result records what it was made from

A successful task result SHALL put `made` in `taskResult` of the part `update`: `fields`, the sorted field IDs of the props of the mark that the result does not write on its own component, and `hash`, the `propsHash` of their values in the mark. The model subsystem `tasks` SHALL set `made` of the entry that the result ends, before any promotion of a pending mark, and a result of each event SHALL replace it.

#### Scenario: A result that writes its own image

- **WHEN** the mark of `C` holds the props `prompt` `a red ring`, `service`, and `image` `H1`, and the result `{ image: H2 }` applies
- **THEN** `made` of the entry of `C` has the field IDs of `prompt` and `service` and not of `image`, and `outOfDate` is `false`

#### Scenario: A result of a second event

- **WHEN** the entry of `C` has `made` from the event `generate`, and a task of the event `refine` of `C` ends with a successful result
- **THEN** `made` of the entry of `C` is the `made` of the result of `refine`

#### Scenario: A result that promotes a pending mark

- **WHEN** a successful result ends the entry of `C`, and the entry has a pending mark that the result promotes in the same input
- **THEN** the entry is `working` with the pending mark, and `made` is the `made` of that result

#### Scenario: A result under a held fault of a target

- **WHEN** a successful result of `C` writes through a reference, and the script of the target holds a fault in the same input, so the writes of the result stay
- **THEN** the entry of `C` is `idle` and `made` is the `made` of that result

#### Scenario: A failed run after a successful run

- **WHEN** the entry of `C` has `made` from a successful result, and the next task of `C` fails with `The service answered 500.`
- **THEN** the entry is `failed` and keeps the same `made`

### Requirement: A run that does not succeed keeps made

An error, a stop, an interrupt, a write problem, and a cycle SHALL keep `made` of the entry.

#### Scenario: A stop after a successful run

- **WHEN** the entry of `C` has `made` from a successful result, and `tasks/stop` ends the next task of `C`
- **THEN** the entry is `failed` with `The task was stopped.` and keeps the same `made`

### Requirement: The hash of the props

`propsHash(fields, values)` SHALL give `fnv1a64-` and 16 lowercase hexadecimal digits: FNV-1a with 64 bits over the UTF-16 code units of `JSON.stringify` of the list of the pairs of a field ID and its value, with `null` for no value. It SHALL use no Node.js API. The same fields and values SHALL give the same hash in each process.

#### Scenario: Two equal lists

- **WHEN** `propsHash` gets the same field IDs and the same values two times
- **THEN** it gives the same text two times, and the text matches `^fnv1a64-[0-9a-f]{16}$`

#### Scenario: A different value

- **WHEN** one value of the list changes from `a red ring` to `a blue ring`
- **THEN** the hash differs

### Requirement: An entry is out of date when a prop of its result changes

After each input that it applies, the model subsystem `tasks` SHALL set `outOfDate` of each entry with `made`: `true` when the component is in the store and `propsHash` of its current values of `made.fields` differs from `made.hash`, else `false`. An entry with no `made` SHALL have `outOfDate` `false`. The subsystem SHALL give the same part object when no entry changes.

#### Scenario: A change of the prompt

- **WHEN** the entry of `C` has `made`, and `store/set-field` sets `prompt` of `C` to `a blue ring`
- **THEN** `outOfDate` of the entry of `C` is `true`

#### Scenario: The old value again

- **WHEN** `prompt` of `C` gets back its value of the mark
- **THEN** `outOfDate` is `false`

#### Scenario: A change of a field that the result wrote

- **WHEN** `store/set-field` sets `image` of `C`, and `image` is not in `made.fields`
- **THEN** `outOfDate` stays `false`

#### Scenario: An input that changes no entry

- **WHEN** `time/advance` applies and no field of a component with an entry changes
- **THEN** the part `tasks` is the same object as before

#### Scenario: A tick

- **WHEN** `time/advance` applies, the part `store` is the same object as at the last input, and no entry got a new `made`
- **THEN** the subsystem reads no component, and the part `tasks` is the same object as before

#### Scenario: A new made with the same fields object

- **WHEN** a result sets a new `made` for `C` and writes no field, so the object of the fields of `C` is the same, and the new `made` has a different hash
- **THEN** `outOfDate` of `C` uses the new `made`, not a hash from an earlier `made`

#### Scenario: A working entry

- **WHEN** `outOfDate` of `C` is `true`, and a new mark makes the entry `working`
- **THEN** the entry keeps `made` and `outOfDate` `true` until the next successful result

### Requirement: Out of date follows a rewind and a replay

`made` and `outOfDate` SHALL be a function of the record. A rewind SHALL restore them, and a replay of the record SHALL give the same values.

#### Scenario: A rewind to before the change of a prop

- **WHEN** a result set `made` of `C`, a later input set `prompt` (so `outOfDate` is `true`), and a person rewinds to the input after the result
- **THEN** `outOfDate` is `false`, and a new hub that replays the full record gives `outOfDate` `true` and the same `made`

#### Scenario: A rewind to before the result

- **WHEN** a person rewinds to an input after the mark and before the result of the first task of `C`
- **THEN** `made` of the entry of `C` is `null`

### Requirement: The input tasks/restore sets the facts of a start

The model subsystem `tasks` SHALL apply `tasks/restore` with `{ facts }`, a map from a component ID to `{ fields, hash }`. It SHALL refuse the input with the reason `invalid` when its source is not `task-storage`, with the message `The input tasks/restore comes only from the task storage.`, and when a fact does not have that form. A fact for a component that the store does not hold SHALL be ignored.

#### Scenario: A restore at the start

- **WHEN** the part `tasks` is empty, the store holds `C`, and `task-storage` sends `tasks/restore` with a fact for `C` whose hash differs from the current values
- **THEN** the entry of `C` is `idle`, `event` is `null`, `script` is an empty text (a later mark sets it from the script of its event), `made` is the fact, and `outOfDate` is `true`

#### Scenario: A restore from another subsystem of the hub

- **WHEN** a subsystem in the process of the hub, with a source other than `task-storage`, sends `tasks/restore`
- **THEN** the hub refuses it with the reason `invalid` and the message `The input tasks/restore comes only from the task storage.`, and the record does not hold it

#### Scenario: A fact of a component that is gone

- **WHEN** the restore holds a fact for a component that the store does not hold
- **THEN** the part `tasks` gets no entry for it

### Requirement: The event of a task of a custom name holds the values

The mark of a task of a custom name SHALL hold the event `{ type: name, values }` with the values of the input `update/send`, or an empty object. The context of the task SHALL give that event.

#### Scenario: A task with a value

- **WHEN** the handler `generate` of `Generator` is a task, and an input `update/send` names its component, `generate`, and the values `{ size: 64 }`
- **THEN** the mark and the entry of the component in the part `tasks` hold the event `{ type: 'generate', values: { size: 64 } }`, and the task reads `context.event.values.size` as 64

#### Scenario: A task with no values

- **WHEN** an input `update/send` for a task has no `values`
- **THEN** the event of the mark is `{ type: 'generate', values: {} }`

### Requirement: The context of a task gives fetch

The context of a task SHALL hold `fetch`, which sends an HTTP request as the global `fetch` of the process does. The context of a pure handler SHALL hold no `fetch`.

#### Scenario: A task fetches

- **WHEN** a task calls `await fetch(url, { method: 'POST', body })` of its context, and the service answers 200 with a body
- **THEN** the task gets a response with `ok` `true` and the body, and the service log holds one request

### Requirement: The fetch of a task aborts with the task

The `fetch` of the context SHALL send each request with a signal that aborts when the signal of the task aborts (a stop, the time limit, a rewind that ends the run) or when the `signal` of the call aborts.

#### Scenario: A stop during a request

- **WHEN** a task waits for a response of `fetch` with no `signal` of its own, and an input subsystem sends `tasks/stop` for its component
- **THEN** the service sees that the client closed the request, and the entry is `failed` with `The task was stopped.`

#### Scenario: The signal of the call

- **WHEN** a task calls `fetch(url, { signal })` with a signal of its own, and that signal aborts while the response waits
- **THEN** the call rejects, the service sees that the client closed the request, and the signal of the task stays not aborted

### Requirement: The fetch of a task that ended sends no request

After `runTask` has the outcome of the handler of a task, a call of the `fetch` of its context SHALL send no request and SHALL reject with an `Error` with the text `The task ended, so it cannot use the network.`

#### Scenario: A call after the end

- **WHEN** a task keeps its context, returns, and later calls `fetch(url)` of that context
- **THEN** the call rejects with `The task ended, so it cannot use the network.`, and the service gets no request

### Requirement: The context of a task gives newId

The context of a task SHALL hold `newId(kind)`. `newId('asset')` SHALL give `a_` and a new random UUID, and `newId('component')` SHALL give `c_` and a new random UUID. The context of a pure handler SHALL NOT hold `newId`.

#### Scenario: Two new IDs

- **WHEN** a task calls `newId('asset')` and `newId('component')` two times each
- **THEN** each value matches `^a_[0-9a-f-]{36}$` or `^c_[0-9a-f-]{36}$`, and the four values differ

### Requirement: A task result refers to its new assets

A task result SHALL apply the new assets of `newAssets` first, then the own props, then the writes `through`, as the writes of one input. An own prop and a write `through` SHALL be able to name a new asset or a new component of the same result.

#### Scenario: A result that refers to its new assets

- **WHEN** the result is `{ newAssets: [A1, A2], outputs: [...outputs, A1.id], picked: A1.id, target: <the ID of the component of A2>, through: { target: { bytes: H } } }`, and `A2` has `product: true`
- **THEN** `A1` is the last asset of the own model, `A2` is the last asset of the product, `outputs`, `picked`, and `target` hold the new IDs, the field `bytes` of the component of `A2` holds `H`, and the entry is `idle`

### Requirement: A task result adds new assets

The key `newAssets` of a task result SHALL be a list of new assets: `{ id, product?, enabled?, components }`, each component `{ id, type, enabled?, fields }`, with field IDs as keys. Each new asset SHALL go to the end of the assets of the own model, or, with `product: true`, of the first target store. The update subsystem SHALL apply them as `add-asset` writes in the order of the list, with copies of the values.

#### Scenario: A candidate in the own model

- **WHEN** the task of `G` in the workbench returns `{ newAssets: [{ id: 'a_1', components: [{ id: 'c_1', type: IMAGE, fields: { [F_IMAGE]: H } }] }] }`
- **THEN** the workbench model has the asset `a_1` last, with the component `c_1` enabled, and `writes` of the part `update` holds `{ type: 'add-asset', payload: { asset }, script: 'Generator' }`

#### Scenario: A new asset of the product

- **WHEN** a new asset of a workbench task has `product: true`
- **THEN** the product model has the asset last, and its write in `writes` has `store: 'product'`

#### Scenario: The value is a copy

- **WHEN** the task returns a new asset whose field holds a list, and the code of the script changes the list after the result
- **THEN** the asset in the model holds the list as it was in the result

#### Scenario: No event for a new asset

- **WHEN** a new asset has a component of a type with a script
- **THEN** no handler of that script runs for the new component

### Requirement: The refusals of a new asset

A new asset that breaks a rule SHALL fail the task with no write of the result, as "A write problem of a task result fails the task" says. A refusal of the store SHALL give the text of the store.

#### Scenario: A value that is not a list

- **WHEN** `newAssets` is an object
- **THEN** the entry is `failed` with `The value of "newAssets" is not a list.`

#### Scenario: An item that is not an asset

- **WHEN** the item 1 of `newAssets` has no `components`
- **THEN** the entry is `failed` with `The item 1 of "newAssets" is not an asset: it needs a string "id" and a list "components".`

#### Scenario: A component that is not correct

- **WHEN** the component 0 of the new asset `a_1` has no `type`
- **THEN** the entry is `failed` with `The component 0 of the new asset a_1 needs a string "id", a string "type", and an object "fields".`

#### Scenario: A taken ID

- **WHEN** a new asset has the ID of an entity, of an asset, or of a component of the own model or of a target, or of an earlier item of the same list
- **THEN** the entry is `failed` with `The ID <id> of a new asset or component is already in use.`

#### Scenario: The product in a product construct

- **WHEN** a task of a product construct returns a new asset with `product: true`
- **THEN** the entry is `failed` with `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.`

#### Scenario: A workbench with no product

- **WHEN** a task of a workbench that has no product returns a new asset with `product: true`
- **THEN** the entry is `failed` with `The new asset <id> cannot go into the product: only a task of a workbench with a product can do this.`, and the workbench model has no new asset

#### Scenario: A type that the model does not hold

- **WHEN** the second new asset has a component of a type that the product does not define, and the result also writes `outputs` and `through`
- **THEN** the entry is `failed` with the text of the refusal of the store, no asset is added (also not the first), `outputs` and the target keep their values, and `writes` of the part `update` is empty

#### Scenario: A result that is not JSON data

- **WHEN** `newAssets` holds a `Map` or a function
- **THEN** the entry is `failed` with `The task gives a value that is not JSON data.`

### Requirement: Only a task result adds assets

The result of a pure handler SHALL NOT add assets. A pure handler that returns the key `newAssets` SHALL be a fault of the handler with the message `The key "newAssets" is only for the result of a task.`, and no write of that handler SHALL apply.

#### Scenario: A pure handler with newAssets

- **WHEN** the `time/advance` handler of `Color` returns `{ newAssets: [] }`
- **THEN** `fault` of the part `update` holds the message `The key "newAssets" is only for the result of a task.`, and the model has no new asset

### Requirement: A rewind and a replay keep the IDs of the new assets

The record SHALL hold the new assets with their IDs in the payload of `tasks/result`. A rewind and a replay SHALL add the same assets with the same IDs, and SHALL run no task, make no new ID, and send no request.

#### Scenario: A rewind between two results

- **WHEN** a first result added the candidate `a_1` and the product asset `a_p`, a second result added `a_2` and wrote the hash `H2` through `target`, and the construct rewinds to the input before the mark of the second task
- **THEN** the assets of the workbench end with `a_1`, `outputs` is `[a_1]`, `picked` is `a_1`, the product asset `a_p` holds `H1`, and the runner starts no task

#### Scenario: A replay

- **WHEN** a new hub replays the full record
- **THEN** its models equal the models of the first hub, with the same IDs, and the executor runs no task

### Requirement: The context of a task gives eachImage

The context of a task SHALL hold `eachImage(items, fn, options?)`. It SHALL work on the items one at a time, in order, and SHALL give a new list in the same order. A pure handler SHALL have no `eachImage`.

#### Scenario: The input

- **WHEN** a task calls `eachImage`
- **THEN** `items` is a list of image items, or no value, which is the same as `[]`; `eachImage` puts an item with the note `dropped` in the result as it is, with no call of `fn`

#### Scenario: A new item

- **WHEN** `eachImage` works on an item with no note `dropped`
- **THEN** it gets the bytes of `image` with `bytes.get`, calls `fn` with them, and gives an item with `candidate` of the input, the notes of the input with the notes of the result over them, the note `dropped` with the text of `drop` when the result has `drop`, and the hash that `bytes.put(image, mediaType)` gives when the result has `image`; `mediaType` is `options.mediaType`, with the default `image/png`

#### Scenario: A result that is not correct

- **WHEN** `fn` gives a result that is not correct
- **THEN** `eachImage` rejects with a `TypeError` with one of these texts: `The function of eachImage gave a value that is not an object.`, `The image of a result of eachImage is not a Uint8Array.`, `The drop of a result of eachImage is not a text.` (not a string of at least one character), `A result of eachImage gives image or drop, not both.`, `The notes of a result of eachImage are not an object.` (`notes` that is not a plain object), `The note "dropped" is reserved. Give drop to drop an image.`, or `The note "<name>" of a result of eachImage is not a string, a number, or a boolean.` (also for a number that is not finite)

#### Scenario: A failure of a service

- **WHEN** `fn` or `bytes.put` fails
- **THEN** `eachImage` rejects with that error

#### Scenario: A repair of two images

- **WHEN** a task calls `eachImage([{ image: H1, candidate: A1, notes: { round: 1 } }, { image: H2, notes: {} }], fn)`, and `fn` gives `{ image: png, notes: { snapped: 3 } }` for the bytes of `H1` and `{ notes: { snapped: 0 } }` for the bytes of `H2`
- **THEN** the result is `[{ image: <hash of png>, candidate: A1, notes: { round: 1, snapped: 3 } }, { image: H2, notes: { snapped: 0 } }]`, and `bytes.put` was called one time, with `png` and `image/png`

#### Scenario: A drop

- **WHEN** `fn` gives `{ drop: 'fill 25 % is below 60 %', notes: { fill: 25 } }` for the item `{ image: H1, notes: {} }`
- **THEN** the item of the result is `{ image: H1, notes: { fill: 25, dropped: 'fill 25 % is below 60 %' } }`, and `bytes.put` was not called

#### Scenario: A dropped item passes

- **WHEN** an item of the input has the note `dropped`
- **THEN** `fn` is not called for it, `bytes.get` is not called for its hash, and the result holds the same item at the same place

#### Scenario: A reserved note

- **WHEN** `fn` gives `{ notes: { dropped: 'x' } }`
- **THEN** `eachImage` rejects with the `TypeError` `The note "dropped" is reserved. Give drop to drop an image.`, and the task is `failed` with that text and writes nothing

#### Scenario: Bytes that are not in the store

- **WHEN** `bytes.get` gives no bytes for `H9`
- **THEN** `eachImage` rejects with `The bytes of the image H9 are not in the store.`

#### Scenario: A stop between two items

- **WHEN** the signal of the task is aborted while `fn` works on the first of two items
- **THEN** `eachImage` rejects with `The task was stopped.`, and `fn` is not called for the second item

### Requirement: eachImage keeps a cache of results

When the services of a run hold `images` (a cache and the digest of the script), `eachImage` SHALL look up each item that it does not pass in the cache. A hit SHALL NOT call `bytes.get` and SHALL NOT call `fn`. A miss SHALL call `fn` and SHALL store the result after the item is done.

#### Scenario: The key

- **WHEN** `eachImage` makes the key of an item
- **THEN** the key is the exact JSON text of the script name, the digest, the event type of the mark, the index of the call of `eachImage` in the run, the media type, the hash of the input image, and the pairs of a prop name and its value, sorted by name, of each prop of the mark whose field is not of the type `image-list` and not of the type `component`

#### Scenario: The calls of a hit

- **WHEN** an item hits
- **THEN** with a new image, `bytes.put` is called with the cached bytes; with no new image, no service is called

#### Scenario: A call that rejects

- **WHEN** an item fails
- **THEN** the cache stores nothing for that item

#### Scenario: The defaults of createImageCache

- **WHEN** a caller makes a cache with `createImageCache()`
- **THEN** it keeps at most 4096 values and 64 MiB of bytes, makes a value the most recent at each hit, removes the least recent values when a limit is passed, and does not keep a value whose bytes are larger than the byte limit

#### Scenario: A second run with more images

- **WHEN** a run of `Snap` called `fn` for `H1` and `H2`, and a later run of `Snap` with the same props, except a list `[H1, H2, H3, H4]` and a different `target`, calls `eachImage`
- **THEN** `fn` and `bytes.get` are called only for `H3` and `H4`, and the result for `H1` and `H2` is the same as in the first run

#### Scenario: A change of an option field

- **WHEN** `palette` of the mark differs from the run that filled the cache
- **THEN** each item misses, and `fn` is called for each item

#### Scenario: Two calls in one run

- **WHEN** one run calls `eachImage` two times on the same list with two different functions
- **THEN** the second call does not get the results of the first call

#### Scenario: A hit that puts the cached bytes

- **WHEN** an item hits a value with a new image
- **THEN** `bytes.put` is called with the cached bytes and the media type, and the item gets the hash that the put gives

#### Scenario: No digest

- **WHEN** the services of a run hold no `images`
- **THEN** `fn` is called for each item that is not dropped, in each run

#### Scenario: The limits

- **WHEN** a cache with the limit of 2 values gets the values `K1`, `K2`, a hit of `K1`, and then `K3`
- **THEN** the cache holds `K1` and `K3`, and not `K2`

### Requirement: A replay never uses the cache of eachImage

A rewind and a replay SHALL run no task, so they SHALL NOT call `fn` and SHALL NOT read or fill a cache of `eachImage`. They SHALL apply the recorded task results.

#### Scenario: A rewind and a replay of a chain

- **WHEN** a task of `Snap` that called `eachImage` ended, and a person rewinds the construct to before its mark and replays it to the input after its result
- **THEN** no task starts, `fn` is not called, and the fields of the target are the fields after the recorded result

### Requirement: The line of a run gives the counts of eachImage

`runTask` SHALL count, over all calls of `eachImage` of a run, the calls of `fn` (`run`) and the hits (`cached`). A successful outcome of a run that called `eachImage` SHALL hold `images: { run, cached }`, and the task runner SHALL print these counts. The counts SHALL NOT be in the record or in the part `tasks`.

#### Scenario: The form of the line

- **WHEN** a run that called `eachImage` ends with success
- **THEN** the runner prints `the task <event> of <component> ended (eachImage: <run> run, <cached> from the cache)` in place of `the task <event> of <component> ended`

#### Scenario: A failed run

- **WHEN** a run that called `eachImage` fails
- **THEN** the runner prints the line with no counts

#### Scenario: A run with hits

- **WHEN** a task of `Snap` calls `eachImage` on 4 items, 2 of them hit, and its result applies
- **THEN** the runner prints `the task changed of <Snap> ended (eachImage: 2 run, 2 from the cache)`, and the payload of `tasks/result` has no key `images`

#### Scenario: A run with no eachImage

- **WHEN** a task that does not call `eachImage` ends
- **THEN** the runner prints `the task <event> of <component> ended`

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

### Requirement: The context of a task gives the sidecar of its script

The context of a task SHALL hold `sidecar`: the prop names of the sidecar of the script of the task (`props`), its key `stage` when the sidecar has one, and the code hash of the script (`code`). `runTask` SHALL set it from the loaded script.

#### Scenario: A task of a stage script

- **WHEN** a task runs for a script whose sidecar has the props `file` and `output` and the key `stage` with `state` `["pushed"]`
- **THEN** `sidecar.props` of the context holds `file` and `output`, `sidecar.stage.state` is `["pushed"]`, and `sidecar.code` is the code hash that the loader gave for the script

### Requirement: A task with the option partial can give a result after a stop

For a task with `{ partial: true }`, the input `tasks/stop` and the end of the time limit SHALL abort the signal, SHALL set `stopping` of the working entry to `true`, and SHALL give the handler 10 seconds to return. A result that the handler returns in that time SHALL apply as the result of a successful run.

#### Scenario: A handler that returns after the stop

- **WHEN** a task with `partial` works, an input subsystem sends `tasks/stop`, and the handler returns `{ count: 2 }` 1 second later
- **THEN** the write of `count` applies, and the entry is `idle`

#### Scenario: A handler that does not return

- **WHEN** the handler does not return in 10 seconds after the stop
- **THEN** the entry is `failed` with `The task was stopped.`, and no write applies

#### Scenario: The time limit of a partial task

- **WHEN** a task with `{ timeLimit: 1, partial: true }` reaches its time limit, and the handler returns a result 2 seconds later
- **THEN** the result applies, and the entry is `idle`

### Requirement: The end of the wait of a partial task

An error of the handler in the 10 seconds, and no return in that time, SHALL end the task as a stop or a time limit of a task with no `partial`. A second `tasks/stop` for an entry with `stopping` SHALL be refused with `The task of the component <ID> is stopping.`

#### Scenario: A second stop

- **WHEN** an entry has `stopping`, and an input subsystem sends `tasks/stop` for its component
- **THEN** the input is refused with `The task of the component <ID> is stopping.`

#### Scenario: A rewind during the wait

- **WHEN** a rewind ends the run while the entry has `stopping`
- **THEN** the entry is `interrupted`, and no result applies
