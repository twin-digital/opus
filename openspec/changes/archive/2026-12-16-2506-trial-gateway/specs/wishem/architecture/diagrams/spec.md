# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the image trial gateway

The container diagram SHALL show the container "Image trial gateway [Node.js]", the container "Image trial model command [Node.js]", the container "Image trial command [Node.js]", the store "Image trial run folder [JSON files]", the external system of the image service, and their relationships. The table SHALL have one row for each. The package dependency view SHALL show the package `image-trial`.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows a relationship from the task process to the gateway "Calls the image service [HTTP]", from the gateway to the image service "Forwards a request with the real key [HTTPS]", from the gateway to the run folder "Appends the record of the image calls [file system]", from the gateway to the secret store "Reads the real image key [file system]", from the workbench process to the model command "Runs a model call of the run [child process]", from the model command to the Claude command "Runs the call with the login of the owner [claude -p, child process]", from the model command to the run folder "Reads the limits and appends the record of the model calls [file system]", from the designer agent to the image trial command "Runs submit and status", from the image trial command to the model command "Runs a model call of the run [child process]", to the designer driver "Reads the state of the driver (wishem-driver state)", and to the run folder "Reads and writes the run folder [file system]", and from the gateway to the product model folder "Reads the product model folder of the copy [file system]", and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

### Requirement: The entity diagram of the image trial run folder

The architecture document SHALL hold an entity diagram of the image trial run folder, in `nodejs/wishem/docs/architecture/entities-trial-run-light.svg` and `entities-trial-run-dark.svg`. It SHALL show `Run` with the key `trial` and `run`, and `GatewayCall` and `ModelCall`, each with the keys `Run` and its line number, with the relationship "Records" from `Run` ("exactly one") to each of them ("zero or more").

#### Scenario: A change adds an entity to the run folder

- **WHEN** a change adds a kind of record to the run folder
- **THEN** the entity diagram of the run folder shows the new entity, its keys, and its relationships
