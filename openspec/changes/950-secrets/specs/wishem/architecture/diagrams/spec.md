# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the secret store

The container diagram SHALL show the container "Secret store [file]" outside each project, with a relationship from the workbench process "Reads and writes the secrets [file system]" and a relationship from the designer "Edits [text editor]". The component diagram of the workbench process SHALL show the secret store outside the boundary and a relationship from the Vite development server to it with the same label.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Secret store", the two relationships, and a row that says that the store is one file of the user outside each project, with the mode 0600, and that no process gives a value to the page, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The component diagram of the workbench process

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** the row of the Vite development server names the routes `/@wishem/secrets`, and the diagram shows the relationship to the secret store

### Requirement: The entity diagram of the secret store

The architecture document SHALL hold an entity diagram of the secret store, in `nodejs/wishem/docs/architecture/entities-secret-store-light.svg` and `entities-secret-store-dark.svg`. It SHALL show the entity `Secret` with the primary key `name` and the field `value`.

#### Scenario: The secrets

- **WHEN** the secret store holds the secrets of a user
- **THEN** the entity diagram shows `Secret`, and the text says that one file holds each secret, that the file is outside each project, and that no model, record, or joined state holds a value

#### Scenario: A change adds an entity to the secret store

- **WHEN** a change adds a kind of record to the secret store
- **THEN** the entity diagram of the secret store shows the new entity, its keys, and its relationships
