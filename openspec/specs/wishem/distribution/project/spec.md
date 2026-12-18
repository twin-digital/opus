# wishem/distribution/project Specification

## Purpose

Defines the project of a designer on disk: the command `wishem new` that makes a new project with the component types `Image` and `Position`, the layout of the project, and the command `wishem workbench` that starts the workbench for a project.

## Requirements

### Requirement: One command makes a new project

The command `wishem new <folder>` SHALL make the folder of a new project and print its absolute path. The folder SHALL hold `README.txt`, `PROJECT-GUIDE.md`, `.gitignore`, `workbench/model/` (a copy of the model folder of the base workbench), `product/model/definitions/`, `product/model/state.json`, `product/views/react/`, `product/scripts/`, `product/tests/`, and the workspace files of `wishem/distribution/project-packages`. The command SHALL run no package manager and end with exit code 0.

#### Scenario: A new project

- **WHEN** the designer runs `wishem new my-game` in a folder that has no `my-game`
- **THEN** the terminal shows `wishem: project at <absolute path>/my-game`, and the folder `my-game` holds each file and folder of the layout

#### Scenario: The README of the project

- **WHEN** the designer reads `README.txt` of a new project
- **THEN** it gives the commands `wishem workbench`, `wishem test`, and `wishem build` with the paths of the project, and the `wishem build` command names `--product-scripts product/scripts`, and it names `PROJECT-GUIDE.md` and the command `wishem id <kind>`

#### Scenario: A new project has no installed package

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game` has no `node_modules/` and no `pnpm-lock.yaml`, and `.gitignore` holds the lines `.wishem/`, `build/`, and `node_modules/`

### Requirement: The command does not change a folder that exists

`wishem new` SHALL refuse a folder that exists and is not empty. It SHALL print `wishem: <absolute path> exists and is not empty`, change no file, and end with exit code 1. With no folder, it SHALL print the usage lines and end with exit code 2. A stop of the command during the write SHALL leave no part of a project at `<folder>`.

#### Scenario: The folder exists

- **WHEN** the designer runs `wishem new my-game` two times
- **THEN** the second run prints the line of the folder, ends with exit code 1, and the files of the first run do not change

#### Scenario: No folder

- **WHEN** the designer runs `wishem new`
- **THEN** the command prints the usage lines and ends with exit code 2

### Requirement: One command starts the workbench for a project

The command `wishem workbench [<folder>]` SHALL start the workbench for the project in `<folder>`, or in the current folder with no `<folder>`. It SHALL mount `product/model` as the product, use `workbench/model` as the model of the workbench, `product/views/react` as the product views, and `product/scripts` as the product scripts when the folder exists. It SHALL print the lines of the `start` script of `workbench-app`, with the address of the page.

#### Scenario: Start the workbench of a new project

- **WHEN** the designer runs `wishem workbench --port 0 --hub-port 0` in a new project
- **THEN** the terminal shows the model folder, the product folder, the product scripts, the product views, and the address of the page, and a link through the address of the page gets the parts `store`, `product`, and `constructs`

#### Scenario: Each module of the page loads

- **WHEN** a client gets the page and each module that the page imports, through the page server of an installed workbench
- **THEN** each answer has the status 200

#### Scenario: A change of the workbench model stays after a restart

- **WHEN** the designer changes the title of the app bar to `My game` in the page, stops the workbench, and starts it again
- **THEN** `workbench/model/state.json` of the project holds `My game`, and the page shows `My game` and not `Wishem`

#### Scenario: A product view and product code that the designer adds

- **WHEN** the designer adds the component types, the entity, and the React views of the sample product to the project, and the script `Count` of the sample product to `product/scripts/`, while the workbench runs, and then starts the product construct `play`
- **THEN** the product panel shows the entity with no restart, `/@wishem/product-views.json` lists the views, and the count of `play` goes up at each tick

#### Scenario: A project of an earlier version

- **WHEN** the designer runs `wishem workbench` in a project that has `product/behaviors.mjs` and no `product/scripts/`
- **THEN** the workbench starts with no product scripts, and the terminal shows no line of the product scripts

### Requirement: The workbench of a project writes nothing in the installed workbench

`wishem workbench` SHALL write no file in the folder of the installed workbench. The cache of the page server SHALL be in `.wishem/` of the project. The generated types of the views of the workbench SHALL not be written. The views folder of the installed workbench SHALL be in no code storage, so a rewind SHALL NOT write it.

#### Scenario: A start and a stop

- **WHEN** the designer starts and stops the workbench of a project
- **THEN** no file in the folder of the installed workbench changed, and `.wishem/` of the project exists

#### Scenario: A rewind over a hand edit of a view

- **WHEN** the designer edits `AppBar.tsx` of the installed workbench and a view `Note.tsx` of `workbench/views/react/` of the project while the workbench of a project runs, and a client rewinds the workbench to the position before the edits
- **THEN** `Note.tsx` has its first bytes, `AppBar.tsx` keeps the edit, the part `code` holds no file of the installed workbench, and no other file or folder in the folder of the installed workbench changed, was made, or was removed

### Requirement: The command refuses a folder that is not a project

`wishem workbench` SHALL refuse a folder that has no `workbench/model/` or no `product/model/`. It SHALL print `wishem: <absolute path> is not a Wishem project: <missing folder> does not exist. Make one with: wishem new <folder>` and end with exit code 1.

#### Scenario: A folder that is not a project

- **WHEN** the designer runs `wishem workbench` in a folder with no `product/model/`
- **THEN** the command prints the line that names `product/model`, starts no process, and ends with exit code 1

### Requirement: The workbench of a project stops on a signal

`wishem workbench` SHALL stop the page server, the product constructs, and the workbench construct, and end with exit code 0, on `SIGINT` or `SIGTERM`. This SHALL also be true for a signal that arrives during the start.

#### Scenario: A stop after the start

- **WHEN** the workbench of a project runs with the product construct `play`, and the process gets `SIGTERM`
- **THEN** the command ends with exit code 0, and no process of the workbench or of `play` stays

#### Scenario: A signal during the start

- **WHEN** the process gets `SIGTERM` while the start is held before the page server listens
- **THEN** the command ends with exit code 0, and no process of the workbench stays

### Requirement: A new project has the scripts of the workbench

The folder of a new project SHALL also hold `workbench/scripts/`, a copy of the scripts folder of the base workbench: `AppBar.ts`, `AppBar.script.json`, and `AppBar.script.gen.ts`. The copy SHALL be the copy that the designer can edit.

#### Scenario: A new project

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game/workbench/scripts/` holds the three files of the script `AppBar`, and each file is equal to the file in the scripts folder of the base workbench

