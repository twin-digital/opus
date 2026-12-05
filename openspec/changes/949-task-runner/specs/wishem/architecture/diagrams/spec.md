# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the task processes and the services that a task calls

The system context diagram and the container diagram SHALL show the external system "Network service". Each relationship to it SHALL have the label "Calls the service of a task [HTTP, HTTPS]". The container diagram SHALL show the containers "Task process" and "Task process of a build", and only they SHALL have a relationship to "Network service".

#### Scenario: The context diagram

- **WHEN** a person reads the system context diagram
- **THEN** it shows "Network service" as an external system, and its description names "Network service" in the list of the external systems that Wishem connects to

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram
- **THEN** it shows a relationship from the workbench process to the task process with the label "Starts, stops, and sends the tasks and bytes [child process, IPC]", a relationship from the product process to the task process of a build with the same label, a relationship from the product process to the construct process with the label "Starts and relays the tasks [child process, IPC]", two relationships to "Network service", and a relationship "Reads [file system]" from each task process to its scripts, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The container descriptions

- **WHEN** a person reads the description and the alt text of the container diagram and the table rows of the workbench script process, the product construct process, the construct process, the task process, and the task process of a build
- **THEN** the row of each task process says that it runs the tasks with `--allow-net`, serves no link, and has no connection to the hub, and the row of the workbench script process says that it has no network

### Requirement: The component diagram of the workbench process shows the task process

The component diagram of the workbench process SHALL show the task process outside the process boundary and its relationships to the script host and to the launcher. The list "The specifications" of the architecture document SHALL name `wishem/update/tasks`.

#### Scenario: The component diagram of the workbench process

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** it shows the task process outside the boundary, a relationship from the script host to it with the label "Starts, stops, and sends the tasks [child process, IPC]", a relationship from the launcher to it with the label "Starts, stops, and relays the tasks [child process, IPC]", a relationship from the script host to the storage subsystems with the label "Keeps the bytes of a task", and a relationship from the launcher to the hidden byte stores with the label "Writes the bytes of a product task [file system]", and the rows of the script host and the launcher name the task runner and the task process
