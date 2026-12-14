## MODIFIED Requirements

### Requirement: Code reaches only its folder and the type packages

A script SHALL import only files of its folder, types, `task`, and `stage` of `@thrashplay/wishem-scripts`, and the packages of its side. A view SHALL import only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`. A view of the workbench page SHALL also import files of the source folder of the page and `@thrashplay/wishem-ui`. Each other import, a reference directive, `// @ts-nocheck`, a `@ts-ignore` or `@ts-expect-error` comment, and the import of a declaration file of the folder SHALL be a problem. The two comments and the import SHALL also be a problem in each file of the folder that the code imports. An import of a script, or of a file of its folder, that reaches a `node_modules` folder below the scripts folder SHALL be a problem: a script imports a package only from the `package.json` of its side. For a bare import, such an entry is the folder `node_modules/<name>` or the file `node_modules/<name>.js`, `.json`, or `.node`, with or without types, beside the importing file or in a folder above it, up to the scripts folder. The check SHALL read no file of that entry. The check SHALL read no other file because of the code.

#### Scenario: A Node.js module

- **WHEN** the code of a script imports `node:fs`
- **THEN** the result holds a problem that names `node:fs` and what a script can import, with the types and the values `task` and `stage` of `@thrashplay/wishem-scripts`

#### Scenario: A file out of the folder

- **WHEN** the code imports `../secret.ts` or `/etc/hostname`, or has the directive `/// <reference path="/etc/hostname" />`
- **THEN** the result holds a problem for each one, and the check reads none of the files

#### Scenario: A comment that drops a type problem

- **WHEN** the code of a script, or a file of the folder that it imports, has a `@ts-ignore` or `@ts-expect-error` comment, as a line comment or a block comment
- **THEN** the result holds a problem at the comment that names the directive

#### Scenario: A declaration file

- **WHEN** the code of a script, or a file of the folder that it imports, imports the declaration file `./m.d.ts` with a static import, an `import type`, a dynamic import, or an export from, with any path that names that file
- **THEN** the result holds a problem that names the path of the import

#### Scenario: A link out of the folder

- **WHEN** the code imports `./link.ts`, and that file is a link to a file out of the folder
- **THEN** the result is an error result that names the file, and the text of the target is in no result

#### Scenario: A package copy with types in the scripts folder

- **WHEN** a product script imports `noise`, a package of its side, and the scripts folder has `node_modules/noise` with types
- **THEN** the result holds one problem at the specifier, which names `node_modules/noise` and `product/package.json`

#### Scenario: A package copy with no types in the scripts folder

- **WHEN** a product script imports `noise`, a package of its side, and the scripts folder has `node_modules/noise` with only JavaScript files
- **THEN** the result holds the same problem, and the check does not pass with the types of the side

#### Scenario: A require of a package file in the scripts folder

- **WHEN** a JavaScript helper file of a product script has `require('noise')`, a package of its side, and the scripts folder has the file `node_modules/noise.js`
- **THEN** the result holds one problem at the specifier, which names `node_modules/noise.js` and `product/package.json`

#### Scenario: A relative path into node_modules

- **WHEN** the code of a script imports `./node_modules/other/index.js`
- **THEN** the result holds one problem at the specifier, which names `node_modules/other`, and the check reads no file of that folder

#### Scenario: A type import in a comment or an expression

- **WHEN** the code holds `type Q = import('../secret.ts').Q`
- **THEN** the result holds a problem for that import

#### Scenario: A value of a type package

- **WHEN** the code of a script has the value import `import { isTask } from '@thrashplay/wishem-scripts'`, or the code of a view has `import x = require('@thrashplay/wishem-renderer-react')`
- **THEN** the result holds a problem that says to import only types, and for the script also the values `task` and `stage`

#### Scenario: The value task

- **WHEN** the code of a script has `import { task } from '@thrashplay/wishem-scripts'` and a default export with a task handler
- **THEN** the result holds no problem for the import

#### Scenario: A workbench view imports the toolkit

- **WHEN** a client calls `checkView` for the target `workbench` with the name `Note` and code that imports `Badge` from `@thrashplay/wishem-ui` and draws it, and the views folder is the folder of a project
- **THEN** the result passes with no problem

#### Scenario: A subpath of the toolkit or a product view

- **WHEN** a workbench view imports `@thrashplay/wishem-ui/src/index.ts`, or a view of the target `product` imports `@thrashplay/wishem-ui`
- **THEN** the result holds a problem that names the module and what a view of that target can import

### Requirement: A script imports the value task in one form only

In the code of a script, an import declaration of `@thrashplay/wishem-scripts` SHALL pass the rule when it has no default name, no namespace, and only named items, and each item is a type-only item or has the imported name `task` or `stage`. Each other value form (for example a namespace import, another name, `export ... from`, and a dynamic `import()`) SHALL be the problem `Import only types and the values "task" and "stage" of "@thrashplay/wishem-scripts".`

#### Scenario: A renamed task and an inline type

- **WHEN** the code of a script has `import { task as background, type Script } from '@thrashplay/wishem-scripts'`, or `import { type Script } from '@thrashplay/wishem-scripts'` with only inline type items
- **THEN** the result holds no problem for the import

#### Scenario: A stage script

- **WHEN** the code of a script has `import { stage } from '@thrashplay/wishem-scripts'`
- **THEN** the result holds no problem for the import

#### Scenario: The require form

- **WHEN** the code of a script has `import x = require('@thrashplay/wishem-scripts')`
- **THEN** the result holds the problem `Import only types and the values "task" and "stage" of "@thrashplay/wishem-scripts".`

#### Scenario: A namespace import

- **WHEN** the code of a script has `import * as scripts from '@thrashplay/wishem-scripts'`
- **THEN** the result holds the problem `Import only types and the values "task" and "stage" of "@thrashplay/wishem-scripts".`

#### Scenario: Two names

- **WHEN** the code of a script has `import { task, random } from '@thrashplay/wishem-scripts'`
- **THEN** the result holds that problem one time, at the position of the specifier
