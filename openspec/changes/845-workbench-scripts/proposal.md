---
issue: https://github.com/twin-digital/opus/issues/845
milestone: https://github.com/twin-digital/opus/milestone/24
---

# Proposal

## Why

The milestone `[WSH] Scripts` (#839) gives scripts to the product construct (#843) and the reload of a changed script (#844). The workbench construct has no scripts, and a view cannot send an event to a script. The milestone "Agent in the workbench" (#870) needs both: the agent changes the workbench with scripts, and a view of the workbench asks a script to act.

This change gives the workbench construct the update subsystem and the reload, and gives each React view the tool `wishem.send(name)`. The workbench process serves the page and reads and writes the files of the project, so the scripts of the workbench run in a child process under the permission model of Node.js. This keeps the **Agreed** rule "no network, no file, no secret".

## What Changes

- The workbench construct has the update subsystem with no clock: the events `start`, `enable`, `disable`, `changed`, `reload`, and the custom events. It has no `time/advance`.
- The scripts of the workbench run in the **workbench script process**, a child process of the workbench process. The update subsystem runs there. The workbench process holds a proxy that makes one synchronous call for each input, through a worker thread. A call that does not end in 5 seconds, or a process that ends, holds the scripts. A reaper kills the process when the workbench process ends. The workbench process does not start the process again. A rewind still works after the failure: the proxy keeps the answer of each input of the record.
- The script process runs with the permission model of #843 and serves no link, so on Node.js 25 or later it has no network. On Node.js 24 the network is not limited (Question #885).
- The new inputs `update/send` (a custom event for one component) and `update/resume` (clear a held fault). The scripts port pauses nothing in a construct with no clock, and starts the scripts again after a rewind to a position before the start and after a resume of a fault of the start.
- A handler of the workbench that writes a field changes the authored state, also in `start`. The record holds the input of the event, and the part `update` holds each write with the name of its script (`scriptWrites`), so the script is the source of the change. An undo (`hub/rewind`) removes the writes with their input.
- The workbench loads a changed script again, with the rules of #844. The workbench prints the lines of a reload, of a fault, and of each write.
- A fault of a workbench script shows in a callout under the views of the workbench, with the button `Resume`.
- A view has the tool `wishem.send(name)`. A product view on the stage sends it to `play` through `constructs/send` of the workbench construct. A product view of a product build sends it to its construct process.
- A custom name is a lowercase name with hyphens. The check of a script fails a handler name that is not correct. `Handlers<Custom>` types the custom handlers.
- The base workbench gets the script `AppBar` in `scripts/` of `@thrashplay/wishem-workbench`: it counts each rename of the title in the field `renames` (`changed`), and it sets the title to `Wishem` at the custom event `reset-title`. The app bar gets the button `Reset title`, which sends it.
- The `start` script of `workbench-app` gets `--scripts <folder>` and `--no-scripts`. `wishem new` copies the scripts to `workbench/scripts/`, and `wishem workbench` gives that folder to the workbench.
- `startConstruct` of `host-nodejs` gets the options `wrapStore` and `onStart`. With `onStart`, the link serves after `onStart` ends.

## Capabilities

### New Capabilities

- `wishem/workbench/workbench-scripts`: the scripts of the workbench construct, the script process and its permission model, the synchronous call, the failure of the process and the rewind after it, the reload, the fault and `Resume`, the source of a change, and the undo.

### Modified Capabilities

- `wishem/update/update-subsystem`: the inputs `update/send` and `update/resume`, the scripts port in a construct with no clock, and `createUpdateSubsystem`, `createWritesStore`, and `scriptWrites`. Two requirements of #843 are modified: the input types of the two subsystems, and the held fault.
- `wishem/host-nodejs/server`: the hooks `wrapStore` and `onStart` of `startConstruct`; the link serves after `onStart`.
- `wishem/host-nodejs/model-folder`: the test option `onIdle` of the storage subsystem.
- `wishem/scripts/script-contract`: the handlers of custom names, the form of a custom name, and the generic `Handlers` (a capability that #843 adds).
- `wishem/renderer-html/views`: the tool `wishem.send(name)` and its stub.
- `wishem/renderer-html/renderer`: the renderer sends the input of `wishem.send`.
- `wishem/workbench/stage`: a product view on the stage sends a custom event to `play`.
- `wishem/workbench/start`: the options `--scripts` and `--no-scripts`, and the check of the scripts at the start.
- `wishem/distribution/project`: the folder `workbench/scripts/` of a project, and `wishem workbench`.
- `wishem/distribution/product-page`: a view of a product build sends a custom event.
- `wishem/design-system/component-catalog`: the button `Reset title`, the callout of a workbench script fault, and their specimens.
- `wishem/architecture/diagrams`: the workbench script process and the workbench scripts folder in the container diagram, and the script host and the script bridge in the component diagram of the workbench process.

## Impact

- Packages: `scripts`, `update`, `renderer-react`, `host-nodejs`, `construct-manager`, `workbench`, `workbench-app`, `workbench-archive`, `sample-product`, and `product-build` (see "Package Impact" in `design.md`).
- The plan builds on #843, #844, and #895, which are merged. `design.md` names each interface that the plan consumes, each requirement of `main` that it modifies, and each file and requirement that it shares with #874 (the tool server of the agent, not merged).
- The joined state of the workbench construct gets the part `update` when it has scripts. A test that asserts the parts of the workbench construct with the default model changes.
- The base workbench model gets the field `renames` of `AppBar`. A project of an earlier version keeps its model and has no workbench scripts.
- Two new ports: 4189 for the end-to-end server `--scripts` and 4191 for the end-to-end server `--stage-send` of `workbench-app`.
