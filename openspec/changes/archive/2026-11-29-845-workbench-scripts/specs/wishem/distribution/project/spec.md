## ADDED Requirements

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
