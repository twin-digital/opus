# wishem/agent/code-check Specification

## Purpose

Defines the check of the code of a script or a React view: what the tools `checkScript` and `checkView` take and give, which problems the check finds, how its limits end it, and what the process that runs it can reach.

## Requirements

### Requirement: The tools checkScript and checkView check code and write nothing

`checkScript` and `checkView` SHALL take `target`, `name`, `code`, and the optional `sidecar`, and SHALL check the code as the file `<name>.ts` of the scripts folder, or `<name>.tsx` of the views folder, of the target. They SHALL write no file, send no input, and run no code of the project. A name SHALL match `^[A-Za-z][A-Za-z0-9]*$`. With no `sidecar`, they SHALL use the sidecar of the name in the code part of the target.

#### Scenario: A correct script

- **WHEN** a client calls `checkScript` for the target `product` with the name `Color` and the code of `Color.ts` of the sample product
- **THEN** the result holds `passes: true` and no problem, the record of the hub holds no new input, and no file of the project changes

#### Scenario: A correct view

- **WHEN** a client calls `checkView` for the target `product` with each of the names `ClearColor`, `Count`, and `Sprite`, and the code of the view of the sample product
- **THEN** each result holds `passes: true`

#### Scenario: A view of the workbench

- **WHEN** a client calls `checkView` for the target `workbench` with the name `AppBar` and the code of the view `AppBar`, which imports a component of the workbench page
- **THEN** the result holds `passes: true`

#### Scenario: A new script

- **WHEN** a client calls `checkScript` with the name `Flicker`, which has no file, and a `sidecar` with a component type of the target
- **THEN** the result is the result of the check of that code

#### Scenario: A new script with no sidecar

- **WHEN** a client calls `checkScript` for the name `Flicker`, which has no file, with no `sidecar`
- **THEN** the result is an error result with the text `The script Flicker has no sidecar. Give the argument sidecar with the ID of its component type.`

#### Scenario: A name with a path

- **WHEN** a client calls `checkView` with the name `../secret`
- **THEN** the result is the error result of `readView` for that name

### Requirement: A check with problems is a result

A check that ran SHALL give a result that is not an error result, with `passes`, `problems`, `more`, `warnings`, `props`, and `types`. `passes` SHALL be true when the check found no problem. Each problem SHALL have the `file` and the `message`, and the `line`, the `column`, and the `code` of TypeScript when it has them. The result SHALL hold at most 50 problems, and `more` SHALL be the number of the other ones. `design.md`, "Interfaces", gives the form.

#### Scenario: A wrong type

- **WHEN** a client calls `checkScript` with the name `Color` and code whose handler of `time/advance` returns `{ color: 1 }`
- **THEN** the result holds `passes: false` and a problem with the file `Color.ts`, the line of the handler, and the code `TS2322`

#### Scenario: Many problems

- **WHEN** code has 60 type errors
- **THEN** the result holds 50 problems, and `more` is 10

#### Scenario: A problem names no path of the computer

- **WHEN** a problem of TypeScript names the absolute path of a file of the folder or of a package
- **THEN** the message of the result holds no absolute path

### Requirement: The check makes the types of the props in memory

The check SHALL make the file of the generated types (`<Name>.script.gen.ts` or `<name>.view.gen.ts`) in memory, from the sidecar and the definitions of the target at the time of the call, with the text that the generator writes. It SHALL NOT read a generated file of that name from the disk. With no `props` in the sidecar, it SHALL make the prop map from the labels of the fields, and the result SHALL hold that map in `props`.

#### Scenario: A field that was added before the call

- **WHEN** a client calls `addField` for `Color` with the label `rate` and the type `number`, and then `checkScript` with a sidecar that maps `rate` to the new field and code that reads `rate` as a number
- **THEN** the result holds `passes: true`

#### Scenario: A generated file that is not current

- **WHEN** the scripts folder holds a `Color.script.gen.ts` with the prop `old`, and code uses the prop `old`, which the sidecar does not have
- **THEN** the result holds a problem for `old`

#### Scenario: A sidecar with no props

- **WHEN** a client calls `checkScript` with `sidecar: { "componentType": <Counter> }`
- **THEN** `props` of the result maps `count` to the field `count`, and `types` holds the member `count`

#### Scenario: A field that does not exist

