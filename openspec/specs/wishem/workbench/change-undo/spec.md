# wishem/workbench/change-undo Specification

## Purpose

Let a person undo the last change that no wish made from the workbench. The capability names that change, rewinds the hub to the input before it, and shows the result in the bar `Changes` of the page.

## Requirements

### Requirement: The last change that no wish made

The runner `change-runner` SHALL keep `last` of the part `changes` equal to `lastStep` of the live inputs of the record. A change input SHALL be an input whose type starts with `store/`, `product/`, `code/`, or `product-code/`. The walk SHALL skip each input that is not a change input and not a later change of the wish undo. The first other input SHALL give no step when it is a later change that is not a change input, or when a wish sent it.

#### Scenario: A hand edit of an asset file

- **WHEN** a different program saves an image over `assets/gem.png`, and the storage sends `bytes/add` and one `product/set-field` input
- **THEN** `last` holds the two inputs, from the `seq` of `bytes/add` to the `seq` of `product/set-field`

#### Scenario: A wish made the last change

- **WHEN** a wish wrote `Count.ts` after a hand edit
- **THEN** the part has no `last`

#### Scenario: A start of a product after a hand edit

- **WHEN** a person edits a field and then selects **Run**
- **THEN** the part has no `last`

#### Scenario: The step after an undo

- **WHEN** a person made two hand changes and the first undo is done
- **THEN** `last` is the first hand change

### Requirement: The limits of a change step

A step of a page source or of the source `code-new` SHALL be one input. A step of another source SHALL hold each input of that source back to the first change input or blocking input of another source. The walk SHALL skip each input of another source that is not a change input and not a blocking input, for example `changes/report` and `bytes/` inputs. The walk SHALL skip each input of the source `reconciler`. There SHALL be no step when the record does not hold the input before the step.

#### Scenario: Two changes of a page

- **WHEN** a page sends two `product/set-field` inputs
- **THEN** `last` holds only the second input

#### Scenario: Reports between two inputs of the storage

- **WHEN** a `changes/report` comes between two inputs of the source `files`
- **THEN** `last` holds both inputs of `files`

#### Scenario: A page input between two inputs of the storage

- **WHEN** an input of a page source comes between two inputs of the source `files`
- **THEN** `last` holds only the second input of `files`

#### Scenario: A write of the reconciler after a hand change

- **WHEN** a person sets `file` of a `File` stage, and the reconciler then sends `update/send` and `store/write-fields`
- **THEN** `last` holds only the input of the person, and the undo rewinds to the input before it

#### Scenario: New script and then New view

- **WHEN** a person selects `New script` and then `New view`, and each sends one input of the source `code-new`
- **THEN** `last` holds only the input of `New view`, and the undo removes only the view files

### Requirement: A wish after a change step

There SHALL be no step when a live input whose type starts with `agent/` comes after the input before the step, because the rewind would change the part `agent`.

#### Scenario: A wish with no change after a hand edit

- **WHEN** a person edits a field, and then a wish runs and ends with no change
- **THEN** the part has no `last`

#### Scenario: A report of an older wish after a hand edit

- **WHEN** a wish runs, a different program saves a file, and then the wish ends
- **THEN** the part has no `last`

### Requirement: The undo of the last change

The input `changes/undo` SHALL carry the `seq` of `last`. The subsystem SHALL refuse it when `seq` is not an integer, when the part has no `last`, when `seq` is not the `seq` of `last`, and when an undo is pending. Else the runner SHALL send `hub/rewind` to the input before the first input of the step, and report `done` with the `seq` of the step and the `seq` of the rewind. The report of the runner SHALL set `undo` of the part with no check against the current `undo`.

#### Scenario: Undo of an asset file

- **WHEN** a different program saved a green image over the red `assets/gem.png`, and a person sends `changes/undo` with the `seq` of `last`
- **THEN** `gem.png` has the red content, the green file is in `.wishem/replaced/`, the stage draws the red image, and `undo` is `{ seq, step, status: 'done', rewind }`

#### Scenario: Undo of an asset with two holders

- **WHEN** two assets hold the same red image, in `assets/gem.png` and `assets/gem-2.png`, a different program saves a green image over `gem.png` (only the first asset gets the new hash), and a person sends `changes/undo` with the `seq` of `last`
- **THEN** both assets hold the hash of the red image, and `gem.png` has the red content

#### Scenario: Undo of a code file

- **WHEN** a person saves `scripts/Count.ts` in the editor of the page and sends `changes/undo`
- **THEN** `Count.ts` has the text before the save

#### Scenario: Undo of a field

- **WHEN** a person sets `x` from 10 to 20 in the product panel and sends `changes/undo`
- **THEN** the field, `state.json`, and the stage have 10

#### Scenario: A stale seq

- **WHEN** a new hand change arrives after the page read `last`, and the page sends `changes/undo` with the old `seq`
- **THEN** the hub refuses the input, and no file changes

### Requirement: The refusals of the runner

The runner SHALL refuse the undo when a wish runs or stops, when the step changed, when the hub refuses the rewind, and when it finds the undo pending at its attach. Only `change-runner` SHALL send `changes/report`.

#### Scenario: A wish runs

- **WHEN** a wish runs, and a client sends `changes/undo` with the `seq` of `last` (the subsystem accepts the input)
- **THEN** `undo.status` is `refused` with the problem `Stop the wish before you undo a change.`

#### Scenario: A report from another source

- **WHEN** a source that is not `change-runner` sends `changes/report`
- **THEN** the hub refuses the input

### Requirement: The bar Changes of the page

The page SHALL show the undo bar below the views and above the main area when the port reads the part `changes`. The bar SHALL get the items of `last`. It SHALL be disabled with `A wish runs.` while an entry of the part `agent` runs or stops, and with `Not connected.` with no input port.

#### Scenario: A running wish

- **WHEN** the part shows a step, and a wish runs
- **THEN** `Undo last change` is disabled, and the line is `A wish runs.`

#### Scenario: No part

- **WHEN** the port reads no part `changes`
- **THEN** the page has no section `Changes`

### Requirement: The undo of the page

The button SHALL send `changes/undo` with the `seq` of `last`, and SHALL be busy from the press until the part shows the result of that undo. A press while busy SHALL send no input. A refusal of the input or of the runner SHALL show `Not undone. <problem>`. After a done undo, the focus SHALL stay on the button when it is enabled, else go to the section.

#### Scenario: Undo through the page

- **WHEN** the part shows a step, and the person presses `Undo last change` two times
- **THEN** the hub gets one `changes/undo` with the `seq` of the step, and the bar shows the next step or `No change to undo.`

#### Scenario: A refusal

- **WHEN** the runner refuses the undo of the page with `The last change is not the same now.`
- **THEN** the bar shows `Not undone. The last change is not the same now.`

### Requirement: The test guide gives the undo of a hand edit

The test guide of the milestone `[WSH] Assets` SHALL restore the old picture with the button `Undo last change` and SHALL have no known fault for this step.

#### Scenario: Section 4 of the guide

- **WHEN** a person follows section 4 of `nodejs/wishem/docs/milestones/assets.md`
- **THEN** a press of `Undo last change` gives the red square on the thumbnail, the stage, and the PixiJS page, and the red content in `gem.png`
