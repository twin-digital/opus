# Spec Delta

## MODIFIED Requirements

### Requirement: The workbench of a project writes nothing in the installed workbench

`wishem workbench` SHALL write no file in the folder of the installed workbench. The cache of the page server SHALL be in `.wishem/` of the project. The generated types of the views of the workbench SHALL not be written. The code storage SHALL only read the views folder of the installed workbench, also when a rewind changes the code of a view.

#### Scenario: A start and a stop

- **WHEN** the designer starts and stops the workbench of a project
- **THEN** no file in the folder of the installed workbench changed, and `.wishem/` of the project exists

#### Scenario: A rewind over a hand edit of a view

- **WHEN** the designer edits `AppBar.tsx` of the installed workbench while the workbench of a project runs, and a client rewinds the workbench to the position before the edit
- **THEN** the file keeps the edit, no other file or folder in the folder of the installed workbench changed, was made, or was removed, and the terminal shows one line that the views folder is only read
