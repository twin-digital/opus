# Spec Delta

## REMOVED Requirements

### Requirement: The last change that no wish made

**Reason**: The list of steps holds the wishes too. "The last step" replaces it.
**Migration**: Read `last` of the part `changes` as "The last step" gives it. `last.items` is gone; `last.label` names the step.

### Requirement: A wish after a change step

**Reason**: "The limit of the undo" gives the limit `wish` with a text for the bar.
**Migration**: A live `agent/` input after the input before a change step gives `limit: 'wish'` and no `last`.

## MODIFIED Requirements

### Requirement: The limits of a change step

A change step SHALL be one change input, or each change input of one closed group of its source (see "A group of inputs is one step"). The walk SHALL skip each input of the source `reconciler`. A live `hub/rewind` between the marks of a group SHALL end the group: the step is the last change input only. There SHALL be no step when the record does not hold the input before the step.

#### Scenario: Two changes of a page

- **WHEN** a page sends two `product/set-field` inputs
- **THEN** `last` is only the second input

#### Scenario: Two saves of a different program

- **WHEN** a different program saves `state.json` two times, and the storage sends two inputs of the source `files`
- **THEN** `last` is only the second input, and one undo gives the state after the first save

#### Scenario: Reports between two inputs of the storage

- **WHEN** a `changes/report` comes between two inputs of the source `files`
- **THEN** `last` is only the second input of `files`

#### Scenario: A page input between two inputs of the storage

- **WHEN** an input of a page source comes between two inputs of the source `files`
- **THEN** `last` is only the second input of `files`

#### Scenario: A save of an asset file

- **WHEN** a different program saves a green image over `assets/gem.png`, and the storage sends `bytes/add` and one `product/set-field`
- **THEN** `last` is the input `product/set-field`, and the undo rewinds to the input before it

#### Scenario: A rewind between two saves of the same source

- **WHEN** the files set `x` to 1, a page change is undone, and the files set `x` to 5
- **THEN** one undo gives `x` 1, and a second undo gives the value before the first save

#### Scenario: A write of the reconciler after a hand change

- **WHEN** a person sets `file` of a `File` stage, and the reconciler then sends `update/send` and `store/write-fields`
- **THEN** `last` holds only the input of the person, and the undo rewinds to the input before it

#### Scenario: New script and then New view

- **WHEN** a person selects `New script` and then `New view`, and each sends one input of the source `code-new`
- **THEN** `last` holds only the input of `New view`, and the undo removes only the view files

### Requirement: The undo of the last change

The input `changes/undo` SHALL carry the `seq` of `last`. The subsystem SHALL refuse it for a `seq` that is not an integer or not the `seq` of `last`, for no `last`, for a wish step, and for a pending action. Else the runner SHALL send `hub/rewind` to the input before the first input of the step, with `step: 'undo'` and `redo` equal to the `seq` of `changes/undo` minus 1, and report `done` with the `seq` of the step and of the rewind. The report SHALL set `action` with no check.

#### Scenario: Undo of an asset file

- **WHEN** a different program saved a green image over the red `assets/gem.png`, and a person sends `changes/undo` with the `seq` of `last`
- **THEN** `gem.png` has the red content, the green file is in `.wishem/replaced/`, the stage draws the red image, and `action` is `{ kind: 'undo', seq, step, status: 'done', rewind }`

#### Scenario: Undo of an asset with two holders

- **WHEN** two assets hold the same red image, in `assets/gem.png` and `assets/gem-2.png`, a different program saves a green image over `gem.png` (only the first asset gets the new hash), and a person sends `changes/undo` with the `seq` of `last`
- **THEN** both assets hold the hash of the red image, and `gem.png` has the red content

#### Scenario: Undo of a code file

- **WHEN** a person saves `scripts/Count.ts` in the editor of the page and sends `changes/undo`
- **THEN** `Count.ts` has the text before the save

