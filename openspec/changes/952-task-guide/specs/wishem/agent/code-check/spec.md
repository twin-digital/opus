## MODIFIED Requirements

### Requirement: Code reaches only its folder and the type packages

A script SHALL import only files of its folder, types and `task` of `@thrashplay/wishem-scripts`, and the packages of its side. A view SHALL import only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`. A view of the workbench page SHALL also import files of the source folder of the page and `@thrashplay/wishem-ui`. Each other import, a reference directive, and `// @ts-nocheck` SHALL be a problem. The check SHALL read no other file because of the code.

#### Scenario: A Node.js module

- **WHEN** the code of a script imports `node:fs`
- **THEN** the result holds a problem that names `node:fs` and what a script can import, with the types and the value `task` of `@thrashplay/wishem-scripts`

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

- **WHEN** the code of a script has the value import `import { isTask } from '@thrashplay/wishem-scripts'`, or the code of a view has `import x = require('@thrashplay/wishem-renderer-react')`
- **THEN** the result holds a problem that says to import only types, and for the script also the value `task`

#### Scenario: The value task

- **WHEN** the code of a script has `import { task } from '@thrashplay/wishem-scripts'` and a default export with a task handler
- **THEN** the result holds no problem for the import

#### Scenario: A workbench view imports the toolkit

- **WHEN** a client calls `checkView` for the target `workbench` with the name `Note` and code that imports `Badge` from `@thrashplay/wishem-ui` and draws it, and the views folder is the folder of a project
- **THEN** the result passes with no problem

#### Scenario: A subpath of the toolkit or a product view

- **WHEN** a workbench view imports `@thrashplay/wishem-ui/src/index.ts`, or a view of the target `product` imports `@thrashplay/wishem-ui`
- **THEN** the result holds a problem that names the module and what a view of that target can import

## ADDED Requirements

### Requirement: A script imports the value task in one form only

In the code of a script, an import declaration of `@thrashplay/wishem-scripts` SHALL pass the rule when it has no default name, no namespace, and only named items, and each item is a type-only item or has the imported name `task`. Each other value form (for example a namespace import, another name, `export ... from`, and a dynamic `import()`) SHALL be the problem `Import only types and the value "task" of "@thrashplay/wishem-scripts".`

#### Scenario: A renamed task and an inline type

- **WHEN** the code of a script has `import { task as background, type Script } from '@thrashplay/wishem-scripts'`, or `import { type Script } from '@thrashplay/wishem-scripts'` with only inline type items
- **THEN** the result holds no problem for the import

#### Scenario: The require form

- **WHEN** the code of a script has `import x = require('@thrashplay/wishem-scripts')`
- **THEN** the result holds the problem `Import only types and the value "task" of "@thrashplay/wishem-scripts".`

#### Scenario: A namespace import

- **WHEN** the code of a script has `import * as scripts from '@thrashplay/wishem-scripts'`
- **THEN** the result holds the problem `Import only types and the value "task" of "@thrashplay/wishem-scripts".`

#### Scenario: Two names

- **WHEN** the code of a script has `import { task, random } from '@thrashplay/wishem-scripts'`
- **THEN** the result holds that problem one time, at the position of the specifier

### Requirement: The check of a script knows the web globals of a task

The check of a script SHALL declare the globals `fetch`, `Response`, `Headers`, `AbortController`, `AbortSignal`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`, with `console`, for each script of each target. It SHALL declare no other global of Node.js or of a web browser, so `process`, `Buffer`, `require`, `setTimeout`, and `document` stay unknown names.

#### Scenario: A task that fetches

- **WHEN** a client calls `checkScript` with a task that calls `fetch` with the `signal` of its context, reads `response.ok` and `response.arrayBuffer()`, and puts the bytes with `bytes.put`
- **THEN** the result holds `passes: true`

#### Scenario: A handler that is not a task calls fetch

- **WHEN** the code of a script has a synchronous handler that calls `fetch`
- **THEN** the result holds no problem for the call, and the topics `tasks` and `script-api` say what happens in each host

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
