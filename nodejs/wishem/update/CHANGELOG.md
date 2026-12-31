# @thrashplay/wishem-update

## 0.7.0

### Minor Changes

- b8275d8: Add `line` to the fault of a handler in the part `update`: the line of the first frame of the stack in the code file of the script.
- 15c8c80: A task with the option `partial` can give its result after a stop and after its time limit.
- 1095875: Add the field `model` of a stage, the model service of a task over the task process, and the gate for a stage that asks a model.

### Patch Changes

- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 34ce665: Bump the version of each package that depends on a changed Wishem package.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 425a07a: Update the Wishem dependencies for stage types of a wish.
- 445a64a: Update the packages that depend on the image pipeline check stage types (#2504).
- 683d7f7: The context of a task reads the props of a component of each script of the loaded set (#2506).
- 53e6843: Bump the version of each package that depends on a changed Wishem package.
- 68f01fd: A model ask holds up to 40 pictures. The file names of the pictures stay unique and in order after `z.png` (`p27.png`, `p28.png`, and so on). The set judge works with 35 slots.
- Updated dependencies [4795873]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [425a07a]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [15c8c80]
- Updated dependencies [445a64a]
- Updated dependencies [445a64a]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [1095875]
- Updated dependencies [fb054dd]
- Updated dependencies [7669796]
- Updated dependencies [53e6843]
- Updated dependencies [68f01fd]
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-clock@0.1.5
  - @thrashplay/wishem-scripts@0.7.0
  - @thrashplay/wishem-hub@0.5.0

## 0.6.1

### Patch Changes

- aacfb41: Take the new versions of the Wishem dependencies.
- Updated dependencies [aacfb41]
  - @thrashplay/wishem-scripts@0.6.1

## 0.6.0

### Minor Changes

- 85b12a8: A task result clears a field with `undefined`.
  
  `runTask` sends `undefined` of an own prop, or of a name of `through.<prop>`, as `null` in the payload `tasks/result`. The update subsystem applies `null` at these two places as a `clear-field` write. `runTask` fails the task for a `null` of the script at these two places.
  
  A replay of a record made before this change can differ. A task result of that record with `null` at one of these two places failed with `not a prop value`. The replay now applies a clear. Only a script that returned `null` made such a record.
- 16be692: The package exports `TASK_STOPPED`, the error of a task that a view stopped.
- 53538e1: The context of a task gives the sidecar of its script.
- 53538e1: Start a task of a workbench script with a secret only from an action of a person. The update subsystem and the script host take the option `isPerson`.

### Patch Changes

- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- f51b7eb: Rebuild after the line and the column in the problems of the model files.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path (#1690).
- a6e3b89: Update the version of the dependency `@thrashplay/wishem-scripts` or `@thrashplay/wishem-construct-manager`.
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- d044b71: Take the change of `@thrashplay/wishem-scripts` and `@thrashplay/wishem-construct-manager` that records the base version of a package added after the start of the workbench scripts.
- Updated dependencies [3ffd5d5]
- Updated dependencies [3ffd5d5]
- Updated dependencies [10db05b]
- Updated dependencies [10db05b]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [f51b7eb]
- Updated dependencies [9f7ff4d]
- Updated dependencies [9f7ff4d]
- Updated dependencies [37a3a57]
- Updated dependencies [37a3a57]
- Updated dependencies [a6e3b89]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [e3cccd2]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [42e177d]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [53538e1]
- Updated dependencies [d044b71]
  - @thrashplay/wishem-core@0.5.0
  - @thrashplay/wishem-clock@0.1.4
  - @thrashplay/wishem-scripts@0.6.0
  - @thrashplay/wishem-hub@0.4.0

## 0.5.0

### Minor Changes

- fc7daed: The workbench scripts start again after an install, at the next load of the scripts.
- 7df1742: A script whose prop map names a missing field waits and gets no event.
- 7df1742: The part `update` holds the waiting scripts in `waiting`.
- 7df1742: New function `waitingScripts` gives the scripts that wait for a model.
- 7df1742: The scripts port has the option and the method `onWait`, which tell each new wait of a script.
- 4a116c3: A script reads a component of an asset with the lookup `assetComponent`.
- 80ea38b: A task can call `eachImage` to change, annotate, or drop each image of a list.
- 80ea38b: `createImageCache` and the task service `images` let `eachImage` use a kept result in place of a new call of its function.
- 80ea38b: The line of a successful task that called `eachImage` gives the number of images that ran and that came from the cache.

### Patch Changes

- 87f514b: Update the dependencies for the part of the asset files and the names in the product panel.
- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 3311ae3: Update the dependencies for the kept play-test and the command `wishem test`.
- 0691377: Update the Wishem dependencies for the restart of `play` with the read paths of its side.
- f269512: Update the Wishem dependencies for the problem list and the part `problems`.
- 857b47f: After a restart of the workbench script process with no switch, the scripts port keeps the last load of the process that runs.
- 27d84d1: The wrapped store applies the field writes of one input to its store as `write-fields` inputs.
- Updated dependencies [fc7daed]
- Updated dependencies [fc7daed]
- Updated dependencies [87f514b]
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [d792cd6]
- Updated dependencies [3311ae3]
- Updated dependencies [3311ae3]
- Updated dependencies [4a116c3]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [a988acb]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [80ea38b]
- Updated dependencies [fa1baf8]
  - @thrashplay/wishem-scripts@0.5.0
  - @thrashplay/wishem-core@0.4.0
  - @thrashplay/wishem-clock@0.1.3
  - @thrashplay/wishem-hub@0.4.0

## 0.4.0

### Minor Changes

- 7493d98: A task result adds the new assets of `newAssets` to the model, or to the product with `product: true`, before its other writes.
- 7493d98: `runTask` gives `newId` in the context of a task.
- 7493d98: `StoreWrite` has the variant `add-asset`.
- 7493d98: `scriptWrites` gives the writes of fields only.

### Patch Changes

- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
- Updated dependencies [7493d98]
  - @thrashplay/wishem-scripts@0.4.0

## 0.3.0

### Minor Changes

- 6576e6c: Add the option `codeDigest` of `attachScripts` and of `attachScriptHost`. A rewind with a `codeDigest` runs no `reload` handler of code that the rewind undoes.
- 6576e6c: Add `createVersionLibrary` to `update`, and `recordedLibrary` and `codeVersions` to `construct-manager`. A process with no scripts folder can replay a record that has code.
- b01fd46: Send `changed` to the target of a write through a reference in a task result.
- b01fd46: Refuse a write into a component on the path of the task, and show the cycle in the part `tasks`.
- b01fd46: Give each task mark a path, and wait with a second mark in `pending`.
- b01fd46: Show the applied outcome of a task in the line of the task runner.
- 0dbc5f9: Give a task the declared secrets. `TaskContext` has `secrets`, and the type parameter `S` of `Script`, `Task`, `TaskHandler`, and `task` lists the declared names. The generated `Handlers` passes `Secrets` to `Script`. The mark of a task holds the declared names in `secrets`. `runTask` gives `context.secrets` and fails the task with `SECRET_MISSING` when a declared name has no value. The message `run` of a task process holds `secrets`.
- cab0af3: Give a task `fetch` in its context. A stop, the time limit, and a rewind abort its requests, and it sends no request after the task ends.
- 86b2797: `update/send` gives the optional `values` to the handler of a custom name. The event always has `values`: a frozen object with a null prototype.
- 86b2797: The mark of a task and the context of a task script have the values of the custom event that starts the task.
- 86b2797: The update subsystem refuses an `update/send` whose values are not correct.
- 95a7702: Add the task marks, the part `tasks`, the inputs `tasks/result`, `tasks/progress`, `tasks/stop`, and `tasks/interrupt`, `runTask`, and `attachTaskRunner`.
- d8c2186: Add the mark `outOfDate`, the facts of a task result (`made`), `propsHash`, and the input `tasks/restore`.

### Patch Changes

- 6043d9f: Resume the time when a rewind removes the fault before the pause of the scripts port applies, so one turn gives the same result as separate turns.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 31f36d5: Update the dependents of the packages that add the declared secrets and the secret store.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Freeze each item of an `image-list` value, and its `notes`, in the value of a reference.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [0dbc5f9]
- Updated dependencies [0dbc5f9]
- Updated dependencies [620997c]
- Updated dependencies [494b2a7]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [cab0af3]
- Updated dependencies [f701cbb]
- Updated dependencies [4adbd86]
- Updated dependencies [d0c11ce]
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
- Updated dependencies [31f36d5]
- Updated dependencies [31f36d5]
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
- Updated dependencies [0dba777]
- Updated dependencies [0dba777]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
- Updated dependencies [b77d1d2]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-scripts@0.3.0
  - @thrashplay/wishem-hub@0.3.0
  - @thrashplay/wishem-clock@0.1.2

## 0.2.0

### Minor Changes

- 8542ec9: A handler reads and writes through a reference.
- 8542ec9: The option `targets` lets a handler write into a different store of the construct.
- 8542ec9: `createWritesStore` takes `owner` and `inputs`, and applies only the writes of its store.
- 8542ec9: A write through a reference that is not valid is a fault with `reference`.
- 8542ec9: The mode `invalidReference: 'refuse'` refuses the input of such a write.
- 8542ec9: `scriptWrites` gives the store of each write.
- 1a942a6: A handler reads the entry of the bytes of a hash with `context.bytes(hash)`.
- 08fa274: A script can have a handler with a custom name. The inputs `update/send` and `update/resume` run the handler and clear a held fault.

### Patch Changes

- 5a47b17: A handler that returns a promise is a fault of the script with the message "The handler gives a promise." A later rejection of a native promise that a handler returns does not end the process. A `Proxy` with a `getPrototypeOf` trap or a `defineProperty` trap is an exception (issue #1037). A native promise whose `constructor` cannot be replaced and is not the built-in `Promise`, or that has a null prototype, is also an exception.
- 87d7979: After a rewind to before `update/start`, the scripts port sends `update/reload` before `update/start`, so `start` runs with the current code. A reload while a fault is held gives the names of `missed.changed` by the prop map of the new code. The keys of a handler result must be own names of the prop map. A handler result is an object of any class. An array, a `Map`, a `Date`, an `Error`, a `RegExp`, and a function are faults.
- 26b8939: A process that runs scripts continues after an asynchronous error of a script: a rejection that nobody handles, an event `error` with no listener, or a callback that throws. The process prints one line for each script and load: `the script <name> has an asynchronous error: <message>`. The error gives no fault, no input, and no change of the state. An error that no script made ends the process with exit code 1 and its text on the standard error (issue #1037).
- 9c0ee53: Stop the tests of the async handler from replacing a built-in of the test worker across an await or a timer. The release-assets test has longer limits for the install and for each test.
- e2f93ed: The scripts port pauses the time after a fault and a rewind to that fault in one turn, as it does after one rewind. This includes a new fault of `update/start` after rewinds in one turn.
- e2f93ed: The scripts port sends the accepted code and then the last loaded code after a rewind, in the same turn as the rewind. A load that the hub refused or rejected loads again after a rewind that removes its cause.
- e2f93ed: The scripts port sends `update/start` again when a rewind or a resume comes in the turn of a refused or rejected start and leaves `begun` `false` with no fault. It sends no second start when the port is closed or the hub does not run.
- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 77e0aa0: Read a model or the props of a model with a `component` field.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- e11fc3b: Two rewinds in one turn leave the update subsystem begun. The scripts port sends `update/start` after the last rewind.
- Updated dependencies [fa5d657]
- Updated dependencies [5a47b17]
- Updated dependencies [87d7979]
- Updated dependencies [2bd1f3f]
- Updated dependencies [26b8939]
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
- Updated dependencies [08fa274]
  - @thrashplay/wishem-scripts@0.2.0
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-clock@0.1.1
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- f9d40ec: A native behavior runs for each enabled component of its type.
- 95ac750: The part `update` and the input subsystem `attachScripts` record the start of the scripts and pause the construct at a fault.
- 95ac750: The clear of a held fault sends the `enable`, `disable`, `start`, and `changed` events that the fault held back.
- 95ac750: A fault of a handler is recorded in the part `update`, and the input keeps no write of a handler.
- 95ac750: The update subsystem runs the handlers of scripts for `time/advance`, `start`, `enable`, `disable`, and `changed`, in the model order.
- 95ac750: Breaking: `NativeBehavior` and `checkBehaviors` are removed.
- 035fc7b: A reload while a fault is held sends `reload` when the fault clears.
- 035fc7b: The input `update/reload-failed` records a failed load of the scripts in the part `update`.
- 035fc7b: The input `update/reload` runs a new version of the scripts and sends `reload` to the components of each changed script.
- 035fc7b: A rewind and a replay run the version of the scripts of each position, and the scripts port sends the current version after a rewind.
- d04cdf9: New package: the update subsystem runs the native behaviors of a product at each tick.

### Patch Changes

- 214862c: The test of the store with the ID `product` names the inputs `add-reference` and `remove-reference`.
- f70b6b9: The update subsystem applies the input `store/clear-field` to the store that it wraps.
- 511b905: The tests of the update subsystem are stronger. The package has no change of behavior.
- Updated dependencies [5ea9a44]
- Updated dependencies [5ea9a44]
- Updated dependencies [139b3cd]
- Updated dependencies [139b3cd]
- Updated dependencies [d823333]
- Updated dependencies [421d784]
- Updated dependencies [ced6862]
- Updated dependencies [d107430]
- Updated dependencies [21834a2]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [b36bb42]
- Updated dependencies [58e0189]
- Updated dependencies [df7c5ea]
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
  - @thrashplay/wishem-hub@0.1.0
  - @thrashplay/wishem-core@0.1.0
  - @thrashplay/wishem-clock@0.1.0
  - @thrashplay/wishem-scripts@0.1.0
