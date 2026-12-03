## ADDED Requirements

### Requirement: The diagrams show the package storage

The container diagram SHALL show that the workbench process starts the pnpm process at the start and after a change of the packages, and that it reads, watches, and writes the package files. The component diagram of the workbench process SHALL show the package storage. The table of the components SHALL say that the storage sends a hand edit as an input, writes each change of the part `packages`, copies a replaced hand edit to `.wishem/replaced/`, and runs one install at a time.

#### Scenario: The container diagram

- **WHEN** the workbench runs for a project
- **THEN** the container diagram shows a relationship from the workbench process to the pnpm process with the label "Starts at the start and after a change of the packages [child process]", and a relationship from the workbench process to the project packages with the label "Reads, watches, and writes the package files [file system]"

#### Scenario: The component diagram

- **WHEN** the workbench runs for a project
- **THEN** the component diagram of the workbench process shows the package storage, a relationship from it to the workbench construct with the label "Sends hand edits and install reports, reads the packages", and a relationship from it to the pnpm process with the label "Runs one install at a time [child process]"

#### Scenario: The text of the document

- **WHEN** a person reads the architecture document
- **THEN** it says that the part `packages` holds the two `package.json` files and the lockfile, that a rewind writes them and installs again, that an install is not an input, and that the link refuses the inputs of the package storage
