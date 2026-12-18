# wishem/architecture/diagrams Specification

## Purpose

Names each diagram of the architecture document of Wishem, so that a change to the architecture or to the data of a store must also change the diagram that shows it. The diagrams follow `docs/diagrams.md`.

## Requirements

### Requirement: The system context diagram

The architecture document SHALL hold a C4 system context diagram of Wishem, in `nodejs/wishem/docs/architecture/context-light.svg` and `context-dark.svg`. The diagram SHALL show each kind of person who uses Wishem, and each external system that Wishem connects to.

#### Scenario: A change adds an external system

- **WHEN** a change makes Wishem connect to an external system
- **THEN** the system context diagram shows the external system and the relationship

#### Scenario: A change adds a kind of person

- **WHEN** a change adds a kind of person who uses Wishem, such as an agent
- **THEN** the system context diagram shows that person and the relationship

#### Scenario: An end user runs a product build

- **WHEN** a change makes a product build that an end user runs with no workbench
- **THEN** the system context diagram shows the end user as a person, with a relationship to Wishem with the label "Runs a product build and looks at it [terminal, web browser, Godot]"

#### Scenario: A designer installs the workbench

- **WHEN** a change makes the designer install the workbench from an archive on a GitHub release, and npm gets the third-party packages from the npm registry
- **THEN** the system context diagram shows "GitHub releases" and "npm registry" as external systems, a relationship from the designer to "GitHub releases" with the label "Downloads the workbench archive [npm, HTTPS]", and a relationship from the designer to "npm registry" with the label "Gets the third-party packages [npm, HTTPS]"

#### Scenario: The workbench installs the packages of a project

- **WHEN** a change makes the workbench run pnpm, which gets the packages of a project from the npm registry
- **THEN** the system context diagram shows a relationship from Wishem to "npm registry" with the label "Gets the packages of a project [pnpm, HTTPS]"

### Requirement: The dynamic diagram of the path of a change

The architecture document SHALL hold a C4 dynamic diagram of the primary path of Wishem, in `nodejs/wishem/docs/architecture/dynamic-change-light.svg` and `dynamic-change-dark.svg`. The primary path is the path from a change to the model to a new picture. The diagram SHALL number each relationship in the order of the flow.

#### Scenario: A change adds a step to the path

- **WHEN** a change puts a container between the model folder and the page on the path of a change
- **THEN** the dynamic diagram shows the container and gives its relationships their numbers

#### Scenario: A change alters the transport of a step

- **WHEN** a change makes the workbench process send the changed parts to the page on a link
- **THEN** the step from the process to the page names what the process sends and the technology

### Requirement: The component diagram of the page

The architecture document SHALL hold a C4 component diagram of the page of the workbench, in `nodejs/wishem/docs/architecture/components-page-light.svg` and `components-page-dark.svg`. The diagram SHALL show the parts of the HTML renderer and how a view gets to the renderer.

#### Scenario: A change alters how a view gets to the renderer

- **WHEN** a change adds a part between the view files and the renderer, or removes one
- **THEN** the component diagram shows the parts and their relationships after the change

#### Scenario: A change replaces the client of the page

- **WHEN** a change replaces the part of the page that gets the model from the workbench process
- **THEN** the component diagram shows the new part, its technology, and its relationship to the process

#### Scenario: The renderer reads through a port

- **WHEN** the client of the hub gives the port of each link, and the renderer and the table of views come from `@thrashplay/wishem-renderer-react`
- **THEN** the component diagram shows that the renderer reads the part `store` through the port, and its technology lines name `renderer-react` for the renderer and the table of views

#### Scenario: A view sends an input

- **WHEN** a view sends an input through the prop `wishem`, and the renderer sends it through the input port that the client of the hub gives
- **THEN** the component diagram shows a relationship from the views to the renderer with the label "Send inputs, read assets [wishem]", and the relationship from the renderer to the client of the hub says that the renderer reads and sends through the ports

#### Scenario: A tool of the page reads a different part

- **WHEN** the product panel reads the part `product` through the output port and sends `product/set-field`, `product/clear-field`, `product/set-entity-enabled`, and `product/set-component-enabled` through the input port
- **THEN** the component diagram shows the product panel as a component with its relationship to the client of the hub, which names the field inputs and the inputs of the flag `enabled`, and its relationship to the catalog

#### Scenario: The product panel reads the model of its select

- **WHEN** the product panel reads the part `product` or the part `store`, as the select `Model` gives, and sends the field inputs and the inputs of the flag `enabled` to the store of that part (`product/<operation>` or `store/<operation>`)
- **THEN** the relationship from the product panel to the client of the hub names the parts `product` and `store`, and the text and the alt text of the document say that the select `Model` gives the part and the store

#### Scenario: A view draws an image

- **WHEN** a view gets the component of an asset and the URL of its bytes through the prop `wishem`, and the renderer gets the URL from the port
- **THEN** the label of the relationship from the views to the renderer names the read of assets, the text of the renderer says that it gives a view the components of assets and the URLs of bytes, and the document says that the browser gets the bytes of an image from the address of the page

