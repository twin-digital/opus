---
issue: https://github.com/twin-digital/opus/issues/843
milestone: https://github.com/twin-digital/opus/milestone/24
---

# Proposal

## Why

The milestone `[WSH] Scripts` (#839) makes each behavior a script: a code file with a sidecar, attached to a component type, with one handler for each event that it listens for. A product construct now runs native behaviors from a module of product code. A native behavior gets only the tick, runs in the order of a list, and has no `start`, `enable`, `disable`, or `changed`. #841 gives the model the order and the flag `enabled` that the events need. This change gives scripts to the product construct and removes the native behaviors.

## What Changes

- New package `@thrashplay/wishem-scripts` (private): the type `Script` of a script, the parse of a script sidecar, the check of a script, the lookups of the context (`entity`, `component`, `components`, `entitiesWith`), and `random()` with a seed from the record. The entry `node` loads the scripts of a folder. The entry `script-types` writes a type of the props of each script.
- A script is `scripts/<Name>.ts` and `scripts/<Name>.script.json` in the folder of a product. The sidecar names the component type and holds the prop map, in the form of the sidecar of a view (#842). A component type has one script or none.
- The update subsystem runs the handlers of the scripts for the events `time/advance`, `start`, `enable`, `disable`, and `changed`, for each entity in the model order and then for each component in its order. A disabled entity or component gets no event, except `disable`. A handler returns the props that it changes; each change is a `set-field` or `clear-field` input of the store.
- The update subsystem gets the part `update` (`begun`, `started`, `fault`, `missed`, `writes`) and the new input `update/start`, which the input subsystem `scripts` sends after the start. A rewind and a replay send `start` again at the same position in the record. Each write in `writes` names its script, so that #845 can give the script as the source of a change.
- When a handler throws, the input is accepted with no write of a handler, the part `update` holds the fault, the input subsystem `scripts` pauses the time, and the workbench shows the error on the component in the product panel and in the run controls. While the fault is held, no handler runs. When the time runs again, the update subsystem sends the `enable`, `disable`, `start`, and `changed` events that the fault held back.
- Each process that loads product scripts (the check child process, each product construct process, and the construct process of a product build) runs with the permission model of Node.js (`--permission` and `--allow-fs-read`, and `--allow-net` on Node.js 25 or later for a process that serves a link) and an environment with no inherited variable (only `SystemRoot` on Windows). A script cannot read a file outside its code and its scripts, write a file, start a child process or a worker thread, or read an inherited secret. The text of a fault holds the code of the error (`ERR_ACCESS_DENIED`). Node.js 24 has no permission for the network, and on Node.js 25 or later the process that serves the link needs the network, so the network part of the rule of #839 is an open question for the owner (Question #885, see `design.md`). A script is trusted code of the designer.
- A product build has two processes: `run.mjs` starts the construct process `construct.mjs` (the hub and the scripts) and the Godot application, sends each signal to the construct process, and kills a construct process that does not start or does not stop in its limit. The construct process ends when `run.mjs` ends.
- The label rule of the prop names (`fieldName`, `propNames`, `newPropMap`, `mappedProps`) moves from `renderer-react` to `core`, so that the generator of script types uses it. `renderer-react` keeps its exports.
- **BREAKING** The option `--product-scripts <folder>` replaces `--product-code <module>` in the `start` script of the workbench, in `wishem start`, and in `wishem build`. A product construct process loads the scripts of that folder at each start. The workbench process does not load them; a child process checks them before the start.
- **BREAKING** `NativeBehavior`, `checkBehaviors`, the option `behaviors` of `createUpdate`, `startProductConstruct`, and `createProductHub`, `checkProductCode`, and the export `behaviors` of the sample product are removed.
- The count behavior and the color behavior of the sample product become the scripts `Count` and `Color`. The sample constructs of `three-renderers`, `pixi-page`, and `renderer-godot` (the color rule of the Godot construct, #662) run these scripts.
- A product build bundles the scripts of `--product-scripts` into `construct.mjs`. A new project of `wishem new` has the folder `product/scripts/` and no `product/behaviors.mjs`.
- The `generate` script of `workbench-app` gets `--scripts <folder>`, and writes `<Name>.script.gen.ts` and the prop map of a new script sidecar.

## Capabilities

### New Capabilities

- `wishem/scripts/script-contract`: the files of a script, its sidecar, the default export and its handlers, the context of a handler, `random()`, the lookups, the check, and the generated type of the props.

### Modified Capabilities

- `wishem/update/update-subsystem`: the handlers of scripts in place of native behaviors, the events, the order, the part `update`, the faults, and the events that a held fault sends when it clears.
- `wishem/hub/construct`: a model subsystem reads the parts of the later model subsystems as they were before the input.
- `wishem/sample-product/model`: the scripts `Count` and `Color` in place of the native behaviors.
- `wishem/workbench/construct-manager`: a product construct runs the scripts of the product, records a fault, and pauses; each process that loads scripts runs with the permission model.
- `wishem/workbench/start`: the option `--product-scripts` and its check in a child process.
- `wishem/workbench/stage`: the stage of the sample product with its scripts.
- `wishem/workbench/run-controls`: the run controls show the fault of a script.
- `wishem/workbench/product-panel`: the inspector and the list show the fault of a script on its component.
- `wishem/design-system/component-catalog`: the fault callout of the inspector and the fault badge of the entity list.
- `wishem/host-nodejs/cli`: `wishem start --product-scripts`.
- `wishem/distribution/product-build`: `wishem build --product-scripts`, and the scripts in `construct.mjs`.
- `wishem/distribution/product-process`: the construct process of the build runs the hub and the scripts with the permission model; the start and the stop of the two processes.
- `wishem/distribution/project`: the folder `product/scripts/` of a project.
- `wishem/renderers/sample-construct`: the sample construct runs the scripts of the sample product.
- `wishem/architecture/diagrams`: the container diagram (the construct process of a product build), the component diagram of the workbench process, and the package dependency view.

## Impact

- New package `scripts`. Changed packages: `core`, `update`, `sample-product`, `construct-manager`, `renderer-react`, `workbench-app`, `command`, `product-build`, `workbench-archive`, `three-renderers`, `pixi-page`, `renderer-godot`, `docs-check`.
- New dependencies: `update`, `construct-manager`, `product-build`, `three-renderers`, `pixi-page`, and `workbench-app` use `scripts`. `sample-product` uses `scripts` (the generated files import the type `Script`; its tests use `loadScripts` and `generateScriptTypes`), and uses `update` only in its tests. `renderer-godot` uses `scripts` in its sample construct of the tests. `hub` changes its spec only.
- One new process: the construct process of a product build (`construct.mjs`), a child of `run.mjs`. No new store. The product construct process and the construct process load scripts in place of product code.
- The change builds on #841, which is on `main` (PR #866). See `design.md`, "What this change takes from #841".
