# Spec Delta

## MODIFIED Requirements

### Requirement: The container diagram of the runtime units

The architecture document SHALL hold a C4 container diagram of Wishem, in `nodejs/wishem/docs/architecture/containers-light.svg` and `containers-dark.svg`. The diagram SHALL show each runtime unit of Wishem (each process, page, and application), each store of persisted data, and each runtime relationship between them. No library package SHALL be a container. Each card SHALL name the package that holds the unit.

#### Scenario: A change adds a runtime unit

- **WHEN** a change adds a process, a page, an application, or a store of persisted data
- **THEN** the container diagram shows the new container and its runtime relationships

#### Scenario: A change adds a library package

- **WHEN** a change adds a package that other packages depend on, and the package runs only inside other containers
- **THEN** the container diagram does not show the package, and the package dependency view shows it

#### Scenario: A change moves a relationship

- **WHEN** a change makes a container get its data from a different container
- **THEN** the container diagram shows the relationship between the new pair of containers

#### Scenario: A relationship is an import

- **WHEN** a container imports a value of a package of Wishem
- **THEN** the container diagram shows no relationship for the import, and the row of the container in the table names the package

#### Scenario: The table names the packages of a container

- **WHEN** the code of a package runs in a container, as `construct-manager` runs in the workbench process
- **THEN** the row of the container in the table of the containers names the package

#### Scenario: A change alters the protocol between two containers

- **WHEN** a change makes the page connect to the workbench process through a link on a WebSocket
- **THEN** the container diagram labels that relationship with the link and its technology

#### Scenario: A change makes a process write a store

- **WHEN** a change makes the workbench process write the model folder
- **THEN** the relationship between the process and the model folder says that the process writes it

#### Scenario: The workbench process mounts a product

- **WHEN** the workbench process keeps the model of a mounted product in a product folder
- **THEN** the container diagram shows the product model folder as a store of JSON files and asset files, a relationship from the workbench process to it with the label "Reads, watches, and writes [file system]", and a relationship from the designer to it with the label "Edits files [text editor, image editor]"

#### Scenario: A product construct serves its link from the workbench process

- **WHEN** a renderer in a different process opens the link of a product construct at `/constructs/<id>/link` of the address of the page
- **THEN** the container diagram shows that the workbench process passes the link to the product construct process

#### Scenario: A product construct runs in a process of its own

- **WHEN** the construct manager of the workbench process starts each product construct in a Node.js child process, and reaches its hub through a link on the IPC channel
- **THEN** the container diagram shows the product construct process as a Node.js container, a relationship from the workbench process to it with the label "Starts, stops, reaches the hub, and gives bytes [child process, link and bytes over IPC]", and a relationship from the workbench process to it with the label "Passes the links of the product constructs [WebSocket]", and the table row of the workbench process does not say that it runs the product constructs

#### Scenario: The wishem command runs a construct with no page

- **WHEN** the `start` script of `@thrashplay/wishem-workbench` runs the `wishem` command of `@thrashplay/wishem-command`
- **THEN** the container diagram shows the Wishem command process as a Node.js container, a relationship from the designer to it, and relationships from it to the model folder and to the product model folder with the label "Reads, watches, and writes [file system]", and the row of the Wishem command process in the table names the package `command` (bin `wishem`)

#### Scenario: The wishem command runs the product constructs

- **WHEN** the `wishem` command runs with `--product`, and its construct manager starts each product construct in a product construct process
- **THEN** the container diagram shows a relationship from the Wishem command process to the product construct process with the label "Starts, stops, reaches the hub, and gives bytes [child process, link and bytes over IPC]", and the row of the Wishem command process names the packages `construct-manager` and `host-nodejs`

#### Scenario: The PixiJS process serves the PixiJS page

- **WHEN** the `start` script of `@thrashplay/wishem-pixi-page` runs only the page server of the PixiJS page, and passes the WebSocket at `/link` to the sample construct process
- **THEN** the container diagram shows the PixiJS process as a Node.js container, relationships from the designer to the PixiJS process and to the PixiJS page, relationships from the PixiJS page to the PixiJS process with the labels "Gets page code and bytes [HTTP]" and "Connects to the hub [WebSocket link]", and a relationship from the PixiJS process to the sample construct process with the label "Passes the link and bytes [WebSocket, HTTP]"

#### Scenario: The sample construct process runs the sample product

- **WHEN** the `construct` script of `@thrashplay/wishem-three-renderers` runs the sample construct in a Node.js process
- **THEN** the container diagram shows the sample construct process as a Node.js container, a relationship from the designer to it, and a relationship from it to the product model folder with the label "Reads [file system]"

#### Scenario: The React page draws the sample construct

