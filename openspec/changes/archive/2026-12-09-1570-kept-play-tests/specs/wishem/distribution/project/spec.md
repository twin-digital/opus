# Spec Delta

## MODIFIED Requirements

### Requirement: One command makes a new project

The command `wishem new <folder>` SHALL make the folder of a new project and print its absolute path. The folder SHALL hold `README.txt`, `.gitignore`, `workbench/model/` (a copy of the model folder of the base workbench), `product/model/definitions/`, `product/model/state.json`, `product/views/react/`, `product/scripts/`, `product/tests/`, and the workspace files of `wishem/distribution/project-packages`. The command SHALL run no package manager. The command SHALL end with exit code 0.

#### Scenario: A new project

- **WHEN** the designer runs `wishem new my-game` in a folder that has no `my-game`
- **THEN** the terminal shows `wishem: project at <absolute path>/my-game`, and the folder `my-game` holds each file and folder of the layout

#### Scenario: The README of the project

- **WHEN** the designer reads `README.txt` of a new project
- **THEN** it gives the commands `wishem workbench`, `wishem test`, and `wishem build` with the paths of the project, and the `wishem build` command names `--product-scripts product/scripts`

#### Scenario: A new project has no installed package

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game` has no `node_modules/` and no `pnpm-lock.yaml`, and `.gitignore` holds the lines `.wishem/`, `build/`, and `node_modules/`

## ADDED Requirements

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