#### Scenario: The product panel imports files

- **WHEN** the product panel gets thumbnails with `bytesUrl`, posts files to `/import`, and sends `product/add-asset` through the input port
- **THEN** the component diagram shows a relationship from the product panel to the workbench process with the label "Gets thumbnails, sends imported files [HTTP]", the relationship from the product panel to the client of the hub names `add-asset`, and the row of the product panel names the assets section

#### Scenario: The Packages panel reads the part packages

- **WHEN** the Packages tool reads the parts `packages`, `code`, and `product-code` through the output port, and sends `packages/add`, `packages/remove`, and `packages/install` through the input port
- **THEN** the component diagram shows the Packages panel as a component with its relationship to the client of the hub, which names the three inputs, and its relationship to the catalog, and the text of the page says that the page has eleven components

#### Scenario: The Settings panel reads the secret routes

- **WHEN** the Settings tool gets `GET /@wishem/secrets`, and sends `PUT` and `DELETE` for a secret
- **THEN** the component diagram shows the Settings panel as a component with the relationship to the workbench process "Gets the names, sets and removes secrets [HTTP]" and the relationship to the catalog, the row of the Settings panel says that it never shows a value, the text of the page says that the page has twelve components, and the alt text names the Settings panel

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

- **WHEN** a field of the type `asset` holds the ID of an asset, a field of the type `asset-list` holds a list of asset IDs, or a field of the type `image-list` holds items with a `candidate`
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Asset` with the label "Uses", with the mark "zero or more" at `Asset`, and the mark "zero or more" at `FieldValue`, and the text of the document says that the `candidate` of an item is a use, that a `bytes` value and the image of an item are each a content hash, that the image of an item has no asset file, that a `bytes` value of an asset has an asset file, that the bytes of each hash are in the hidden byte store, that the bytes of an item image and of a `bytes` value of an entity are also in a byte file, and that the model folder of the workbench and the product folder each hold their own assets

#### Scenario: An asset file holds the current bytes of a value

- **WHEN** the storage subsystem keeps the current bytes of each `bytes` value of an asset as a file in `assets/`, and each such value has its own file, also when two values have the same hash
- **THEN** the entity diagram shows `AssetFile` with the primary key `path` and the key `hash`, and a relationship from `AssetFile` to `FieldValue` with the label "Holds the bytes of", with the mark "exactly one" at `FieldValue` and the mark "zero or one" at `AssetFile`, and the text of the document says that the map `asset-files.json` ties each value to its own file, that two values with the same hash have two files with equal bytes, and that the start compares the hash of its bytes with the value in `state.json`

#### Scenario: A field value names a component

- **WHEN** a field of the type `component` holds the ID of a component
- **THEN** the entity diagram shows a relationship from `FieldValue` to `Component` with the label "Names", with the mark "zero or one" at `Component`, and the mark "zero or more" at `FieldValue`, and the text of the document says that the component can be in the product folder for a value of the workbench folder, and that a value that names no component stays in the folder with a warning

#### Scenario: A byte file holds the bytes of a value with no asset file

- **WHEN** the storage subsystem keeps the bytes of each item image and of each `bytes` value of an entity as a file in `bytes/`, named by the hash, and values with the same hash share one file
- **THEN** the entity diagram shows `ByteFile` with the primary key `hash`, and a relationship from `ByteFile` to `FieldValue` with the label "Holds the bytes of", with the mark "one or more" at `FieldValue` and the mark "zero or one" at `ByteFile`, and the text of the document says that git keeps `bytes/`, that the file holds only the hashes that the current model needs, and that no person edits it

### Requirement: Each diagram is written by the render script

Each diagram of the architecture document SHALL be written by `nodejs/wishem/docs/architecture/render.mjs` from one description, with one file for the light theme and one file for the dark theme. A second run of the script SHALL change no file. With the option `--check`, the script SHALL write no file, and SHALL end with exit code 1 when a file differs from its output.

#### Scenario: The script runs two times

- **WHEN** a person runs `node nodejs/wishem/docs/architecture/render.mjs` two times
- **THEN** the second run changes no file

#### Scenario: A diagram file is out of date

- **WHEN** an SVG file of the architecture document differs from the output of the script, and a person runs `node nodejs/wishem/docs/architecture/render.mjs --check`
- **THEN** the script writes no file, prints the name of each file that differs, and ends with exit code 1

#### Scenario: Each diagram file is current

- **WHEN** each SVG file is equal to the output of the script, and a person runs the script with `--check`
- **THEN** the script ends with exit code 0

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

#### Scenario: The pnpm process installs the packages of a project

- **WHEN** `wishem workbench` runs the pinned pnpm at the start, and the package storage runs it again after a change of the packages
- **THEN** the container diagram shows the container "pnpm process" (Container: Node.js, package `pnpm`), the store "Project packages" (Container: files), a relationship from the workbench process to the pnpm process with the label "Starts at the start and after a change of the packages [child process]", a relationship from the pnpm process to the project packages with the label "Installs [file system]", and a relationship from the pnpm process to "npm registry" with the label "Gets the packages [HTTPS]"

#### Scenario: The workbench process keeps the package files

- **WHEN** the package storage of the workbench process reads, watches, and writes `pnpm-lock.yaml`, `workbench/package.json`, and `product/package.json`
- **THEN** the container diagram shows a relationship from the workbench process to the project packages with the label "Reads, watches, and writes the package files [file system]", and a relationship from the designer to the project packages with the label "Edits package.json [text editor]"

#### Scenario: A script process imports the packages of its side

- **WHEN** a script of a project imports a package of its side
- **THEN** the container diagram shows a relationship from the workbench script process, the product construct process, and the check process to the project packages with the label "Imports the packages of its side [Node.js import]", and a relationship from the code check process to the project packages with the label "Reads the types [file system]"

#### Scenario: The build bundles the product packages

- **WHEN** `wishem build` bundles the product packages that the product scripts import into `construct.mjs`
- **THEN** the container diagram shows a relationship from the Wishem command process to the project packages with the label "Reads the product packages to bundle them [file system]", and the row of the product build says that `construct.mjs` holds the code of these packages

#### Scenario: The build checks the load of construct.mjs

- **WHEN** `wishem build` starts `construct.mjs --check` of the new build before it writes the archive
- **THEN** the container diagram shows a relationship from the Wishem command process to the construct process with the label "Starts for the load check [child process, IPC]"

### Requirement: The package dependency view

The architecture document SHALL hold a package dependency view (not C4) of Wishem in `packages-light.svg` and `packages-dark.svg`, which `render.mjs` SHALL make from the `package.json` files of `nodejs/wishem/`. The view SHALL show each package in its layer, and one arrow for each Wishem package in the `dependencies` or `peerDependencies` of a package. A card SHALL name the Wishem packages that are only in its `devDependencies`, with no arrow.

#### Scenario: A change adds a dependency

- **WHEN** a change adds `@thrashplay/wishem-clock` to the `dependencies` of `@thrashplay/wishem-renderer-pixi`, and a person runs `render.mjs`
- **THEN** the view shows an arrow from the card of `renderer-pixi` to the card of `clock`

#### Scenario: Each runtime dependency has an arrow

- **WHEN** a person compares the arrows of the view with the `package.json` files of `nodejs/wishem/`
- **THEN** each Wishem package in the `dependencies` or `peerDependencies` of a package of the view has exactly one arrow from that package, and the view has no other arrow

#### Scenario: A development dependency

- **WHEN** a package has a Wishem package in `devDependencies` only, as `host-nodejs` has `clock`
- **THEN** the card of the package names it in the line of the packages that it tests with, and the view shows no arrow from the package to it

#### Scenario: A peer dependency

- **WHEN** a package has a Wishem package in `peerDependencies`
- **THEN** the view shows an arrow from the card of the package to the card of the peer dependency

#### Scenario: A package with no Wishem dependency

- **WHEN** a package depends on no other package of Wishem, as `hub`
- **THEN** no arrow starts at its card

#### Scenario: The table of the packages

- **WHEN** a person reads the section of the package dependency view in the architecture document
- **THEN** a table has one row for each package of the view, with its name, its layer, and its responsibility

### Requirement: The routes of the arrows

Each arrow of the package dependency view SHALL go down, from the bottom edge of the card of the package to the top edge of the card of the dependency. No arrow SHALL cross a card or the label of a layer. No two arrows SHALL share a line.

#### Scenario: A dependency in the same layer

- **WHEN** `@thrashplay/wishem-update` uses `@thrashplay/wishem-core`, and the two packages are in one layer
- **THEN** the card of `core` is in a lower row of the band than the card of `update`, and the arrow from `update` to `core` goes down

#### Scenario: An arrow has no free route

- **WHEN** the layout puts a line of an arrow through a card or through the label of a layer, or puts two arrows on one line
- **THEN** the script writes no file, names the arrow, and ends with an error

### Requirement: The layers of the packages

`render.mjs` SHALL hold one ordered list of layers, and each layer SHALL name its packages. Each package of `nodejs/wishem/` SHALL be in exactly one layer. A runtime dependency (`dependencies` or `peerDependencies`) SHALL go to a package in the same layer or a lower layer. The runtime dependencies in one layer SHALL make no cycle. A development dependency can go to any layer.

#### Scenario: A package has no layer

- **WHEN** a change adds a package to `nodejs/wishem/` and adds it to no layer, and a person runs `render.mjs`
- **THEN** the script writes no file, prints that the package has no layer, and ends with exit code 1

#### Scenario: A layer names a package that does not exist

- **WHEN** a layer names a package that has no folder in `nodejs/wishem/`
- **THEN** the script writes no file, prints the name of the package, and ends with exit code 1

#### Scenario: A dependency goes to a higher layer

- **WHEN** `@thrashplay/wishem-hub` gets `@thrashplay/wishem-core` in its `dependencies`, and `core` is in a higher layer than `hub`
- **THEN** the script writes no file, prints the two packages, and ends with exit code 1

#### Scenario: The runtime dependencies in one layer make a cycle

- **WHEN** two packages of one layer use each other in their `dependencies`
- **THEN** the script writes no file, prints the name of the layer, and ends with exit code 1

#### Scenario: A development dependency goes to a higher layer

- **WHEN** `@thrashplay/wishem-construct-manager` has `@thrashplay/wishem-sample-product` in `devDependencies`
- **THEN** the script accepts it, and the card of `construct-manager` names `sample-product` in the line of the packages that it tests with

### Requirement: The check of the architecture document

The tests of `@thrashplay/wishem-docs-check` SHALL run `render.mjs --check`. The check SHALL fail when an SVG file differs from the output of the script, when the layers are not correct, or when the table of the package dependency view has no row for a package. `@thrashplay/wishem-docs-check` SHALL have each other package of `nodejs/wishem/` as a development dependency, so that a change to any of them runs its tests in CI.

#### Scenario: A change alters a dependency and does not render

- **WHEN** a change adds a Wishem dependency to a `package.json` of `nodejs/wishem/` and commits no new `packages-*.svg` file
- **THEN** the tests of `@thrashplay/wishem-docs-check` fail, and the message names `packages-light.svg`

#### Scenario: The table has no row for a package

- **WHEN** the table of the package dependency view has no row for a package of `nodejs/wishem/`
- **THEN** the tests of `@thrashplay/wishem-docs-check` fail, and the message names the package

#### Scenario: A new package is not a development dependency of the check

- **WHEN** a package of `nodejs/wishem/` is not in the `devDependencies` of `@thrashplay/wishem-docs-check`
- **THEN** the tests of `@thrashplay/wishem-docs-check` fail, and the message names the package

#### Scenario: The container diagram shows a package

- **WHEN** `containers-light.svg` holds the text `TypeScript package` or `[import]`
- **THEN** the tests of `@thrashplay/wishem-docs-check` fail

#### Scenario: The architecture document is current

- **WHEN** each SVG file, the layers, and the table agree with the packages
- **THEN** the tests of `@thrashplay/wishem-docs-check` pass

### Requirement: The merge checks run the check

The merge checks of each pull request against `main` SHALL run `node nodejs/wishem/docs/architecture/render.mjs --check`, so that a change to `nodejs/wishem/docs/` alone is also checked.

#### Scenario: A pull request changes only the architecture folder

- **WHEN** a pull request changes `render.mjs` or an SVG file in `nodejs/wishem/docs/architecture/` and changes no package, and an SVG file differs from the output of the script
- **THEN** the merge checks of the pull request fail, and the log names the file

### Requirement: The component diagram of the workbench process

The architecture document SHALL hold a C4 component diagram of the workbench process, in `nodejs/wishem/docs/architecture/components-workbench-process-light.svg` and `components-workbench-process-dark.svg`. The diagram SHALL show the parts of the process, among them the construct, the construct manager, and the launcher of the product construct processes, and their relationships to the page, to the model folders, and to the product construct processes.

#### Scenario: The parts of the workbench process

- **WHEN** the `start` script of `@thrashplay/wishem-workbench-app` starts the workbench process with `--product` and `--product-scripts`
- **THEN** the component diagram shows the start script, the workbench construct, the storage subsystems, the construct manager, the launcher of the product construct processes, the Vite development server, and the generator of the view types inside the process boundary, and the product construct process outside it

#### Scenario: The construct manager runs the product constructs

- **WHEN** the start script attaches the construct manager to the hub of the workbench construct, and the construct manager starts a product construct process with the launcher for each item of the construct list
- **THEN** the component diagram shows a relationship from the construct manager to the workbench construct, a relationship from the construct manager to the launcher, and a relationship from the launcher to the product construct process with the label "Starts, stops, reaches the hub, and gives bytes [child process, link and bytes over IPC]"

#### Scenario: A product construct runs the behaviors

- **WHEN** each product construct process loads the product scripts and runs their handlers in its update subsystem
- **THEN** the component diagram shows no update subsystem and no script inside the process boundary, and the table of the components says that the product construct process loads the product scripts

#### Scenario: The start script checks the product code

- **WHEN** the start script checks the product scripts in a child process before the workbench construct starts
- **THEN** the component diagram shows a relationship from the start script to the launcher with the label "Checks the product scripts"

#### Scenario: The page connects through the Vite development server

- **WHEN** the Vite development server serves the page code and passes the WebSocket at `/link` and the requests for `/bytes/` to the workbench construct
- **THEN** the component diagram shows the page outside the process boundary, a relationship from the page to the Vite development server with the label "Gets page code and bytes, sends imported files [HTTP]", and a relationship from the Vite development server to the workbench construct with the label "Passes the link and bytes [WebSocket, HTTP]", and the row of the Vite development server names the paths `/bytes/<hash>` and `/constructs/<id>/bytes/<hash>`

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

#### Scenario: The import route keeps the bytes

- **WHEN** the Vite development server answers `POST /import` in a plugin of the start script and calls `put` of `Construct.bytes.product`
- **THEN** the component diagram shows a relationship from the Vite development server to the storage subsystems with the label "Keeps imported bytes", and the row of the Vite development server names `POST /import`

### Requirement: The diagrams show the run controls and the stage

The component diagram of the page SHALL show the run controls and the stage as components, the link of the stage to the product construct, and the views of the product. The container diagram SHALL show that the page connects to the product constructs through the workbench process, and that the page draws with the React views of the sample product.

#### Scenario: The component diagram of the page

- **WHEN** the run controls read the part `constructs` and send inputs through the client of the hub, and the stage reads a product construct through its own link
- **THEN** the component diagram shows the run controls with their relationship to the client of the hub, the stage with its relationship "Connects to the product construct [WebSocket link]" to the workbench process, and the views of the product that the stage draws with

#### Scenario: The container diagram

- **WHEN** the page opens a link at `/constructs/<id>/link`, and the workbench process passes it to the product construct
- **THEN** the container diagram shows the relationship from the page to the workbench process for the links of the product constructs, and the row of the sample product names its React views

### Requirement: The diagrams show the tool server

The component diagram of the workbench process SHALL show the tool server as a component inside the process boundary, its relationships to the workbench construct, to the folders of the views and the scripts, and to the guide and the system prompt, and an MCP client outside the boundary. The container diagram SHALL say that the workbench process serves the tool server on `127.0.0.1`, and that it reads the product scripts folder. The package dependency view SHALL show the package `agent`.

#### Scenario: The component diagram

- **WHEN** the start script starts the tool server, and a client of a wish session reads and changes the model through it
- **THEN** the component diagram shows the tool server inside the process boundary, a relationship from the MCP client (the agent process) to the tool server with the label "Calls the tools [MCP, Streamable HTTP on 127.0.0.1, bearer token]", a relationship from the tool server to the workbench construct for the reads and the inputs, and a relationship from the tool server to the views, the scripts, and the guide that it reads

#### Scenario: The container diagram

- **WHEN** a person reads the element of the workbench process in the container diagram and its text
- **THEN** the text says that the process serves the tool server of the agent on `127.0.0.1`, the table of the containers names the package `agent`, and the diagram shows a relationship from the workbench process to the product scripts folder with the label "Reads, watches, and writes [file system]"

#### Scenario: The package dependency view

- **WHEN** a person runs `render.mjs` after the package `agent` is added
- **THEN** the view shows `agent` in the layer "Hosts, renderers, and products", with arrows to `core`, `hub`, `renderer-react`, and `scripts`, and an arrow from `workbench-app` to `agent`

### Requirement: The package dependency view leaves out a package for the version only

The package dependency view SHALL not show a package that depends on the other packages of Wishem only for its version. Such a package SHALL have no card and no arrows. The architecture document SHALL name it below the table of the packages. `@thrashplay/wishem` is such a package.

#### Scenario: The package @thrashplay/wishem

- **WHEN** `@thrashplay/wishem` (the folder `workbench-archive`) has each other Wishem package except `docs-check` in `dependencies` for its version only, and `docs-check` has `@thrashplay/wishem` in `devDependencies`
- **THEN** the view has no card of `workbench-archive` and no arrow from it, the table of the packages has no row of it, a sentence below the table names it, the card of `docs-check` keeps the line "Tests with: each other package", and `render.mjs --check` ends with exit code 0

### Requirement: The names of the packages of Wishem

The name of each package of `nodejs/wishem/` SHALL be `@thrashplay/wishem-<folder>`, except the package in the folder `workbench-archive`, whose name SHALL be `@thrashplay/wishem`. The architecture document SHALL use the folder name of each package as its short name, also for `@thrashplay/wishem` in the container diagram.

#### Scenario: A different name for a folder

- **WHEN** the package in the folder `clock` has the name `@thrashplay/wishem`
- **THEN** the script writes no file, prints `render: the folder clock holds the package @thrashplay/wishem`, and ends with exit code 1

#### Scenario: The short name of @thrashplay/wishem

- **WHEN** a person reads the container diagram
- **THEN** the cards of the archive writer and the workbench archive have the line "Package: workbench-archive"

### Requirement: The entity diagram of the hidden byte store

The architecture document SHALL hold an entity diagram of the hidden byte store, in `nodejs/wishem/docs/architecture/entities-byte-store-light.svg` and `entities-byte-store-dark.svg`. The diagram SHALL show each entity of the hidden byte store, its keys, and each relationship with its cardinality. It SHALL apply to the hidden byte store of each model folder.

#### Scenario: The bytes

- **WHEN** the hidden byte store holds the files `blobs/<hash>`
- **THEN** the entity diagram shows `Bytes` with the primary key `hash`, and the text of the document says that a `bytes` value and the image of an item of an `image-list` value each name one `Bytes` record by its hash, that the hidden byte store is a local cache that the `.gitignore` of a project of `wishem new` ignores, and that a start needs no file of it for a hash that an asset file or a byte file holds

#### Scenario: The states of the pipelines

- **WHEN** the pipeline history keeps the states in `.wishem/pipeline-history.json` of the workbench model folder
- **THEN** the entity diagram shows `PipelineState` with the keys `asset` and `key`, and the relationship that a `PipelineState` record names zero or more `Bytes` records by their hashes, and the text of the document says that the file is local, that it holds at most 50 states of each asset, that only the workbench model folder has it, and that a state can name a hash whose file the store no longer has

#### Scenario: A change adds an entity to the hidden byte store

- **WHEN** a change adds a kind of record to the hidden byte store
- **THEN** the entity diagram of the hidden byte store shows the new entity, its keys, and its relationships

#### Scenario: The byte index is not in the diagram

- **WHEN** the byte index is a part of the joined state, and no file holds it
- **THEN** the entity diagram of the hidden byte store shows no entity for the byte index

### Requirement: The diagrams show the writes through a reference

The description of the component diagram of the workbench process and its table SHALL say that each call to the workbench script process holds the parts `store` and `product`, and that a workbench script writes into the store `product` through a reference. The container diagram and the component diagram SHALL keep their elements and the labels of their relationships.

#### Scenario: The description of the call

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** its description says that the workbench construct calls the script bridge once for each input with the parts `store` and `bytes`, and with a product also `product` and `product-bytes`, and the table row of the workbench script process says that a workbench script reads and writes a component of the product through a reference

#### Scenario: No new relationship

- **WHEN** a person compares the labels of the relationships of the container diagram and of the component diagram of the workbench process with `origin/main`
- **THEN** each label is the same

### Requirement: The diagrams show the code check process

The container diagram and the component diagram of the workbench process SHALL show the code check process outside the boundary of the workbench process, and its relationship to the part that starts it. The container diagram SHALL show that the workbench process reads the workbench scripts folder.

#### Scenario: The code check process in the container diagram

- **WHEN** the tool server starts the code check process for a check of code
- **THEN** the container diagram shows the code check process as a Node.js container, a relationship from the workbench process to it with the label "Starts, stops, and sends code [child process, IPC]", and a relationship from the workbench process to the workbench scripts folder with the label "Reads [file system]", and the table row of the code check process says that its worker thread checks the code, and that it runs no code of the designer, writes no file, and has no network

#### Scenario: The code check process in the component diagram

- **WHEN** a tool of the tool server checks code
- **THEN** the component diagram of the workbench process shows a relationship from the tool server to the code check process with the label "Starts, stops, and sends code [child process, IPC]"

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

### Requirement: The diagrams show the Claude command and the agent subsystem

The context diagram SHALL show the Claude command as an external system. The container diagram SHALL show the agent process (the Claude command) outside Wishem with its reaper. The component diagram of the workbench process SHALL show the agent subsystem.

#### Scenario: The context diagram

- **WHEN** the workbench runs a wish
- **THEN** the context diagram shows "Claude command" as an external system, a relationship from Wishem to it with the label "Runs the agent of a wish [claude -p, child process]", and a relationship from it to Anthropic with the label "Sends the prompts [HTTPS]", and the description of the context names the Claude command among the external systems that Wishem connects to

#### Scenario: The container diagram

- **WHEN** the agent subsystem starts the Claude command
- **THEN** the container diagram shows the agent process, a relationship from the workbench process to it with the label "Starts, stops, and sends the wish [child process, stdin and stdout]", a relationship from it to the workbench process with the label "Calls the tools [MCP, Streamable HTTP on 127.0.0.1, bearer token]", and a reaper of the agent process

#### Scenario: The component diagram

- **WHEN** a wish runs
- **THEN** the component diagram shows the agent subsystem inside the process boundary, with relationships to the workbench construct ("Reads the wishes, sends reports and rewinds"), to the tool server ("Opens and closes wish sessions"), and to the agent process ("Starts and stops [child process]")

### Requirement: The diagrams show the package storage

The component diagram of the workbench process SHALL show the package storage. The table of the components SHALL say that the storage sends a hand edit as an input, writes each change of the part `packages`, copies a replaced hand edit to `.wishem/replaced/`, and runs one install at a time.

#### Scenario: The component diagram

- **WHEN** the workbench runs for a project
- **THEN** the component diagram of the workbench process shows the package storage, a relationship from it to the workbench construct with the label "Sends hand edits and install reports, reads the packages", and a relationship from it to the pnpm process with the label "Runs one install at a time [child process]"

#### Scenario: The text of the document

- **WHEN** a person reads the architecture document
- **THEN** it says that the part `packages` holds the two `package.json` files and the lockfile, that a rewind writes them and installs again, that an install is not an input, and that the link refuses the inputs of the package storage

### Requirement: The diagrams show the package view of the agent

The container diagram SHALL show that the workbench process starts the pnpm process to read the metadata of a package. The component diagram of the workbench process SHALL show that the tool server starts the pnpm process for it, and reads the project packages for the entry points and the types.

#### Scenario: The container diagram

- **WHEN** `addPackage` reads the metadata of a package with `pnpm view`
- **THEN** the container diagram shows a relationship from the workbench process to the pnpm process with the label "Reads the metadata of a package [child process]", and the row of the pnpm process names `pnpm view`

#### Scenario: The component diagram

- **WHEN** `addPackage` reads the metadata and then the types of a package
- **THEN** the component diagram of the workbench process shows a relationship from the tool server to the pnpm process with the label "Reads the metadata of a package [child process]", and a relationship from the tool server to the project packages with the label "Reads the entry points and the types [file system]"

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

### Requirement: The entity diagram of the secret store

The architecture document SHALL hold an entity diagram of the secret store, in `nodejs/wishem/docs/architecture/entities-secret-store-light.svg` and `entities-secret-store-dark.svg`. It SHALL show the entity `Secret` with the primary key `name`. The text next to the diagram SHALL say that the field `value` holds the secret.

#### Scenario: The secrets

- **WHEN** the secret store holds the secrets of a user
- **THEN** the entity diagram shows `Secret`, and the text says that one file holds each secret, that the file is outside each project, and that no model, record, or joined state holds a value

#### Scenario: A change adds an entity to the secret store

- **WHEN** a change adds a kind of record to the secret store
- **THEN** the entity diagram of the secret store shows the new entity, its keys, and its relationships

### Requirement: The diagrams show the views of a project

The component diagram of the page SHALL show the views of the project as a component that loads the sidecars and the view files of the list `/@wishem/workbench-views.json` from the workbench process, and gives them to the table of views. The views of the project SHALL draw with the catalog, and the catalog SHALL name `@thrashplay/wishem-ui`. The table of the workbench process SHALL name the list. The package dependency view SHALL show the package `ui`.

#### Scenario: The page and the views of a project

- **WHEN** a person reads the component diagram of the page
- **THEN** it shows the views of the project, their relationship to the workbench process (`/@wishem/workbench-views.json`, HTTP), their relationship to the table of views, and their relationship to the catalog (`@thrashplay/wishem-ui`)

#### Scenario: The toolkit package in the package view

- **WHEN** a person reads the package dependency view
- **THEN** it shows `ui` in the layer "Hosts, renderers, and products", and the arrow from `workbench-app` to `ui`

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

### Requirement: The entity diagram of the task facts

The architecture document SHALL hold an entity diagram of the task facts, in `nodejs/wishem/docs/architecture/entities-task-facts-light.svg` and `entities-task-facts-dark.svg`. The diagram SHALL show each entity of the file `.wishem/tasks.json` of the model folder of the workbench, its keys, and each relationship with its cardinality.

#### Scenario: The facts of the task results

- **WHEN** the task storage keeps, in `.wishem/tasks.json`, one fact for each component with the field IDs and the hash of its last successful task result
- **THEN** the entity diagram shows `TaskFact` with the primary key `Component.id` and the keys `fields` and `hash`, and a relationship from `Component` to `TaskFact` with the label "Has the result facts of", with the mark "zero or one" at `TaskFact` and the mark "one" at `Component`, and the text of the document says that only the workbench writes the file, that it is local (`.wishem/` is in the `.gitignore` of a project), and that it holds no value of a field

#### Scenario: A change adds an entity to the file

- **WHEN** a change adds a kind of record to `.wishem/tasks.json`
- **THEN** the entity diagram of the task facts shows the new entity, its keys, and its relationships

### Requirement: The diagrams show the task storage

The component diagram of the workbench process SHALL show the task storage. The table of the components SHALL say that the storage sends `tasks/restore` at the start, writes `.wishem/tasks.json` when the facts of the part `tasks` change, and writes no other file.

#### Scenario: The component diagram

- **WHEN** the workbench runs with its scripts
- **THEN** the component diagram of the workbench process shows the task storage, a relationship from it to the workbench construct with the label "Restores the result facts, reads the part tasks", and a relationship from it to the model folder with the label "Reads and writes .wishem/tasks.json [file system]"

### Requirement: The diagrams show the play-test constructs

The component diagram of the workbench process SHALL show a relationship from the tool server to the launcher of the product construct processes, for the play-test constructs.

#### Scenario: The tool server runs a play-test

- **WHEN** the tool server starts a play-test construct with the launcher for a call of `playTest`, and stops it at the end of the play-test
- **THEN** the component diagram shows a relationship from the tool server to the launcher with the label "Starts and stops each play-test construct"

### Requirement: The diagrams show the read of the game by the tool server

The component diagram of the workbench process SHALL show a relationship from the tool server to the construct manager for the tool `readGame`. The table of the components SHALL say that the tool `readGame` reads the state of `play` through the construct manager and sends no input.

#### Scenario: The tool server reads the game

- **WHEN** the tool server reads the state of `play` for a call of `readGame`
- **THEN** the component diagram shows a relationship from the tool server to the construct manager with the label "Reads the state of play"

### Requirement: The diagrams show the session log

The container diagram SHALL show the store "Session log [JSONL files]" of the project and its relationships. The component diagram of the workbench process SHALL show the session log writer. The component diagram of the page SHALL show the reporter of shown errors.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Session log", a relationship from the workbench process "Writes the actions of a session [file system]", a relationship from the Wishem command process "Reads a session for `wishem actions` [file system]", and a row that says that the store is the folder `.wishem/sessions` of the project, with one file for each run of the workbench, and that the record of the hub holds no time, the row of the Wishem command process names `wishem actions`, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The component diagram of the workbench process

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** it shows the session log writer with a relationship from the workbench construct "Gives the applied inputs [subscribe]" and a relationship to the session log "Appends a line [file system]", and the row of the Vite development server names the route `/@wishem/session/errors`

#### Scenario: The component diagram of the page

- **WHEN** a person reads the component diagram of the page
- **THEN** it shows the reporter of shown errors with a relationship to the Vite development server "Reports a shown error [HTTP POST]"

### Requirement: The entity diagram of the session log

The architecture document SHALL hold an entity diagram of the session log, in `nodejs/wishem/docs/architecture/entities-session-log-light.svg` and `entities-session-log-dark.svg`. It SHALL show `Session` with the primary key `id`, and `ActionLine` with the keys `Session.id` and its line number, with the relationship "Holds" from `Session` ("exactly one") to `ActionLine` ("zero or more").

#### Scenario: The session log

- **WHEN** the session log holds the sessions of a project
- **THEN** the entity diagram shows `Session` and `ActionLine`, and the text says that one file holds one session, that the first line is the `session-start` line, that each other line is one action with its kind and time, and that the `seq` of a line names an input of the record of that run

#### Scenario: A change adds an entity to the session log

- **WHEN** a change adds a kind of record to the session log
- **THEN** the entity diagram of the session log shows the new entity, its keys, and its relationships

### Requirement: The entity diagram of the wish times

The architecture document SHALL hold an entity diagram of the wish times, in `nodejs/wishem/docs/architecture/entities-wish-times-light.svg` and `entities-wish-times-dark.svg`. It SHALL show `WishTimes` with the primary key `wish`, `TurnTime` and `CallTime` each with the keys `WishTimes.wish` and its index, and the relationship "Holds" from `WishTimes` ("exactly one") to each of them ("zero or more").

#### Scenario: The wish times

- **WHEN** a person reads the entity diagram of the wish times
- **THEN** it shows `WishTimes`, `TurnTime`, and `CallTime`, and the text says that the folder is `.wishem/wish-times` of the workbench model folder, that one file holds the record of one wish, that only the workbench writes it, that it is local, that it holds no code and no argument of a tool, and that the folder keeps at most 200 files

#### Scenario: A change adds an entity to the wish times

- **WHEN** a change adds a kind of record to a wish times file
- **THEN** the entity diagram of the wish times shows the new entity, its keys, and its relationships

### Requirement: The diagrams show the write of the wish times

The component diagram of the workbench process SHALL show a relationship from the agent subsystem to the model folder with the label "Writes .wishem/wish-times/<wish>.json [file system]". The table of the components SHALL say that the agent subsystem gives the time record of each wish to the start script, which writes the file.

#### Scenario: The component diagram

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** it shows the relationship from the agent subsystem to the model folder with the label "Writes .wishem/wish-times/<wish>.json [file system]", and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

### Requirement: The description and the container table name the write of the wish times

The description of the component diagram of the workbench process (in `render.mjs`) and its alt text in the architecture README SHALL say that the agent subsystem gives the time record of each wish to the start script, which writes `.wishem/wish-times/<wish>.json` of the model folder. The row "Model folder" of the container table SHALL name `.wishem/wish-times/`, with one file of the time record for each wish.

#### Scenario: The description and the row

- **WHEN** a person reads the description of the component diagram of the workbench process, its alt text, and the row "Model folder"
- **THEN** the description and the alt text name the write of `.wishem/wish-times/<wish>.json`, and the row names `.wishem/wish-times/`

### Requirement: The diagrams show the Windows export

The system context diagram SHALL show the external system "Electron releases" with a relationship from Wishem "Downloads the Electron release [HTTPS]". The container diagram SHALL show the container "Electron release cache [folder]" with relationships from the workbench process and the Wishem command process "Reads and writes the Electron release [file system]", and a relationship from each of the two processes to "Electron releases".

#### Scenario: The system context diagram

- **WHEN** a person reads the system context diagram and its table
- **THEN** it shows "Electron releases" and its relationship, and a row that says that the workbench and the command download only the pinned release and check its SHA-256, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Electron release cache" and its relationships, and a row that names the cache folder of the user, and `render.mjs --check` passes

### Requirement: The diagrams show the game window process

The container diagram SHALL show the container "Game window process [Electron]" with a relationship from the end user "Starts the game and looks at it [Windows]", a relationship to the product process "Starts and stops [child process, IPC]", and a relationship to the construct process "Shows the product page [HTTP, WebSocket]". The row SHALL say that the process starts the product process with the Node.js of Electron, not with a utility process.

#### Scenario: The game window in the container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Game window process" with its three relationships, the row of the end user names the game `.exe`, and `render.mjs --check` passes

### Requirement: The diagrams show the model service of a task

The container diagram SHALL show a relationship from the task process to the workbench process "Asks the model service [IPC]", and from the workbench process to the Claude command "Runs a model ask with the login of the user [claude -p, child process]". The row of the task process and the row of the workbench process in the table SHALL name the model service of a task.

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows the two relationships, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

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