- **WHEN** the sidecar maps the prop `size` to a field that the component type does not have
- **THEN** the result holds the warning of the generator for that prop, and code that uses `size` has a problem

#### Scenario: A component type that does not exist

- **WHEN** the sidecar names a component type that the target does not have
- **THEN** the result holds a problem for the sidecar that names the component type

### Requirement: The check gives no warning for a field with no name

The warnings of `checkScript`, `checkView`, `writeScript`, and `writeView` SHALL NOT hold the warning of a field that the prop map does not name. The generator keeps that warning.

#### Scenario: A field that the code does not use

- **WHEN** the component type has a field that the prop map does not name, and the code does not use it
- **THEN** the result holds `passes: true`, and `warnings` holds no line for that field

### Requirement: The check of a script finds what the load refuses

The check of a script SHALL give a problem for syntax that Node.js cannot strip, a type import with no `import type`, a value import of a file with a path that Node.js does not load, a default export that is not an object of handlers, a handler that is not a function, a handler name that is not correct, an `async` handler, and a second script of one component type. The text for a fault of the load SHALL be the text of the load.

A value import of a `.js` or `.jsx` file that has a `.ts` or `.tsx` file of the same name beside it SHALL be a problem in each file of the folder that the check reads. The text SHALL name both files.

A link in the scripts folder SHALL be a problem for each path that the check reads through it, at the file or at a parent folder, and the check SHALL read no file through it. Each top-level code file name of the scripts folder that is a link SHALL be a problem, also when no code imports it. A file that an argument or a text replaces is not read from the folder. While an import reaches a link, the check SHALL give no type problem. A link to a file out of the folder that the code imports gives the error result of "A link out of the folder".

#### Scenario: Syntax that Node.js cannot strip

- **WHEN** the code holds an `enum`
- **THEN** the result holds a problem with the code `TS1294`

#### Scenario: A value import with a .js path

- **WHEN** the code imports the value `COLORS` from `./colors.js`, and the folder holds `colors.ts`
- **THEN** the result holds a problem that names the path `./colors.ts`

#### Scenario: A .js file beside a .ts file

- **WHEN** the code, or a helper file of the folder, has a value import of `./k.js` or a `require` of `./k`, and the folder holds `k.js` and `k.ts`
- **THEN** the result holds a problem at the specifier that names `./k.js` and `./k.ts`, and says to import `./k.ts` or to remove one of the two files

#### Scenario: A type import beside a .js file

- **WHEN** the code has `import type` of `./k.js`, and the folder holds `k.js` and `k.ts`
- **THEN** the result holds no problem for the import

#### Scenario: A linked JavaScript helper file

- **WHEN** the code imports `./h.js`, and `h.js` is a link to `sub/h.js`
- **THEN** the result holds the problem `h.js: the file is not state: it is not a regular file`

#### Scenario: A linked TypeScript helper file

- **WHEN** the code imports `./h.ts`, and `h.ts` is a link to `sub/h.ts`
- **THEN** the result holds the problem `h.ts: the file is not state: it is not a regular file`

#### Scenario: A linked folder

- **WHEN** the code imports `./d/h.js`, and the folder `d` is a link to `a/b`
- **THEN** the result holds the problem `d/h.js: the file is not state: d is a link`, and the check reads no import of `d/h.js`

#### Scenario: A link that no code imports

- **WHEN** `h.js` of the scripts folder is a link, and no code imports it
- **THEN** the result holds the problem `h.js: the file is not state: it is not a regular file`

#### Scenario: A value import with a .ts path

- **WHEN** the code imports the value `COLORS` from `./colors.ts`, and the folder holds `colors.ts`
- **THEN** the result holds `passes: true`

#### Scenario: No default export

- **WHEN** the code has no default export, or the default export is a function, an array, or a number
- **THEN** the result holds the problem `Count.ts: the default export is not an object of handlers`

#### Scenario: A handler with no annotation

- **WHEN** the code is `export default { 'time/advance': () => ({ color: 1 }) }` with no `satisfies`
- **THEN** the result holds a problem at the default export with the code `TS1360`

#### Scenario: A handler name

- **WHEN** the default export has the handler `Reset_Title`
- **THEN** the result holds the problem of the load for that name

#### Scenario: An async handler

