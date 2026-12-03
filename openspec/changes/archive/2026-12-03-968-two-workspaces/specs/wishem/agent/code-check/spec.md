## MODIFIED Requirements

### Requirement: Code reaches only its folder and the type packages

A script SHALL import only files of its folder, types of `@thrashplay/wishem-scripts`, and the packages of its side. A view SHALL import only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`. A view of the workbench page SHALL also import files of the source folder of the page. Each other import, a reference directive, and `// @ts-nocheck` SHALL be a problem. The check SHALL read no other file because of the code.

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

## ADDED Requirements

### Requirement: A script of a project reaches the packages of its side

The packages of the side of a script SHALL be the names in `dependencies` and `devDependencies` of its `package.json`, for a scripts folder in a project (`wishem/distribution/project-packages`). Other scripts have no such packages. A script SHALL import only types of a package of `devDependencies`. For a package of its side, the check SHALL read only the files that TypeScript resolves from `<side>/node_modules`.

#### Scenario: A package of the side of the script

- **WHEN** `product/package.json` of a project has the installed package `noise` with types, and a product script calls `noise()` with an argument of the wrong type
- **THEN** the result holds the TypeScript problem of the argument, and no problem names the import

#### Scenario: A package of the other side

- **WHEN** a product script imports `png`, which only `workbench/package.json` has
- **THEN** the result holds the problem `The package "png" belongs to the workbench. A product script imports only the packages of product/package.json.`

#### Scenario: A package of neither side

- **WHEN** a workbench script of a project imports `left-pad`, which no `package.json` of the project has
- **THEN** the result holds the problem `The module "left-pad" cannot be imported. A script imports only files of its folder, types of @thrashplay/wishem-scripts, and the packages of workbench/package.json.`

#### Scenario: A value of a package of devDependencies

- **WHEN** `product/package.json` has `noise` in `devDependencies`, and a product script has a value import of `noise`
- **THEN** the result holds the problem `Import only types of "noise": it is in devDependencies of product/package.json. Move it to dependencies to import a value.`

#### Scenario: A package with no types

- **WHEN** `product/package.json` has the installed package `plain` with only JavaScript files and no `@types/plain`, and a product script imports it
- **THEN** the result holds the problem `TS7016` of TypeScript for `plain`

#### Scenario: A package that is not installed

- **WHEN** `product/package.json` has `noise` and `product/node_modules/noise` does not exist
- **THEN** the result holds the problem `TS2307` of TypeScript for `noise`

### Requirement: A package of the side imports only the packages that it links

For a package in `<root>/node_modules/.pnpm`, the check SHALL resolve a bare import only to a package that the folder of that package in `.pnpm` links, and only to a real path below `.pnpm` of the project. Otherwise the import has no resolution (`TS2307`), and the check SHALL read no file of the target.

#### Scenario: A package outside the project that a package imports

- **WHEN** the installed package `noise` of `product/package.json` has types that import `zsecret`, and a folder `node_modules/zsecret` above the project has types
- **THEN** the check reads no file of `zsecret`, and no source file of the program is in it

#### Scenario: A package of the other side that a package reaches without a link

- **WHEN** the types of `noise` import `png`, which only `workbench/package.json` declares, and a link `node_modules/.pnpm/node_modules/png` leads to `png`
- **THEN** the check reads no file of `png`

#### Scenario: A package that a package declares

- **WHEN** the types of `noise` import `png`, and `noise` declares `png`, so the folder of `noise` in `.pnpm` links it
- **THEN** the check resolves `png`

### Requirement: A package specifier does not leave its package

A bare specifier whose subpath has an empty, `.`, `..`, or drive-letter segment, or has a backslash, SHALL be a problem of the check (the module problem), and the check SHALL drop the statement. The check SHALL resolve a package of the side only when its real path is inside the real folder of that package in `<side>/node_modules`.

#### Scenario: A subpath that leaves the package

- **WHEN** a product script imports `noise/../../../workbench/node_modules/png/index`
- **THEN** the result holds the module problem for that specifier, and the check reads no file of `png`

#### Scenario: A link in a package to a folder outside it

- **WHEN** the installed package `noise` has a link to a folder outside the package, and a product script imports a file through that link
- **THEN** the result holds the problem `TS2307`, and the check reads no file of that folder

### Requirement: A name of a Node.js module is never a package

A bare specifier that `isBuiltin()` of `node:module` accepts SHALL be a problem, before the check of the packages of the side, also when a `package.json` of the project has a package with that name.

#### Scenario: A package with the name of a Node.js module

- **WHEN** `product/package.json` has `http` in `dependencies`, and a product script imports `http`
- **THEN** the result holds a problem that names `http` and what a script can import

### Requirement: The check uses the packages of the last install

After an install changes `node_modules/.pnpm/lock.yaml` of a project, the next check in the same check process SHALL resolve the packages again.

#### Scenario: An install between two checks

- **WHEN** a check of a product script that imports `noise` gives `TS2307`, then pnpm installs `noise`, and the same check runs again in the same check process
- **THEN** the second result has no problem for the import
