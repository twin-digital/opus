# @thrashplay/wishem-host-nodejs

## 0.6.0

### Minor Changes

- 34ce665: Add the option `holdProduct` of `startConstruct`: a product model that is not correct no longer stops the start. The construct holds the store `product` until the product loader reads a correct model. Add the option `held` of the storage subsystem.
- 3759c46: Add `StoredBytes.ensure`. It gives the byte index entry of a hash and adds the entry from the hidden store when the index has none.

### Patch Changes

- 4795873: Dependents of `@thrashplay/wishem-core` take the new export `duplicateEntity` (#1654).
- 975c5b6: Update the Wishem dependencies for the mark of `hub/rewind`.
- 4868ca5: Core gives the text of each entity and the label of a named entity in a problem. `workbench-app` imports `typeLabels` from core.
- 054cf13: chore(deps): update dependency image-size to v2.0.3 [security]
- Updated dependencies [4795873]
- Updated dependencies [975c5b6]
- Updated dependencies [975c5b6]
- Updated dependencies [34ce665]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
- Updated dependencies [4868ca5]
  - @thrashplay/wishem-core@0.6.0
  - @thrashplay/wishem-hub@0.5.0

## 0.5.0

### Minor Changes

- f51b7eb: Print the line and the column in the terminal line of a problem, as `<file>:<line>:<column>`.
- f51b7eb: The message of text that is not valid JSON has no `(line N)` when the parser gives the position.
- 3cf4751: Add the subpath `session-log`: the line format of the session log of the workbench, the writer, the list and the summary of the sessions, and the text of the summary.
- cb8cf61: Each image value of the model has its own asset file. Two values with equal bytes use two asset files, for example `assets/ring.png` and `assets/ring-2.png`.
- 07aaafb: The session log has the actions `picture` and `image-call`, the source `by` of an asset change, and the pictures and image calls in the summary.

### Patch Changes

- 21665a1: The secret store refuses a value with a character in U+0080 to U+009F, U+2028, or U+2029, or a value that is not well formed.
- 3ffd5d5: Dependents of `@thrashplay/wishem-core` take the change of the requirement name of a field label (#1436).
- 10db05b: Depend on `core` and `workbench-app`, which give the inputs `set-component-type-label` and `set-field-label` and the editor of a component type.
- f51b7eb: Locate the problems of a model file with one pass over the text.
- 9f7ff4d: Depend on a package that now reads and draws the `Position` component of an entity.
- 37a3a57: A start and a read of the asset files leave out only a map entry with a refused path. The start gives one warning for each such entry (#1690).
- e3cccd2: Depend on `core` and `agent`, which give the input `set-asset-name`, the option `clear` of `remove-asset`, and the field `name` of an asset in the tool `query`.
- 42e177d: Depend on `core`, which gives `set-asset-name` a rename and a clear with no model check and one problem for a type ID that exists.
- cb8cf61: A save of one asset file changes only the values of that file. A different value with equal bytes keeps its bytes.
- 53538e1: Use the new versions of the packages of Wishem.
- 303b53c: Take in two or more asset files that changed while no construct ran, in one input, at the first open.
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
  - @thrashplay/wishem-hub@0.4.0

## 0.4.0

### Minor Changes

- fc7daed: The workbench scripts start again after an install, at the next load of the scripts.
- 87f514b: The workbench construct has the parts `asset-files` and `product-asset-files`. Each storage subsystem publishes the paths of its asset files in its part. The link refuses the input of these parts. The package exports `ASSET_FILES_ID` and `PRODUCT_ASSET_FILES_ID`.
- 3311ae3: The code storage keeps the optional folder `tests`.
- 0691377: `HubServer.close({ keepHub: true })` ends each link, releases the port, and does not stop the hub.
- f269512: The option `problems` of `startConstruct` mounts the part `problems` and gives the problem list.
- f269512: The option `onProblems` of the storage subsystem gives the problems of the model files as rows.

### Patch Changes

- d792cd6: Update the dependencies for the key `smooth` and the motion of the renderer.
- 44d2cb1: fix(wishem): report the running install again after a rewind during the install
- 27d84d1: Use the faster field writes of `@thrashplay/wishem-core` and `@thrashplay/wishem-update`.
- Updated dependencies [87f514b]
- Updated dependencies [d792cd6]
- Updated dependencies [3311ae3]
- Updated dependencies [0691377]
- Updated dependencies [0691377]
- Updated dependencies [f269512]
- Updated dependencies [f269512]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
- Updated dependencies [27d84d1]
  - @thrashplay/wishem-core@0.4.0
  - @thrashplay/wishem-hub@0.4.0

## 0.3.0

### Minor Changes

- 6576e6c: Add the option `code` of `startConstruct`: the parts `code` and `product-code` with a code storage for each, the repair of the code folders at the start, and a link that refuses `set-files`. Add `serveHub` option `refusedInputs`, the options `onCodeSync` and `holdCodeWrite`, and the exports `CODE_ID`, `PRODUCT_CODE_ID`, and `repairCodeFolders`.
- a472710: Keep the bytes of each item image and of each `bytes` value of an entity in a byte file in `bytes/`, so that a clone of a project has them.
- 0dbc5f9: A task of a workbench script or of a product script gets its declared secrets in the workbench and in `wishem start`.
  
  - `userSecretReader` of `host-nodejs/secret-store` reads the secret store of the user.
  - `startScriptHost` and `childProcessLauncher` have the option `readSecrets`.
  - The workbench uses its own secret store. `wishem start` uses the store of the user.
  - The architecture document shows the readers of the secret store.
- 95a7702: The link refuses `tasks/result`, `tasks/progress`, and `tasks/interrupt` from each client. The names module of the hub uses literal patterns.
- 31f36d5: Add the secret store (`@thrashplay/wishem-host-nodejs/secret-store`) and the routes `/@wishem/secrets` of the workbench. The start prints the line `wishem: secret store at <file>`, and the option `secretsFile` and the variable `WISHEM_SECRETS_FILE` set the file. The architecture document shows the secret store.
- 048598d: Add the package storage (`attachPackageStorage`, `readPackageFiles`) and the option `packages` of `startConstruct`.
- 067484d: Read the bytes of each item image of an `image-list` value from the hidden store, with one warning for an image with no bytes.

### Patch Changes

- 18d315e: Fix `describeBytes`. It now checks the full signature of a PNG and a JPEG. Bytes with a wrong signature are no image.
- a224289: Fix the races in the storage of the model folder (#1065). A write of `state.json` or of a definition file no longer overwrites a version that a person saved after the last read. The write moves the file aside, compares it with the last text, and places the new file with a hard link. A write that replaces a hand edit keeps a copy in `.wishem/replaced/` and prints a line that names it. A write waits while a model file is not valid, and a read keeps the model changes that it replaces. A start puts back a model file that a stopped write moved aside.
- 7f57589: Keep the file of a person when a wish writes over it, and report it on a rewind: a rewind to a position before the hand edit leaves the file on the disk and writes the line `is not removed: it was not state at that position`.
- d5efed1: Write the asset files and `asset-files.json` with the commit step, so a save of a person is not lost. Keep a copy of a hand edit that a rewind replaces. Repair the asset files after a crash.
- 25ec09c: While the workbench runs, it refuses each install when `.npmrc` of the root of the project differs from the file at the start.
- 87321f6: Keep a whole file at the path while Wishem replaces a code file, `state.json`, or a definition file (#1263). A write keeps a second name of the old file in `.wishem/replaced/` and renames the new file over the path. A reader of the path gets the old file or the new file, never `ENOENT`. A removal still moves the file aside.
- b01fd46: Update the dependents of the task chains.
- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- 5a225b8: A removal of an asset file keeps a save of a person in `.wishem/replaced/`.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- 66f8082: Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.
- f701cbb: Lint runs the rules of `@thrashplay/wishem-lint-rules`, and each doc comment of the package is on more than one line.
- 4adbd86: The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.
- 9a8ff56: The FIFO test of the code storage records why its time limits fit the test timeout.
- b89cb65: The agent reads the name of an imported asset: the tool `query` gives the asset file of each `bytes` value of an asset in the key `file`.
- b6f51f9: Update the dependents of `@thrashplay/wishem-hub` for version 2 of the link protocol.
- d8c2186: Keep the facts of the task results in `.wishem/tasks.json`, also in an installed workbench. The link of the workbench refuses `tasks/restore`.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- d5fc3f2: Wait in the asset watch tests for the first write that holds the asset, not for an empty write.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [b01fd46]
- Updated dependencies [b01fd46]
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
- Updated dependencies [66f8082]
- Updated dependencies [f701cbb]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [b6f51f9]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [95a7702]
- Updated dependencies [95a7702]
- Updated dependencies [31f36d5]
- Updated dependencies [d8c2186]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [048598d]
- Updated dependencies [067484d]
- Updated dependencies [b77d1d2]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-hub@0.3.0

## 0.2.0

### Minor Changes

- 277a081: A construct of `startConstruct` serves the bytes of its stores at `GET /bytes/<hash>` on the port of its link. New exports: `createBytesHandler`, `withBytes`, and the types `BytesSource` and `RequestHandler`.
- 277a081: New exports `createModelBytesReader` and `readVerified`. They read the bytes of a hash from the asset files of a model folder (from the map, and from the option `files` of `readModelBytes`) and from a folder of byte files, and they check the hash.
- 77e0aa0: The warnings of the workbench model use the product model.
- 77e0aa0: Add the option `targets` of `attachModelFolderStorage`.
- 8542ec9: The options `wrapProduct` and `onStorageIdle` of `startConstruct`.
- 1a942a6: The storage subsystem keeps the bytes of each hash in the hidden store `.wishem/blobs/`.
- 1a942a6: The storage subsystem keeps the current bytes of each asset as a readable file in `assets/`.
- 1a942a6: A rewind writes the asset file of each changed value again from the hidden store.
- 1a942a6: The storage subsystem watches the asset files. It sends a new hash when a person saves one.
- 1a942a6: `startConstruct` gives each store a byte index from `assets/` and the hidden store. It refuses a start with a hash that has no bytes.
- 1a942a6: Add `Construct.bytes`. It gives `put` and `read` of the bytes of each store.
- 08fa274: `startConstruct` can wrap the store, serves the link after `onStart`, and stops the start when `onStart` fails.

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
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
- Updated dependencies [dc1fdb5]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- 139b3cd: A construct can mount a product as a second store, and `wishem start` has the option `--product <folder>`.
- d823333: The option `subsystems` of `startConstruct` adds model subsystems after the stores.
- ced6862: `serveHub(hub, { port })` serves the link of a hub on a port of its own.
- cafc9ae: Add the option `handleRequest` to `serveHub` and `startProductConstruct`, so that a program answers other requests on the port of the link.
- 909ae54: Remove the bin `wishem` from the package, because the command is now in `@thrashplay/wishem-command`. This is a breaking change for a private package.
- 3717332: The storage subsystem writes the definition files of the model folder when the definitions change, and compares the definitions with no order.
- 3023a65: The count line names the number of assets.
- 3023a65: The file `state.json` holds the assets of the model.
- 274f162: New package: the Node.js host of Wishem. The `wishem start` command serves the snapshot of a model folder over local HTTP.
- ecc7fc3: The server carries the link as a WebSocket at `/link` and refuses a connection from a page of a different site. `GET /snapshot` and `GET /snapshots` are removed.
- ecc7fc3: `startConstruct` replaces `startHost`: one Node.js process runs a construct, which is a hub with the store and the storage of the model folder.
- ecc7fc3: The process writes `state.json` of the model folder when the entities of the store change.

### Patch Changes

- 5ea9a44: The model folder accepts the field types `number`, `boolean`, and `reference`.
- f972a42: The process does not write `state.json` while the definitions of the store differ from the files in `definitions`. A model folder that the process writes always starts again.
- 7a9e129: The storage of a model folder types the store that it checked as a `Model`.
- 214862c: Accept the field type `reference-list` and give its value to a view as a list of IDs.
- b36bb42: The link server refuses a binary WebSocket message and closes the connection.
- a9f747a: Ctrl+C on the `start` scripts of the workbench and of the workbench app ends with exit code 0. The scripts use `exec`, and the signal handlers stay in place for a second signal.
- 46d64c9: The terminal line of a model warning names the definition file of the duplicate label.
- f9d40ec: The model folders and the constructs use the new form of the model.
- 07144f1: The tests of the model folder storage now catch a change of the order of the definitions and a stop that happens during a read, and the package has no change of behavior.
- 05b6331: The tests of the model folder watch are stronger. The package has no change of behavior.
- 28aa975: The tests of the check of the model folder before a write are stronger. The package has no change of behavior.
- 99dfd5c: The tests of the mount of a product are stronger. The package has no change of behavior.
- 343bf6e: A test of `serveHub` has a name that says what it checks. The package has no change of behavior.
- c05d7b6: The tests of the option `subsystems` of `startConstruct` are stronger. The package has no change of behavior.
- e540990: The process follows a hand edit of `state.json` after it writes the file.
- 86b2e37: The writer of `state.json` does no comparison for an input that does not change the store.
- Updated dependencies [5ea9a44]
- Updated dependencies [5ea9a44]
- Updated dependencies [d823333]
- Updated dependencies [ced6862]
- Updated dependencies [d107430]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [b36bb42]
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
- Updated dependencies [52d739c]
- Updated dependencies [37070eb]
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
