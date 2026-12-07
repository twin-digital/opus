# Spec Delta

## MODIFIED Requirements

### Requirement: Two views for one component type are an error

When two sidecars of the kind `react` name the same component type ID, the page SHALL report one error that names the two sidecar files and the ID. The page SHALL draw no view. For two sidecars of the folder of the workbench views of a project, the page SHALL instead show the error in the place of each component of that type only, and SHALL draw each other view.

#### Scenario: Two files with the same ID

- **WHEN** `views/AppBar.view.json` and `views/Header.view.json` name the same component type ID
- **THEN** the error names `AppBar.view.json`, `Header.view.json`, and the ID

#### Scenario: Two files of a project with the same ID

- **WHEN** the folder of `--views` holds `Note.view.json` and `Memo.view.json`, which name the same component type ID
- **THEN** the place of each component of that type shows an error state that names `Memo.view.json`, `Note.view.json`, and the ID, and the app bar still shows

### Requirement: A sidecar that is not correct is an error

When a sidecar of the kind `react` has no view file, or its view file has no default export that is a function, the page SHALL report one error that names the sidecar file. When a sidecar is not a JSON object with a `kind` and a `componentType` that are text, the page SHALL report one error that names the sidecar file. After such an error, the page SHALL draw no view. For a sidecar of the folder of the workbench views of a project, the error SHALL stop only the view of that sidecar.

#### Scenario: A sidecar with no view file

- **WHEN** the `views` folder has `Header.view.json` and no `Header.tsx`
- **THEN** the page reports an error that names `Header.view.json`, and it draws no view

#### Scenario: A sidecar with no component type

- **WHEN** `AppBar.view.json` has a `kind` and no `componentType`
- **THEN** the page reports an error that names `AppBar.view.json`, and it draws no view

#### Scenario: A sidecar of a project with no component type

- **WHEN** the folder of `--views` holds `Odd.view.json` with a `kind` and no `componentType`, and `Note.view.json` with `Note.tsx`
- **THEN** the browser console has an error that names `Odd.view.json`, and the page draws the view `Note`
