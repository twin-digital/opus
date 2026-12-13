## MODIFIED Requirements

### Requirement: The button Import selects files

The assets section SHALL have a button `Import images` that opens the file dialog of the browser. The dialog SHALL offer the types `image/png`, `image/jpeg`, and `image/webp`, and SHALL permit more than one file. The import of selected files SHALL be the same as the import of dropped files. The designer SHALL be able to import with the keyboard only. With no input port, the button SHALL be disabled.

#### Scenario: A selected file

- **WHEN** the designer focuses `Import images`, presses Enter, and selects `ring.png`
- **THEN** the asset is imported, and the focus stays on the button

#### Scenario: The same file two times

- **WHEN** the designer selects `ring.png`, waits for the result, and selects `ring.png` again
- **THEN** the model has two new assets, and each asset has its own asset file with the bytes of `ring.png`, for example `assets/ring.png` and `assets/ring-2.png`
