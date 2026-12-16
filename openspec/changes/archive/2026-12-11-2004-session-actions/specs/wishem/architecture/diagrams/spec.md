# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the session log

The container diagram SHALL show the store "Session log [JSONL files]" of the project and its relationships. The component diagram of the workbench process SHALL show the session log writer. The component diagram of the page SHALL show the reporter of shown errors.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Session log", a relationship from the workbench process "Writes the actions of a session [file system]", a relationship from the Wishem command process "Reads a session for `wishem actions` [file system]", and a row that says that the store is the folder `.wishem/sessions` of the project, with one file for each run of the workbench, and that the record of the hub holds no time, the row of the Wishem command process names `wishem actions`, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The component diagram of the workbench process

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** it shows the session log writer with a relationship from the workbench construct "Gives the applied inputs [subscribe]" and a relationship to the session log "Appends a line [file system]", and the row of the Vite development server names the route `/@wishem/session/errors`

#### Scenario: The component diagram of the page

- **WHEN** a person reads the component diagram of the page
- **THEN** it shows the reporter of shown errors with a relationship to the Vite development server "Reports a shown error [HTTP POST]"

### Requirement: The entity diagram of the session log

The architecture document SHALL hold an entity diagram of the session log, in `nodejs/wishem/docs/architecture/entities-session-log-light.svg` and `entities-session-log-dark.svg`. It SHALL show `Session` with the primary key `id`, and `ActionLine` with the keys `Session.id` and its line number, with the relationship "Holds" from `Session` ("exactly one") to `ActionLine` ("zero or more").

#### Scenario: The session log

- **WHEN** the session log holds the sessions of a project
- **THEN** the entity diagram shows `Session` and `ActionLine`, and the text says that one file holds one session, that the first line is the `session-start` line, that each other line is one action with its kind and time, and that the `seq` of a line names an input of the record of that run

#### Scenario: A change adds an entity to the session log

- **WHEN** a change adds a kind of record to the session log
- **THEN** the entity diagram of the session log shows the new entity, its keys, and its relationships
