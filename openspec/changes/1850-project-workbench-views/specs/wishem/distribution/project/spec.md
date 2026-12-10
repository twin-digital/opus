## MODIFIED Requirements

### Requirement: The workbench of a project writes nothing in the installed workbench

`wishem workbench` SHALL write no file in the folder of the installed workbench. The cache of the page server SHALL be in `.wishem/` of the project. The generated types of the views of the workbench SHALL not be written. The views folder of the installed workbench SHALL be in no code storage, so a rewind SHALL NOT write it.

#### Scenario: A start and a stop

- **WHEN** the designer starts and stops the workbench of a project
- **THEN** no file in the folder of the installed workbench changed, and `.wishem/` of the project exists

#### Scenario: A rewind over a hand edit of a view

- **WHEN** the designer edits `AppBar.tsx` of the installed workbench and a view `Note.tsx` of `workbench/views/react/` of the project while the workbench of a project runs, and a client rewinds the workbench to the position before the edits
- **THEN** `Note.tsx` has its first bytes, `AppBar.tsx` keeps the edit, the part `code` holds no file of the installed workbench, and no other file or folder in the folder of the installed workbench changed, was made, or was removed

## ADDED Requirements

### Requirement: A new project has the views folder of the workbench

The folder of a new project SHALL also hold the empty folder `workbench/views/react/`, the views folder of the workbench of the project.

#### Scenario: A new project

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game/workbench/views/react/` exists and is empty

### Requirement: wishem workbench gives the views of the project to the workbench

The command `wishem workbench [<folder>]` SHALL start the workbench with the option `views` of `runWorkbench` set to `<folder>/workbench/views/react` and with `writeViews: true`. When the folder does not exist, the command SHALL make it before the start, and SHALL print no error. The page SHALL draw the views of that folder together with the built-in views of the installed workbench.

#### Scenario: The line of the folder

- **WHEN** the designer runs `wishem workbench --port 0 --hub-port 0` in a new project
- **THEN** the terminal shows `wishem: workbench views <absolute path>/workbench/views/react`

#### Scenario: The agent writes a panel

- **WHEN** the workbench of a project runs, and a client calls `writeView` for the target `workbench` with the name `Note`, a sidecar for a component type of the workbench model, and correct code
- **THEN** the result holds `ok: true`, `workbench/views/react/` of the project holds `Note.tsx` and `Note.view.json`, `/@wishem/workbench-views.json` lists them, and no file in the folder of the installed workbench changed

#### Scenario: The built-in views stay

- **WHEN** the page of the workbench of a new project loads
- **THEN** the page shows the app bar of the installed workbench

#### Scenario: A project of an earlier version

- **WHEN** the designer runs `wishem workbench` in a project that has no `workbench/views/react/`
- **THEN** the command makes the folder, the workbench starts, and the terminal shows `wishem: workbench views <absolute path>/workbench/views/react`