#### Scenario: The component type of the script

- **WHEN** the designer reads `AppBar.script.json` and the definition in `workbench/model/definitions/` of a new project
- **THEN** the component type and the fields of the prop map are in that definition

### Requirement: wishem workbench gives the scripts of the project to the workbench

The command `wishem workbench [<folder>]` SHALL start the workbench with the option `scripts` of `runWorkbench` set to `<folder>/workbench/scripts` when that folder exists, as the option `--scripts` of the `start` script does. When the folder does not exist, the command SHALL start the workbench with no scripts and SHALL print no error.

#### Scenario: The scripts of a new project run

- **WHEN** the designer runs `wishem workbench --port 0 --hub-port 0` in a new project
- **THEN** the terminal shows `wishem: scripts <absolute path>/workbench/scripts`, and a link through the address of the page gets the parts `store`, `update`, `product`, and `constructs`

#### Scenario: A change of the script of a project

- **WHEN** the workbench of a project runs, and the designer changes `workbench/scripts/AppBar.ts`
- **THEN** the terminal shows `wishem: the scripts are loaded again (version 2): AppBar`

#### Scenario: The model of the project is not in the reach of a script

- **WHEN** the workbench of a new project of an installed workbench runs, and a script in `workbench/scripts/` reads `workbench/model/state.json` of the project in its handler of `changed`
- **THEN** the part `update` holds a fault whose message holds `ERR_ACCESS_DENIED`

#### Scenario: A project of an earlier version

