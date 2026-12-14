## ADDED Requirements

### Requirement: The style guide shows the components of the asset view

The style guide SHALL show `ImageTabPanel` with `ImageTabHead`, the image tab of the tab list, `ResultPanel` with `AssetSize`, `StageList` with `StageRow`, `StagePanel`, `StagePictures`, `AddStepMenu`, `AddImageMenu`, and `NewImageDialog`, each in each state of the table "States" of the design of `2333-image-asset-view`, in light and dark. Each specimen SHALL be in the accessibility test of its file.

#### Scenario: The states of a stage row

- **WHEN** a person opens the specimens of `StageRow`
- **THEN** the rows idle, selected, working, out of date, failed, off, and the row `Result` show, each in light and in dark

#### Scenario: A narrow specimen

- **WHEN** a person opens the specimens of `ImageTabPanel`
- **THEN** one specimen has a width of 320 pixels, with the list of the stages above the panel

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the specimens runs
- **THEN** it finds no violation in a specimen of the image tab
