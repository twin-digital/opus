# wishem/flow/hook-dispatch Specification

## Purpose

The hook dispatcher runs each hook of the lead session from one rule table and gives one merged result. A new rule needs a table row and no new settings entry for an event that has an entry.

## Requirements

### Requirement: The dispatcher reads the rule table at each call

The dispatcher SHALL read the rule table at each call. A new row SHALL have an effect at the next call of its event, with no change of a settings file and no new session.

#### Scenario: A new row has an effect at the next call

- **WHEN** a row for the event `PreToolUse` with the match `Grep` is added to the table, and the next call has `tool_name` `Grep`
- **THEN** the dispatcher runs the script of that row

### Requirement: The dispatcher runs each rule that applies to the event

The dispatcher SHALL run each rule whose event is the `hook_event_name` of the input and whose match applies. The match SHALL match the full value of the key field: `tool_name` for `PreToolUse` and `PostToolUse`, `source` for `SessionStart`, `trigger` for `PreCompact`. A rule with no match applies to each call of its event. When no rule applies, the dispatcher SHALL print nothing and exit with code 0.

#### Scenario: A rule for another tool does not run

- **WHEN** the input has `hook_event_name` `PreToolUse` and `tool_name` `Grep`, and no row matches `Grep`
- **THEN** the dispatcher prints nothing and exits with code 0

#### Scenario: The match is anchored

- **WHEN** a row has the match `Bash` and the input has `tool_name` `BashOutput`
- **THEN** the rule of that row does not run

### Requirement: Each rule gets the input and the context of the dispatcher

Each rule SHALL get the input of the dispatcher on its standard input, and the environment and the working folder of the dispatcher.

#### Scenario: The resume hook reads the working folder

- **WHEN** the dispatcher runs in `/workspace/opus` and calls a rule
- **THEN** the rule runs in `/workspace/opus` and reads the same input text

### Requirement: The table holds each hook of the lead

The table SHALL hold one row for each hook of the lead: the resume hook, the compact stop of a subagent, the dispatch hook, gate G4, the send-message hook, the Bash hook, the container kill guard, the dispatched event, the returned event, the reap hook, the lead slot hook, and the clock line. design.md D1 gives the event, the match, and the script of each row.

#### Scenario: Each hook has its row

- **WHEN** a test reads the table
- **THEN** it finds the twelve rows of design.md D1, in order, and no other row

### Requirement: One output passes with no change

When one rule gives output and the other rules give none, the dispatcher SHALL print that output with no change and exit with the exit code of that rule.

#### Scenario: The Bash hook refuses through the dispatcher

- **WHEN** a subagent call of `Bash` with the command `pkill node` goes to the dispatcher
- **THEN** the dispatcher prints the same `deny` that `bash-hook.mjs` prints for the same input

#### Scenario: The compact of a subagent stops

- **WHEN** a `PreCompact` input with `trigger` `auto` and an `agent_id` goes to the dispatcher
- **THEN** the dispatcher exits with code 2, as the compact stop script does

### Requirement: A blocking exit code wins

When a rule exits with code 2, the dispatcher SHALL write the standard error of each rule that exited with code 2, joined with a new line, and exit with code 2.

#### Scenario: A block and a context

- **WHEN** one rule exits with code 2 and a reason, and another rule gives a context
- **THEN** the dispatcher writes the reason and exits with code 2

### Requirement: Two or more JSON outputs merge into one

When two or more rules give JSON output, the dispatcher SHALL print one JSON object. `deny` wins over `ask`, and `ask` wins over `allow`. `block` wins. `continue` `false` wins. The reasons of the winning decision, each `additionalContext`, and each `systemMessage` SHALL be joined with a new line, in table order.

#### Scenario: A deny and an allow give a deny

- **WHEN** one rule gives `permissionDecision` `allow` with a context, and another rule gives `deny` with a reason
- **THEN** the dispatcher prints one object with `deny`, the reason of the deny, and the context of the allow

### Requirement: The fault of a rule is recorded and the other rules apply

A rule fault is an exit code other than 0 and 2, a signal, a run longer than the timeout of the rule, a missing script, or output that starts with `{` and is not valid JSON. For each fault, the dispatcher SHALL add one row `hook-dispatch,crash` to `<state>/hook-faults.csv` and one line to `<state>/control/hook-errors.log`, each with the ID of the rule. It SHALL ignore that output and give the result of the other rules.

#### Scenario: A rule that throws

- **WHEN** two rules apply, the first throws an error (exit code 1), and the second gives a `deny`
- **THEN** the dispatcher prints the `deny` of the second rule, `hook-faults.csv` has one row `hook-dispatch,crash` with the ID of the first rule, and `control/hook-errors.log` has one line with that ID

#### Scenario: A rule that runs too long

- **WHEN** a rule runs longer than its timeout
- **THEN** the dispatcher stops it, records one fault with the word `timeout`, and gives the result of the other rules

### Requirement: A fault of the dispatcher permits the call

When the dispatcher cannot read its input or the table, it SHALL write one line `<ISO time> hook-dispatch: <message>` to `<state>/control/hook-errors.log`, print nothing, and exit with code 0.

#### Scenario: The input is not JSON

- **WHEN** the input is `not json`
- **THEN** the dispatcher exits with code 0, prints nothing, and adds one line with `hook-dispatch:` to `control/hook-errors.log`
