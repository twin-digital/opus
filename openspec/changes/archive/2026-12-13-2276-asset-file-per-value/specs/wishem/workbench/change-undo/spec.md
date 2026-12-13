## MODIFIED Requirements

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
