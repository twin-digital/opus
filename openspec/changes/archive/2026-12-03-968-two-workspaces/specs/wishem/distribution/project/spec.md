## MODIFIED Requirements

### Requirement: One command makes a new project

The command `wishem new <folder>` SHALL make the folder of a new project and print its absolute path. The folder SHALL hold `README.txt`, `.gitignore`, `workbench/model/` (a copy of the model folder of the base workbench), `product/model/definitions/`, `product/model/state.json`, `product/views/react/`, `product/scripts/`, and the workspace files of `wishem/distribution/project-packages`. The command SHALL run no package manager. The command SHALL end with exit code 0.

#### Scenario: A new project

- **WHEN** the designer runs `wishem new my-game` in a folder that has no `my-game`
- **THEN** the terminal shows `wishem: project at <absolute path>/my-game`, and the folder `my-game` holds each file and folder of the layout

#### Scenario: The README of the project

- **WHEN** the designer reads `README.txt` of a new project
- **THEN** it gives the commands `wishem workbench` and `wishem build` with the paths of the project, and the `wishem build` command names `--product-scripts product/scripts`

#### Scenario: A new project has no installed package

- **WHEN** the designer runs `wishem new my-game`
- **THEN** `my-game` has no `node_modules/` and no `pnpm-lock.yaml`, and `.gitignore` holds the lines `.wishem/`, `build/`, and `node_modules/`
