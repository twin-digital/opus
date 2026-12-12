# wishem/flow/lead-handover Specification

## Purpose

Two lead sessions run during a drain. The outgoing session finishes the work of its running agents and starts no work. The new session does all new work. The hooks read the drain file at each call, so the rules reach a session that runs.

## Requirements

### Requirement: The drain file names the outgoing session

`control.mjs drain start --by <owner|concierge|lead>` SHALL write `control/drain.json` with the session, the start time, the end time (`until`), and `by`. `drain start` SHALL refuse when a drain file exists, when the session has no transcript, and when the session has no live process record. `drain cancel` SHALL remove the file. `drain end` SHALL move the file to `control/drain-done/`.

#### Scenario: The defaults of drain start

- **WHEN** `drain start --by owner` runs with no `--session` and no `--hours`
- **THEN** the session is the session of the last dispatch of the main thread of a lead in the work events, and `until` is 4 hours after the start

#### Scenario: A second drain is refused

- **WHEN** a drain file exists and `drain start --by owner` runs
- **THEN** the command ends with exit code 1, names the session of the existing drain, and changes no file

#### Scenario: A session with no process record

- **WHEN** `drain start --by owner` runs for a session with no matching process record
- **THEN** the command ends with exit code 1, and no drain file exists

#### Scenario: Cancel restores one lead

- **WHEN** `drain cancel --by owner` runs during a drain
- **THEN** the drain file does not exist, and each hook acts as with no drain

### Requirement: The state of a drain

`control.mjs drain status` SHALL print one state of `active`, `done`, `dead`, `past-limit`, then each live agent and each land run of the outgoing session. The first state that applies SHALL be the state: `dead` (the recorded process of the session does not run, or no record exists), `done` (no live agent, no land run, and no new transcript line for 20 minutes or an `emptySince` older than 20 minutes; `drain status` sets `emptySince` at the first status with no agent and no land run and clears it at the first status with one), `past-limit` (after `until`), else `active`.

#### Scenario: No live agent

- **WHEN** the outgoing session has no live agent and no land run, and its transcript has no line for 25 minutes
- **THEN** `drain status` prints `done`

#### Scenario: The outgoing lead runs the status itself

- **WHEN** the outgoing session has no live agent and no land run, its transcript is new, and two `drain status` runs are more than 20 minutes apart
- **THEN** the second `drain status` prints `done`

#### Scenario: The process ended

- **WHEN** the recorded process of the outgoing session does not run
- **THEN** `drain status` prints `dead`

### Requirement: The rules of a drain apply only in a live drain

The hooks SHALL apply the rules of a drain only in the states `active` and `past-limit`. In the states `done` and `dead`, and with no drain file, each hook SHALL act as with no drain, except for the session of the newest file of `control/drain-done/` while its recorded process runs: the dispatch hook SHALL refuse an Agent call of its main thread, its Stop hook SHALL give no dispatch prompt, and the guard SHALL refuse its writes.

#### Scenario: The outgoing session after drain end

- **WHEN** `drain end` moved the drain file and the process of the outgoing session runs
- **THEN** an Agent call of its main thread is refused, its stop gives no dispatch prompt, and a write of the sheet, `land.mjs`, and a mail read as lead are refused

#### Scenario: A dead drain

- **WHEN** the drain is `dead`, and the new lead dispatches for an issue of an agent of the outgoing session
- **THEN** the dispatch is permitted, and no count of the outgoing session is added

### Requirement: The outgoing main thread starts no agent

During a drain, the dispatch hook SHALL refuse an Agent call of the main thread of the outgoing session, with a reason that names the drain. It SHALL permit an Agent call of a subagent of that session. A session that the drain file does not name SHALL dispatch as with no drain, except for the rules of the requirements "The new lead does not take an owned issue" and "The caps count the two sessions".

#### Scenario: The main thread of the outgoing session

- **WHEN** the outgoing session calls Agent with no agent ID during an `active` drain
- **THEN** the call is refused, and the reason has the word `drain` and the session

#### Scenario: A sublead of the outgoing session

- **WHEN** a subagent of the outgoing session calls Agent
- **THEN** the call is permitted as with no drain

