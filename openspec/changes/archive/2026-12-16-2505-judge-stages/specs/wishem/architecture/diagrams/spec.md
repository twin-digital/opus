# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the model service of a task

The container diagram SHALL show a relationship from the task process to the workbench process "Asks the model service [IPC]", and from the workbench process to the Claude command "Runs a model ask with the login of the user [claude -p, child process]". The row of the task process and the row of the workbench process in the table SHALL name the model service of a task.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows the two relationships, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes
