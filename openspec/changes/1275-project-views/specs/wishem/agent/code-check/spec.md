# Spec Delta

## MODIFIED Requirements

### Requirement: Code reaches only its folder and the type packages

A script SHALL import only files of its folder, types of `@thrashplay/wishem-scripts`, and the packages of its side. A view SHALL import only `react`, `react-dom`, files of its folder, types of `@thrashplay/wishem-renderer-react`, and for the target `workbench` `@thrashplay/wishem-ui`. A view of the workbench page SHALL also import files of the page source. Each other import, a reference directive, and `// @ts-nocheck` SHALL be a problem. The check SHALL read no other file because of the code.

#### Scenario: A Node.js module

- **WHEN** the code of a script imports `node:fs`
- **THEN** the result holds a problem that names `node:fs` and what a script can import

#### Scenario: A file out of the folder

- **WHEN** the code imports `../secret.ts` or `/etc/hostname`, or has the directive `/// <reference path="/etc/hostname" />`
- **THEN** the result holds a problem for each one, and the check reads none of the files

#### Scenario: A link out of the folder

- **WHEN** the code imports `./link.ts`, and that file is a link to a file out of the folder
- **THEN** the result is an error result that names the file, and the text of the target is in no result

#### Scenario: A type import in a comment or an expression

- **WHEN** the code holds `type Q = import('../secret.ts').Q`
- **THEN** the result holds a problem for that import

#### Scenario: A value of a type package

- **WHEN** the code of a script has a value import of `@thrashplay/wishem-scripts`, or the code of a view has `import x = require('@thrashplay/wishem-renderer-react')`
- **THEN** the result holds a problem that says to import only types

#### Scenario: A workbench view imports the toolkit

- **WHEN** a client calls `checkView` for the target `workbench` with the name `Note` and code that imports `Badge` from `@thrashplay/wishem-ui` and draws it, and the views folder is the folder of a project
- **THEN** the result passes with no problem

#### Scenario: A subpath of the toolkit or a product view

- **WHEN** a workbench view imports `@thrashplay/wishem-ui/src/index.ts`, or a view of the target `product` imports `@thrashplay/wishem-ui`
- **THEN** the result holds a problem that names the module and what a view of that target can import