### Requirement: The new lead does not take an owned issue

The outgoing lead SHALL own an issue while a live agent of its session names the issue, or while a land run of its process names the issue. The dispatch hook SHALL refuse a dispatch of a different session for an owned issue, and SHALL permit it after the ownership ends.

#### Scenario: An owned issue

- **WHEN** a live agent of the outgoing session works on #500, and the new lead dispatches for #500
- **THEN** the dispatch is refused, and the reason names #500 and the drain

#### Scenario: The agent ended

- **WHEN** the agent of #500 of the outgoing session ended, and the new lead dispatches for #500
- **THEN** the dispatch is permitted

### Requirement: The caps count the two sessions

During a drain, the dispatch hook SHALL add the live agents of the outgoing session, by slot kind (implementation, Fable, total), to the counts of the `Check:` line of a dispatch of a different session. The claim check SHALL not release a claim of the outgoing session as `other session` during a drain.

#### Scenario: A cap with agents of two sessions

- **WHEN** the cap of implementers is 4, the outgoing session has 2 live implementation agents, and the new lead gives `--implementers 2`
- **THEN** the dispatch of an implementation agent is refused with `implementers 4 (cap 4)`

#### Scenario: A claim of the outgoing session

- **WHEN** a drain is `active`, and the last lead dispatch is of the new session
- **THEN** a live claim of the outgoing session stays in the slot record

### Requirement: The Stop hook and the resume text of a drain

During a drain, the Stop hook SHALL not block the outgoing session for free slots. The first stop of the outgoing session after `drain start` SHALL block one time with the drain card. A SessionStart of the outgoing session SHALL get only the drain text, with no lead sheet, no mail line, and no due line. A different session SHALL get one more line that lists the owned issues.

#### Scenario: The first stop after the start

- **WHEN** the outgoing session stops for the first time after `drain start`
- **THEN** the hook blocks one time, and the reason is the drain card. The next stop passes

#### Scenario: A compact of the outgoing session

- **WHEN** the outgoing session starts again after a compact
- **THEN** the resume text is the drain card

#### Scenario: A resume of the outgoing session

- **WHEN** the outgoing session is resumed
- **THEN** the resume text is "Your agents are dead. Send one handover mail. Stop."

### Requirement: The guard of the outgoing session

During a drain, a `PreToolUse` guard SHALL refuse in the outgoing session: an `Edit`, `Write`, `MultiEdit`, or `NotebookEdit` of the lead sheet; a Bash command that writes the lead sheet, reads or acks mail as `lead`, marks a due item done, runs `land.mjs` or `dispatch-check.mjs`, or runs `sheet.mjs` with `row`, `add`, or `drop`. The guard SHALL give no output and exit code 0 in each other session, with no drain, and on each fault.

#### Scenario: A mail read of the outgoing lead

- **WHEN** the outgoing session runs `node .../mail.mjs read --as lead`
- **THEN** the guard refuses it, and the reason names the drain card

#### Scenario: A different session

- **WHEN** the new lead runs `node .../mail.mjs read --as lead`
- **THEN** the guard prints nothing and ends with exit code 0

### Requirement: The handover mail

`mail.mjs send` SHALL accept `--from outgoing --to lead --kind handover`. A `handover` mail SHALL have one line that starts with each of `Agent:`, `Result:`, `Report:`, `Change:`, `Next:`, or the line `Result: drain done`. The sender `outgoing` SHALL send only to `lead` (the kind `handover`) and to `concierge` (the kind `notice`). Mail that does not agree SHALL be refused with exit code 1.

#### Scenario: A mail with no Next line

- **WHEN** a `handover` mail has no line `Next:`
- **THEN** `mail.mjs send` ends with exit code 1, names `Next:`, and writes no file

### Requirement: The lead sheet has one writer at a time

`sheet.mjs row|add|drop` SHALL hold a lock while it reads and writes the lead sheet, and SHALL write the new text to a temporary file and rename it. Two writes at the same time SHALL both be in the sheet.

#### Scenario: Two writes at the same time

- **WHEN** two `sheet.mjs add` commands run at the same time
- **THEN** the sheet has both rows, and no reader sees a part of a file
