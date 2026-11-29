## MODIFIED Requirements

### Requirement: The entity diagram of the model folder

The architecture document SHALL hold an entity diagram of the model folder, in `nodejs/wishem/docs/architecture/entities-model-folder-light.svg` and `entities-model-folder-dark.svg`. The diagram SHALL show each entity of the model folder, its keys, and each relationship with its cardinality. The diagram SHALL apply to each model folder: the model folder of the workbench and the product folder have the same entities.

#### Scenario: A change adds an entity to the model folder

- **WHEN** a change adds a kind of record to the model folder, such as a relation between entities
- **THEN** the entity diagram shows the new entity, its keys, and its relationships

#### Scenario: A second model folder with the same schema

- **WHEN** a change adds a store of persisted data that has the layout of a model folder, such as the product folder
- **THEN** the architecture document says that the entity diagram applies to that store, and no second entity diagram exists

#### Scenario: A field value refers to an entity

- **WHEN** a field of the type `reference` holds the ID of an entity, or a field of the type `reference-list` holds a list of entity IDs
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Entity` with the label "Refers to", with the mark "zero or more" at `Entity`, and the mark "zero or more" at `FieldValue`

#### Scenario: A component has an ID of its own

- **WHEN** a component of an entity has an ID with the prefix `c_`, a component type, the flag `enabled`, and a position in the list of its entity, and an entity can have more than one component of one type
- **THEN** the entity diagram shows `Component` with the primary key `id`, the foreign keys `Entity.id` and `ComponentTypeDefinition.id`, and `FieldValue` with the keys `Component.id` and `FieldDefinition.id`, and the text of the document gives the order and the flag `enabled` of an entity and of a component

#### Scenario: An asset has components

- **WHEN** the model folder holds assets, and each component is in the list of one entity or of one asset
- **THEN** the entity diagram shows `Asset` with the primary key `id`, a relationship from `Asset` to `Component` with the mark "zero or one" at `Asset` and "zero or more" at `Component`, the same marks for the relationship from `Entity` to `Component`, and the foreign key `Asset.id` of `Component`

#### Scenario: A field value refers to an asset

- **WHEN** a field of the type `asset` holds the ID of an asset
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Asset` with the label "Uses", with the mark "zero or one" at `Asset`, and the mark "zero or more" at `FieldValue`, and the text of the document says that a `bytes` value is a content hash, that a `bytes` value of an asset has an asset file, and that the bytes of each hash are in the hidden byte store

#### Scenario: An asset file holds the current bytes of a value

- **WHEN** the storage subsystem keeps the current bytes of each `bytes` value of an asset as a file in `assets/`, and values with the same hash share one file
- **THEN** the entity diagram shows `AssetFile` with the primary key `path` and the key `hash`, and a relationship from `AssetFile` to `FieldValue` with the label "Holds the bytes of", with the mark "one or more" at `FieldValue` and the mark "zero or one" at `AssetFile`, and the text of the document says that the map `asset-files.json` ties a file to each value, and that the start compares the hash of its bytes with the value in `state.json`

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
- **THEN** the container diagram shows the product construct process as a Node.js container, a relationship from the workbench process to it with the label "Starts, stops, and reaches the hub [child process, link over IPC]", and a relationship from the workbench process to it with the label "Passes the links of the product constructs [WebSocket]", and the table row of the workbench process does not say that it runs the product constructs

#### Scenario: The wishem command runs a construct with no page

- **WHEN** the `start` script of `@thrashplay/wishem-workbench` runs the `wishem` command of `@thrashplay/wishem-command`
- **THEN** the container diagram shows the Wishem command process as a Node.js container, a relationship from the designer to it, and relationships from it to the model folder and to the product model folder with the label "Reads, watches, and writes [file system]", and the row of the Wishem command process in the table names the package `command` (bin `wishem`)

#### Scenario: The wishem command runs the product constructs

- **WHEN** the `wishem` command runs with `--product`, and its construct manager starts each product construct in a product construct process
- **THEN** the container diagram shows a relationship from the Wishem command process to the product construct process with the label "Starts, stops, and reaches the hub [child process, link over IPC]", and the row of the Wishem command process names the packages `construct-manager` and `host-nodejs`

#### Scenario: The PixiJS process serves the PixiJS page

- **WHEN** the `start` script of `@thrashplay/wishem-pixi-page` runs only the page server of the PixiJS page, and passes the WebSocket at `/link` to the sample construct process
- **THEN** the container diagram shows the PixiJS process as a Node.js container, relationships from the designer to the PixiJS process and to the PixiJS page, relationships from the PixiJS page to the PixiJS process with the labels "Gets page code [HTTP]" and "Connects to the hub [WebSocket link]", and a relationship from the PixiJS process to the sample construct process with the label "Passes the link [WebSocket]"

#### Scenario: The sample construct process runs the sample product

- **WHEN** the `construct` script of `@thrashplay/wishem-three-renderers` runs the sample construct in a Node.js process
- **THEN** the container diagram shows the sample construct process as a Node.js container, a relationship from the designer to it, and a relationship from it to the product model folder with the label "Reads [file system]"

#### Scenario: The React page draws the sample construct

- **WHEN** the `react-page` script of `@thrashplay/wishem-three-renderers` runs the page server of the React page
- **THEN** the container diagram shows the React page server as a Node.js container and the React page as a container in a web browser, relationships from the designer to both, relationships from the React page to the React page server with the labels "Gets page code [HTTP]" and "Connects to the hub [WebSocket link]", and a relationship from the React page server to the sample construct process with the label "Passes the link [WebSocket]"

#### Scenario: The Godot application connects to the sample construct through the Godot runner

