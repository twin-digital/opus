## MODIFIED Requirements

### Requirement: The types of Wishem are in the package

The package `@thrashplay/wishem-image-pipeline` SHALL hold the definition, the script, and the sidecar of the stage types `File`, `Asset`, and `Generate`, and of the type `Pipeline`, with fixed IDs. The start of a workbench SHALL add each definition and each field of them that the workbench model does not have. The script host SHALL load their scripts from the package. A project SHALL hold no script file of them.

#### Scenario: A new project

- **WHEN** a person makes a new project and starts the workbench
- **THEN** the workbench model has the component types `File`, `Asset`, `Generate`, and `Pipeline`, and the scripts folder of the project holds no file `File.ts`, `Asset.ts`, `Generate.ts`, or `Pipeline.ts`

#### Scenario: A project of before the pipeline

- **WHEN** a person starts the workbench on a project that has no definition of `File`
- **THEN** the start adds the four definitions, `workbench/model/definitions/` has exactly four new files and no other file of the project changes, and a second start adds nothing

#### Scenario: The package is in node_modules

- **WHEN** the package folder of `image-pipeline` is in a `node_modules` folder, and a process loads the scripts with `builtInScripts` of that folder
- **THEN** the load holds `File`, `Asset`, `Generate`, and `Pipeline`, and the load has no problem

#### Scenario: A project script with the name of a built-in script

- **WHEN** the scripts folder of a project holds `File.ts` with a sidecar
- **THEN** the load gives the problem `File: the name is the name of a script that comes with Wishem`, and the script of Wishem runs
