## ADDED Requirements

### Requirement: The storage subsystem can tell a test that it is idle

The storage subsystem SHALL take the test option `onIdle`, and SHALL call it each time its queue of reads and writes becomes empty.

#### Scenario: A write and the read after it

- **WHEN** a change of the store makes the storage subsystem write `state.json`
- **THEN** `onIdle` is called after the write and after the read that follows it, and not while a job runs
