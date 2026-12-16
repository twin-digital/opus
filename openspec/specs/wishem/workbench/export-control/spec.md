# wishem/workbench/export-control Specification

## Purpose

Lets a person export the game of a project from the workbench as a Windows application, follow the export, and download the zip from the page.

## Requirements

### Requirement: The part export

A workbench with a project SHALL have the model part `export` with the state `idle`, `running` (with the step `build`, `electron`, or `zip`), `done` (with the file), or `failed` (with the lines). The input `export/start` SHALL set `running` with the step `build`. A workbench with no project SHALL have no part `export`.

#### Scenario: The first state

- **WHEN** the workbench of the project `my-game` starts
- **THEN** the part `export` has the state `idle`

#### Scenario: No project

- **WHEN** the workbench starts with no project
- **THEN** the joined state has no part `export`

### Requirement: One export runs at a time

While the state is `running`, the part SHALL refuse `export/start` with `An export runs. One export runs at a time.` and SHALL not change.

#### Scenario: A second export

- **WHEN** an export runs and the page sends `export/start`
- **THEN** the hub refuses the input, and the runner starts no second export

### Requirement: Only the export runner reports an export

The part SHALL accept `export/step` and `export/report` only from the source `export-runner`, and only with the `startSeq` of the running export. Other reports SHALL not change the part.

#### Scenario: A report of an earlier export

- **WHEN** the runner reports `done` with a `startSeq` that is not the `startSeq` of the running export
- **THEN** the part does not change

### Requirement: The export runner builds and exports the product of the project

At each new `running` state, the runner SHALL build the product of the project into a new temporary folder, as a build from the page does, then export that build to `build/<project>-windows.zip` of the project root with replace, and report `done` with `build/<project>-windows.zip`. It SHALL report the steps `electron` and `zip`. It SHALL remove the temporary folder at the end. The running product SHALL stay.

#### Scenario: An export from the page

- **WHEN** the person exports the project `my-game`
- **THEN** the part has `done` with `build/my-game-windows.zip`, the file holds `my-game/my-game.exe`, and `build/my-game` of a build from the page does not change

#### Scenario: A build and an export at the same time

- **WHEN** a build from the page runs and the person starts an export
- **THEN** both end with `done`, and each writes only its own files

### Requirement: A failed export gives the lines with no absolute path

A failure of the build or of the export SHALL give `failed` with the lines of the failure, with each path of the project root made relative. An error with no lines SHALL give `wishem: <message>`. At the attach of the runner, a part with `running` SHALL get `failed` with `wishem: the workbench stopped during the export. Export again.`

#### Scenario: A script that cannot load

- **WHEN** a product script throws at load and the person exports
- **THEN** the part has `failed` with the line `wishem: the product scripts are not correct: <file>: the code file cannot be loaded: <message>`, and no line holds the project root

#### Scenario: No network

- **WHEN** the cache has no release and the download fails
- **THEN** the part has `failed` with the line of the download failure

### Requirement: The download route

`GET /@wishem/export/download` SHALL send the file of the `done` state with the content type `application/zip`, `Content-Disposition: attachment` with the file name, and `Cache-Control: no-store`. With no `done` state, or with no file, it SHALL answer 404. It SHALL answer 405 to a method other than `GET` and `HEAD`, and 403 when the `Host` header is not the host of the page of the workbench.

#### Scenario: A download

- **WHEN** the part has `done` with `build/my-game-windows.zip` and the page requests the route
- **THEN** the answer is 200 with the bytes of the file and the file name `my-game-windows.zip`

#### Scenario: No export

- **WHEN** the part has `idle` and the page requests the route
- **THEN** the answer is 404

#### Scenario: A different host

- **WHEN** a request has the `Host` header `evil.example:5173`
- **THEN** the answer is 403 and sends no byte of the file
