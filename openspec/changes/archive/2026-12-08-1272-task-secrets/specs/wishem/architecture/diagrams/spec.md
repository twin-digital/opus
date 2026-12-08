## MODIFIED Requirements

### Requirement: The diagrams show the secret store

The container diagram SHALL show the container "Secret store [file]" outside each project, with relationships from the workbench process "Reads and writes the secrets [file system]", from the designer "Edits [text editor]", and from the product process and the Wishem command process "Reads the secrets of a task [file system]". The component diagram of the workbench process SHALL show the store, with relationships from the Vite development server, the script host, and the launcher.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Secret store", the two relationships, and a row that says that the store is one file of the user outside each project, with the mode 0600, and that no process gives a value to the page, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The component diagram of the workbench process

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** the row of the Vite development server names the routes `/@wishem/secrets`, and the diagram shows the relationship to the secret store

#### Scenario: The secrets of a task in the container diagram

- **WHEN** a person reads the container diagram and its table after the product process and the Wishem command process read the secrets of their tasks
- **THEN** it shows a relationship from the product process to the secret store and a relationship from the Wishem command process to the secret store, each with the label "Reads the secrets of a task [file system]", the rows of the product process, the Wishem command process, and the two task processes say that only the parent reads the store and that a task process gets only the declared values over IPC, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The secrets of a task in the component diagram of the workbench process

- **WHEN** a person reads the component diagram of the workbench process after the script host and the launcher read the secrets of their tasks
- **THEN** it shows a relationship from the script host and a relationship from the launcher to the secret store, each with the label "Reads the secrets of a task [file system]", and the rows of the script host and the launcher name the secret guard
