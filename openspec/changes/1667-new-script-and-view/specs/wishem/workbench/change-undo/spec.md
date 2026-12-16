# Spec Delta

## MODIFIED Requirements

### Requirement: The limits of a change step

A step of a page source or of the source `code-editor` SHALL be one input. A step of another source SHALL hold each input of that source back to the first change input or blocking input of another source. The walk SHALL skip each input of another source that is not a change input and not a blocking input, for example `changes/report` and `bytes/` inputs. The walk SHALL skip each input of the source `reconciler`. There SHALL be no step when the record does not hold the input before the step.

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

- **WHEN** a person selects `New script` and then `New view`, and each sends one input of the source `code-editor`
- **THEN** `last` holds only the input of `New view`, and the undo removes only the view files