#### Scenario: Undo of a field

- **WHEN** a person sets `x` from 10 to 20 in the product panel and sends `changes/undo`
- **THEN** the field, `state.json`, and the stage have 10

#### Scenario: Undo of an added entity

- **WHEN** a person adds the entity `Hero` and sends `changes/undo`
- **THEN** the entity list and `state.json` have no `Hero`

#### Scenario: Undo while the product runs

- **WHEN** the product runs, a person sets `x` from 10 to 20, and sends `changes/undo`
- **THEN** the construct `play` has `x` 10, and the time of the run does not go back

#### Scenario: A stale seq

- **WHEN** a new hand change arrives after the page read `last`, and the page sends `changes/undo` with the old `seq`
- **THEN** the hub refuses the input, and no file changes

#### Scenario: A wish step

- **WHEN** `last` is a wish step, and a client sends `changes/undo` with its `seq`
- **THEN** the hub refuses the input with `The last step is a wish. Undo it with agent/undo.`

### Requirement: The refusals of the runner

The runner SHALL refuse an undo or a redo when a wish runs or stops, when the step changed, when the hub refuses the rewind, and when it finds the action pending at its attach. Only `change-runner` SHALL send `changes/report`.

#### Scenario: A wish runs

- **WHEN** a wish runs, and a client sends `changes/undo` with the `seq` of `last` (the subsystem accepts the input)
- **THEN** `action.status` is `refused` with the problem `Stop the wish before you undo a change.`

#### Scenario: The redo step changed

- **WHEN** a client sends `changes/redo` with the `seq` of `next`, and a new change arrives before the runner acts
- **THEN** `action.status` is `refused` with the problem `The next change is not the same now.`, and no rewind is sent

#### Scenario: A report from another source

- **WHEN** a source that is not `change-runner` sends `changes/report`
- **THEN** the hub refuses the input

### Requirement: The bar Changes of the page

The page SHALL show the undo bar below the views and above the main area when the port reads the part `changes`. The bar SHALL get the label of `last` for `Undo` and the label of `next` for `Redo`, and the text of `limit` when there is no `last`. Both buttons SHALL be disabled with `A wish runs.` while an entry of the part `agent` runs or stops, and with `Not connected.` with no input port.

#### Scenario: A running wish

- **WHEN** the part shows a step, and a wish runs
- **THEN** `Undo` and `Redo` are disabled, and the line is `A wish runs.`

#### Scenario: A limit

- **WHEN** the part has no `last` and `limit` is `start`
- **THEN** `Undo` is disabled, and the line is `Undo stops at the start of the run.`

#### Scenario: No part

- **WHEN** the port reads no part `changes`
- **THEN** the page has no section `Changes`

### Requirement: The undo of the page

`Undo` SHALL send `changes/undo` with the `seq` of `last` for a change step, and `agent/undo` with the wish of `last` for a wish step. `Redo` SHALL send `changes/redo` with the `seq` of `next`. A button SHALL be busy from the press until the part shows the result of its input, and a press while busy SHALL send no input. A refusal SHALL show `Not undone. <problem>` or `Not redone. <problem>`.

#### Scenario: Undo through the page

- **WHEN** the part shows a step, and the person presses `Undo: set x` two times
- **THEN** the hub gets one `changes/undo` with the `seq` of the step, and the bar shows the next step

#### Scenario: Undo of a wish through the bar

- **WHEN** `last` is the wish step of the wish `make the hero jump`, and the person presses `Undo: wish "make the hero jump"`
- **THEN** the hub gets one `agent/undo` with that wish, the wish dock shows the wish as undone, and `Redo` names the wish

#### Scenario: A refusal

- **WHEN** the runner refuses the undo of the page with `The last change is not the same now.`
- **THEN** the bar shows `Not undone. The last change is not the same now.`

### Requirement: The test guide gives the undo of a hand edit

