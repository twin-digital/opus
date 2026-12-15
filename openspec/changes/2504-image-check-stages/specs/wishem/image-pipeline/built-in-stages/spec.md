# Spec Delta

## MODIFIED Requirements

### Requirement: The types of Wishem are in the package

The package `@thrashplay/wishem-image-pipeline` SHALL hold the definition of each type of `builtInDefinitions` with a fixed ID, and the script and the sidecar of each of them that has a script: the stage types `File`, `Asset`, and `Generate`, the type `Pipeline`, and each other type that a requirement of `wishem/image-pipeline` names as a type of Wishem. The start of a workbench SHALL add each definition and each field of them that the workbench model does not have. The script host SHALL load their scripts from the package. A project SHALL hold no script file of them.

#### Scenario: A new project

- **WHEN** a person makes a new project and starts the workbench
- **THEN** the workbench model has a component type for each definition of `builtInDefinitions`, and the scripts folder of the project holds no script file with the label of one of them

#### Scenario: A project of before the pipeline

- **WHEN** a person starts the workbench on a project that has no definition of `File`
- **THEN** the start adds each definition of `builtInDefinitions`, `workbench/model/definitions/` has exactly one new file for each of them and no other file of the project changes, and a second start adds nothing

#### Scenario: The package is in node_modules

- **WHEN** the package folder of `image-pipeline` is in a `node_modules` folder, and a process loads the scripts with `builtInScripts` of that folder
- **THEN** the load holds a script for each stage type of `builtInDefinitions` and for `Pipeline`, and the load has no problem

#### Scenario: A project script with the name of a built-in script

- **WHEN** the scripts folder of a project holds `File.ts` with a sidecar
- **THEN** the load gives the problem `File: the name is the name of a script that comes with Wishem`, and the script of Wishem runs
