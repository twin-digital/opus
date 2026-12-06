# Spec Delta

## ADDED Requirements

### Requirement: The page server gives the list of the workbench views of a project

When `--views` names a folder that is not `src/views/` of the page package, the page server SHALL answer `GET /@wishem/workbench-views.json` with one entry for each usable sidecar of that folder: the address of the sidecar, the address of its view file or `null`, and the reason when the view file is missing or refused. With no such folder, or a folder that does not exist, the list SHALL be empty. The page server SHALL serve the files of that folder.

#### Scenario: A folder of a project

- **WHEN** a person runs the `start` script with `--views /tmp/t1275/views`, and the folder holds `Note.view.json` and `Note.tsx`
- **THEN** the list holds one entry with the addresses of `Note.view.json` and `Note.tsx`, and a `GET` of each address gives the file

#### Scenario: No option

- **WHEN** a person runs the `start` script with no `--views`
- **THEN** the list is empty, and the page draws the views of `src/views/` as before

#### Scenario: A sidecar with no view file

- **WHEN** the folder of `--views` holds `Lamp.view.json` and no `Lamp.tsx`
- **THEN** the entry of `Lamp.view.json` has the view `null` and a reason that names `Lamp.tsx`

#### Scenario: A folder that does not exist

- **WHEN** a person runs the `start` script with `--views /tmp/t1275/none` and the folder does not exist
- **THEN** the start succeeds, the list is empty, and the terminal shows `wishem: the workbench views folder /tmp/t1275/none does not exist`

### Requirement: The start script prints the folder of the workbench views

When `--views` names a folder that is not `src/views/` of the page package, the `start` script SHALL print `wishem: workbench views <absolute path>` after the line `wishem: scripts <path>`, or after the line of the model when no workbench scripts run.

#### Scenario: The line of the folder

- **WHEN** a person runs the `start` script with `--model /tmp/t1275/model --no-scripts --views /tmp/t1275/views`
- **THEN** the terminal shows `wishem: workbench views /tmp/t1275/views` after the line `wishem: model /tmp/t1275/model`

### Requirement: A change to a workbench view of a project shows with no restart

While the command runs, a saved change to a view file of the folder of `--views` SHALL show on the open page with no restart and no reload by hand. A sidecar that is added, changed, or removed, a view file that is added or removed, and a view file that the page server cannot transform SHALL make the page load again. The next correct save of such a file SHALL make the page load again.

#### Scenario: An edit of a view of the project

- **WHEN** the page shows the view `Note` of the folder of `--views`, and a person saves a change to the text of `Note.tsx`
- **THEN** the page shows the new text, and the page does not load again

#### Scenario: A new view of the project

- **WHEN** a person adds `Lamp.view.json` and `Lamp.tsx` for a component type that has a component
- **THEN** the page loads again and draws the view `Lamp`

#### Scenario: A broken file that a person corrects

- **WHEN** `Note.tsx` cannot be transformed when the page first loads, and a person then saves a correct `Note.tsx`
- **THEN** the page loads again and draws the view `Note`

#### Scenario: A syntax error in a view

- **WHEN** a person saves a `Note.tsx` with a syntax error while the start has a project views folder
- **THEN** the page shows the error state of `Note.tsx` and the app bar, and the overlay of Vite does not show

#### Scenario: A rewind of a view of the project

- **WHEN** a client of the link takes a `MARK` while `Note.tsx` draws `Note:`, a person changes `Note:` to `Memo:` in it, and the client rewinds to the `MARK`
- **THEN** `Note.tsx` has its first bytes, and the page shows `Note: First note` with no action of a person

## MODIFIED Requirements

### Requirement: The folders of the workbench that the tool server gets

The scripts folder of the workbench that the tool server gets SHALL be the folder of `--scripts`, or the scripts of the base workbench when no `--model` and no `--no-scripts` is given. With no scripts of the workbench, the tool server SHALL get no such folder. For the default views folder, the tool server SHALL also get the source folder of the page, which the views of the workbench import. It SHALL also get the folder of `@thrashplay/wishem-ui` that the page uses.

#### Scenario: The scripts of the workbench

- **WHEN** a person runs the `start` script with `--scripts` and a folder that holds the script `AppBar`, and a client calls `query` for the target `workbench`
- **THEN** the component type of the sidecar `AppBar.script.json` names the script `AppBar`

#### Scenario: No scripts of the workbench

- **WHEN** a person runs the `start` script with `--no-scripts`, and a client calls `checkScript` for the target `workbench`
- **THEN** the result is an error result with the text `The workbench has no scripts folder.`

#### Scenario: The toolkit in a view of a project

- **WHEN** a person runs the `start` script with `--views /tmp/t1275/views`, and a client calls `writeView` for the target `workbench` with the name `Note` and code that imports `Badge` from `@thrashplay/wishem-ui`
- **THEN** the result holds `ok: true`
