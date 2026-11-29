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
- **THEN** the container diagram shows the product model folder as a store of JSON files, a relationship from the workbench process to it with the label "Reads, watches, and writes [file system]", and a relationship from the designer to it with the label "Edits files [text editor]"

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
- **THEN** the container diagram shows the product scripts folder as a store of `.ts` and JSON files, a relationship from the designer to it with the label "Edits files [text editor]", a relationship from the product construct process to it with the label "Reads and watches [file system]", a relationship from the check process to it with the label "Reads [file system]", and a relationship from the Wishem command process to it with the label "Reads [file system]", and no relationship from the workbench process to it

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

## ADDED Requirements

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
