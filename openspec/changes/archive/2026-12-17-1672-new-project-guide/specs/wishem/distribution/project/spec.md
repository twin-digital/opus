# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
