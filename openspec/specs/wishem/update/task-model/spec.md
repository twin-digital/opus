# wishem/update/task-model Specification

## Purpose

Defines the host service `model` of the task context: the ask of a stage, the model host of the workbench process that runs the Claude command, the criteria that the host holds, the model log, and the money gate of a stage that asks a model.

## Requirements

### Requirement: A stage with model true asks the model service

A sidecar MAY declare `model: true`. The task context of its script SHALL have `model` with `criteriaMark` and `ask({ model, system, text, images })`, which gives `{ text, tokens }`. The context of a script with no such field SHALL have no `model`. The task process SHALL send each ask to its parent over IPC, with each image as base64, and SHALL NOT start a process. The workbench process SHALL answer the ask with its model host. A host with no model host (the Wishem command process, the product process) SHALL fail the ask with `This host has no model service.` No secret and no API key SHALL be part of an ask.

#### Scenario: A stage with no model field

- **WHEN** a stage whose sidecar has no `model` field runs
- **THEN** its context has no `model`

#### Scenario: An ask of a stage

- **WHEN** a stage with `model: true` asks with one image, and the model command is the fake
- **THEN** the fake gets one ask with the file `a.png` in its folder, and the stage gets the text and the tokens of the answer

### Requirement: The model host runs the Claude command

For each ask, the model host SHALL make a new temporary folder, write the images as `a.png` to `z.png`, then `p27.png`, `p28.png`, and so on in their order (at most 40), and run the Claude command in that folder in its own process group, with `-p`, the text of the ask and the line `The pictures are the files <list> in this order. Read each one.`, `--model`, `--system-prompt`, `--output-format json`, `--no-session-persistence`, the `Read` tool only, `--permission-mode dontAsk`, `--strict-mcp-config`, `--disable-slash-commands`, and `--safe-mode`. The command SHALL be `claude`, or the one program path of `WISHEM_MODEL_COMMAND`. The command SHALL use the login of the user of the workbench. The answer text SHALL be `result` of the JSON output. The tokens SHALL be the sum of `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, and `output_tokens` of `usage`. An ask SHALL have a limit of 120 seconds. A stop of the task SHALL kill the process group. The host SHALL remove the folder after each ask, also after a failure or a stop.

Failures: a command that is not on the path SHALL give `The Claude command is not on the path. Install Claude Code and log in with claude.`; an ask that passes the limit, `The model command did not answer in 120 seconds.`; a non-zero exit, an error result, or an output that is not JSON, `The model command failed: <the last 300 characters of stderr>`; the exit code 3, a refusal (`ModelRefusedError`) with the first line of stderr as its text.

#### Scenario: A refusal of a model command

- **WHEN** the model command ends with exit code 3 and the stderr line `The time of the run ended.`
- **THEN** the ask fails with `The time of the run ended.`, and the judge fails the run

#### Scenario: A stop

- **WHEN** a person stops the task while the fake model command waits
- **THEN** the process group of the fake is gone, and the temporary folder is removed

### Requirement: The host holds the criteria

At its start, the workbench process SHALL read the file that `WISHEM_JUDGE_CRITERIA` names (an absolute path), with each line break and each run of white space replaced by one space, and with no white space at the start or the end, and SHALL give the text to the model host with the fixed texts of the judge (`judgeFixedTexts()` of `image-pipeline/node`). When the `system` text of an ask is byte-equal to a fixed text, the host SHALL put the criteria in place of the marker `{{criteria}}`. A marker in any other place of `system` or `text` SHALL fail the ask with `The criteria marker is not in a fixed text.`, SHALL run no command, and SHALL give a line with `refused` `criteria-refused` in the model log. A fixed text with no criteria SHALL fail the ask with `The model service has no criteria.` An ask with no marker SHALL go to the command unchanged. `criteriaMark` SHALL be the first 12 hexadecimal digits of the FNV-1a hash of 64 bits of the criteria, or `none` with no criteria. The host SHALL replace each copy of the criteria in the answer text, as text or as the body of a JSON string, with `[criteria]`. The host does not find a paraphrase of the criteria: the leak check of the judge (`wishem/image-pipeline/judge-stages`) covers the notes of the judge, and #2508 marks a wished script that can reach the criteria. No task result, error, progress text, log, model log, or file of the project SHALL hold a copy of the criteria.

#### Scenario: A fixed text

- **WHEN** a stage asks with a fixed text as its `system` text
- **THEN** the fake model command gets the system text with the criteria in place of the marker

#### Scenario: A marker in the text

- **WHEN** a stage asks with the marker in its `text`
- **THEN** the ask fails with `The criteria marker is not in a fixed text.`, the fake gets no ask, and the model log has a line with `criteria-refused`

#### Scenario: No marker

- **WHEN** a stage asks with no marker
- **THEN** the fake model command gets the system text and the text unchanged

#### Scenario: An answer that holds the criteria

- **WHEN** the fake command answers with a text that holds the fake criteria
- **THEN** the answer text holds `[criteria]` and no copy of the fake criteria

### Requirement: The model log

When `WISHEM_MODEL_LOG` names a file, the model host SHALL append one JSON line to it for each refusal of the host: the time, the model, the status `refused`, and the reason. It SHALL write no text of an ask or of an answer, and no criteria. With no value, the host SHALL write no log.

#### Scenario: No text in the log

- **WHEN** a stage asks with the marker in its `text`, and `WISHEM_MODEL_LOG` names a file
- **THEN** the file has one line with `criteria-refused`, and it holds neither the text of the ask nor the fake criteria

### Requirement: A stage that asks a model costs money

A script whose sidecar declares `model: true` SHALL be a script with a secret for each rule of `wishem/update/tasks` and for the run request of the agent: only an action of a person starts its task, no other event makes a mark for it, the panel of the stage shows `costs money`, and `runStage` asks the designer.

#### Scenario: An event of the reconciler

- **WHEN** the source `reconciler`, for which `isPerson` is `false`, sends `update/send` to a `Judge` stage
- **THEN** the hub refuses the input, and `marks` is empty
