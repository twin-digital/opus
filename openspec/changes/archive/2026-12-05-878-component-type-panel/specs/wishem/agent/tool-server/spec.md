# Spec Delta

## MODIFIED Requirements

### Requirement: readScript and readView say when the last change was a hand edit

The result of `readScript` and `readView` SHALL hold `changedBy`: `wish` when the last input that changed a checked file (for a script, only the code file) at the position of the hub came from a wish session, `person` when it came from an other source, and `start` when no input in the record changed them (also when the record lost its first inputs). With `person`, `warnings` SHALL hold `The <script|view> <name> has a hand edit (input <seq>). Keep each hand edit that the wish does not change.`

#### Scenario: A hand edit after a write

- **WHEN** a wish writes `Count.ts`, a person then edits `Count.ts` in a text editor, the storage takes the edit as the input 14, and a client calls `readScript` for `Count`
- **THEN** the result holds the hand edit, `changedBy: "person"`, and the warning `The script Count has a hand edit (input 14). Keep each hand edit that the wish does not change.`

#### Scenario: A rewind past the hand edit

- **WHEN** a client then rewinds to the position after the write and before the hand edit, and calls `readScript` for `Count`
- **THEN** the result holds the code of the write, `changedBy: "wish"`, and no warning

#### Scenario: Code from the start

- **WHEN** the workbench starts, and no input changes `Color.ts`
- **THEN** `readScript` for `Color` holds `changedBy: "start"` and no warning

#### Scenario: A hand edit and then a wish of a component type

- **WHEN** a person edits `Color.ts`, the designer changes the stored wish of `Color` in the panel and sends it, the start of the wish writes `Color.script.json` with the new text, and the agent calls `readScript` for `Color`
- **THEN** the result holds `changedBy: "person"` and the warning `The script Color has a hand edit (input <seq>). Keep each hand edit that the wish does not change.`

#### Scenario: A new stored wish with no hand edit

- **WHEN** no person edited `Color.ts`, the designer sends a new stored wish of `Color`, and the agent calls `readScript` for `Color`
- **THEN** the result holds no warning

## ADDED Requirements

### Requirement: readScript finds a hand edit that a restart kept

A script with `changedBy` equal to `start`, whose sidecar has `wishCode`, whose last input of the sidecar (if any) is not from a wish, and whose `wishCode` is not the code mark of its stored wish and its code, SHALL get the warning `The script <name> has a hand edit. Keep each hand edit that the wish does not change.`

#### Scenario: A hand edit before a restart

- **WHEN** a person edits `Color.ts`, the workbench stops and starts again, and a client calls `readScript` for `Color`, whose sidecar holds a `wishCode` that is not the code mark of its stored wish and the new code
- **THEN** the result holds `changedBy: "start"` and the warning `The script Color has a hand edit. Keep each hand edit that the wish does not change.`
