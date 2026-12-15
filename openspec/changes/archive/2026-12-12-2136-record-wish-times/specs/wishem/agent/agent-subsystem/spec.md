## ADDED Requirements

### Requirement: The agent subsystem makes the time record of each wish

For each wish that reaches the adapter, the agent subsystem SHALL make one time record: the wish ID, the start time, the totals, one row for each turn, and one row for each tool call of the session. Times of a row are in ms from the start of the adapter. The record SHALL be made for each end status: `done`, `stopped`, and `failed`.

#### Scenario: A wish of the scripted adapter

- **WHEN** the scripted adapter calls `query`, `writeScript`, and `writeScript`, and gives a reply
- **THEN** the record has 3 call rows in that order, no turn row, the total time, the tool time as the sum of the call durations, the check time as the sum of the check times, and the model time as the total time less the tool time and not less than 0

#### Scenario: A wish that is stopped

- **WHEN** a wish is stopped after 2 tool calls
- **THEN** a record with 2 call rows is made

#### Scenario: A wish that fails before the adapter

- **WHEN** a wish fails because its wish ID is in use
- **THEN** no record is made

### Requirement: The end report gives the time totals

The end report of a wish that has a time record SHALL hold its totals. A report of a running wish SHALL hold no totals. The agent subsystem SHALL give the full record to the option `onTimes` after the end report, and an error of `onTimes` SHALL give one terminal line and SHALL NOT change the wish.

#### Scenario: The totals in the entry

- **WHEN** a wish of the scripted adapter ends with the status `done`
- **THEN** the entry of the wish holds `times` with the total time, the model time, the tool time, the check time, the number of calls, and the number of turns, and `onTimes` gets the record one time

#### Scenario: onTimes throws

- **WHEN** `onTimes` throws `Error('disk full')`
- **THEN** the terminal gets `wishem: agent: the time record of wish <wish> was not kept: disk full`, and the entry keeps its status

### Requirement: The terminal gets the time totals of each wish

After the end line of a wish that has a time record, the agent subsystem SHALL write one line with the totals in seconds with one decimal: `wishem: agent: wish <wish> times: total <s> s, model <s> s, tools <s> s, checks <s> s, <n> calls, <n> turns`.

#### Scenario: The line of a wish

- **WHEN** a wish ends with a total of 446000 ms, a tool time of 144800 ms, a check time of 92300 ms, 22 calls, and 31 turns
- **THEN** the terminal gets `wishem: agent: wish <wish> times: total 446.0 s, model 301.2 s, tools 144.8 s, checks 92.3 s, 22 calls, 31 turns`
