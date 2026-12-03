# Spec Delta

## ADDED Requirements

### Requirement: The entry holds the answer of the agent

A report of the kind `wish` SHALL be able to carry an answer: a text, the changes (each with the target `product` or `workbench` and a text), and the assumptions, within the limits of the tool `reply`. The entry SHALL then hold the answer. A report whose answer is not correct SHALL be refused with `The report is not correct.`, and the part SHALL NOT change.

#### Scenario: A report with an answer

- **WHEN** the agent subsystem reports the status `done` with the answer `{ "text": "The color fill flickers.", "changes": [{ "target": "product", "text": "The script Color picks a warm color." }], "assumptions": ["Two times a second."] }`
- **THEN** the entry holds that answer

#### Scenario: An answer with an unknown target

- **WHEN** the agent subsystem reports an answer with a change of the target `game`
- **THEN** the input is rejected with the problem `The report is not correct.`

### Requirement: The last turns of a new wish

The last turns SHALL be the last 6 entries of the part with the status `done`, `stopped`, or `failed`, oldest first. The wish of a turn SHALL be the text of the entry. Each text of a turn SHALL be cut at 2000 characters, with `…` as the last character.

#### Scenario: Eight ended wishes

- **WHEN** the part holds 8 ended entries
- **THEN** the last turns are the entries 3 to 8, in that order

#### Scenario: A long text

- **WHEN** the text of an entry has 2500 characters
- **THEN** the wish of its turn has the first 1999 characters and `…`

### Requirement: The reply of a turn

The reply of a turn SHALL be the text of the answer, with a line `[game] <text>` or `[workbench] <text>` for each change and a line `Assumptions: <a>; <b>` when it has assumptions. With no answer, it SHALL be the reply, else `The wish failed: <problem>` or `The wish stopped: <problem>`. A stopped entry with no problem SHALL add the line `The designer stopped this wish.`, and an undone entry the line `The designer undid this wish.`

#### Scenario: An undone wish with an answer

- **WHEN** an entry has the answer with the text `The color fill flickers.`, one change of the target `product` with the text `Color flickers.`, and no assumption, and it has `undone`
- **THEN** its reply in the turns is `The color fill flickers.\n[game] Color flickers.\nThe designer undid this wish.`

#### Scenario: A failed wish

- **WHEN** an entry has the status `failed`, no reply, and the problem `The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`
- **THEN** its reply in the turns is `The wish failed: The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`