The test guide of the milestone `[WSH] Assets` SHALL restore the old picture with the button `Undo` of the bar `Changes` and SHALL have no known fault for this step.

#### Scenario: Section 4 of the guide

- **WHEN** a person follows section 4 of `nodejs/wishem/docs/milestones/assets.md`
- **THEN** a press of `Undo: set image` gives the red square on the thumbnail, the stage, and the PixiJS page, and the red content in `gem.png`

## ADDED Requirements

### Requirement: The last step

The runner `change-runner` SHALL keep `last` and `limit` of the part `changes` equal to the result of the step walk of the live inputs. The walk SHALL go back from the end to the last change input or stop input. A change input SHALL be an input whose type starts with `store/`, `product/`, `code/`, or `product-code/`. `last` SHALL hold `kind`, `seq`, `first`, `source`, and `label`, and `wish` for a wish step.

#### Scenario: A change of a page

- **WHEN** a page sets `x` of the component `Position` from 10 to 20
- **THEN** `last` is `{ kind: 'change', seq, first: seq, source, label: 'set x' }`

#### Scenario: The step after an undo

- **WHEN** a person made two hand changes and the first undo is done
- **THEN** `last` is the first hand change

### Requirement: The limit of the undo

A stop input that is not inside a closed group of its source SHALL end the walk with no `last` and a `limit`: `constructs/start` gives `start`; `packages/add`, `packages/remove`, `packages/set-files`, and `packages/install` give `packages`; `update/send` and each `tasks/` input give `result`. A live `agent/` input after the input before a change step SHALL give `wish`. A step whose first input is not in the record SHALL give `record`. An open group SHALL give `group`.

#### Scenario: A start of a product after a hand edit

- **WHEN** a person edits a field and then selects **Run**
- **THEN** the part has no `last`, and `limit` is `start`

#### Scenario: A result of a script after a hand edit

- **WHEN** a person edits a field, and then a stage runs and its task sends `tasks/progress`
- **THEN** the part has no `last`, and `limit` is `result`

#### Scenario: A wish with no change after a hand edit

- **WHEN** a person edits a field, and then a wish runs and ends with no change
- **THEN** the part has no `last`, and `limit` is `wish`

#### Scenario: A report of an older wish after a hand edit

- **WHEN** a wish runs, a different program saves a file, and then the wish ends
- **THEN** the part has no `last`, and `limit` is `wish`

#### Scenario: An undone wish after a hand edit

- **WHEN** a person edits a field, a wish runs, and the person undoes the wish
- **THEN** the part has no `last`, `limit` is `wish`, and `next` names the wish

### Requirement: A wish is one step

When the last change input of the walk has a wish source, `last` SHALL be a wish step: `first` is the first live input of the wish, and `wish` is its ID. When a later change of that wish (as the agent subsystem defines it) is live, there SHALL be no `last`, and `limit` SHALL be `wish`.

#### Scenario: The last wish

- **WHEN** a person sets `x`, and then the wish `make the hero jump` writes `Count.ts` and ends
- **THEN** `last` is `{ kind: 'wish', wish, label: 'wish "make the hero jump"' }`

#### Scenario: A hand change inside the wish

- **WHEN** a wish writes `Count.ts`, a different program saves `state.json` while the wish runs, and the wish then writes `Hold.ts` and ends
- **THEN** the part has no `last`, `limit` is `wish`, and `Undo last wish` still offers the undo with the later change

### Requirement: A group of inputs is one step

The subsystem SHALL accept `changes/group` with `{ open: true, label? }` or `{ open: false }` from each source and SHALL keep its part. The change inputs and stop inputs of one source between an open mark and the next close mark of that source SHALL be one step, with the label of the open mark when it has one. While the last mark of the source of the last change input is open, there SHALL be no `last`.

#### Scenario: A pipeline plan of the page

