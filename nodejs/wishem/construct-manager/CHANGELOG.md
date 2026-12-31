# @thrashplay/wishem-construct-manager

## 0.7.0

### Minor Changes

- b660b44: `checkProductScripts` takes the option `signal`, which stops the check and its child process.
- 34ce665: Add the option `load` of `createConstructList`: the construct list refuses `constructs/start` while the load part is not loaded (`RUN_HELD_MESSAGE`).
- 1095875: Add the model host `createModelHost`, which runs the Claude command for the model service of a task.
- 1095875: Add the field `model` of a stage, the model service of a task over the task process, and the gate for a stage that asks a model.
- 27d3024: Add the `limitTimer` option to the child process launcher, `checkProductScripts`, and the script host, so tests can control the time limits.

### Patch Changes

- b8275d8: Add `line` to the fault of a handler in the part `update`: the line of the first frame of the stack in the code file of the script.
- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 425a07a: Update the Wishem dependencies for stage types of a wish.
- 15c8c80: A task with the option `partial` can give its result after a stop and after its time limit.
- 3759c46: Update the documents of the image history and the dependents of the changed packages.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 683d7f7: The context of a task reads the props of a component of each script of the loaded set (#2506).
- fb054dd: The baseline arm of the image trial sends only the art direction of the brief (the sections `The world` and `Requirements`) and the name, size, and role of the slot. It records `baselinePromptLength` in `run.json`.
- 7669796: The judge makes no leak check and holds back no note: it cuts a note to 500 characters and passes the notes of the nearest sample on. The configuration of an image trial gets `judge.samples` 5 as default and the key `baseline`. A submit freezes the pair and series slots, so the gates `pair` and `series` run for a run of a few slots. `evaluate` makes the baseline arm when `baseline` is true, and records it in `run.json`.
  
  A submit, an evaluate, and the baseline arm replace each run of 5 words that a note shares with the criteria with `[removed]`. A set gate with a member slot that is not in the run is advisory. The baseline arm uses the same gate files.
  
  The model host replaces each run of 5 words of the criteria in a model answer with `[removed]`, one JSON string at a time. `scrubNote` moves to `@thrashplay/wishem-scripts`.
  
  The key `leakCheck` of the run configuration (`on` or `off`, default `on`) turns off the word-for-word scrub of the judge notes in the final check and in the model host of the run. `run.json` records the value.
  
  `init` records the sha256 of each slot file in `run.json` (`startSlots`). `submit` refuses, with no submit counted and no judge call, a slot whose file still has the starting bytes.
  
  With the leak check off, the model host returns each answer unchanged. The made-in-Wishem check decides by the source stage of the asset: a hand edit or a step that the designer wrote after a `Generate` stage passes. `evaluate` records each written step in `run.json` (`writtenSteps`).
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 23caeb9: Dependency bump: `@thrashplay/wishem-fake-image-service` answers the animate and tileset requests.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- a63dcad: The script host and the sync bridge take an option for the time before `SIGKILL` at a close. The default stays 5 seconds.
- a4ecc04: Make the colour conversions of the art judge faster, and shorten one slow test of the construct manager. The results are the same.
- 52a7eca: Add the `thawMs` option to the child process launcher. It sets the time limit of the thaw of the earlier process. The default is `startMs`, so the behavior is the same.
- Updated dependencies [b8275d8]
- Updated dependencies [4795873]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [425a07a]
- Updated dependencies [425a07a]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [3759c46]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [683d7f7]
- Updated dependencies [fb054dd]
- Updated dependencies [7669796]
- Updated dependencies [53e6843]
- Updated dependencies [53e6843]
- Updated dependencies [68f01fd]
- Updated dependencies [054cf13]
  - @thrashplay/wishem-update@0.7.0
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-clock@0.1.5
  - @thrashplay/wishem-host-nodejs@0.6.0
  - @thrashplay/wishem-scripts@0.7.0
  - @thrashplay/wishem-hub@0.5.0

## 0.6.1

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.
- Updated dependencies [aacfb41]
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-update@0.6.1
  - @thrashplay/wishem-scripts@0.6.1

## 0.6.0

### Minor Changes

- 53538e1: Add the option `builtInScripts` of the script loader, the script host, the task process, and `recordedLibrary`.

### Patch Changes

- 21665a1: Show each string of `util.inspect` in full in a task process, so no part of a secret value shows in a line when the string crosses the cut of 10000 characters.
- 21665a1: A task fails when the reader gives a value that the secret store refuses, also a value of more than 4096 characters.
- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 3f55d84: Add the gamepad sources to the input map: button names, the rules of the sources, the value of a stick, the order of the sources, and the value `gamepad`.
- 3f55d84: Read the gamepad in the player input subsystem at each animation frame.
- 3f55d84: Add the gamepad sources, the field `pad`, and `PAD_FIELD` to the fixture `input-map`.
- 3f55d84: Add the fake gamepad script `test-support/fake-gamepad.js` for browser tests.
- 85b12a8: Take the change of `@thrashplay/wishem-update`: a task that these packages run clears a field with `undefined`.
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- 269a6d7: Add tests of JPEG and WebP bytes: the bytes URL of a build and the image loader of PixiJS.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- a6e3b89: Name the play-test or the check in the text of a package that an install adds after the start of the product construct process.
- 5e9c780: The construct manager finds the end of a construct process also after a disconnect of its IPC channel.
- 16be692: Depend on `update`, which exports `TASK_STOPPED`.
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 2910ae0: The script host finds the end of the workbench script process also when Node.js gives no close event for it.
- 2910ae0: A task process finds the end of its child process also after a disconnect of its IPC channel.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- d77ca95: A failed restart counts a scan of the same scripts during it as no load. A change of the scripts still counts.
- 3cf4751: Update the dependencies for the session log of the workbench.
- cb8cf61: This package uses the storage subsystem that gives each image value its own asset file.
- 92ee6c7: Take the tabs of the workbench and the changes of its toolkit, renderer, and agent guide.
- 53538e1: Start a task of a workbench script with a secret only from an action of a person. The update subsystem and the script host take the option `isPerson`.
- c8cc722: Take the new versions of `@thrashplay/wishem-renderer-react` and `@thrashplay/wishem-workbench-app`.
- 78e8c20: A failed restart reports an earlier process that the construct manager kills after `thaw`, even when the process sends a message before its end.
- d044b71: The workbench script host records the base version of a package added after the start of the workbench scripts at each scan, also while a task runs or the part `update` holds a fault.
- 07aaafb: Update to the session action record with the pictures and the image calls.
- 303b53c: Take in two or more asset files that changed while no construct ran, in one input, at the first open.
- a4f5322: Grant read access to each enclosing node_modules folder of an installed package with no dependencies field, so a hoisted dependency such as ws loads in a pinned install.
- Updated dependencies [21665a1]
- Updated dependencies [3ffd5d5]
- Updated dependencies [3ffd5d5]
- Updated dependencies [85b12a8]
- Updated dependencies [10db05b]
- Updated dependencies [10db05b]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [37a3a57]
- Updated dependencies [37a3a57]
- Updated dependencies [a6e3b89]
- Updated dependencies [a6e3b89]
- Updated dependencies [16be692]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [3cf4751]
- Updated dependencies [cb8cf61]
- Updated dependencies [cb8cf61]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [d044b71]
- Updated dependencies [d044b71]
- Updated dependencies [07aaafb]
- Updated dependencies [303b53c]
  - @thrashplay/wishem-host-nodejs@0.5.0
  - @thrashplay/wishem-core@0.5.0
  - @thrashplay/wishem-clock@0.1.4
  - @thrashplay/wishem-scripts@0.6.0
  - @thrashplay/wishem-update@0.6.0
  - @thrashplay/wishem-hub@0.4.0

## 0.5.0

### Minor Changes

- fc7daed: A workbench script, and the check of the product scripts, read only the packages of their side.
- fc7daed: The workbench scripts start again after an install, at the next load of the scripts.
- 7df1742: A product construct and the workbench print one line for each new wait of a script.
- 7df1742: The entry `node` exports `waitLine`.
- 3311ae3: The run of a play-test moves to `construct-manager` as `runPlayTest`. The tool `playTest` calls it.
- 3311ae3: The subpath export `./kept-play-test` holds the form and the check of a kept play-test: `parseKeptPlayTest`, `formatKeptPlayTest`, `checkExpectations`, and `describeFailure`.
- 0691377: `LaunchedConstruct.restart` of `childProcessLauncher` moves a product construct to a new process with the same state and link address.
- 0691377: `play` and its task process read only the packages of the product closure.
- 0691377: The construct manager starts `play` again in a new process after an install of a product package. It keeps the entry, the link address, and the state, and it keeps only the ticks of the new process for a step back. `ConstructManagerOptions.onRestart` reports each restart.
- 0691377: `childProcessLauncher` calls the hook `onRestartWanted` when a restart can load a package that an install added or changed.
- 0691377: A product construct can start from the state and the sequence number of an earlier hub (`ProductHubOptions.from`). The product construct process can freeze, thaw, and resume from a state.
- 0691377: `TaskRelay.running` gives the number of tasks that run in the task process.
- 80ea38b: A task process keeps the cache of `eachImage` for its life, for the scripts of a scripts folder.

### Patch Changes

- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- a03146d: Update the Wishem dependencies for the input map.
- c795ff8: The terminal line of a write into a component of an asset shows the field label.
- 4a116c3: A script reads a component of an asset with the lookup `assetComponent`.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- 857b47f: The callout `New versions` shows no workbench entry after a restart of the workbench script process that occurs while an install runs.
- 857b47f: After a restart of the workbench script process with no switch, the scripts port keeps the last load of the process that runs.
- a988acb: A save of a workbench script loads each changed package version, and the callout `New versions` then removes the workbench entries.
- 3601685: fix(wishem): remove the package callout after an install with a restart and a rewind
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- 6e830b6: The start of a product construct no longer counts the start of its process in the limit of 10 seconds. The process has 20 seconds to start. `call-tools.ts` waits 40 seconds for an input of a construct.
- 2f5a237: The tests of a read that does not end send no ping, so a stall of the product construct process does not fail them.
- 8fddd46: A restart of `play` clears a `reloadError` when the scripts equal the version of the part `update`.
- ac8de5a: A restart whose send of `thaw` fails now gives `ended: true` when the error kills the earlier process.
- ba39647: The check of the product scripts no longer counts the start of its child process in the limit of 5 seconds. The child process has 20 seconds to start the check.
- Updated dependencies [fc7daed]
- Updated dependencies [fc7daed]
- Updated dependencies [87f514b]
- Updated dependencies [87f514b]
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [d792cd6]
- Updated dependencies [7df1742]
- Updated dependencies [7df1742]
- Updated dependencies [7df1742]
- Updated dependencies [7df1742]
- Updated dependencies [3311ae3]
- Updated dependencies [3311ae3]
- Updated dependencies [3311ae3]
- Updated dependencies [4a116c3]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [857b47f]
- Updated dependencies [a988acb]
- Updated dependencies [44d2cb1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [80ea38b]
- Updated dependencies [80ea38b]
- Updated dependencies [80ea38b]
- Updated dependencies [80ea38b]
- Updated dependencies [fa1baf8]
  - @thrashplay/wishem-scripts@0.5.0
  - @thrashplay/wishem-update@0.5.0
  - @thrashplay/wishem-host-nodejs@0.4.0
  - @thrashplay/wishem-core@0.4.0
  - @thrashplay/wishem-clock@0.1.3
  - @thrashplay/wishem-hub@0.4.0

## 0.4.0

### Minor Changes

- 7493d98: The script host prints one line for each new asset of a task result.

### Patch Changes

- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
  - @thrashplay/wishem-scripts@0.4.0
  - @thrashplay/wishem-update@0.4.0

## 0.3.0

### Minor Changes

- 6576e6c: Add the option `codeDigest` of `attachScripts` and of `attachScriptHost`. A rewind with a `codeDigest` runs no `reload` handler of code that the rewind undoes.
- 6576e6c: Add `createVersionLibrary` to `update`, and `recordedLibrary` and `codeVersions` to `construct-manager`. A process with no scripts folder can replay a record that has code.
- 188e9f7: Add the option `onLinkSubsystems` of `startProductConstruct`. It gets the IDs of the subsystems that the clients of the link hold.
- 0dbc5f9: Add the secret guard to the parent of a task process. The option `readSecrets` reads the declared secrets at each run, and the message `run` gives them to the task process. The guard refuses a result, a put, or a get that holds a value, and replaces a value in an error, a progress message, and a line. Each handler of a message of the task process is total. A value with a control character, a line separator, or a lone surrogate is not usable. `handleScriptErrors` takes an optional `mask` for the error text before the cut, and the task process masks its secrets with it.
- 0dbc5f9: A task of a workbench script or of a product script gets its declared secrets in the workbench and in `wishem start`.
  
  - `userSecretReader` of `host-nodejs/secret-store` reads the secret store of the user.
  - `startScriptHost` and `childProcessLauncher` have the option `readSecrets`.
  - The workbench uses its own secret store. `wishem start` uses the store of the user.
  - The architecture document shows the readers of the secret store.
- cab0af3: Give a task `fetch` in its context. A stop, the time limit, and a rewind abort its requests, and it sends no request after the task ends.
- 9aaeea3: Add the play-test launch: `ProductConstructStart.playTest` starts a product construct with no clock, no watch, and no tasks, and `startProductConstruct` gets the option `clock`.
- 98c27b6: A change of the product model keeps the live values of a running product construct. `productChanges` gives `replace-definitions`, `add-component`, and `remove-component` inputs, and gives `replace-model` only when the order of the owners or of the kept components changes, when a kept component gets a different type, or when an added component reuses a component ID.
- 95a7702: Add the task process with the option `net`, the task runner of the script host and of a product construct, and the bytes of a task over IPC.
- d8c2186: Keep the facts of the task results in `.wishem/tasks.json`, also in an installed workbench. The link of the workbench refuses `tasks/restore`.
- 7045790: Make `productChanges` wait for the assets of an `asset-list` value, and clear the value before a removal that it blocks.
- b804b20: The scripts of a project import the packages of their side. `scriptProcessOptions` adds the package read paths of the side for a scripts folder of a project, and a link out of the project removes them. A link at `<side>/node_modules` or at `node_modules/.pnpm` counts as a link out of the project, at any target. One start walks the links once. `wishem workbench` makes the package folders and warns about each such link. `wishem build` stops for a product with `dependencies`.
- 0dba777: Name the package when the check of the product scripts fails in its code. A `ScriptError` of a load error has `packageFolder`. The check process sends it, `checkProductScripts` gives it, and `wishem build` prints the package line before the line of the check.
- 067484d: Make `productChanges` send an `image-list` value after the assets that its items name as `candidate`.

### Patch Changes

- 6043d9f: Resume the time when a rewind removes the fault before the pause of the scripts port applies, so one turn gives the same result as separate turns.
- d5efed1: Write the asset files and `asset-files.json` with the commit step, so a save of a person is not lost. Keep a copy of a hand edit that a rewind replaces. Repair the asset files after a crash.
- 25ec09c: While the workbench runs, it refuses each install when `.npmrc` of the root of the project differs from the file at the start.
- b01fd46: Give the task outcome of the update proxy the field `cycle`.
- a472710: Update the dependents of the packages that add the byte files.
- 0dbc5f9: Give a task the declared secrets. `TaskContext` has `secrets`, and the type parameter `S` of `Script`, `Task`, `TaskHandler`, and `task` lists the declared names. The generated `Handlers` passes `Secrets` to `Script`. The mark of a task holds the declared names in `secrets`. `runTask` gives `context.secrets` and fails the task with `SECRET_MISSING` when a declared name has no value. The message `run` of a task process holds `secrets`.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- 5a225b8: A removal of an asset file keeps a save of a person in `.wishem/replaced/`.
- 494b2a7: `loadScriptSet` gives the digests of the content that it loaded. A save during a load does not stop a later reload.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- 9a8ff56: The time limits of the waits in the task tests of the construct manager fit the test timeouts.
- 13a64f4: The bridge of the script host gives the last messages and the end of the child when it closes.
- 86b2797: The mark of a task and the context of a task script have the values of the custom event that starts the task.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 0dba777: Build a product with packages. `wishem build` bundles the product packages that the product scripts import into `construct.mjs`, names them in `THIRD-PARTY-NOTICES.txt`, and stops with the reason `packages` when a package of `dependencies` is not installed by the workbench. Extend the layout helper `script-packages-support` of `construct-manager` (a `LICENSE` in each package, the links of a package, scoped names, and a `version` option).
- ff7b179: Keep the answer of the first run of an input when the workbench script process fails during a replay.
- 681315d: Wait for events with generous limits in the tests of the construct manager.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [18d315e]
- Updated dependencies [a224289]
- Updated dependencies [6043d9f]
- Updated dependencies [7f57589]
- Updated dependencies [d5efed1]
- Updated dependencies [25ec09c]
- Updated dependencies [87321f6]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [a472710]
- Updated dependencies [0dbc5f9]
- Updated dependencies [0dbc5f9]
- Updated dependencies [0dbc5f9]
- Updated dependencies [620997c]
- Updated dependencies [5a225b8]
- Updated dependencies [494b2a7]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [cab0af3]
- Updated dependencies [f701cbb]
- Updated dependencies [4adbd86]
- Updated dependencies [9a8ff56]
- Updated dependencies [b89cb65]
- Updated dependencies [d0c11ce]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [86b2797]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [4af2210]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [31f36d5]
- Updated dependencies [31f36d5]
- Updated dependencies [31f36d5]
- Updated dependencies [d8c2186]
- Updated dependencies [d8c2186]
- Updated dependencies [d8c2186]
- Updated dependencies [d8c2186]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [b804b20]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [0dba777]
- Updated dependencies [0dba777]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [b77d1d2]
- Updated dependencies [d5fc3f2]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-scripts@0.3.0
  - @thrashplay/wishem-hub@0.3.0
  - @thrashplay/wishem-host-nodejs@0.3.0
  - @thrashplay/wishem-update@0.3.0
  - @thrashplay/wishem-clock@0.1.2

## 0.2.0

### Minor Changes

- 277a081: A launcher takes the option `readBytes`. A product construct then serves the bytes of its hashes at `/bytes/<hash>` on its port.
- 8542ec9: The workbench script process gets the part `product` and writes into it.
- 8542ec9: The terminal line of a write into the product.
- 8542ec9: `onRefused` and the terminal line of a refused write through a reference.
- 1a942a6: Each product construct holds the byte index of the product.
- 08fa274: The workbench runs the scripts of its own folder in a workbench script process, with the script `AppBar`, the option `--scripts`, and a callout for a script fault.

### Patch Changes

- 5a47b17: A handler that returns a promise is a fault of the script with the message "The handler gives a promise." A later rejection of a native promise that a handler returns does not end the process. A `Proxy` with a `getPrototypeOf` trap or a `defineProperty` trap is an exception (issue #1037). A native promise whose `constructor` cannot be replaced and is not the built-in `Promise`, or that has a null prototype, is also an exception.
- 2bd1f3f: The READMEs say that a workbench script has no network, that a product construct process gets `--allow-net`, and that the `wishem` launcher needs Node.js 26 or later.
- 26b8939: A process that runs scripts continues after an asynchronous error of a script: a rejection that nobody handles, an event `error` with no listener, or a callback that throws. The process prints one line for each script and load: `the script <name> has an asynchronous error: <message>`. The error gives no fault, no input, and no change of the state. An error that no script made ends the process with exit code 1 and its text on the standard error (issue #1037).
- 44d040b: The packages use the new versions of `renderer-react`, `renderer-pixi`, and `sample-product`, which draw the images of assets.
- 77e0aa0: Read a model or the props of a model with a `component` field.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- 1203318: A helper file that is gone before the scan reads it no longer fails the scan of the scripts folder. The reload tests of the script host wait for their own events.
- 6bc16d9: A test waits for the message of the child process with a limit.
- Updated dependencies [fa5d657]
- Updated dependencies [5a47b17]
- Updated dependencies [87d7979]
- Updated dependencies [2bd1f3f]
- Updated dependencies [26b8939]
- Updated dependencies [9c0ee53]
- Updated dependencies [e2f93ed]
- Updated dependencies [e2f93ed]
- Updated dependencies [e2f93ed]
- Updated dependencies [277a081]
- Updated dependencies [277a081]
- Updated dependencies [277a081]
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
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [8542ec9]
- Updated dependencies [dc1fdb5]
- Updated dependencies [1203318]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [08fa274]
- Updated dependencies [08fa274]
- Updated dependencies [e11fc3b]
  - @thrashplay/wishem-scripts@0.2.0
  - @thrashplay/wishem-update@0.2.0
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-host-nodejs@0.2.0
  - @thrashplay/wishem-clock@0.1.1
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- d823333: Add the construct manager, the product construct (the entry `node`), the construct list, and the changes of a product model.
- 421d784: The input `constructs/rewind` steps a product construct back by a number of ticks. The step back keeps the pause and the changes of the authored state.
- 421d784: The part `time` of a product construct holds its step length.
- f90da5b: New option `port` of `startProductConstruct` sets the port of the link.
- cafc9ae: Add the option `handleRequest` to `serveHub` and `startProductConstruct`, so that a program answers other requests on the port of the link.
- f70b6b9: The construct manager sends a removed value of the product model to a running product construct as `store/clear-field`. The live values of the construct stay.
- 964d4aa: Add `checkProductCode`, which loads and checks product code in a child process.
- 964d4aa: Each product construct runs in its own process. BREAKING: `attachConstructManager` takes the option `launch` with the launchers `childProcessLauncher` and `inProcessLauncher`.
- df7c5ea: Send an added or removed entity to a running product construct as `add-entity` and `remove-entity`, so the live values of the other entities stay.
- f9d40ec: A change of a flag goes to each product construct as an input.
- 95ac750: A product construct records a fault of a script and pauses.
- 95ac750: Each product construct process and each check of the product scripts runs with the permission model of Node.js and an empty environment.
- 95ac750: Breaking: a product construct process loads the product scripts of `productScripts`, and `checkProductScripts` checks them.
- 035fc7b: A running product construct loads a changed script again with no restart.
- 035fc7b: A step back keeps the current code of the scripts.
- 3023a65: The construct manager sends each change of the assets of the product to the product construct as part inputs.
- d04cdf9: Each product construct runs the behaviors of the product code in the update subsystem.

### Patch Changes

- 214862c: Keep the live value of a list that does not change at a change of the model.
- 9708c13: The count of the sample product is a number. The count rule adds 1 to each count that is a number.
- 964d4aa: A product construct whose clock cannot start closes its clock port.
- f52907f: A `constructs/stop` and a `constructs/start` that the workbench applies in one pass start the product construct again. Each entry of the construct list holds `startSeq`.
- 0e5a720: Test the ID of a behavior that throws in a pass of `time/advance` by its problem path.
- 2562f8e: Test the step back of a product construct: the errors, the log of a refused change, and the product after a rewind of the workbench.
- 2c23c78: Add a test that an unchanged value of a component is not sent when another value of the component changes.
- aa8e881: Add tests for the child process launcher, the IPC channel, the product construct process, and the construct manager.
- 2acbfc9: Test: the order of the `clear-field` inputs for the removed values of one component.
- 29d2f44: Add tests for the entity inputs of `productChanges`, found by a break-test.
- 1202240: A step back while a product construct runs keeps the construct running.
- 4a00c9f: A `hub/rewind` that a client passes with `constructs/send` sets the product model for the next change to the model of the last tick or change at or before the target.
- 4a00c9f: A tick keeps the product model that the construct applied. A step back keeps an authored change that the construct manager sent after the tick.
- 4a00c9f: A step back with a target before the record of the product construct reports the refusal and sends no other input.
- 2e13b7d: The tests of the construct list and the construct manager are stronger. The package has no change of behavior.
- Updated dependencies [5ea9a44]
- Updated dependencies [5ea9a44]
- Updated dependencies [5ea9a44]
- Updated dependencies [139b3cd]
- Updated dependencies [139b3cd]
- Updated dependencies [139b3cd]
- Updated dependencies [d823333]
- Updated dependencies [d823333]
- Updated dependencies [421d784]
- Updated dependencies [ced6862]
- Updated dependencies [ced6862]
- Updated dependencies [d107430]
- Updated dependencies [cafc9ae]
- Updated dependencies [21834a2]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [f972a42]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [f70b6b9]
- Updated dependencies [b36bb42]
- Updated dependencies [b36bb42]
- Updated dependencies [58e0189]
- Updated dependencies [a9f747a]
- Updated dependencies [909ae54]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [46d64c9]
- Updated dependencies [68b689d]
- Updated dependencies [3adc5a1]
- Updated dependencies [64efce8]
- Updated dependencies [51689f8]
- Updated dependencies [a6b3ba2]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [96c1755]
- Updated dependencies [b19239f]
- Updated dependencies [2562f8e]
- Updated dependencies [dacd357]
- Updated dependencies [0cba44c]
- Updated dependencies [f92552b]
- Updated dependencies [046306c]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [95ac750]
- Updated dependencies [035fc7b]
- Updated dependencies [035fc7b]
- Updated dependencies [035fc7b]
- Updated dependencies [035fc7b]
- Updated dependencies [035fc7b]
- Updated dependencies [035fc7b]
- Updated dependencies [035fc7b]
- Updated dependencies [3717332]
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
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [73432e7]
- Updated dependencies [52d739c]
- Updated dependencies [37070eb]
- Updated dependencies [fcf369e]
- Updated dependencies [bdbc697]
- Updated dependencies [86b2e37]
- Updated dependencies [5888d4b]
- Updated dependencies [ecc7fc3]
- Updated dependencies [274f162]
- Updated dependencies [21aa38f]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b655a01]
- Updated dependencies [07144f1]
- Updated dependencies [05b6331]
- Updated dependencies [28aa975]
- Updated dependencies [99dfd5c]
- Updated dependencies [343bf6e]
- Updated dependencies [c05d7b6]
- Updated dependencies [e540990]
- Updated dependencies [86b2e37]
- Updated dependencies [274f162]
- Updated dependencies [ecc7fc3]
- Updated dependencies [ecc7fc3]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b7d80d7]
- Updated dependencies [24b02f3]
- Updated dependencies [cbbd4e9]
- Updated dependencies [24fbcff]
- Updated dependencies [3197928]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [b655a01]
- Updated dependencies [511b905]
- Updated dependencies [d04cdf9]
  - @thrashplay/wishem-hub@0.1.0
  - @thrashplay/wishem-core@0.1.0
  - @thrashplay/wishem-host-nodejs@0.1.0
  - @thrashplay/wishem-clock@0.1.0
  - @thrashplay/wishem-update@0.1.0
  - @thrashplay/wishem-scripts@0.1.0
