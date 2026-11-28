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
- New model subsystem `scripts` in a product construct: it records which components got `start`, and the fault of a handler. New inputs `scripts/start` and `scripts/fault`. A rewind and a replay send `start` again at the same position in the record.
- When a handler throws, the update subsystem refuses the input, the product construct records the fault and pauses its time, and the workbench shows the error on the component in the product panel and in the run controls.
- The label rule of the prop names (`fieldName`, `propNames`, `newPropMap`, `mappedProps`) moves from `renderer-react` to `core`, so that the generator of script types uses it. `renderer-react` keeps its exports.
- **BREAKING** The option `--product-scripts <folder>` replaces `--product-code <module>` in the `start` script of the workbench, in `wishem start`, and in `wishem build`. A product construct process loads the scripts of that folder at each start. The workbench process does not load them; a child process checks them before the start.
- **BREAKING** `NativeBehavior`, `checkBehaviors`, the option `behaviors` of `createUpdate`, `startProductConstruct`, and `createProductHub`, `checkProductCode`, and the export `behaviors` of the sample product are removed.
- The count behavior and the color behavior of the sample product become the scripts `Count` and `Color`. The sample constructs of `three-renderers`, `pixi-page`, and `renderer-godot` (the color rule of the Godot construct, #662) run these scripts.
- A product build bundles the scripts of `--product-scripts` into `run.mjs`. A new project of `wishem new` has the folder `product/scripts/` and no `product/behaviors.mjs`.
- The `generate` script of `workbench-app` gets `--scripts <folder>`, and writes `<Name>.script.gen.ts` and the prop map of a new script sidecar.

## Capabilities

### New Capabilities

- `wishem/scripts/script-contract`: the files of a script, its sidecar, the default export and its handlers, the context of a handler, `random()`, the lookups, the check, and the generated type of the props.

### Modified Capabilities

- `wishem/update/update-subsystem`: the handlers of scripts in place of native behaviors, the events, the order, the part `scripts`, the faults.
- `wishem/sample-product/model`: the scripts `Count` and `Color` in place of the native behaviors.
- `wishem/workbench/construct-manager`: a product construct runs the scripts of the product, records a fault, and pauses.
- `wishem/workbench/start`: the option `--product-scripts` and its check in a child process.
- `wishem/workbench/stage`: the stage of the sample product with its scripts.
- `wishem/workbench/run-controls`: the run controls show the fault of a script.
- `wishem/workbench/product-panel`: the inspector and the list show the fault of a script on its component.
- `wishem/design-system/component-catalog`: the fault callout of the inspector and the fault badge of the entity list.
- `wishem/host-nodejs/cli`: `wishem start --product-scripts`.
- `wishem/distribution/product-build`: `wishem build --product-scripts`, and the scripts in `run.mjs`.
- `wishem/distribution/product-process`: the product process runs the scripts of the build.
- `wishem/distribution/project`: the folder `product/scripts/` of a project.
- `wishem/renderers/sample-construct`: the sample construct runs the scripts of the sample product.
- `wishem/architecture/diagrams`: the component diagram of the workbench process and the package dependency view.

## Impact

- New package `scripts`. Changed packages: `core`, `update`, `sample-product`, `construct-manager`, `renderer-react`, `workbench-app`, `command`, `product-build`, `workbench-archive`, `three-renderers`, `pixi-page`, `renderer-godot`, `docs-check`.
- New dependencies: `update`, `construct-manager`, `product-build`, `three-renderers`, `pixi-page`, and `workbench-app` use `scripts`. `sample-product` uses `update` only in its tests.
- No new process and no new store. The product construct process and the product process load scripts in place of product code.
- The change builds on the design of #841 (in apply). See `design.md`, "What this change takes from #841".
