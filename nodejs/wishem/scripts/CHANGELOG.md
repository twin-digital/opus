# @thrashplay/wishem-scripts

## 0.3.0

### Minor Changes

- 6576e6c: Use one rule for the code file names of a scripts folder (`isCodeFileName`) in the digests, the watch, and the loader. Add `digestScriptFiles` and `codeDigests`.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 7045790: Give an `asset-list` field the type `readonly string[]` in the generated types of scripts and views.
- b804b20: The scripts of a project import the packages of their side. `scriptProcessOptions` adds the package read paths of the side for a scripts folder of a project, and a link out of the project removes them. A link at `<side>/node_modules` or at `node_modules/.pnpm` counts as a link out of the project, at any target. One start walks the links once. `wishem workbench` makes the package folders and warns about each such link. `wishem build` stops for a product with `dependencies`.
- 048598d: Add `installedVersions`, which gives the installed version of each package of each side.
- 048598d: Add `packageImports`, which lists the packages that a script text imports.
- 0dba777: Bundle only the files of the product. `scripts` gets `sidePackageFolders` and `packageFolderOf` in the entry `node`. `wishem build` refuses an import of a product script or of a product package that leads to a file outside the scripts folder and the product packages (also an import with a query), keeps product packages out of the page bundle, refuses other files of the project in a bundle, and stops for a link out of the project.
- 0dba777: Name the package when the check of the product scripts fails in its code. A `ScriptError` of a load error has `packageFolder`. The check process sends it, `checkProductScripts` gives it, and `wishem build` prints the package line before the line of the check.
- 067484d: Give an `image-list` prop the type of a list of items in the script types, and give a handler a frozen list of frozen items.

### Patch Changes

- Updated dependencies [6576e6c]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [048598d]
- Updated dependencies [067484d]
  - @thrashplay/wishem-core@0.3.0

## 0.2.0

### Minor Changes

- fa5d657: The entry `script-types` exports `scriptSidecarTypes`, which makes the generated types of one sidecar in memory. `generateScriptTypes` calls it.
- 77e0aa0: The generated script types give a `component` field as a string.
- 8542ec9: The context of a handler reads the target of a reference with `ref(name)`.
- 8542ec9: A handler returns `through` to write the props of a target.
- 8542ec9: **Breaking:** a script prop map cannot hold the reserved name `through`.
- 8542ec9: The generator writes the type `Refs` of the targets of the `component` props.
- 1a942a6: A handler reads the entry of the bytes of a hash with `context.bytes(hash)`.
- 08fa274: A script can have a handler with a custom name. The inputs `update/send` and `update/resume` run the handler and clear a held fault.

### Patch Changes

- 5a47b17: A handler that returns a promise is a fault of the script with the message "The handler gives a promise." A later rejection of a native promise that a handler returns does not end the process. A `Proxy` with a `getPrototypeOf` trap or a `defineProperty` trap is an exception (issue #1037). A native promise whose `constructor` cannot be replaced and is not the built-in `Promise`, or that has a null prototype, is also an exception.
- 87d7979: After a rewind to before `update/start`, the scripts port sends `update/reload` before `update/start`, so `start` runs with the current code. A reload while a fault is held gives the names of `missed.changed` by the prop map of the new code. The keys of a handler result must be own names of the prop map. A handler result is an object of any class. An array, a `Map`, a `Date`, an `Error`, a `RegExp`, and a function are faults.
- 2bd1f3f: The READMEs say that a workbench script has no network, that a product construct process gets `--allow-net`, and that the `wishem` launcher needs Node.js 26 or later.
- 26b8939: A process that runs scripts continues after an asynchronous error of a script: a rejection that nobody handles, an event `error` with no listener, or a callback that throws. The process prints one line for each script and load: `the script <name> has an asynchronous error: <message>`. The error gives no fault, no input, and no change of the state. An error that no script made ends the process with exit code 1 and its text on the standard error (issue #1037).
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- 1203318: A helper file that is gone before the scan reads it no longer fails the scan of the scripts folder. The reload tests of the script host wait for their own events.
- Updated dependencies [277a081]
- Updated dependencies [44d040b]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [dc1fdb5]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- 95ac750: The generated script types give a `bytes` field and an `asset` field as a string.
- 95ac750: `checkScripts` and `parseScriptSidecar` check a script and its sidecar.
- 95ac750: `generateScriptTypes` of the entry `script-types` writes the type of the props and the prop map of each script.
- 95ac750: `loadScripts` of the entry `node` loads the scripts of a folder.
- 95ac750: `createLookups` gives the lookups of the context of a handler.
- 95ac750: New package: the script contract of Wishem, with the script types, the lookups, and `random`.
- 95ac750: `createRandom` gives the values of `random()` from the sequence number and the component.
- 035fc7b: `loadScriptSet` loads the scripts of a folder with a new import token, with a digest of each script and of the set.
- 035fc7b: A script can have a handler of the event `reload`.
- 035fc7b: `watchScripts` reports each change of a file of a script of a folder.

### Patch Changes

- Updated dependencies [5ea9a44]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [51689f8]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [dacd357]
- Updated dependencies [0cba44c]
- Updated dependencies [f92552b]
- Updated dependencies [046306c]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [95ac750]
- Updated dependencies [3717332]
- Updated dependencies [3717332]
- Updated dependencies [3717332]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [37070eb]
- Updated dependencies [5888d4b]
- Updated dependencies [ecc7fc3]
- Updated dependencies [274f162]
- Updated dependencies [21aa38f]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b655a01]
  - @thrashplay/wishem-core@0.1.0