- **WHEN** a handler of the default export is `async`
- **THEN** the result holds `passes: false`

#### Scenario: A prop that the prop map does not have

- **WHEN** a handler of `Color` with no annotation of its result returns `{ color: '#b91c1c', colour: '#b91c1c' }`
- **THEN** the result holds a problem that names the prop `colour`

#### Scenario: A second script of one component type

- **WHEN** a client calls `checkScript` with the name `Other` and a sidecar with the component type of the script `Color` of the folder
- **THEN** the result holds the problem `Color.script.json and Other.script.json have the same component type <ID>`

#### Scenario: Types that the script declares

- **WHEN** the code declares its own type of the props, equal to the generated type, and annotates the handlers with `Script<Props>`
- **THEN** the result holds `passes: true`

### Requirement: A helper file of a script names a path that Node.js loads

A helper file is a file of the folder, other than the checked code, that the check reads as code. A value import or a `require` of a relative path in a helper file SHALL be a problem at the specifier when the check reads the types of a file for the path, and Node.js finds no file for the path. The text SHALL name the path and the file that the check reads. A type import SHALL be no problem of this rule.

An `import` in a helper file of a file that Node.js finds and cannot load SHALL be a problem at the specifier with the text of the load. This applies to a `.json` file with no `with { type: 'json' }`, and to a `.tsx` or `.jsx` file.

#### Scenario: A value import of a missing file in a helper file

- **WHEN** the folder holds `k.ts` and no `k.js`, and a helper file has a static or dynamic value import or an export from of `./k.js`
- **THEN** the result holds a problem at the specifier in the helper file with the text `Node.js does not load "./k.js". Use the path "./k.ts".`

#### Scenario: A path with no ending that Node.js cannot load

- **WHEN** the folder holds `k.ts` and no other file for `./k`, and a JavaScript helper file has an export from `./k` or a `require` of `./k`
- **THEN** the result holds a problem at the specifier with the text `Node.js does not load "./k". Use the path "./k.ts".`

#### Scenario: A type import of a missing file in a helper file

- **WHEN** the folder holds `k.ts` and no `k.js`, and a helper file has `import type` of `./k.js`
- **THEN** the result holds no problem for the import

#### Scenario: An import of a JSON file in a helper file

- **WHEN** a helper file has a static or dynamic `import` of `./k.json` with no `with { type: 'json' }`
- **THEN** the result holds a problem in the helper file with the text `Node.js loads "./k.json" only with { type: 'json' }.`
- **AND** an `import` with the attribute, or a `require('./k.json')`, gives no problem of this rule

### Requirement: A require in a helper file loads the file that the check reads

A `require` in a helper file that loads one file, while the check reads the types of a different file, SHALL be a problem at the specifier. The text SHALL name both files.

#### Scenario: A require that loads a different file

- **WHEN** a JavaScript helper file has `require('./k')`, and the folder holds `k.json` and `k.ts`
- **THEN** the result holds a problem at the specifier that says that `./k` loads `./k.json` and that the check reads the types of `./k.ts`

#### Scenario: A require that loads the index file of a folder

- **WHEN** a JavaScript helper file has `require('./d')`, and the folder holds `d/index.js` and `d.ts`
- **THEN** the result holds a problem at the specifier that names `./d/index.js` and `./d.ts`

### Requirement: A load that Node.js does is no missing module

A `require` or a value import of a relative path in a JavaScript helper file SHALL give no `Cannot find module` problem when Node.js finds a file for the path. For an import, the file has the extension `.js`, `.mjs`, or `.cjs`. This applies also when the check reads the types of no file for the path.

#### Scenario: A require of a file with no types

- **WHEN** a JavaScript helper file has `require('./k.cjs')` or `require('./k')`, and the folder holds only `k.cjs`, or only `k.js`
- **THEN** the result holds no problem for the `require`

#### Scenario: A require of a folder

- **WHEN** a JavaScript helper file has `require('./d')`, and the folder holds `d/index.js` and no other file for `./d`
- **THEN** the result holds no problem for the `require`

#### Scenario: An import of a file with no types

- **WHEN** a JavaScript helper file has `import { v } from './k.cjs'` or `export { v } from './k.cjs'`, and the folder holds only `k.cjs`
- **THEN** the result holds no problem for the import

