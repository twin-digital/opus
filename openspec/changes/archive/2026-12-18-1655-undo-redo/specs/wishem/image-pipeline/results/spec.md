# Spec Delta

## MODIFIED Requirements

### Requirement: The garbage collect removes only after a confirmation

The action `collectGarbage` SHALL give one `store/write-fields` input for each pipeline of the plan and one `store/remove-entity` input for each entity of the plan, and SHALL refuse while a pipeline of its scope is not settled. The page SHALL show the count (`Remove <n> pictures that nothing uses?`) and SHALL send the inputs only after the confirmation. With an empty plan, the page SHALL show `Nothing to remove.` and SHALL send no input.

#### Scenario: A confirmed collect

- **WHEN** the designer presses `Collect garbage...` for an asset whose plan holds 23 pictures, and confirms
- **THEN** the 23 pictures are gone, and each state of `Earlier states` still restores

#### Scenario: A cancel

- **WHEN** the designer cancels the dialog
- **THEN** the record holds no new input

#### Scenario: The undo

- **WHEN** the designer presses `Undo: collect garbage` after a collect of one pipeline
- **THEN** `runs` holds the pictures again, and their byte files exist again
