# Spec Delta

## Purpose

Defines the task storage of the workbench: the file `.wishem/tasks.json` that keeps, for each component, the record of what its last successful task result was made from, its write, and its restore at the start.

## ADDED Requirements

### Requirement: The task storage keeps the facts of the results in a file

The workbench SHALL attach the task storage (`attachTaskStorage` of `construct-manager`) when its scripts run. After each applied input, also a rewind, the storage SHALL write `.wishem/tasks.json` of the workbench model folder when the facts of the part `tasks` (each entry with `made`) differ from the text that it last read or wrote. Each write SHALL be a temporary file in `.wishem/` and a rename. The file SHALL hold no status, no error, and no value of a field.

#### Scenario: A successful result

- **WHEN** the task of `C` ends with a successful result
- **THEN** `.wishem/tasks.json` holds `version` `1` and one fact for `C` with the `fields` and the `hash` of its `made`

#### Scenario: A failed run

- **WHEN** a task of `C` fails after a successful result
- **THEN** the file keeps the fact of the successful result, and no write happens

#### Scenario: A rewind to before the result

- **WHEN** a person rewinds the workbench to an input after the mark and before the first result of `C`
- **THEN** the storage writes the file again with no fact for `C`

### Requirement: The task storage restores the facts at the start

At the start, before `update/start`, the storage SHALL read `.wishem/tasks.json` and SHALL send `tasks/restore` with its facts from the input subsystem `task-storage`. A file that does not exist SHALL give no input and no line.

#### Scenario: A restart after a change of a prop

- **WHEN** the task of `C` ended with a successful result, a person changed `prompt` of `C`, and the workbench stops and starts again
- **THEN** the first input of the record is `tasks/restore` with the fact of `C`, the input `update/start` comes after it, and the entry of `C` is `idle` with `outOfDate` `true`

#### Scenario: A workbench with no file

- **WHEN** the workbench starts and `.wishem/tasks.json` does not exist
- **THEN** the record holds no `tasks/restore`, and the terminal shows no line about the file

### Requirement: A file of facts that is not valid is ignored

When `.wishem/tasks.json` is not JSON, or does not hold `version` `1` and an object `facts` of facts with `fields` (a list of strings) and `hash` (a string), the storage SHALL print `wishem: .wishem/tasks.json is not valid, so it is ignored`, SHALL send no input, and SHALL replace the file at the next change of the facts.

#### Scenario: A file with one character

- **WHEN** `.wishem/tasks.json` holds `{`, and the workbench starts
- **THEN** the terminal shows the line, the record holds no `tasks/restore`, and after the next successful result the file holds valid JSON with the new fact

### Requirement: A failed write of the facts keeps the workbench running

When a write of the file fails, the storage SHALL print `wishem: .wishem/tasks.json cannot be written: <message>`, SHALL keep running, and SHALL write again at the next change. `close()` SHALL resolve after the write in flight and the one write that waits.

#### Scenario: A folder with no write permission

- **WHEN** `.wishem/` cannot be written, and a result changes the facts
- **THEN** the terminal shows the line, and the part `tasks` holds the new `made`