### Requirement: The check of a view finds what the renderer refuses

The check of a view SHALL check the JSX and the default export of the code as a React component of the generated props. It SHALL give a problem for a default export that is not a function, for a required prop that the prop map does not have, for a sidecar whose kind is not `react`, for a reserved prop name, and for a second React view of one component type. A view that declares its prop `wishem` as `ViewTools` with no names SHALL pass.

#### Scenario: A wrong value for setField

- **WHEN** the code of a view calls `wishem.setField('count', 'ten')` with the generated props, and `count` is a `number` field
- **THEN** the result holds a problem with the code `TS2345` and the line of the call

#### Scenario: A prop with no undefined

- **WHEN** a view declares `count: number` for a `number` field
- **THEN** the result holds a problem at the default export with the code `TS2322`

#### Scenario: A memo

- **WHEN** the default export of a view is the result of `memo`
- **THEN** the result holds a problem that says that the default export is not a function

#### Scenario: An element that does not exist

- **WHEN** the code of a view holds `<notatag />`
- **THEN** the result holds a problem with the code `TS2339`

#### Scenario: A second view of one component type

- **WHEN** a client calls `checkView` with the name `Other` and a sidecar with the component type of the React view `Count` of the folder
- **THEN** the result holds the problem `the sidecars Count.view.json and Other.view.json name the same component type <ID>. No view is drawn.`, and a PixiJS view of the same component type gives no problem

#### Scenario: A PixiJS sidecar

- **WHEN** a client calls `checkView` for a name whose sidecar has the kind `pixi`
- **THEN** the result holds a problem that names the kind, and says that the check takes React views only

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

### Requirement: The limits of a check end it

A check SHALL end at 10 seconds and at 512 MB of JavaScript heap. The code SHALL have at most 256 KiB, the sidecar 64 KiB, and the files of the folder that the code imports 200 files, 256 KiB for each file, and 4 MiB together. One check SHALL run at a time, and at most 4 SHALL wait. Each limit SHALL give an error result that names the limit. The workbench SHALL continue, and the next check SHALL run.

#### Scenario: Types that do not end

- **WHEN** a client calls `checkScript` with code whose types need more time than the limit
- **THEN** the result is an error result that starts with `The check did not end in 10 seconds, so it was stopped.`, the process of the check is gone, and the next check gives its result

#### Scenario: Types that need too much memory

- **WHEN** a client calls `checkScript` with code whose types need more memory than the limit
- **THEN** the result is an error result that starts with `The check needed more than 512 MB of JavaScript heap, so it was stopped.`, the workbench continues, and the next check gives its result

#### Scenario: Code that is too large

- **WHEN** a client calls `checkScript` with code of 262145 bytes
- **THEN** the result is an error result that names the size and the limit, and no check runs

#### Scenario: A file that is too large or is not a regular file

- **WHEN** the code imports a file of the folder with 262145 bytes, or a path of the folder that is a FIFO
- **THEN** the result is an error result that names the file, and the check does not read the file

#### Scenario: Too many checks

- **WHEN** one check runs and 4 wait, and a client sends one more
- **THEN** the result of that one is an error result that says that 5 checks run or wait, and the other checks give their results

### Requirement: A check process runs no code of the designer and leaves nothing

The check SHALL run in a child process of the workbench process that starts at the first check. The process SHALL have no permission to write a file, to start a process, or, on Node.js 26, to use the network, and an empty environment. Its working folder SHALL NOT be a folder of a package or of a project. It SHALL end after 60 seconds with no check, when the tool server closes, and when the workbench process ends, also during a check.

#### Scenario: The code does not run

- **WHEN** the code of a check has a statement at its top level that writes a file
- **THEN** the file does not exist after the check

#### Scenario: The memory limit leaves no file

- **WHEN** a check ends at the memory limit, and the core file limit of the shell is open
- **THEN** the process of the check did not abort, and the working folder of the process, the folder of the package, and the checked folder have no new file

#### Scenario: The tool server closes during a check

- **WHEN** the tool server closes while a check runs
- **THEN** the call gets an error, and the process of the check is gone before the close ends

#### Scenario: The workbench process is killed during a check

- **WHEN** the workbench process gets `SIGKILL` while a check runs that does not end, or while the process of the check starts
- **THEN** at most 2 seconds later the process of the check is gone

