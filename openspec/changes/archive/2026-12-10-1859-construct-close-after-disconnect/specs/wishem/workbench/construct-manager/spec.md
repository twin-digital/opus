## ADDED Requirements

### Requirement: The construct manager finds the end of a product construct process after a disconnect

When the IPC channel of a product construct process closes from the side of the construct manager, and the process then ends, the construct manager SHALL find the end in at most 2 seconds. A close of the construct, a stop, a restart, and a check of the product scripts SHALL then end as they do when the IPC channel did not close first. The construct manager SHALL still give each output line of the process to the terminal before it reports the end.

#### Scenario: A disconnect and a kill during a restart

- **WHEN** a restart of `play` is at the send of `thaw`, and the IPC channel of the earlier process closes from the side of the construct manager, and the earlier process ends with `SIGKILL`
- **THEN** the restart gives `ended: true`, the close of the earlier construct ends in at most 5 seconds, and no process of the construct stays

#### Scenario: A disconnect and a normal end

- **WHEN** the IPC channel of a child process closes from the side of the parent, and the child process then ends with the exit code 0
- **THEN** the construct manager finds the end with the exit code 0 in at most 2 seconds

#### Scenario: The last output line before the end

- **WHEN** a child process writes a last line to `stdout` and then ends
- **THEN** the construct manager gives that line to the terminal before it reports the end
