## MODIFIED Requirements

### Requirement: The component diagram of the workbench process

The architecture document SHALL hold a C4 component diagram of the workbench process, in `nodejs/wishem/docs/architecture/components-workbench-process-light.svg` and `components-workbench-process-dark.svg`. The diagram SHALL show the parts of the process, among them the construct, the construct manager, and the launcher of the product construct processes, and their relationships to the page, to the model folders, and to the product construct processes.

#### Scenario: The parts of the workbench process

- **WHEN** the `start` script of `@thrashplay/wishem-workbench-app` starts the workbench process with `--product` and `--product-scripts`
- **THEN** the component diagram shows the start script, the workbench construct, the storage subsystems, the construct manager, the launcher of the product construct processes, the Vite development server, and the generator of the view types inside the process boundary, and the product construct process outside it

#### Scenario: The construct manager runs the product constructs

- **WHEN** the start script attaches the construct manager to the hub of the workbench construct, and the construct manager starts a product construct process with the launcher for each item of the construct list
- **THEN** the component diagram shows a relationship from the construct manager to the workbench construct, a relationship from the construct manager to the launcher, and a relationship from the launcher to the product construct process with the label "Starts, stops, and reaches the hub [child process, link over IPC]"

#### Scenario: A product construct runs the behaviors

- **WHEN** each product construct process loads the product scripts and runs their handlers in its update subsystem
- **THEN** the component diagram shows no update subsystem and no script inside the process boundary, and the table of the components says that the product construct process loads the product scripts

#### Scenario: The start script checks the product code

- **WHEN** the start script checks the product scripts in a child process before the workbench construct starts
- **THEN** the component diagram shows a relationship from the start script to the launcher with the label "Checks the product scripts"

#### Scenario: The page connects through the Vite development server

- **WHEN** the Vite development server serves the page code and passes the WebSocket at `/link` to the workbench construct
- **THEN** the component diagram shows the page outside the process boundary, a relationship from the page to the Vite development server, and a relationship from the Vite development server to the workbench construct

#### Scenario: A change adds a part to the workbench process

- **WHEN** a change adds a part with its own purpose to the workbench process, or removes one
- **THEN** the component diagram shows the parts and their relationships after the change
