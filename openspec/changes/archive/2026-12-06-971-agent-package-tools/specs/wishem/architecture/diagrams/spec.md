## ADDED Requirements

### Requirement: The diagrams show the package view of the agent

The container diagram SHALL show that the workbench process starts the pnpm process to read the metadata of a package. The component diagram of the workbench process SHALL show that the tool server starts the pnpm process for it, and reads the project packages for the entry points and the types.

#### Scenario: The container diagram

- **WHEN** `addPackage` reads the metadata of a package with `pnpm view`
- **THEN** the container diagram shows a relationship from the workbench process to the pnpm process with the label "Reads the metadata of a package [child process]", and the row of the pnpm process names `pnpm view`

#### Scenario: The component diagram

- **WHEN** `addPackage` reads the metadata and then the types of a package
- **THEN** the component diagram of the workbench process shows a relationship from the tool server to the pnpm process with the label "Reads the metadata of a package [child process]", and a relationship from the tool server to the project packages with the label "Reads the entry points and the types [file system]"
