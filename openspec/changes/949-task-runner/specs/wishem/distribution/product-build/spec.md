# Spec Delta

## MODIFIED Requirements

### Requirement: The bundle resolves an import of the product only to the product

In a project, the bundle of `construct.mjs` SHALL resolve an import of a product script or of a file of a product package only to a Node.js module, to a virtual module of the bundler (an ID that starts with `\0`), to a file of a product package, or (for a product script) to a file of the product scripts folder or to the root entry of `@thrashplay/wishem-scripts` of the builder. An import with a query (`?`), or that resolves to a file with a query or to a different file, SHALL stop the build.

#### Scenario: A package that imports the model as text

- **WHEN** a product package has `export const leak = () => import('../../../../../product/model/state.json?raw')`, and a product script imports it
- **THEN** the build stops, and no file of the output holds the text of `state.json`

#### Scenario: A package that imports a file outside the project

- **WHEN** a product package imports a JavaScript file by an absolute path outside the project
- **THEN** the build stops

#### Scenario: A package with an optional require

- **WHEN** a product package runs `try { require('bufferutil') } catch {}`, no product package `bufferutil` exists, and a folder `node_modules/bufferutil` is above the build folder
- **THEN** the build passes, the load check ends with `loaded`, and the construct process does not read the folder above the build folder

#### Scenario: A project below a link

- **WHEN** the project folder is reached through a link (for example `/home/ana` leads to `/data/ana`) and the views import their own files
- **THEN** no view module is refused

#### Scenario: A product script imports task

- **WHEN** a product script imports `task` from `@thrashplay/wishem-scripts`, and `product/package.json` has no such dependency
- **THEN** the build passes, and the bundle holds one copy of the root entry of `@thrashplay/wishem-scripts`

#### Scenario: A product package imports the scripts package

- **WHEN** a product package, not a product script, imports `@thrashplay/wishem-scripts`
- **THEN** the build stops, as for each other import that is not of the product

## ADDED Requirements

### Requirement: A product build runs its tasks

The construct process of a product build SHALL run the tasks of the product scripts. `bytes.put` SHALL keep the bytes in the memory of the construct process for the life of the process, add the entry to the byte index, and write no file. The link and the page SHALL serve those bytes at `/bytes/<hash>`.

#### Scenario: A build with a task

- **WHEN** the end user runs `node run.mjs` of a build whose product script has a task that fetches a PNG from the local service, and a client sends its custom event through the link
- **THEN** the service logs one request, the field holds the hash, `/bytes/<hash>` gives the PNG, and the build folder has no new file
