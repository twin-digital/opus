# @thrashplay/wishem-agent

## 0.3.0

### Minor Changes

- 80aa2d4: Add the tools `writeScript` and `writeView`: each checks the code with the state, then writes the code and the sidecar as one `set-files` input of the wish. The `start` script marks the views of an installed workbench as only read.
- 80aa2d4: Make the tools `readScript`, `readView`, `checkScript`, and `query` read the code part of the state, not the files. `readScript` and `readView` give `changedBy` and `warnings`. Update the guide and the system prompt for the tools `writeScript` and `writeView`.
- c400c48: Add the wish list of the agent: the model subsystem `agent` with the inputs `agent/wish`, `agent/stop`, `agent/undo`, and `agent/report`.
- c400c48: Add the agent subsystem (`attachAgent`): it runs each wish through an adapter, reports the tools and the end, and does the stop, the time limit, and the undo. Add the adapter interface, `wishPrompt`, and the scripted adapter.
- c400c48: Add the Claude adapter (`createClaudeAdapter`): it runs a wish with `claude -p`, gives the command only the tool server of the wish, and stops its process group.
- 7a943fb: Add the tool `reply` and `WishSession.answer()`: the agent gives its answer as structured data, and the session checks the tags against the changes of the wish.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- a114674: Add the asset tools of the agent. The tool `putImage` keeps an image from a grid of pixels or from SVG text. The tools `addAsset` and `removeAsset` change the assets. The tools `addComponent` and `setEnabled` work on an asset. The tool `query` gives the assets. The guide has the topic `assets`.
- 7045790: Add the field type `asset-list` to the tools and the guide of the agent. `query` counts each item of an `asset-list` value as a use of its asset. The topics `assets`, `model-contract`, `view-api`, `script-api`, and `renderers` give the type.
- 78f705b: Add the guide topic `pixellab`: the API of PixelLab for the endpoint `create-image-pixen`, with the request, the response, the errors, the price, the decisions about size and background, and a table of facts with a source and a date for each fact. The tests of the package use the fake image service.
- b804b20: `checkScript` checks the imports of a script in a project against the packages of its side. The check resolves a package of `dependencies` or `devDependencies` from `<side>/node_modules`, and accepts only types of a package of `devDependencies`. A package of the other side and a name of a Node.js module are problems. A change of `node_modules/.pnpm/lock.yaml` makes the check resolve the packages again. `guide/script-api.md` gives the rule.
- 048598d: Add the package inputs to the later changes of an undo, and the note about the copies of the package files.
- 81351ca: The part agent holds package requests of a wish, with the inputs `agent/ask` and `agent/approve`.
- 81351ca: The launcher reads the metadata of a package with `pnpm view` (`viewPackage`), and the workbench gives it to the tool server.
- 81351ca: Add the tools addPackage and removePackage, the result pending with its join, and CodeChecker.resolvePackage.
- 81351ca: Add the limit of a package request (10 minutes, `approvalLimitMs`), the pause of the time limit of a wish during a request, and `MCP_TOOL_TIMEOUT` for the Claude command.
- 81351ca: Add the guide topic `packages` and the package rules of the system prompt.
- 81351ca: Add the test guide of the package tools as automated tests: a guide test of the launcher and a browser test with the mode `--agent-packages`.
- 067484d: Take the field type `image-list` in the change tools, count each `candidate` of its items as a use in `query`, and add the type to the guide.

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- b8aeb75: Normalize the folder and the import root of `checkCode` with `path.resolve`, so a path that ends with `/` gives the same result as the path with no `/`. Step 11 of the project guide test asserts `TS2322`.
- eb831d6: Show a message below the stage when the stage refuses an input, and tell the agent in the guide and the system prompt to use `wishem.send` with a handler for each player input of a product view.
- 4fb20f9: Keep the stored wish of a component type and the status of its script true to the code. A wish from the wish box can replace the stored wish of the agent, and needs to for a new script and when it changes the code of such a script. A write of new code with no new stored wish keeps the earlier code mark, so a script with no stored wish shows `Hand-written`.
- edabd3e: The description of `removeComponent` and the topic `model-contract` say that the tools find a component of an asset.
- 98c27b6: Say in the guide and the system prompt that a change tool keeps the live values of a running product.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [4af2210]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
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
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-scripts@0.3.0
  - @thrashplay/wishem-hub@0.3.0
  - @thrashplay/wishem-renderer-react@0.3.0