- **WHEN** the project has no `workbench/scripts/`
- **THEN** the workbench starts with no scripts, the `welcome` message has no part `update`, and the terminal shows no line of scripts

### Requirement: A new project has the component types Image and Position and no entity

The product of a new project SHALL have two component types and no entity. `product/model/definitions/` SHALL hold two files: `ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`, equal to the file of the type `Image` of the sample product, and `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159.json`, the type `Position`. `product/model/state.json` SHALL hold `{ "entities": [] }`. `product/views/react/` and `product/scripts/` SHALL be empty.

#### Scenario: The type Image of a new project

- **WHEN** the designer reads the definition file of the type `Image` of a new project
- **THEN** it is the type `Image` with the ID `ct_2835dcbe-2648-4881-90d5-75a8893d41c2` and one field `bytes` (ID `fld_88820135-b958-4773-8066-73a2691fafa5`, type `bytes`, accept `["image/*"]`)

#### Scenario: The type Position of a new project

- **WHEN** the designer reads the definition file of the type `Position` of a new project
- **THEN** it is the type `Position` with the ID `ct_5994c154-8574-4b2e-a8ce-732c5d4c3159` and two fields: `x` (ID `fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88`, type `number`) and `y` (ID `fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5`, type `number`)

#### Scenario: The product of a new project in the workbench

- **WHEN** the designer starts the workbench for a new project
- **THEN** the workbench prints `wishem: product: 2 component types, 0 entities`, the part `product` of the link has the definitions `Image` and `Position` and no entity, and the list `/@wishem/product-views.json` is empty

#### Scenario: A build of a new project

- **WHEN** the designer runs `wishem build` with `--product-views product/views/react` in a new project
- **THEN** the command prints `wishem: the folder <absolute path>/product/views/react holds no React view`, writes no file, and ends with exit code 1

#### Scenario: The type Image is an ordinary definition

- **WHEN** the designer or the agent changes or removes the type `Image` of a new project
- **THEN** the change is an ordinary change of a definition file, and `wishem workbench` does not write the type again at the next start

#### Scenario: The type Position is an ordinary definition

- **WHEN** the designer or the agent changes or removes the type `Position` of a new project
- **THEN** the change is an ordinary change of a definition file, and `wishem workbench` does not write the type again at the next start

### Requirement: wishem workbench gives the kept play-tests to the workbench

`wishem workbench` SHALL give `product/tests` to the workbench as the tests folder of the product. When the folder does not exist, it SHALL make it before the start.

#### Scenario: A project of an earlier version

- **WHEN** the designer runs `wishem workbench` in a project that has no `product/tests/`
- **THEN** the folder `product/tests/` exists, and the workbench starts

### Requirement: wishem test runs the kept play-tests of a project

The command `wishem test [<folder>]` SHALL run each kept play-test of the project in `<folder>`, or in the current folder with no `<folder>`, as the specification `wishem/host-nodejs/cli` gives, with `product/model`, `product/scripts`, and `product/tests` of the project. A folder that is not a project SHALL give the error of the other subcommands and exit code 1.

#### Scenario: A project with one kept play-test

- **WHEN** the designer runs `wishem test` in a project with one kept play-test that passes
- **THEN** the terminal shows a `pass` line and the count line, and the exit code is 0

### Requirement: A new project has the views folder of the workbench

The folder of a new project SHALL also hold the empty folder `workbench/views/react/`, the views folder of the workbench of the project.

