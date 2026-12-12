# Spec Delta

## ADDED Requirements

### Requirement: saveCode writes the code of a person with its problems

The tool server SHALL have `saveCode({ target, path, code, base })`, the save of a person, for the code file of a script (`scripts/<name>.ts`) or a view (`views/<name>.tsx`) with its sidecar in the code part. It SHALL run `checkCode` with the sidecar of the state, write the code file as one input `code/setFiles` also when the check finds problems, and give `{ status: "saved", seq, problems, more }`.

#### Scenario: A save with a type error

- **WHEN** a client calls `saveCode` for `scripts/Count.ts` with code that has a type error on line 4, and the base is the text of the state
- **THEN** the part `product-code` holds the new code, the record holds one input of the source `code-editor`, and the result holds `status: "saved"` and the problem of line 4

### Requirement: saveCode writes only the code file

`saveCode` SHALL write only the code file, never the sidecar, and SHALL apply no rule of the stored wish. When the code is the text of the state, it SHALL send no input and give `{ status: "unchanged", problems, more }`.

#### Scenario: The same text

- **WHEN** a client calls `saveCode` for `scripts/Count.ts` with the text of the state
- **THEN** the result has `status: "unchanged"`, and the record holds no new input

### Requirement: saveCode writes only on the text that the person changed

`saveCode` SHALL compare the text of the file in the state with `base` before the check and after it. When they differ, it SHALL send no input and SHALL give `{ status: "changed", text: "<path> changed outside the editor." }`.

#### Scenario: A hand edit during the check

- **WHEN** a text editor changes `scripts/Count.ts` while the check of a save runs
- **THEN** the result has `status: "changed"`, and the part holds the text of the text editor

### Requirement: saveCode refuses a save that it cannot do

`saveCode` SHALL send no input and SHALL give `{ status: "refused", text }` for: a path that is not the code file of a script or a view with a sidecar; a target with no code part, or with a folder that is only read; code above the size limit of `checkSizes`; a tool server that closes; and a refusal of the hub or of the store.

#### Scenario: A sidecar path

- **WHEN** a client calls `saveCode` for `scripts/Count.script.json`
- **THEN** the result has `status: "refused"`, and the record holds no new input

### Requirement: A save writes when the check cannot run

When the check cannot run for a reason other than the size or a close (time, memory, busy, files, failed), `saveCode` SHALL write the code, and the result SHALL have `checkNote` set to the text of the check error and no problems.

#### Scenario: The check does not end in time

- **WHEN** the check of a save stops at its time limit
- **THEN** the code is written, and the result has `status: "saved"`, no problems, and the `checkNote` of the time limit

### Requirement: A save of a person is a hand edit for the agent

Each input of `saveCode` SHALL have the source `code-editor`. `readScript` and `readView` SHALL give `changedBy: "person"` after it, and the undo of a wish SHALL count it as a later change.

#### Scenario: readScript after a save

- **WHEN** a person saves `scripts/Count.ts` as the input 21, and the agent calls `readScript` for `Count`
- **THEN** the result holds `changedBy: "person"` and the warning `The script Count has a hand edit (input 21). Keep each hand edit that the wish does not change.`