- **WHEN** a page sends `changes/group` open with the label `remove the picture`, two `store/write-fields` inputs, and `changes/group` closed
- **THEN** `last` is one step from the first `store/write-fields`, with the label `remove the picture`, and one undo removes both inputs

#### Scenario: A group that runs

- **WHEN** a page sent the open mark and one change input, and has not sent the close mark
- **THEN** the part has no `last`, and `limit` is `group`

### Requirement: The redo step

The runner SHALL keep `next` of the part equal to the result of the redo walk. The walk SHALL go back from the end over the live inputs, skip each quiet input and each rewind with `step: 'redo'`, and stop at the first rewind with `step: 'undo'`: `next` is `{ seq: <seq of that rewind>, target: <its redo>, label }`. The label SHALL be the label of the last step at the target. Each other input SHALL give no `next`.

#### Scenario: Redo after an undo

- **WHEN** a person sets `x` from 10 to 20 and the undo is done
- **THEN** `next` names the undo rewind, and its label is `set x`

#### Scenario: A new change drops the redo

- **WHEN** a person undoes a change and then sets `y`
- **THEN** the part has no `next`

#### Scenario: Three undos and three redos

- **WHEN** a person makes three changes, undoes them three times, and redoes them three times
- **THEN** after the undos the state is the first state, after the redos the state is the last state, and the part has no `next`

### Requirement: The redo of the next change

The input `changes/redo` SHALL carry the `seq` of `next`. The subsystem SHALL refuse it when `seq` is not an integer, when the part has no `next`, when `seq` is not the `seq` of `next`, and when an action is pending. Else the runner SHALL send `hub/rewind` to `next.target` with `step: 'redo'`, and report `done` with the `seq` of the step and the `seq` of the rewind.

#### Scenario: Redo of a field

- **WHEN** a person set `x` from 10 to 20, the undo gave 10, and the person sends `changes/redo` with the `seq` of `next`
- **THEN** the field, `state.json`, and the stage have 20, and `action` is `{ kind: 'redo', seq, step, status: 'done', rewind }`

#### Scenario: Redo of a wish

- **WHEN** a wish wrote `Count.ts`, `Undo last wish` undid it, and the person sends `changes/redo`
- **THEN** `Count.ts` has the text of the wish, and the wish dock does not show the wish as undone

### Requirement: The lines and the focus of the bar

A done action SHALL show `Undone: <label>.` or `Redone: <label>.` until the next press. After a done press, the focus SHALL stay on the pressed button when it is enabled, else go to the section. A key SHALL not move the focus.

#### Scenario: A done undo

- **WHEN** the person presses `Undo: set x`, and the undo is done
- **THEN** the line is `Undone: set x.`, and the focus is on `Undo` when the next step exists, else on the section

### Requirement: The keys of undo and redo

Ctrl+Z SHALL press `Undo`, and Ctrl+Shift+Z and Ctrl+Y SHALL press `Redo`, when the focus is not in a text box, a select, the code editor, or a dialog. In those places the keys SHALL keep their default action. A key SHALL send nothing when its button is disabled or busy, and a repeated key SHALL send nothing.

#### Scenario: Ctrl+Z after a field edit

- **WHEN** a person changes `x` from 10 to 20, clicks out of the box, and presses Ctrl+Z
- **THEN** the inspector, the file, and the stage have 10, and Ctrl+Shift+Z gives 20

#### Scenario: Ctrl+Z in a text box

- **WHEN** the focus is in the box of `x`, the person types `5`, and presses Ctrl+Z
- **THEN** only the text of the box changes, and the hub gets no input

### Requirement: The test guide of the milestone gives undo and redo

The test guide `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` SHALL have the section "Undo and redo" with the steps of the keys, the buttons, a wish step, a limit, and a redo that a new change drops, and a part "as a program" that names the automated tests.

#### Scenario: The section of the guide

- **WHEN** a person follows the section "Undo and redo"
- **THEN** each step gives the result that the guide names
