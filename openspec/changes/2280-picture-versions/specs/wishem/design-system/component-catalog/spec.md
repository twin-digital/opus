## ADDED Requirements

### Requirement: The picture versions

The component `PictureVersions` SHALL show the earlier versions of the picture of an asset as a list of rows. Each row SHALL show a small thumbnail, the time in `fg-muted`, the size in mono text, and a secondary button `Restore`. It SHALL use only the components of the catalog (`Thumbnail`, `Button`, `Spinner`, `Callout`) and design tokens.

#### Scenario: A narrow column

- **WHEN** the inspector is 320 pixels wide
- **THEN** each row of the picture versions keeps the thumbnail and `Restore` in view, and the time and the size wrap below the thumbnail

### Requirement: The style guide shows the states of the picture versions

The style guide SHALL show the picture versions in the states "Picture versions", "Picture versions, loading", "Picture versions, empty", "Picture versions, error", "Picture versions, bytes missing", "Picture versions, restoring", and "Picture versions, disabled", in light mode and in dark mode.

#### Scenario: The specimens of the picture versions

- **WHEN** a person opens the components section
- **THEN** it shows each state of the picture versions in light mode and in dark mode, and the axe test of the style guide finds no violation
