---
issue: https://github.com/twin-digital/opus/issues/926
milestone: https://github.com/twin-digital/opus/milestone/27
---

# Proposal

## Why

The milestone `[WSH] Component references` (#924) lets a script write to the component that a field of its own component refers to. The Static sprite pipeline (#492) needs this: an image generator in the workbench writes its result into an image component of the product. #925 gives the field type `component`, the requirement, the check of a reference, and the lookup of its target. A handler cannot read or write through a reference yet: on `main`, a handler that returns `through` fails with `The prop "through" is not in the prop map.`

## What Changes

- The context of a handler gets `ref(name)`. `name` is a prop of a `component` field of the component of the handler. `ref` gives the props of the target by the names of the requirement, or `undefined` when the field has no value or the reference is not valid.
- A handler can return `through`: for each `component` prop, the props of the target to write, by the names of the requirement. Example: `{ prompt: 'a', through: { target: { image: 'sha256-…' } } }`. A value of `undefined` clears the field of the target. A handler cannot write to a different component.
- `through` is a reserved name of a script prop map. **BREAKING** for a script sidecar whose prop map has the name `through`: the load fails. No sidecar of the repository has it.
- The generator of the script types writes the type `Refs` for each `component` prop, and `Handlers` types `ref` and `through` with it.
- A write through a reference that is not valid is a handler error. In a product construct, it is a fault: the construct pauses, and the run bar and the inspector show it on the component of the script. In the workbench construct, the hub refuses the input, also a hand edit, `update/reload`, `update/send`, and `update/resume`. `update/start` of the workbench gives a fault (a question for the owner, `design.md` Open question 1). The sender gets the problem, which names the script, the component, and the reference, and the terminal prints it. The product panel shows the problem on the component of the script.
- A workbench script can write through a reference into the product store. The update subsystem gets the other stores of its construct. The wrapped product store of the workbench construct applies the writes to the product. The workbench script process gets the part `product` in each call.
- The writes apply in the order of the handlers (the model order). In one handler, the own props come first, then the props of `through`. The last write of a field wins (question 1 of #924).
- A write through a reference sends no `changed` to its target (question 2 of #924).
- The write lines of the workbench terminal name the product for a write into the product. `scriptWrites` gives the store of each write.
- The run bar tells the designer to repair the reference for a fault of a write through a reference.
- The guide of the agent, the README files, the glossary, the concepts, and the description of the component diagram of the workbench process describe the reads and the writes through a reference.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/scripts/script-contract`: the read `ref` of the context, the return key `through`, the reserved name `through`, and the type `Refs` of the generator.
- `wishem/update/update-subsystem`: the writes through a reference, their store, their order, no `changed` for a write, the fault of a write through a reference that is not valid, the refusal mode, and the other stores of the construct.
- `wishem/workbench/workbench-scripts`: the call holds the part `product`, a workbench script writes into the product store, a write through a reference that is not valid is refused (a fault at `update/start`), and its terminal line.
- `wishem/host-nodejs/server`: `startConstruct` can wrap the store `product`.
- `wishem/workbench/product-panel`: the problem of a refused write shows on the component of the script, and the reason of a fault of a write through a reference.
- `wishem/workbench/run-controls`: the run bar names the reference in the line of a fault of a write through a reference.
- `wishem/design-system/component-catalog`: the style guide shows the run bar and the inspector with a fault of a write through a reference.
- `wishem/agent/guide`: the topic `script-api` gives `ref`, `through`, the order, and the errors.
- `wishem/architecture/diagrams`: the component diagram of the workbench process says that the call holds the parts `store` and `product`, and that a workbench script writes into the product store.

## Impact

- Packages with a change of code: `scripts`, `update`, `construct-manager`, `host-nodejs`, `workbench-app`, and `agent` (the guide).
- The tests of `product-build` and `command` do not change. They get the new `update` and `scripts`.
- No package, process, store, or dependency between packages is added or removed. No relationship of the C4 diagrams changes. `workbench-app` gets one test server port, 4193.
- Three planned changes touch the same files: #925, #845, and #896. `design.md` ("Changes of the same files") gives each shared file and requirement.
