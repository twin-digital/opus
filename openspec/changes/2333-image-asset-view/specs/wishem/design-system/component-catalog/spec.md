## ADDED Requirements

### Requirement: The style guide shows the components of the asset view

The style guide SHALL show `AssetView`, `AssetSize`, `StageList` with `StageRow`, `StagePanel`, `StagePictures`, `AddStepMenu`, `MismatchCallout`, `AddImageMenu`, and `NewImageDialog`, each in each state of the table "States" of the design of `2333-image-asset-view`, in light and dark, and one specimen of `AssetView` at 320 pixels of width. Each specimen SHALL be in the accessibility test of its file. The components SHALL use design tokens and semantic classes only.

#### Scenario: The states of a stage row

- **WHEN** a person opens the specimens of `StageRow`
- **THEN** the rows idle, selected, working, out of date, failed, off, and result stage show, each in light and in dark

#### Scenario: The accessibility test

- **WHEN** the accessibility test of the specimens runs
- **THEN** it finds no violation in a specimen of the asset view