#### Scenario: A new project

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game/workbench/views/react/` exists and is empty

### Requirement: wishem workbench gives the views of the project to the workbench

The command `wishem workbench [<folder>]` SHALL start the workbench with the option `views` of `runWorkbench` set to `<folder>/workbench/views/react` and with `writeViews: true`. When the folder does not exist, the command SHALL make it before the start, and SHALL print no error. The page SHALL draw the views of that folder together with the built-in views of the installed workbench.

#### Scenario: The line of the folder

- **WHEN** the designer runs `wishem workbench --port 0 --hub-port 0` in a new project
- **THEN** the terminal shows `wishem: workbench views <absolute path>/workbench/views/react`

#### Scenario: The agent writes a panel

- **WHEN** the workbench of a project runs, and a client calls `writeView` for the target `workbench` with the name `Note`, a sidecar for a component type of the workbench model, and correct code
- **THEN** the result holds `ok: true`, `workbench/views/react/` of the project holds `Note.tsx` and `Note.view.json`, `/@wishem/workbench-views.json` lists them, and no file in the folder of the installed workbench changed

#### Scenario: The built-in views stay

- **WHEN** the page of the workbench of a new project loads
- **THEN** the page shows the app bar of the installed workbench

#### Scenario: A project of an earlier version

- **WHEN** the designer runs `wishem workbench` in a project that has no `workbench/views/react/`
- **THEN** the command makes the folder, the workbench starts, and the terminal shows `wishem: workbench views <absolute path>/workbench/views/react`

### Requirement: The workbench of a project writes the prop maps of the product views

While `wishem workbench` runs, each sidecar in `product/views/react` of the project that has no prop map SHALL get its prop map from the definitions of the product. The workbench SHALL write no `.view.gen.ts` file in the project, and no file in the folder of the installed workbench.

#### Scenario: A new sidecar of a view of the type Image

- **WHEN** the designer runs `wishem workbench --port 0 --hub-port 0` in a new project, and writes `product/views/react/Picture.view.json` with the kind `react` and the component type `Image` of the project, with no `props`
- **THEN** the sidecar gets a prop map with one name for each field of `Image`, the terminal has a line that starts with `wishem: product: changed Picture.view.json`, no `.view.gen.ts` file is in the project, and no file in the folder of the installed workbench changed

### Requirement: wishem workbench gives the project root to the workbench

`wishem workbench` SHALL give the root of the project to the workbench as the option `project`, so that the app bar shows the project name and has the build control.

#### Scenario: The name in the app bar

- **WHEN** a person runs `wishem workbench` in the project folder `my-game` and opens the page
- **THEN** the app bar shows `my-game`

### Requirement: A new project has the guide

`wishem new` SHALL write `PROJECT-GUIDE.md` (the guide of `wishem/distribution/project-guide`) into the root of the new project, with the bytes of `project-guide/PROJECT-GUIDE.md` of the package `@thrashplay/wishem-agent` in the installed workbench. A failure of the write of the guide SHALL leave no part of a project at the folder.

#### Scenario: The guide of a new project

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game/PROJECT-GUIDE.md` has the same bytes as `project-guide/PROJECT-GUIDE.md` of the package `@thrashplay/wishem-agent` in the installed workbench

#### Scenario: The guide cannot be written

- **WHEN** the copy of the guide fails during `wishem new my-game`
- **THEN** no folder `my-game` exists after the command

### Requirement: wishem id prints a new ID

The launcher command `wishem id <kind>` SHALL print one new ID and end with exit code 0. The kinds and their prefixes SHALL be `entity` (`e`), `component` (`c`), `component-type` (`ct`), `field` (`fld`), and `asset` (`a`). An ID SHALL be the prefix, an underscore, and a random UUID in lowercase. The command SHALL read and write no file.

#### Scenario: An ID of an entity

- **WHEN** a person runs `wishem id entity`
- **THEN** the command prints one line `e_<uuid>`, and a model with an entity of that ID passes the validation of the model

#### Scenario: Each call gives a new ID

- **WHEN** a person runs `wishem id field` two times
- **THEN** the two lines are different, and each starts with `fld_`

### Requirement: wishem id refuses a kind that it does not know

A kind that is not in the list of "wishem id prints a new ID", no kind, or more than one argument SHALL make `wishem id` print `wishem: the kind of an ID is one of entity, component, component-type, field, asset`, then the usage lines, and end with exit code 2.

#### Scenario: A kind that is not known

- **WHEN** a person runs `wishem id player`
- **THEN** the command prints the line of the kinds and the usage lines, and ends with exit code 2

#### Scenario: No kind

- **WHEN** a person runs `wishem id`
- **THEN** the command prints the line of the kinds and the usage lines, and ends with exit code 2
