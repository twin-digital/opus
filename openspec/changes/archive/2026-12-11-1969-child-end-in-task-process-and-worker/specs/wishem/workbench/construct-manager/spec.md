## ADDED Requirements

### Requirement: The parent of a task process finds its end after a disconnect

When the IPC channel of a task process closes from the side of its parent, and the task process then ends, the parent SHALL find the end in at most 2 seconds. Each open task, the next task, and the close of the task process SHALL then behave as they do when the IPC channel did not close first. The parent SHALL give each output line of the task process to `onLine` before it reports the end.

#### Scenario: A disconnect and a kill during a task

- **WHEN** a task works, the IPC channel of its task process closes from the side of the parent, and the task process then ends with `SIGKILL`
- **THEN** the outcome of the task is the error `The task process ended (SIGKILL).` in at most 2 seconds, and the next task runs in a new task process

#### Scenario: A close of the task process after a disconnect

- **WHEN** a task works, the IPC channel of its task process closes from the side of the parent, and the parent closes the task process
- **THEN** the close ends in at most 2 seconds, the outcome of the task is the error `The task process ended (SIGKILL).`, and no task process stays

#### Scenario: The last output line before the end of a task process

- **WHEN** a task works, and its task process writes a last line to `stdout` and then ends with the exit code 0
- **THEN** `onLine` gets that line before the outcome of the task is the error `The task process ended (0).`

### Requirement: The bridge worker of the script host finds the end of the script process with no close event

When the workbench script process ends and Node.js gives its `exit` event and no `close` event, the bridge worker of the script host SHALL send `ended` with the exit code and the signal. After the message `close`, the bridge worker SHALL close its port.

#### Scenario: The bridge gets no close event

- **WHEN** the bridge worker sent the message `close` to the workbench script process, and the process ends with `SIGKILL`, and Node.js gives `exit` and no `close`
- **THEN** the bridge worker sends `ended` with the code `null` and the signal `SIGKILL`, and closes its port
