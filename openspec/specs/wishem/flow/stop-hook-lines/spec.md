# wishem/flow/stop-hook-lines Specification

## Purpose

The Stop hook of the lead session makes sure that the lead agent records, for each released milestone, why no work can start when an implementation slot is free.

## Requirements

### Requirement: A no-start line has one milestone and a time

A no-start line SHALL be one line of `lead.md` in the form `- M<number>: <time> <reason>`. `<time>` is `HH:MMZ` (UTC) or an ISO 8601 UTC time. A line SHALL name exactly one milestone. A line that names more than one milestone before the colon, or that has no time after the colon, SHALL NOT count as a no-start line.

#### Scenario: A combined line does not count

- **WHEN** `lead.md` has the line `- 01:05Z No start more: M51 M50 M45 ...`
- **THEN** the hook counts no no-start line for M51, M50, or M45

#### Scenario: A line with a short time counts

- **WHEN** `lead.md` has the line `- M45: 09:02Z no work free of blockers` and the hook runs at 09:03Z on the same UTC day
- **THEN** the hook reads the time of the line for M45 as 09:02Z of that day

#### Scenario: A short time after the clock is of the day before

- **WHEN** `lead.md` has the line `- M45: 23:59Z no work free of blockers` and the hook runs at 00:01Z
- **THEN** the hook reads the time of the line as 23:59Z of the day before

### Requirement: A stop after a block passes only with a line for each released milestone

When the hook input has `stop_hook_active` and an implementation slot is free, the hook SHALL pass only when each milestone of `released` has a no-start line with a time not before the minute of the last block (the last `blocked` row of `lead-stops.csv`). Otherwise the hook SHALL block and name each released milestone with no such line, in the order of `released`. The bound of the requirement "The check of the lines blocks at most two times" is the one exception.

#### Scenario: All lines are present

- **WHEN** the last block is at 09:00:30Z, `released` is `[45, 51]`, and `lead.md` has `- M45: 09:01Z ...` and `- M51: 09:00Z ...`
- **THEN** the hook passes and `lead-stops.csv` gets one row with the result `passed`

#### Scenario: A line is older than the block

- **WHEN** the last block is at 09:00:30Z, `released` is `[45, 51]`, and `lead.md` has `- M45: 09:01Z ...` and `- M51: 08:40Z ...`
- **THEN** the hook blocks, the reason names `M51` and not `M45`, `lead-stops.csv` gets one row with the result `lines-missing`, and `hook-faults.csv` gets one row with the class `stop`

#### Scenario: No slot is free

- **WHEN** the hook input has `stop_hook_active` and no implementation slot is free
- **THEN** the hook passes and reads no line of `lead.md`

### Requirement: The check of the lines blocks at most two times

The hook SHALL block for missing lines at most two times after one block. When the rows of `lead-stops.csv` after the last `blocked` row have two `lines-missing` rows, the next stop with missing lines SHALL pass, and `lead-stops.csv` SHALL get one row with the result `passed-no-lines`.

#### Scenario: The third stop with missing lines passes

- **WHEN** `lead-stops.csv` ends with the rows `blocked`, `lines-missing`, `lines-missing`, and a stop with `stop_hook_active` has a line missing
- **THEN** the hook passes and `lead-stops.csv` gets one row with the result `passed-no-lines`

### Requirement: A fault of the line check never blocks

When the hook cannot read `lead.md`, `control/milestones.json`, or `lead-stops.csv`, or a file has no valid content, a stop with `stop_hook_active` SHALL pass, and the hook SHALL write the fault to `control/hook-errors.log`. When `released` is empty, the stop SHALL pass.

#### Scenario: lead.md is missing

- **WHEN** a stop with `stop_hook_active` and a free slot occurs and `lead.md` does not exist
- **THEN** the hook passes and `control/hook-errors.log` gets one line that starts with the time and `lead-slot-hook:`

### Requirement: The first block names the form of a no-start line

The reason of the first block SHALL keep its text about the free slots and the brief head at its end, and SHALL show the form `- M<number>: <HH:MM>Z <reason>` with one line for each released milestone.

#### Scenario: The first block

- **WHEN** the lead session stops for the first time with one implementation slot free
- **THEN** the reason holds the text `- M<number>: <HH:MM>Z <reason>` and ends with the brief head
