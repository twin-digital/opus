## ADDED Requirements

### Requirement: The tool server times each tool call

The tool server SHALL record one row for each tool call of an open wish session: the tool name, the start time, the duration in ms, the time of the code checks of the call in ms, and whether the result is an error. The session SHALL keep at most 2000 rows and count the rows that it drops. A call that throws SHALL also get a row, as an error. A call that the MCP layer refuses before the handler runs, because its arguments do not fit the schema, gets no row.

#### Scenario: A read and a write

- **WHEN** the agent calls `readScript` and then `writeScript` in one wish session
- **THEN** the session gives two rows in that order: `readScript` with a check time of 0, and `writeScript` with a check time of more than 0 and not more than its duration

#### Scenario: A refused write

- **WHEN** a call of `writeScript` gives problems and writes nothing
- **THEN** its row is an error and has the time of its check

#### Scenario: Arguments that fail the schema

- **WHEN** a call of `readScript` has an argument that does not fit the schema of the tool
- **THEN** the MCP layer refuses it, and the session gets no row for it

#### Scenario: More than 2000 calls

- **WHEN** a session gets 2003 tool calls
- **THEN** it gives the first 2000 rows and the count 3 of dropped rows

### Requirement: The check time of a call counts each code check of the call

The check time of a tool call SHALL be the sum of the durations of each code check that the call starts, from its request to the checker to its result or its error, also the time in the queue of the checker. A call that starts no code check SHALL have a check time of 0.

#### Scenario: A check that waits in the queue

- **WHEN** a call of `checkView` waits 200 ms in the queue of the checker, and its check then takes 300 ms
- **THEN** the check time of its row is at least 500 ms

#### Scenario: A check that fails

- **WHEN** a code check of a call of `writeScript` ends with a `CodeCheckError` after 100 ms
- **THEN** the check time of its row is at least 100 ms
