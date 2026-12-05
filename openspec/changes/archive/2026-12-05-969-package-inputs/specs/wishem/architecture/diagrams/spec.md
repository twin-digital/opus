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

## ADDED Requirements

### Requirement: The diagrams show the package storage

The component diagram of the workbench process SHALL show the package storage. The table of the components SHALL say that the storage sends a hand edit as an input, writes each change of the part `packages`, copies a replaced hand edit to `.wishem/replaced/`, and runs one install at a time.

#### Scenario: The component diagram

- **WHEN** the workbench runs for a project
- **THEN** the component diagram of the workbench process shows the package storage, a relationship from it to the workbench construct with the label "Sends hand edits and install reports, reads the packages", and a relationship from it to the pnpm process with the label "Runs one install at a time [child process]"

#### Scenario: The text of the document

- **WHEN** a person reads the architecture document
- **THEN** it says that the part `packages` holds the two `package.json` files and the lockfile, that a rewind writes them and installs again, that an install is not an input, and that the link refuses the inputs of the package storage
