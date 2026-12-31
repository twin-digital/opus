# @thrashplay/wishem-scripts

## 0.7.0

### Minor Changes

- 425a07a: Write the type `Settings` into the generated file of a script whose sidecar has the key `stage`.
- 15c8c80: A task with the option `partial` can give its result after a stop and after its time limit.
- 15c8c80: Each stage task has the option `partial`.
- 15c8c80: Add the stage type `Asset`.
- 1095875: Add the types of the model service of a task, `ModelCommandError`, and the score and sample logic of the judge.
- 1095875: Add the field `model` of a stage, the model service of a task over the task process, and the gate for a stage that asks a model.
- 1095875: Add `renote` to `StageOutcome`: the notes of `make` replace the notes of a picture that `runs` holds, and the reserved notes stay.
- 7669796: The judge makes no leak check and holds back no note: it cuts a note to 500 characters and passes the notes of the nearest sample on. The configuration of an image trial gets `judge.samples` 5 as default and the key `baseline`. A submit freezes the pair and series slots, so the gates `pair` and `series` run for a run of a few slots. `evaluate` makes the baseline arm when `baseline` is true, and records it in `run.json`.
  
  A submit, an evaluate, and the baseline arm replace each run of 5 words that a note shares with the criteria with `[removed]`. A set gate with a member slot that is not in the run is advisory. The baseline arm uses the same gate files.
  
  The model host replaces each run of 5 words of the criteria in a model answer with `[removed]`, one JSON string at a time. `scrubNote` moves to `@thrashplay/wishem-scripts`.
  
  The key `leakCheck` of the run configuration (`on` or `off`, default `on`) turns off the word-for-word scrub of the judge notes in the final check and in the model host of the run. `run.json` records the value.
  
  `init` records the sha256 of each slot file in `run.json` (`startSlots`). `submit` refuses, with no submit counted and no judge call, a slot whose file still has the starting bytes.
  
  With the leak check off, the model host returns each answer unchanged. The made-in-Wishem check decides by the source stage of the asset: a hand edit or a step that the designer wrote after a `Generate` stage passes. `evaluate` records each written step in `run.json` (`writtenSteps`).

### Patch Changes

- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 445a64a: A picture that a stage dropped in an earlier run and that passes now gets the notes that `make` gives, for example `check` `pass` (#2504).
- fb054dd: The baseline arm of the image trial sends only the art direction of the brief (the sections `The world` and `Requirements`) and the name, size, and role of the slot. It records `baselinePromptLength` in `run.json`.
- 53e6843: A stage with a model service records the criteria mark of the service in the note `criteria`. A stage with `each` judges each input picture again when the criteria mark changes.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
  - @thrashplay/wishem-core@0.6.0

## 0.6.1

### Patch Changes

- aacfb41: The tests of the package pass when a pipeline stages folder has a `views` folder.

## 0.6.0

### Minor Changes

- a6e3b89: Add the loader option `productProcess` (`play`, `play-test`, or `check`) to `readScriptSources`, `loadScriptSet`, and `loadScripts`. It selects the text of a package that an install adds after the start of a product process.
- 53538e1: Add `stage()`, `stageMark`, and the key `stage` of a script sidecar.
- 53538e1: Add `codeHash`. Each script of a loaded script set has the hash of its code.
- 53538e1: Add the option `builtInScripts` of the script loader, the script host, the task process, and `recordedLibrary`.
- 53538e1: The script loader strips the types of the `.ts` files of a load under `node_modules`.
- 53538e1: The types of a script and of a view give a `component-list` prop as a list of strings.

### Patch Changes

- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- d044b71: Add `recordLinkedVersions` to the entry `node`: it records the base version of each package that a start record lacks, and `packagesForNewProcess` uses that base.
- Updated dependencies [3ffd5d5]
- Updated dependencies [10db05b]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [53538e1]
  - @thrashplay/wishem-core@0.5.0

## 0.5.0

### Minor Changes

- fc7daed: A workbench script, and the check of the product scripts, read only the packages of their side.
- fc7daed: The workbench scripts start again after an install, at the next load of the scripts.
- 4a116c3: A script reads a component of an asset with the lookup `assetComponent`.
- 80ea38b: The context of a task has the member `eachImage`, with the types `EachImage`, `ImageListItem`, `ImageResult`, and `EachImageOptions`.

### Patch Changes

- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- 0691377: A product script that cannot load a new package says that play starts again to load it.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- a988acb: A save of a workbench script loads each changed package version, and the callout `New versions` then removes the workbench entries.
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- fa1baf8: `packagesForNewProcess` names a package that was added after the start of a process and then changed to a new version.
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [3311ae3]
- Updated dependencies [0691377]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
  - @thrashplay/wishem-core@0.4.0

## 0.4.0

### Minor Changes

- 7493d98: The result of a task can hold new assets (`newAssets`). The package exports the types `TaskResult`, `ResultAsset`, and `ResultAssetComponent`.
- 7493d98: The context of a task has `newId`.
- 7493d98: A prop map cannot hold the name `newAssets`.

## 0.3.0

### Minor Changes

- 6576e6c: Use one rule for the code file names of a scripts folder (`isCodeFileName`) in the digests, the watch, and the loader. Add `digestScriptFiles` and `codeDigests`.
- 0dbc5f9: Give a task the declared secrets. `TaskContext` has `secrets`, and the type parameter `S` of `Script`, `Task`, `TaskHandler`, and `task` lists the declared names. The generated `Handlers` passes `Secrets` to `Script`. The mark of a task holds the declared names in `secrets`. `runTask` gives `context.secrets` and fails the task with `SECRET_MISSING` when a declared name has no value. The message `run` of a task process holds `secrets`.
- cab0af3: Give a task `fetch` in its context. A stop, the time limit, and a rewind abort its requests, and it sends no request after the task ends.
- 86b2797: A custom event carries values of the types `EventValue` and `EventValues`. `SendPayload` has the optional key `values`, and `CustomEvent` has the key `values` (a breaking change for a value of the type `CustomEvent`).
- 86b2797: Add `eventValuesProblem` and `EVENT_VALUE_LIMITS` to check the values of a custom event.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 95a7702: Add `task()`, the task types, `taskNames`, `taskWarnings`, and the resolve hook for the import of `task` in a script.
- 31f36d5: Add the rule of a secret name (`secretNameProblem`) and the key `secrets` of a script sidecar (`parseSecretNames`, `LoadedScript.secrets`). The generator writes the type `Secrets` for a sidecar that declares secrets.
- 7045790: Give an `asset-list` field the type `readonly string[]` in the generated types of scripts and views.
- b804b20: The scripts of a project import the packages of their side. `scriptProcessOptions` adds the package read paths of the side for a scripts folder of a project, and a link out of the project removes them. A link at `<side>/node_modules` or at `node_modules/.pnpm` counts as a link out of the project, at any target. One start walks the links once. `wishem workbench` makes the package folders and warns about each such link. `wishem build` stops for a product with `dependencies`.
- 048598d: Add `installedVersions`, which gives the installed version of each package of each side.
- 048598d: Add `packageImports`, which lists the packages that a script text imports.
- 0dba777: Bundle only the files of the product. `scripts` gets `sidePackageFolders` and `packageFolderOf` in the entry `node`. `wishem build` refuses an import of a product script or of a product package that leads to a file outside the scripts folder and the product packages (also an import with a query), keeps product packages out of the page bundle, refuses other files of the project in a bundle, and stops for a link out of the project.
- 0dba777: Name the package when the check of the product scripts fails in its code. A `ScriptError` of a load error has `packageFolder`. The check process sends it, `checkProductScripts` gives it, and `wishem build` prints the package line before the line of the check.
- 067484d: Give an `image-list` prop the type of a list of items in the script types, and give a handler a frozen list of frozen items.

### Patch Changes

- b01fd46: Update the dependents of the task chains.
- 0dbc5f9: Add the secret guard to the parent of a task process. The option `readSecrets` reads the declared secrets at each run, and the message `run` gives them to the task process. The guard refuses a result, a put, or a get that holds a value, and replaces a value in an error, a progress message, and a line. Each handler of a message of the task process is total. A value with a control character, a line separator, or a lone surrogate is not usable. `handleScriptErrors` takes an optional `mask` for the error text before the cut, and the task process masks its secrets with it.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- 494b2a7: `loadScriptSet` gives the digests of the content that it loaded. A save during a load does not stop a later reload.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- d0c11ce: The check and the write of a script or a view give no warning for a field that the prop map does not name. The generator gives that warning.
- b6f51f9: Update the dependency `@thrashplay/wishem-core`.
- d8c2186: Update the dependents of the packages that add the status of a task.
- b77d1d2: Give the type-check tests a limit of 30 s so that a slow CI runner does not time them out.
- Updated dependencies [6576e6c]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [f701cbb]
- Updated dependencies [b6f51f9]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [95a7702]
- Updated dependencies [31f36d5]
- Updated dependencies [d8c2186]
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
