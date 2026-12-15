## MODIFIED Requirements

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

## ADDED Requirements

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