#### Scenario: A workbench with no check

- **WHEN** the workbench runs and no client calls a check tool
- **THEN** no process of a check exists

### Requirement: checkCode is the check of the package agent

`@thrashplay/wishem-agent` SHALL export `createCodeChecker`, whose `checkCode(kind, name, code, sidecar, definitions, files)` gives the result of a check, with no tool server and no hub. `files` SHALL give the folder and texts that replace files of the folder. The arguments `code` and `sidecar` SHALL go before the texts, and the texts before the files. A folder that does not exist SHALL be an empty folder. A limit or a fault SHALL reject with a `CodeCheckError` that has a `reason`.

#### Scenario: A text replaces a file

- **WHEN** `files.texts` gives a text for `colors.ts`, and the file `colors.ts` of the folder has a different text
- **THEN** the check uses the text

#### Scenario: A text for a file that does not exist

- **WHEN** `files.texts` gives `Other.script.json` with the component type of the checked sidecar, and the folder has no such file
- **THEN** the check gives the problem of the second script

#### Scenario: A file that the texts remove

- **WHEN** `files.texts` gives `null` for `colors.ts`, and the code imports `./colors.ts`
- **THEN** the check gives a problem for the import

#### Scenario: A folder that does not exist

- **WHEN** `files.folder` does not exist, and `files.texts` gives `colors.ts`, which the code imports
- **THEN** the check uses the text and gives its result

#### Scenario: A text for the checked code

- **WHEN** `files.texts` gives a different text for the code file, for its sidecar, or for its generated file
- **THEN** the check uses the arguments `code` and `sidecar` and the types that it makes

### Requirement: checkScript and checkView check against the code part

The texts of the code part SHALL replace the files of the folder. With a `sidecar`, `checkScript` and `checkView` SHALL use the sidecar that `writeScript` or `writeView` checks for the same arguments. A target whose code part is not in the state SHALL give the error result `The <target> keeps no code in the state.`

#### Scenario: A sidecar of the state that is not on the disk yet

- **WHEN** a wish wrote the script `Hold` with its sidecar, the storage did not write the files yet, and a client calls `checkScript` with the name `Hold` and no `sidecar`
- **THEN** the check uses the sidecar of the state, and gives its result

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

### Requirement: The check of a script knows the web globals of a task

