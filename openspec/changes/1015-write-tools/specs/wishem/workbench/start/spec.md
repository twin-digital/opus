## ADDED Requirements

### Requirement: The tool server gets the views of the installed workbench as only read

When the code storage only reads the views folder of the workbench (`writeViews: false`, as for `wishem workbench`), the `start` script SHALL give that folder to the tool server as only read.

#### Scenario: The views of the installed workbench

- **WHEN** the workbench starts with `writeViews: false`, and a client calls `writeView` for the target `workbench` with the name `AppBar` and correct code
- **THEN** the result is the error result of a views folder that is only read, the record holds no new input, and `AppBar.tsx` does not change

#### Scenario: The views of the base workbench

- **WHEN** the workbench starts with no option, and a client calls `writeView` for the target `workbench` with the name `AppBar` and correct code
- **THEN** the result holds `ok: true`, and the views folder of the workbench has the new code
