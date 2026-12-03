## ADDED Requirements

### Requirement: A load error gives the folder of the failed package

When a code file does not load, the `ScriptError` of the loader SHALL have `packageFolder`: the folder of the first package in the stack frames of the error (else in its message), else `undefined`. The message SHALL not change. A value that throws when the loader reads it SHALL give `undefined`.

#### Scenario: A package that throws at the load

- **WHEN** a product script imports a package whose code file runs `throw new Error('needs a browser window')` when it loads
- **THEN** the message of the `ScriptError` is `Count.ts: the code file cannot be loaded: needs a browser window`, and the real path of `packageFolder` is the real folder of the package in `node_modules/.pnpm`

#### Scenario: A package that Node.js cannot resolve

- **WHEN** a product script imports a package whose `package.json` has only the export condition `browser`
- **THEN** the real path of `packageFolder` is the real folder of the package in `node_modules/.pnpm`

#### Scenario: An error of the script itself

- **WHEN** `Count.ts` throws `Error('boom')` when it loads, and it imports no package
- **THEN** `packageFolder` is `undefined`

### Requirement: Only a package of the project side counts

A path SHALL name the failed package only when the real path of its package folder is below the real project root and in the package folders of the side of the scripts (`sidePackageFolders`). A path of Wishem itself SHALL not count.

#### Scenario: A loader of Wishem in the stack

- **WHEN** `Count.ts` throws `Error('boom')` when it loads, and the stack holds the frame of the script and a frame `/x/node_modules/@thrashplay/wishem-scripts/dist/read-sources.js`, in either order
- **THEN** `packageFolder` is `undefined`

### Requirement: The folder of a package of a path

`packageFolderOf(path)` of the entry `node` SHALL give the part of a path up to the segment after the last `node_modules` segment, or up to two segments when that segment starts with `@`. A `file://` URL SHALL give a path of the file system. A path with no `node_modules` segment SHALL give `undefined`.

#### Scenario: A path in the virtual store

- **WHEN** a test calls `packageFolderOf` with `/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n/lib/a.js`
- **THEN** the result is `/p/node_modules/.pnpm/@s+n@1.0.0/node_modules/@s/n`

#### Scenario: A path of a script

- **WHEN** a test calls `packageFolderOf` with `/p/product/scripts/Count.ts`
- **THEN** the result is `undefined`
