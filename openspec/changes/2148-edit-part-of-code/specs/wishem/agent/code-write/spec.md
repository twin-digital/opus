# Spec Delta

## ADDED Requirements

### Requirement: editScript and editView change named parts of the code of the state

`editScript` and `editView` SHALL take `target`, `name`, `edits` (1 to 50 pairs `{ old, new }`, each `old` not empty), and the optional `sidecar`; `editScript` also takes the optional `wish`. The tool SHALL apply the edits in order to the code file of the state. Each edit SHALL replace the one occurrence of its `old` in the code that the edits before it gave. The tool SHALL then do what `writeScript` or `writeView` does with that code.

#### Scenario: One edit of a script

- **WHEN** the state has the `Count.ts` of the sample product, which holds `{ count: count + 1 }` one time, and a wish calls `editScript` with the name `Count` and `edits: [{ "old": "count + 1", "new": "count + 5" }]`
- **THEN** the wish sends one input with the source of the wish, `Count.ts` holds `{ count: count + 5 }`, each other line of `Count.ts` stays, and the result is `{ ok, seq, files, props, warnings }`

#### Scenario: Two edits in order

- **WHEN** a wish calls `editView` for `AppBar` with `edits: [{ "old": "<p>", "new": "<h1>" }, { "old": "</p>", "new": "</h1>" }]`, and the code of `AppBar.tsx` is `const AppBarView = ({ title }: Props) => <p>{title}</p>`, with `<p>` and `</p>` one time each
- **THEN** `AppBar.tsx` holds `<h1>{title}</h1>`, and the input holds the code file and no other change of the view

#### Scenario: A hand edit outside the edit stays

- **WHEN** a person added the line `// hand edit` to the end of `Count.ts` by hand, and the wish then calls `editScript` with the edit `{ "old": "count + 1", "new": "count + 5" }`
- **THEN** the written `Count.ts` holds the line `// hand edit` and `count + 5`

#### Scenario: A hand edit inside the text of old

- **WHEN** a person changed the line of `Count.ts` that holds `count + 1` by hand after the last read of the agent, and a wish calls `editScript` with the `old` text `count + 1`
- **THEN** the result is an error result with the text that starts `Edit 1: the text of old is not in the code`, the record holds no input of the wish, and the part keeps the hand edit

#### Scenario: Edits that give the code of the state

- **WHEN** a wish calls `editScript` for `Count` with `edits: [{ "old": "count + 1", "new": "count + 1" }]`, and the sidecar does not change
- **THEN** the result is `{ ok, unchanged: true, props, warnings }`, and the tool sends no input

### Requirement: A small edit has a small call

The arguments of `editScript` and `editView` SHALL hold the edits only. No argument SHALL hold the lines of the file that the edits do not name.

#### Scenario: One line in a script of 300 lines

- **WHEN** a script of 300 lines is in the state, and a wish calls `editScript` with one edit that changes one line
- **THEN** the arguments of the call, as JSON, are smaller than 1 KB (1024 bytes), and the result is ok

### Requirement: An edit is one change of the wish

A successful `editScript` or `editView` SHALL be one input of the wish, and one change in the change list of the wish, as a successful write is. The undo of the wish SHALL restore the code that the state had before the edit.

#### Scenario: Undo of a wish with an edit

- **WHEN** a wish changes `Count.ts` with `editScript`, and the designer undoes the wish
- **THEN** `Count.ts` holds the code that it had before the wish, and a hand edit made before the wish stays

#### Scenario: The change list shows an edit

- **WHEN** a wish makes one successful `editScript` call
- **THEN** the entry of the wish in the wish list has the tool `editScript` and `changes: 1`, as an entry with one `writeScript` has

### Requirement: An edit that does not name one part of the code is refused

The tool SHALL send no input and SHALL give an error result when the state has no code file of the name, when the `old` of an edit is not in the code, or when it occurs more than one time. The text of the result SHALL name the tool to use for a new file, or the number of the edit, counted from 1.

#### Scenario: A new script

- **WHEN** the state has no `Flame.ts`, and a wish calls `editScript` with the name `Flame`
- **THEN** the result is an error result with the text `The script Flame has no code in the state, so it was not changed. Use writeScript for a new script.`, and the record holds no new input

#### Scenario: Text that is not in the code

- **WHEN** a wish calls `editView` for `AppBar` with a first edit that matches and a second edit whose `old` is `<span>`, which `AppBar.tsx` does not have
- **THEN** the result is an error result with the text `Edit 2: the text of old is not in the code of the view AppBar, so the view AppBar was not written. Read it again.`, and the record holds no new input

#### Scenario: Text that occurs two times

- **WHEN** the `Count.ts` of the sample product has `count` in four places, and a wish calls `editScript` for `Count` with `edits: [{ "old": "count", "new": "total" }]`
- **THEN** the result is an error result with the text `Edit 1: the text of old occurs more than one time in the code of the script Count, so the script Count was not written. Give more text around it.`, and the record holds no new input

#### Scenario: Text that an earlier edit removed

- **WHEN** a wish calls `editScript` with `edits: [{ "old": "count + 1", "new": "count + 5" }, { "old": "count + 1", "new": "count + 2" }]`, and `Count.ts` has `count + 1` one time
- **THEN** the result is an error result with the text that starts `Edit 2: the text of old is not in the code`, and the record holds no new input

### Requirement: An edit has the refusals, the check, and the stored wish rules of a write

Each refusal of a write before the check, the check, the problems result, the sidecar rules, the stored wish rules of `writeScript`, the result of the hub, and the stop when a hand edit occurs while the check runs SHALL apply to `editScript` and `editView` with the same texts. The tool SHALL find the code to edit in the same read of the code part that the stop compares with.

#### Scenario: Edited code that does not pass the check

- **WHEN** a wish calls `editScript` for `Count` with the edit `{ "old": "count + 1", "new": "count + 'a'" }`, which gives a type error
- **THEN** the result is the error result of a write with the text `The check found problems, so the script Count was not written.` and the problems, and the record holds no new input

#### Scenario: A hand edit while the check runs

- **WHEN** a call of `editScript` for `Count` is held after its check and before its input, and the storage takes a hand edit of `Count.ts` as an input
- **THEN** the result is an error result with the text `The script Count changed while the check ran, so it was not written. Read it again, and keep each hand edit.`, the record holds no input of the wish, and the part holds the hand edit

#### Scenario: A stored wish of the agent

- **WHEN** the stored wish of `Count` has `by: "agent"`, and a wish from the wish box calls `editScript` for `Count` with an edit that changes the code and no argument `wish`
- **THEN** the result is an error result with the text `The code of the script Count changes, so the stored wish of its component type must describe the new code. Give the argument wish, and the script Count was not written.`

#### Scenario: A view of the installed workbench

- **WHEN** a wish calls `editView` with the target `workbench` and the views of the installed workbench
- **THEN** the result is the error result of `writeView` for a folder that is only read, and the record holds no new input
