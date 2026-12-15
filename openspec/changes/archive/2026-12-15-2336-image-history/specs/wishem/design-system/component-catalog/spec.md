## ADDED Requirements

### Requirement: The style guide shows the components of the history

The style guide SHALL show `EarlierStates`, `PictureMenu`, the confirm dialog, and the badge `Picked` of `StagePictures`, each in each state of the table of the section "UI" of the design of `2336-image-history`, in light and dark, and one specimen of `EarlierStates` at 320 pixels of width. Each specimen SHALL be in the accessibility test of its file.

#### Scenario: The states of the section

- **WHEN** a person opens the specimens of `EarlierStates`
- **THEN** the states loading, ready, empty, error, bytes missing, restoring, not restored, and disabled show

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the specimens runs
- **THEN** it finds no violation in a specimen of the history
