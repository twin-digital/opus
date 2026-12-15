## ADDED Requirements

### Requirement: The style guide shows the components of the generate stage

The style guide SHALL show `ReferenceList`, `ReferencePicker`, `PictureOrigin`, `CostLine`, and the view `Generate`, each in each state of the table of the section "UI" of the design of `2335-generate-stage`, in light and dark. Each specimen SHALL be in the accessibility test of its file.

#### Scenario: The states of the reference list

- **WHEN** a person opens the specimens of `ReferenceList`
- **THEN** the states empty, two references, a name that is not unique, an asset that is gone, four references, saving, not saved, and disabled show

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the specimens runs
- **THEN** it finds no violation in a specimen of the generate stage
