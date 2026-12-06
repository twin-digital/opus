## MODIFIED Requirements

### Requirement: A view gets the tools to send inputs

The renderer SHALL give each view the prop `wishem`. The names `wishem` and `key` SHALL be reserved, and no name of a prop map SHALL give a prop with them. The prop SHALL have the functions that send (`setField`, `send`, `submit`, `stopTask`) and the reads (`assetComponent`, `bytesUrl`, `task`, `taskOf`). It SHALL be the same object while the component, the definition, the prop map, the ports, the list of assets, and the part `tasks` do not change.

#### Scenario: The prop of the app bar

- **WHEN** the renderer draws the app bar
- **THEN** the view gets the prop `title` and the prop `wishem`, and `wishem` has `setField`, `send`, `submit`, `stopTask`, `assetComponent`, `bytesUrl`, `task`, and `taskOf`

#### Scenario: A new title with the same definition

- **WHEN** the title changes, and the definition, the component, the input port, the read port, the list of assets, and the part `tasks` do not change
- **THEN** the view gets the same `wishem` object as before

#### Scenario: Two components of one type

- **WHEN** an entity has two components of one type, and the renderer draws the view of each
- **THEN** the two views get two different `wishem` objects

#### Scenario: A new list of assets

- **WHEN** the list of assets is a different list, and nothing else changes
- **THEN** the view gets a different `wishem` object, and its `bytesUrl` is the same function as before

#### Scenario: A new part tasks

- **WHEN** the part `tasks` is a different object, and nothing else changes
- **THEN** the view gets a different `wishem` object, and its `bytesUrl` is the same function as before

## ADDED Requirements

### Requirement: A view reads the status of its own task

The member `task` of the prop `wishem` SHALL be the `TaskView` of the component of the view: `status`, `event` (the type of the event, or `null`), `error`, `progress`, `outOfDate`, and `cycle`. A component with no entry in the part `tasks`, and a construct with no part `tasks`, SHALL give `IDLE_TASK`: `idle`, `null` for each text and for `cycle`, and `outOfDate` `false`. The value SHALL be frozen.

#### Scenario: A working task

- **WHEN** the entry of the component of the view is `working` for the event `generate` with the progress `Asking the service`
- **THEN** `wishem.task` is `{ status: 'working', event: 'generate', error: null, progress: 'Asking the service', outOfDate: false, cycle: null }`

#### Scenario: A component with no task

- **WHEN** the part `tasks` has no entry for the component
- **THEN** `wishem.task` is `IDLE_TASK`

#### Scenario: An entry that is out of date

- **WHEN** the entry has `outOfDate` `true` and the status `failed` with `The service answered 404.`
- **THEN** `wishem.task.status` is `failed`, `error` is `The service answered 404.`, and `outOfDate` is `true`

### Requirement: stopTask sends tasks/stop for the component of the view

`wishem.stopTask()` SHALL send the input `tasks/stop` with `{ component }`, the component of the view, through the input port of the renderer, and SHALL give the outcome of the input. The promise SHALL never reject. With no input port, the outcome SHALL be `not-permitted`.

#### Scenario: A stop of a working task

- **WHEN** the task of the component works, and the view calls `wishem.stopTask()`
- **THEN** the record holds `tasks/stop` with the component of the view, the outcome is `{ ok: true, seq }`, and `wishem.task.status` becomes `failed` with `The task was stopped.`

#### Scenario: A stop of a task that does not work

- **WHEN** the entry of the component is `idle`, and the view calls `wishem.stopTask()`
- **THEN** the outcome is a rejection (the refusal of the task runner), and the record holds no input

### Requirement: A view reads the status of a different component

`wishem.taskOf(component)` SHALL give the `TaskView` of the component with that ID, from the part `tasks` of the state that the renderer draws, with `IDLE_TASK` for a component with no entry. It SHALL give no value when the argument is not a string. It SHALL send no input and SHALL throw no error.

#### Scenario: A view that shows a source

- **WHEN** a view has a `component` prop `source` that names `C`, and the task of `C` is `failed` with `The service answered 500.`
- **THEN** `wishem.taskOf(source)` gives the status `failed` with that error

#### Scenario: A value that is not a string

- **WHEN** a view calls `wishem.taskOf` with no value or a number
- **THEN** it gets no value

### Requirement: The stub of the prop wishem gives a task

The stub of the prop `wishem` SHALL give the `task` and the results of `taskOf` that the test selects, with `IDLE_TASK` and no value as the defaults. It SHALL record each call of `stopTask` as `{ kind: 'stopTask' }`, in the order of all calls, and SHALL give the outcome that the test selects.

#### Scenario: A test of a view of a task

- **WHEN** a test draws a view with a stub whose `task` is `working`, and the person presses `Stop`
- **THEN** the view shows the working status, and the stub records one call `{ kind: 'stopTask' }`