The check of a script SHALL declare the globals `Response`, `Headers`, `AbortController`, `AbortSignal`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`, with `console`, for each script of each target. It SHALL declare no other global of Node.js or of a web browser, so `fetch`, `process`, `Buffer`, `require`, `setTimeout`, and `document` stay unknown names.

#### Scenario: A task that fetches

- **WHEN** a client calls `checkScript` with a task that calls the `fetch` of its context, reads `response.ok` and `response.arrayBuffer()`, and puts the bytes with `bytes.put`
- **THEN** the result holds `passes: true`

#### Scenario: A handler that is not a task calls fetch

- **WHEN** the code of a script has a synchronous handler that calls `fetch`
- **THEN** the result holds the problem of the requirement "The check refuses a global fetch" for the call

#### Scenario: Base64 with atob

- **WHEN** the code of a task decodes a base64 text with `atob`
- **THEN** the result holds no problem

#### Scenario: Buffer

- **WHEN** the code of a script uses `Buffer.from(text, 'base64')`
- **THEN** the result holds a problem with the code `TS2591` or `TS2304` for `Buffer`

### Requirement: Each declared global exists in a task process

Each global that the check of a script declares, and each member that it declares for one of them, SHALL exist in a real task process on Node.js 24 and on Node.js 26. A test SHALL read the declared names from the declaration text of the check, not from a second list.

#### Scenario: The globals in a task process

- **WHEN** the test runs a task in a task process that gives the type of each declared global and the presence of each declared member
- **THEN** each global is defined and each member is present, on Node.js 24 and on Node.js 26

### Requirement: checkScript takes the declared secrets of a sidecar

The argument `sidecar` of `checkScript` SHALL take the optional `secrets`, a list of secret names. With `secrets`, the checked sidecar SHALL declare exactly those names in their order, and `[]` SHALL declare none. With no `secrets`, the checked sidecar SHALL keep the `secrets` of the sidecar of the state. A list that breaks the rules of a script sidecar SHALL give the problem of the load for the sidecar file.

#### Scenario: A new script with a secret

- **WHEN** a client calls `checkScript` with the name `Fetcher`, which has no file, and `sidecar: { "componentType": <Fetcher>, "secrets": ["fake-image"] }`
- **THEN** the result holds `passes: true`, and `types` exports `Secrets` with `'fake-image'`

#### Scenario: A bad name

- **WHEN** a client calls `checkScript` with `sidecar.secrets` set to `["Fake_Image"]`
- **THEN** the result holds a problem for `Fetcher.script.json` with the text of the load for that name, and `passes: false`

### Requirement: The check refuses a global fetch

For each use of the global `fetch` in a script or in a helper file of its folder (TypeScript or JavaScript), also as `globalThis.fetch`, the check SHALL give one problem at the name with the text `fetch is not a global of a script. A task uses the network with the fetch of its context: task(async (props, { fetch }) => ...).` and the code of the TypeScript error.

In a JavaScript helper file, a use of the global `process` or `global`, and a computed key of `globalThis` that TypeScript cannot resolve to a declared global, SHALL also be problems. Each of these problems has the message and the code of the TypeScript error. The type check SHALL give a JavaScript helper file no other problem.

#### Scenario: Top-level code

- **WHEN** the code of a script has `const data = await fetch('http://127.0.0.1:9/a')` at the top level
- **THEN** the result holds `passes: false` and one problem at `fetch` with the text of this requirement and the code `TS2304`

#### Scenario: globalThis.fetch in a task

- **WHEN** a task calls `globalThis.fetch(url)`
- **THEN** the result holds one problem at `fetch` with the text of this requirement and the code `TS7017`

#### Scenario: A similar name in scope

- **WHEN** the code of a script has `const fetcher = 1` at the top level and calls `fetch(url)`
- **THEN** the result holds one problem at `fetch` with the text of this requirement and the code `TS2552`

#### Scenario: A helper that gets the fetch of a task

- **WHEN** a helper file has `export const download = async (fetch: TaskFetch, url: string) => (await fetch(url)).arrayBuffer()`, and a task calls `download(fetch, url)` with the `fetch` of its context
- **THEN** the result holds `passes: true`

#### Scenario: A local name fetch

- **WHEN** a pure handler declares `const fetch = (n: number) => n + 1` and calls `fetch(1)`
- **THEN** the result holds no problem for `fetch`

#### Scenario: A JavaScript helper

- **WHEN** a script imports a `.js` helper file that calls `fetch(url)` and `process.getBuiltinModule('node:fs')`
- **THEN** the result holds `passes: false`, one problem at `fetch` with the text of this requirement and the code `TS2304`, and one problem at `process` with the code `TS2591`

### Requirement: The check of a script refuses new assets in a pure handler

The check of a script SHALL refuse a handler that is not a task and whose result has the key `newAssets` in one of these forms: the declared type of the default export gives that result; or the default export is a variable whose initializer is an object literal, also in parentheses, with `satisfies`, or with `as`, and the handler is an arrow function, a function expression, or a method of that literal.

#### Scenario: A pure handler with newAssets

- **WHEN** the code of `Color` is `export default { 'time/advance': () => ({ newAssets: [] }) }` with no annotation
- **THEN** the result holds `passes: false` and one problem only: `The handler "time/advance" returns "newAssets", but only a task can add assets.`

#### Scenario: A pure handler of an annotated script

- **WHEN** the code of `Color` is `const script: Script<P> = { 'time/advance': () => ({ color: 'a', newAssets: [] }) }` and `export default script`
- **THEN** the result holds `passes: false` and one problem only: `The handler "time/advance" returns "newAssets", but only a task can add assets.`

### Requirement: The check of a script names the problem of new assets

When the code has no TypeScript error, the problem is `The handler "<name>" returns "newAssets", but only a task can add assets.`, also with no annotation of the result. It SHALL give no such problem for a task. In a different form, the check can give no such problem, and the update subsystem refuses the result when the handler runs.

#### Scenario: A task with newAssets

- **WHEN** the code of `Generator` has `generate: task(async (_props, { newId }) => ({ newAssets: [{ id: newId('asset'), components: [] }] }))`
- **THEN** the result holds `passes: true`