- **WHEN** the `godot` script of `@thrashplay/wishem-renderer-godot` starts the Godot application in Docker and carries the bytes of its link to the sample construct process
- **THEN** the container diagram shows the Godot runner as a Node.js container and the Godot application as a Godot container, a relationship from the designer to the Godot runner, a relationship from the Godot runner to the Godot application with the label "Starts and copies the screenshots [Docker]", a relationship from the Godot application to the Godot runner with the label "Connects to the hub [WebSocket link]", and a relationship from the Godot runner to the sample construct process with the label "Carries the link [TCP]"

#### Scenario: The wishem command builds a product

- **WHEN** the designer runs `wishem build`, and an end user runs `node run.mjs` in the product build, which starts the construct process `construct.mjs`
- **THEN** the container diagram shows the product build as a store of files, a relationship from the Wishem command process to it with the label "Writes [file system]", the product process (`run.mjs`) and the construct process (`construct.mjs`) as Node.js containers, a relationship from the product process to the construct process with the label "Starts and stops [child process, IPC]", a relationship from the construct process to the product build with the label "Reads [file system]", the product page as a container in a web browser with the relationships "Gets page code [HTTP]" and "Connects to the hub [WebSocket link]" to the construct process, the Godot application of the build as a Godot container with a relationship "Connects to the hub [WebSocket link]" to the construct process, a relationship from the product process to it with the label "Starts [child process]", and relationships from the end user to the product process, the product page, and the Godot application of the build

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
- **THEN** the container diagram shows the product scripts folder as a store of `.ts` and JSON files, a relationship from the designer to it with the label "Edits files [text editor]", a relationship from the product construct process to it with the label "Reads and watches [file system]", a relationship from the check process to it with the label "Reads [file system]", a relationship from the Wishem command process to it with the label "Reads [file system]", and a relationship from the workbench process to it with the label "Reads [file system]"

#### Scenario: The workbench process starts a workbench script process

- **WHEN** the `start` script of `workbench-app` starts the workbench script process as a Node.js child process of the workbench process, and the process loads the scripts folder of the workbench
- **THEN** the container diagram shows the workbench script process as a Node.js container, a relationship from the workbench process to it with the label "Starts, stops, and calls the handlers [child process, IPC]", the workbench scripts folder as a store of `.ts` and JSON files, a relationship from the workbench script process to it with the label "Reads and watches [file system]", a relationship from the designer to it with the label "Edits files [text editor]", a relationship from the reaper to the workbench script process with the label "Kills [SIGKILL]", and the table row of the workbench process says that it never loads a workbench script

#### Scenario: The workbench script process has no link

- **WHEN** a person reads the container diagram for the workbench script process
- **THEN** the diagram shows no relationship from a page or a renderer to the workbench script process, and the table row says that the process serves no link and runs with the permission model of Node.js

#### Scenario: The storage subsystems keep the hidden byte stores

- **WHEN** the storage subsystem of each model folder keeps the bytes of each hash in `.wishem/blobs/`, a local cache
- **THEN** the container diagram shows the hidden byte stores as a store of files by content hash and a local cache, a relationship from the workbench process to it with the label "Reads and writes [file system]", a relationship from the Wishem command process to it with the same label, and no relationship from the designer to it, the rows of the model folder and of the product model folder name `assets/`, the row of the product build says that it holds `model/assets/` and `bytes.json` and no `.wishem/`, and no relationship from a product construct process, the check process, a reaper, or the construct process of a build to it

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

#### Scenario: The script host runs the workbench scripts

- **WHEN** the start script starts the workbench script process through the script host, and the workbench construct holds the update proxy that calls it through the script bridge
- **THEN** the component diagram shows the script host and the script bridge inside the process boundary, a relationship from the start script to the script host, a relationship from the workbench construct to the script bridge with the label "Calls once for each input [synchronous]", a relationship from the script host to the workbench script process outside the boundary with the label "Starts, stops, and calls the handlers [child process, IPC]", and the table of the components says that the workbench process never loads a workbench script

#### Scenario: The scripts port feeds the construct

- **WHEN** the start script attaches the scripts port to the hub of the workbench construct
- **THEN** the component diagram shows a relationship from the script host to the workbench construct with the label "Sends the start and reload inputs"

#### Scenario: The storage subsystems keep the bytes

- **WHEN** each storage subsystem writes the bytes of its model folder to its hidden byte store and gives `put` and `read` through `Construct.bytes`
- **THEN** the component diagram shows the hidden byte stores outside the process boundary, a relationship from the storage subsystems to them with the label "Reads and writes [file system]", and the row of the workbench construct names the byte indexes `bytes` and `product-bytes`

## ADDED Requirements

### Requirement: The entity diagram of the hidden byte store

The architecture document SHALL hold an entity diagram of the hidden byte store, in `nodejs/wishem/docs/architecture/entities-byte-store-light.svg` and `entities-byte-store-dark.svg`. The diagram SHALL show each entity of the hidden byte store, its keys, and each relationship with its cardinality. It SHALL apply to the hidden byte store of each model folder.

#### Scenario: The bytes

- **WHEN** the hidden byte store holds the files `blobs/<hash>`
- **THEN** the entity diagram shows `Bytes` with the primary key `hash`, and the text of the document says that a `bytes` value names one `Bytes` record by its hash, that the hidden byte store is a local cache that the `.gitignore` of a project of `wishem new` ignores, and that a start needs no file of it

#### Scenario: A change adds an entity to the hidden byte store

- **WHEN** a change adds a kind of record to the hidden byte store
- **THEN** the entity diagram of the hidden byte store shows the new entity, its keys, and its relationships

#### Scenario: The byte index is not in the diagram

- **WHEN** the byte index is a part of the joined state, and no file holds it
- **THEN** the entity diagram of the hidden byte store shows no entity for the byte index