## 0.2.0

### Minor Changes

- fa5d657: `createCodeChecker` checks the code of a script or of a React view in a child process with limits of time, memory, size, and files. `readCodeFile` takes an optional limit in bytes.
- fa5d657: The tool server serves the tools `checkScript` and `checkView`, which check code with the code checker and write nothing. `ToolServerOptions.checker` and `WorkbenchOptions.checker` give the checker, and the tool server closes it.
- fa5d657: The guide and the system prompt tell the agent to check code with `checkScript` and `checkView`, and to correct each problem before it says that code is correct.
- 77e0aa0: `addField` and `addComponentType` take a `component` field with `requires`.
- 77e0aa0: `query` gives the warnings of the component references of the target.

### Patch Changes

- 5a47b17: A handler that returns a promise is a fault of the script with the message "The handler gives a promise." A later rejection of a native promise that a handler returns does not end the process. A `Proxy` with a `getPrototypeOf` trap or a `defineProperty` trap is an exception (issue #1037). A native promise whose `constructor` cannot be replaced and is not the built-in `Promise`, or that has a null prototype, is also an exception.
- 87d7979: After a rewind to before `update/start`, the scripts port sends `update/reload` before `update/start`, so `start` runs with the current code. A reload while a fault is held gives the names of `missed.changed` by the prop map of the new code. The keys of a handler result must be own names of the prop map. A handler result is an object of any class. An array, a `Map`, a `Date`, an `Error`, a `RegExp`, and a function are faults.
- 26b8939: A process that runs scripts continues after an asynchronous error of a script: a rejection that nobody handles, an event `error` with no listener, or a callback that throws. The process prints one line for each script and load: `the script <name> has an asynchronous error: <message>`. The error gives no fault, no input, and no change of the state. An error that no script made ends the process with exit code 1 and its text on the standard error (issue #1037).
- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 44d040b: The guide of the agent describes `assetComponent` and `bytesUrl` of a React view.
- 44d040b: The guide topic `renderers` describes the tools for images in a PixiJS view.
- 77e0aa0: The guide topic `model-contract` gives the field type `component`.
- 8542ec9: The guide topic `script-api` gives the reads and the writes through a reference.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- f4f732a: Run the recovery check of the time limit test on a second checker. A slow cold start no longer ends the recovery check at the short limit.
- 1a942a6: The guide of the agent names the lookup `bytes` of a handler and the refusal of a hash that has no bytes.
- Updated dependencies [fa5d657]
- Updated dependencies [fa5d657]
- Updated dependencies [5a47b17]
- Updated dependencies [87d7979]
- Updated dependencies [2bd1f3f]
- Updated dependencies [26b8939]
- Updated dependencies [277a081]
- Updated dependencies [277a081]
- Updated dependencies [44d040b]
- Updated dependencies [44d040b]
- Updated dependencies [44d040b]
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
- Updated dependencies [08fa274]
  - @thrashplay/wishem-scripts@0.2.0
  - @thrashplay/wishem-renderer-react@0.2.0
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- 3717332: The tools `addField` and `addComponentType` accept the field types `bytes` and `asset`, with `accept` and `requires`.
- 3717332: The tool server has the tools that change the model: `addComponentType`, `removeComponentType`, `addField`, `removeField`, `addComponent`, and `removeComponent`. Each change names the workbench or the product as its target.
- 3717332: The package has a guide folder with the first six topics, and the tool `guide` gives the list of topics or one topic. The type check covers each code example of the guide.
- 3717332: The tool server has the read tools `query`, `readScript`, and `readView`.
- 3717332: The package has the system prompt of the agent as a Markdown file.
- 3717332: New package: the tool server of the agent. `startToolServer` serves an MCP endpoint on `127.0.0.1` with a token for each wish session.

### Patch Changes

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
  - @thrashplay/wishem-scripts@0.1.0
