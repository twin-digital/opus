# Spec Delta

## ADDED Requirements

### Requirement: The installed workbench can check code

`dependencies` of the archive SHALL give an exact version of `typescript`, `@types/react`, and `@types/react-dom`. The check of a script and of a view of a project SHALL work in an installed workbench, for a project that has no `node_modules` folder and no checkout of the repository.

#### Scenario: The dependencies of the check

- **WHEN** a person reads `package.json` of the archive
- **THEN** `dependencies` gives an exact version of `typescript`, `@types/react`, and `@types/react-dom`, and the archive holds no file of these packages

#### Scenario: A view of a project

- **WHEN** the workbench is installed with npm outside the repository, and the check of the installed `@thrashplay/wishem-agent` gets a correct view and then a view with a type error, for the views folder of a new project
- **THEN** the first check gives no problem, and the second check gives the problem with its line and its code

#### Scenario: A script of a project

- **WHEN** the same check gets a correct script and then a script that returns a `number` for a prop of the type `string`
- **THEN** the first check gives no problem, and the second check gives a problem with the code `TS2322`