- **WHEN** the `react-page` script of `@thrashplay/wishem-three-renderers` runs the page server of the React page
- **THEN** the container diagram shows the React page server as a Node.js container and the React page as a container in a web browser, relationships from the designer to both, relationships from the React page to the React page server with the labels "Gets page code and bytes [HTTP]" and "Connects to the hub [WebSocket link]", and a relationship from the React page server to the sample construct process with the label "Passes the link and bytes [WebSocket, HTTP]"

#### Scenario: The Godot application connects to the sample construct through the Godot runner

- **WHEN** the `godot` script of `@thrashplay/wishem-renderer-godot` starts the Godot application in Docker and carries the bytes of its link to the sample construct process
- **THEN** the container diagram shows the Godot runner as a Node.js container and the Godot application as a Godot container, a relationship from the designer to the Godot runner, a relationship from the Godot runner to the Godot application with the label "Starts and copies the screenshots [Docker]", a relationship from the Godot application to the Godot runner with the label "Connects to the hub [WebSocket link]", and a relationship from the Godot runner to the sample construct process with the label "Carries the link [TCP]"

#### Scenario: The wishem command builds a product

- **WHEN** the designer runs `wishem build`, and an end user runs `node run.mjs` in the product build, which starts the construct process `construct.mjs`
- **THEN** the container diagram shows the product build as a store of files, a relationship from the Wishem command process to it with the label "Writes [file system]", the product process (`run.mjs`) and the construct process (`construct.mjs`) as Node.js containers, a relationship from the product process to the construct process with the label "Starts and stops [child process, IPC]", a relationship from the construct process to the product build with the label "Reads [file system]", the product page as a container in a web browser with the relationships "Gets page code and bytes [HTTP]" and "Connects to the hub [WebSocket link]" to the construct process, the Godot application of the build as a Godot container with a relationship "Connects to the hub [WebSocket link]" to the construct process, a relationship from the product process to it with the label "Starts [child process]", and relationships from the end user to the product process, the product page, and the Godot application of the build

#### Scenario: The archive writer writes the workbench archive

- **WHEN** a person runs the archive writer of `@thrashplay/wishem`, and the designer installs the archive
- **THEN** the container diagram shows the archive writer as a Node.js container, the workbench archive as a store of files, a relationship from the archive writer to the workbench archive with the label "Writes [file system]", and a relationship from the designer to the workbench archive with the label "Installs [npm]"

#### Scenario: The release-assets script builds the sample product

- **WHEN** the `release-assets` script of `@thrashplay/wishem` writes the workbench archive and runs `wishem build` for the sample product build
- **THEN** the container diagram shows a relationship from the archive writer to the Wishem command process with the label "Starts [child process]", and the row of the archive writer in the table names `scripts/write-archive.ts`, `scripts/release-assets.ts`, and the job `release-assets` of the CI run of `main`

#### Scenario: The designer starts the workbench of a project

- **WHEN** the designer runs `wishem workbench` or `wishem new` of an installed workbench
- **THEN** the row of the workbench process in the table names `workbench-archive` (`wishem workbench`), and the row of the Wishem command process names `workbench-archive` (`wishem new`) and says that `wishem new` writes the model folder and the product model folder of a new project

#### Scenario: A product construct process watches the product scripts

- **WHEN** each product construct process loads the scripts of the product scripts folder at its start and again when a file of a script changes, the check process loads the folder before a start, `wishem build` reads the folder to bundle the scripts, and the designer edits the scripts
- **THEN** the container diagram shows the product scripts folder as a store of `.ts` and JSON files, a relationship from the designer to it with the label "Edits files [text editor]", a relationship from the product construct process to it with the label "Reads and watches [file system]", a relationship from the check process to it with the label "Reads [file system]", a relationship from the Wishem command process to it with the label "Reads [file system]", and a relationship from the workbench process to it with the label "Reads, watches, and writes [file system]"

#### Scenario: The workbench process starts a workbench script process

- **WHEN** the `start` script of `workbench-app` starts the workbench script process as a Node.js child process of the workbench process, and the process loads the scripts folder of the workbench
- **THEN** the container diagram shows the workbench script process as a Node.js container, a relationship from the workbench process to it with the label "Starts, stops, and calls the handlers [child process, IPC]", the workbench scripts folder as a store of `.ts` and JSON files, a relationship from the workbench script process to it with the label "Reads and watches [file system]", a relationship from the workbench process to it with the label "Reads, watches, and writes [file system]", a relationship from the designer to it with the label "Edits files [text editor]", a relationship from the reaper to the workbench script process with the label "Kills [SIGKILL]", and the table row of the workbench process says that it never loads a workbench script

#### Scenario: The workbench script process has no link

