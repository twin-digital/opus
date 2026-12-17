# Spec Delta

## MODIFIED Requirements

### Requirement: The diagrams show the image trial gateway

The container diagram SHALL show the container "Image trial gateway [Node.js]", the container "Image trial model command [Node.js]", the container "Image trial command [Node.js]", the store "Image trial run folder [JSON files]", the external system of the image service, and their relationships. The table SHALL have one row for each. The package dependency view SHALL show the package `image-trial`.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows a relationship from the task process to the gateway "Calls the image service [HTTP]", from the gateway to the image service "Forwards a request with the real key [HTTPS]", from the gateway to the run folder "Appends the record of the image calls [file system]", from the gateway to the secret store "Reads the real image key [file system]", from the workbench process to the model command "Runs a model call of the run [child process]", from the model command to the Claude command "Runs the call with the login of the owner [claude -p, child process]", from the model command to the run folder "Reads the limits and appends the record of the model calls [file system]", from the designer agent to the image trial command "Runs submit, status, and pictures", from the image trial command to the model command "Runs a model call of the run [child process]", to the designer driver "Reads the state of the driver and takes the screenshot of the preflight (wishem-driver)", to the run folder "Reads and writes the run folder [file system]", to the Claude command "Runs the designer agent and the preflight call [claude -p, child process]", and to the hidden byte stores "Reads the output pictures of the pipelines [file system]", from the gateway to the product model folder "Reads the product model folder of the copy [file system]", from the designer driver to the run folder "Writes a screenshot to the work folder [file system]", and from the designer agent to the run folder "Reads the screenshots and the picture copies of the work folder [Read tool]", and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The work folder in the table

- **WHEN** a person reads the row "Image trial run folder" of the container table
- **THEN** it names the work folder `work/` with the screenshots and `pictures/`, and the files `designer-settings.json`, `designer.jsonl`, `preflight.json`, and `preflight.jsonl` of `private/`

### Requirement: The entity diagram of the image trial run folder

The architecture document SHALL hold an entity diagram of the image trial run folder, in `nodejs/wishem/docs/architecture/entities-trial-run-light.svg` and `entities-trial-run-dark.svg`. It SHALL show `Run` with the key `trial` and `run`, `GatewayCall` and `ModelCall`, each with the keys `Run` and its line number, `Submit` with the keys `Run` and its number `n`, `Evaluation` with the key `Run`, and `Preflight` with the key `Run`, with the relationship "Records" from `Run` ("exactly one") to `GatewayCall` and to `ModelCall` (each "zero or more"), the relationship "Has" from `Run` ("exactly one") to `Submit` ("zero or more"), the relationship "Checks again" from `Evaluation` ("zero or one") to `Submit` ("exactly one"), and the relationship "Proves the settings of" from `Preflight` ("zero or one") to `Run` ("exactly one").

#### Scenario: A change adds an entity to the run folder

- **WHEN** a change adds a kind of record to the run folder
- **THEN** the entity diagram of the run folder shows the new entity, its keys, and its relationships

#### Scenario: The submits

- **WHEN** a person reads the entity diagram of the run folder
- **THEN** it shows `Submit` with its keys and the relationship "Has"

#### Scenario: The evaluation

- **WHEN** a person reads the entity diagram of the run folder
- **THEN** it shows `Evaluation` and the relationship "Checks again" to the submit that it checks

#### Scenario: The preflight

- **WHEN** a person reads the entity diagram of the run folder
- **THEN** it shows `Preflight` and the relationship "Proves the settings of" to the run