- **WHEN** a person reads the container diagram for the workbench script process
- **THEN** the diagram shows no relationship from a page or a renderer to the workbench script process, and the table row says that the process serves no link and runs with the permission model of Node.js

#### Scenario: The storage subsystems keep the hidden byte stores

- **WHEN** the storage subsystem of each model folder keeps the bytes of each hash in `.wishem/blobs/`, a local cache
- **THEN** the container diagram shows the hidden byte stores as a store of files by content hash and a local cache, a relationship from the workbench process to it with the label "Reads and writes [file system]", a relationship from the Wishem command process to it with the same label, and no relationship from the designer to it, the rows of the model folder and of the product model folder name `assets/`, the row of the product build says that it holds `model/assets/` and `bytes.json` and no `.wishem/`, and no relationship from a product construct process, the check process, a reaper, or the construct process of a build to it

#### Scenario: A page that gets bytes

- **WHEN** the workbench process answers `/bytes/<hash>` and `/constructs/<id>/bytes/<hash>` for the page
- **THEN** the container diagram shows the relationship "Gets page code and bytes, sends imported files [HTTP]" from the page to the workbench process

#### Scenario: A page that imports files

- **WHEN** the page of the workbench posts a file to `/import` of the workbench process
- **THEN** the container diagram shows the relationship "Gets page code and bytes, sends imported files [HTTP]" from the page to the workbench process, a relationship from the designer to the page that names the import of files, and the row of the workbench process names `POST /import`

#### Scenario: The code storage keeps the views folders

- **WHEN** the code storage of the workbench process keeps the views folder of the workbench and the product views folder in agreement with the state
- **THEN** the container diagram shows the views folders as one store of `.tsx` and JSON files, a relationship from the workbench process to it with the label "Reads, watches, and writes [file system]", a relationship from the Wishem command process to it with the label "Reads [file system]", and a relationship from the designer to it with the label "Edits files [text editor]"

### Requirement: The diagrams show the tool server

The component diagram of the workbench process SHALL show the tool server as a component inside the process boundary, its relationships to the workbench construct, to the folders of the views and the scripts, and to the guide and the system prompt, and an MCP client outside the boundary. The container diagram SHALL say that the workbench process serves the tool server on `127.0.0.1`, and that it reads the product scripts folder. The package dependency view SHALL show the package `agent`.

#### Scenario: The component diagram

- **WHEN** the start script starts the tool server, and a client of a wish session reads and changes the model through it
- **THEN** the component diagram shows the tool server inside the process boundary, a relationship from the MCP client to the tool server with the label "Calls the tools [MCP, Streamable HTTP on 127.0.0.1, bearer token]", a relationship from the tool server to the workbench construct for the reads and the inputs, and a relationship from the tool server to the views, the scripts, and the guide that it reads

#### Scenario: The container diagram

- **WHEN** a person reads the element of the workbench process in the container diagram and its text
- **THEN** the text says that the process serves the tool server of the agent on `127.0.0.1`, the table of the containers names the package `agent`, and the diagram shows a relationship from the workbench process to the product scripts folder with the label "Reads, watches, and writes [file system]"

#### Scenario: The package dependency view

- **WHEN** a person runs `render.mjs` after the package `agent` is added
- **THEN** the view shows `agent` in the layer "Hosts, renderers, and products", with arrows to `core`, `hub`, `renderer-react`, and `scripts`, and an arrow from `workbench-app` to `agent`

## ADDED Requirements

### Requirement: The diagrams show the code storage

The component diagram of the workbench process SHALL show the code storages as a component inside the process boundary, with their relationships to the workbench construct, to the files of the code, and to the two model folders. The table of the components SHALL say that a code storage sends a hand edit as an input, writes each change of a code part to the files, moves each file that it overwrites or removes to `.wishem/replaced/` of a model folder, and loads no script.

#### Scenario: The component diagram

- **WHEN** the start script starts the workbench construct with the code folders of the workbench and of the product
- **THEN** the component diagram shows the code storages, a relationship from them to the workbench construct with the label "Send hand edits, read the code", a relationship from them to the views and the scripts with the label "Reads, watches, and writes [file system]", and a relationship from them to the model folder and to the product model folder with the label "Moves replaced files [file system]"

#### Scenario: The replaced files in the entity diagram

- **WHEN** a code storage moves a file to `.wishem/replaced/` of a model folder
- **THEN** the entity diagram of the model folder shows `ReplacedFile` with the primary key `path` and no relationship, and the text of the document says that no program reads or removes it

#### Scenario: The text of the document

- **WHEN** a person reads the architecture document
- **THEN** it says that a rewind of the workbench writes the code files, and never the views of an installed workbench, that the model folders also hold the replaced files, which no program reads and no program removes, and that the link refuses the inputs that change code
