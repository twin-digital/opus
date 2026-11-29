# Design

## Context

See `proposal.md` for the reason. The marker issue #839 gives the decisions of the owner (**Agreed**) and the proposed form of a script (**Proposed**). The issue #843 gives the scope of this change.

These are the facts of `main` (commit `f9d40ec8`, with #841, #879, #880, #882, and #883) that shape the design.

- `update/src/update.ts`: `createUpdate({ store, behaviors })` gives one model subsystem with the ID and the part of the store. At each `time/advance`, it runs each `NativeBehavior` of the list in the order of the list, and for one behavior each component of its type that `enabledComponents` gives, in the model order (D9 of #841). It writes each changed field with `set-field` (`{ component, field, value }`) through `store.apply`. A throw or a refused write refuses the tick (`InputRefusedError`, with problems at the path `['behaviors', <behavior ID>, <entity>, <component>, …]`), and no part changes. `checkBehaviors` checks the list.
- `construct-manager/src/launchers.ts`: `InProcessLauncherOptions` (`behaviors`, `stepMs`, `timer`, `now`) gives `behaviors` to `startProductConstruct`. `construct-manager.test.ts` uses it, also for the refusal of a broken behavior.
- `construct-manager/src/product-changes.ts`: `productChanges(before, after)` sends a change of the product model in four phases: `add-entity`, then the field inputs, then `set-entity-enabled` and `set-component-enabled`, then the `clear-field` of the references between removed entities and `remove-entity`. It sends one `replace-model` when the definitions, the order of the common entities, or the IDs, the types, or the order of their components change, or when an added entity holds a component ID of a removed entity (`reusesRemovedComponentId`).
- `product-build/src/build/module-check.ts`: `findWorkbenchModule` flags each module of `construct-manager` other than `product-construct` and `ids`, also a module in a sub-folder (#879). `build-product.ts` gives the module IDs of each bundle to `findWorkbenchModule` and to `writeNotices(folder, moduleIds, options)` (`notices.ts`, with the option `noThirdPartyNote` of #883).
- `hub/src/hub.ts`: a record replays only when its start has a key for each model subsystem and each recorded input has the form of an input (#882). A `ReplayError` keeps the error that a model subsystem threw as its `cause`.
- `workbench-archive/src/launcher/new-project.ts`: `writeLayout(staging, root)` writes the files of a project, and `newProjectWith(write, folder)` writes a project with a write function (#883). `writeLayout` writes `product/behaviors.mjs`.
- `sample-product/src/`: `countBehavior` and `colorBehavior`, and the export `behaviors`. `COLORS` is in `color-behavior.ts`. `color-cases.ts` imports it.
- The product code is a module with the export `behaviors`. `--product-code` of the `start` script of `workbench-app`, of `wishem start`, and of `wishem build` names it. `checkProductCode` (`construct-manager/node`) loads it in a short child process. `childProcessLauncher({ productCode })` gives its file URL to each product construct process (`product-construct-process.ts`), which imports it at each start. `product-build` replaces `src/run/product-code.ts` with the module `virtual:wishem-product-code` in the bundle `run.mjs`. A new project of `wishem new` has `product/behaviors.mjs` with an empty list.
- The sample constructs of `three-renderers` (`src/sample-construct.ts`), `pixi-page` (`tests/sample-construct.ts`), and `renderer-godot` (`tests/sample-construct.ts`) import `behaviors` of the sample product. The last one is the color rule of the Godot construct of #662, which #662 made a native behavior.
- The hub gives an input to each model subsystem that declares its type, in the order of the list. `ApplyContext.read()` gives the joined state with the new parts of the earlier model subsystems and the current parts of the later ones (`hub/src/hub.ts`, `applyTo`). A refused input is not in the record. A rewind applies the recorded inputs again from a checkpoint, with their sequence numbers. A replay applies them again in a new hub, with the same sequence numbers.
- The clock submits up to five ticks in one call and ignores each result.
- `renderer-react/src/field-names.ts` holds the label rule of the prop names (`fieldName`, `propNames`, `newPropMap`, `mappedProps`), and `sidecar.ts` the parse of a view sidecar. Decision 3 of #842 put `newPropMap` in the root entry of `renderer-react` "so that #843 can use it for the sidecar of a script". `renderer-pixi` has its own copy of the parse.
- `generateViewTypes` (`renderer-react/view-types`) writes `<Name>.view.gen.ts` and the prop map of a new sidecar. The `generate` script of `workbench-app` runs it with `--model`, `--views`, and `--check`.
- Each product construct process and the child process of `checkProductCode` are forked with `execArgv: []` and the full environment of the workbench process (`launchers.ts`). The product process `run.mjs` reads `model/` and `page/` of the build, serves the page and the link on one port, and spawns the Godot application with `--godot` (`product-build/src/run/`). No process limits what product code can reach.
- The machine runs Node.js 24.16. Its permission model (`--permission`) is stable (Stability 2) since v22.13.0 and v23.5.0. With `--permission`, Node.js denies file reads and writes, child processes, worker threads, native addons, WASI, and the inspector, unless an `--allow-*` flag grants them. `--allow-fs-read` and `--allow-fs-write` are a part of the stable model. `--allow-child-process`, `--allow-worker`, `--allow-addons`, and `--allow-wasi` are Stability 1.1 (active development), and `--allow-inspector` is Stability 1.0. Node.js 24 has no flag for the network (`node --allow-net` gives "bad option" in 24.16). Node.js 25 and later have `--allow-net` (Stability 1.1): with `--permission` and no `--allow-net`, they deny each network access. `process.permission.drop` does not exist in 24.16, and the documentation of v24.22.3 has it. A denied operation throws an error whose `code` is `ERR_ACCESS_DENIED` and whose `message` is `Access to this API has been restricted. Use --allow-fs-read to manage permissions.` (the message does not hold the code). `module.register()` throws `ERR_ACCESS_DENIED` under `--permission`, because its hooks run in a worker thread; `module.registerHooks()` works. `NODE_OPTIONS` can hold `--permission` and each `--allow-*` flag. The documentation of the model says that it "does not provide security guarantees in the presence of malicious code", that symbolic links are followed outside the granted paths, that open file descriptors bypass it, and that `process._debugProcess()` can make a different Node.js process of the same user open its inspector.
- The run controls (`RunTool.tsx`) open the stage link of `play` with `useStageLink` and read its part `time`. The product panel (`ProductTool.tsx`) reads the part `product` of the workbench link. The page has no reader of a part of `play` other than the part `time` and the part `store`.

## Goals / Non-Goals

**Goals:**

- Each **Agreed** item of #839 that is in the scope of #843: the script and its sidecar, the events and their rules, the order, a disabled entity or component that gets no event, the fault that pauses the construct and shows on the component, and `start` again at the same position in a replay.
- One module of lookups that does not depend on a renderer.
- `random()` that gives the same values in a replay.
- No native behavior and no product code at the end of the change.
- Each task leaves the branch green: the type check and the tests of each Wishem package pass after each task.

**Non-Goals:**

- A reload of a script while the construct runs, the event `reload`, and question 1 of #839 (#844).
- Scripts in the workbench construct, custom events, and `wishem.send` (#845).
- Side effects, writes to a different entity, and new entities from a script (#839, "Not in scope").
- The lookups through `wishem` of a view (#608).
- Generated script types that the workbench keeps current while it runs (#859 for the views).
- Fields that a script declares in its source (#872).

## What this change takes from #841

#841 is on `main` (PR #866, merge commit `f9d40ec8`). Its archive is `openspec/changes/archive/2026-11-28-841-order-and-enabled/`, and its specs are in `openspec/specs/wishem/`. This plan does not repeat its work. The plan consumes these interfaces of #841, each checked against the code of `main`:

| Interface of #841 (file on `main`)                                                                                                                                                           | Use in this change                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Entity { id, enabled, components: Component[] }`, `Component { id, type, enabled, fields }` (`core/src/model.ts`)                                                                           | The model order, the order of the components, `self`, the lookups                                                                                                                     |
| `enabledComponents(entity)` (`core/src/enabled.ts`, D7)                                                                                                                                      | The components that get an event                                                                                                                                                      |
| `SetFieldPayload { component, field, value }`, `ClearFieldPayload { component, field }` (`core/src/store.ts`, D4)                                                                            | The writes of a handler                                                                                                                                                               |
| The inputs `set-entity-enabled { entity, enabled }` and `set-component-enabled { component, enabled }` (`core/src/store.ts`, D5)                                                             | The events `enable` and `disable`                                                                                                                                                     |
| `COUNTER_COMPONENT`, `COLOR_COMPONENT` (`sample-product/src/ids.ts`, D8)                                                                                                                     | The tests and the test guide                                                                                                                                                          |
| The native behaviors run for each enabled component, in the order of the list (`update/src/update.ts`, D9)                                                                                   | This change removes that code. D9 of #841 says that #843 changes the order to the order of #839                                                                                       |
| `productChanges` in four phases, and `replace-model` when an added entity reuses a component ID of a removed entity (`reusesRemovedComponentId`, `construct-manager/src/product-changes.ts`) | The order of the inputs of a change of the product model is the order of their events (D7)                                                                                            |
| The key `<component ID>:<component type>` of a drawn object in PixiJS and Godot (D12)                                                                                                        | No change. A write of a handler changes only the fields, so each drawn object keeps its key. The sample constructs of `pixi-page` and `renderer-godot` draw the writes of the scripts |
| The groups of the inspector, one for each component, with the short ID in the legend and the checkbox `Enabled` (D15, D16)                                                                   | The callout of a fault is in the group of the component, after its checkbox `Enabled`                                                                                                 |
| The server `--run` of the browser tests (port 4186, D18), and its test `tests/order-enabled.guide.spec.ts`                                                                                   | The automated test of the guide. `order-enabled.guide.spec.ts` expects the count of the behavior `Count`, so it runs again after Task 7 and Task 11                                   |

These requirements of `main` are also modified, added, or removed by #841. The delta specs of this change hold the text of `main` after #841:

| Requirement                                                                                 | #841                     | This change                                                                                                                                      |
| ------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `update-subsystem`: "The behaviors run in the order of the list"                            | Modified                 | Removed                                                                                                                                          |
| `update-subsystem`: "A fault of a behavior refuses the tick"                                | Modified                 | Removed                                                                                                                                          |
| `update-subsystem`: "A native behavior runs for each enabled component of its type"         | Added                    | Removed. Its four scenarios are in "The handlers run in the model order" and "A disabled entity or component gets no event"                      |
| `update-subsystem`: "The update subsystem wraps the store one time" (scenario of a refusal) | Not changed              | Modified. The scenario "An input that the store refuses" names a component that does not exist, because a field input has no entity (D4 of #841) |
| `sample-product/model`                                                                      | Two other requirements   | Three other requirements, so no overlap                                                                                                          |
| `workbench/construct-manager`                                                               | Three other requirements | Six other requirements, so no overlap                                                                                                            |
| `architecture/diagrams`                                                                     | Two other requirements   | The container diagram and the component diagram of the workbench process, so no overlap                                                          |
| `workbench/product-panel`, `design-system/component-catalog`                                | Modified and added       | Added only, so no overlap                                                                                                                        |

## Approaches

The scripts need state that is not a part of the model: which components got `start`, and the fault. The handlers also write the store. Four ways were considered.

1. **The state in the part of the store.** The model gets a section of run-time data. Rejected: each renderer, the validation, and the storage subsystem then see data that is not a part of the model, and a hand edit of `state.json` could hold it.
2. **The update subsystem has a part of its own, and the store applies its writes (selected).** `createUpdate` gives two model subsystems, in this order after `time`: the update subsystem (ID `update`) and the wrapped store (the ID of the store). For each input, the update subsystem reads the new part `time` and the current part of the store, applies the input of the store to a copy, runs the handlers, and writes its part: `begun`, `started`, `fault`, `missed` (the state of a held fault), and `writes` (the store inputs of the handlers). The wrapped store applies the input of the store, and then the `writes` of the new part `update`, which an earlier subsystem wrote. Each value goes through the joined state, so the hub sees it (rule R20).
3. **The update subsystem refuses the input of a fault and calls a listener, which sends the fault as an input.** Rejected: a listener from a model subsystem to an input subsystem is a direct request between two subsystems for a control such as a pause (rule R20, "Rejected: a direct request").
4. **A model subsystem `scripts` after the wrapped store, which derives `started` from the new model.** Rejected: it cannot know that a handler failed, so the fault needs approach 3.

Two ways to load the scripts were considered.

1. **The product code module exports the scripts.** Rejected: the person must keep a list in code beside the files, and #844 must watch the files of a folder in any case.
2. **A folder of scripts (selected).** `--product-scripts <folder>` replaces `--product-code`, in the same form as `--product-views`. A product construct process loads the folder at each start. A product build bundles it.

## Decisions

Each decision here is a decision of the planner, not of the owner. None is **Agreed**. The **Agreed** items of #839 bind each decision.

### D1. The form of a script is the proposed form of #839

The change uses the **Proposed** form of #839: `<Name>.ts` and `<Name>.script.json` with `componentType` and `props`, a default export with one handler for each event, and the type `Script<Props>` of `@thrashplay/wishem-scripts`. The sidecar has no `kind`: a script does not belong to a renderer.

- Alternative: a `kind` of `script` in the sidecar, so one parser reads each sidecar. Rejected: a script sidecar is in a different folder and has a different suffix, and the issue gives the form with no `kind`.
- Alternative: a named export for each handler. Rejected: an object can hold an event name with a slash (`time/advance`).

### D2. A new private package `scripts` in the layer "Model and subsystems"

`@thrashplay/wishem-scripts` holds the contract and the code that the update subsystem, the loaders, and the generator share: the types, the parse of a sidecar, the check, the lookups, and `random`. The root entry uses no Node.js API, so that a later view (#608) and the workbench page can use the lookups. The test `no-node-types.test.ts` guards this rule: it compiles each file that the root entry imports with `"types": []`, and it fails when a file uses a Node.js module or global. The entries `node` and `script-types` load the Node.js types with a reference directive, so the build does not guard the rule. The entry `node` holds `loadScripts` and `readScriptSources`. The entry `script-types` holds the generator. The package depends only on `core`.

- Alternative: the code in `update`. Rejected: the generator and the loader use Node.js, and the page must not import the update subsystem to get the lookups.
- Alternative: the generator in `renderer-react` beside the generator of the views. Rejected: #839 says "A script does not belong to a renderer".

### D3. The label rule of the prop names moves to `core`

`fieldName`, `propNames`, `newPropMap`, `mappedProps`, `isPropName`, `PropMap`, `NameProblem`, and `MapProblem` move to `core/src/prop-names.ts`. `propNames`, `newPropMap`, and `mappedProps` get the reserved names as an argument (`reserved: readonly string[]`, default `[]`). `renderer-react` keeps its exports: each one calls the function of `core` with `RESERVED_PROP_NAMES` (`wishem`, `key`). A script has no reserved name. The parse of a sidecar stays in each package, because the forms differ (D1). `renderer-pixi` keeps its copy (Decision 9 of #842).

- Alternative: `scripts` imports `newPropMap` of `renderer-react`, as Decision 3 of #842 planned. Rejected: `scripts` is in a lower layer than `renderer-react`, and a script does not belong to a renderer.
- Alternative: a copy in `scripts`. Rejected: two copies of one rule in TypeScript can disagree, and the brief asks to reuse the parser.

### D4. A component type has one script; a custom name is kept

Two sidecars with one component type are an error of the load. A key of the default export that is not one of the five events is kept, and gets no call. #845 calls it.

- Alternative: an error for an unknown key. Rejected: #845 must then change the check, and a script of #845 must not fail in a product construct.

### D5. The handler, its props, and its context

A handler is `(props, context) => Partial<Props> | undefined`. The props are frozen: one key for each name of the prop map. The context is frozen: `event`, `self`, `random`, and the four lookups. The events:

| Event          | Payload of `event`                                |
| -------------- | ------------------------------------------------- |
| `time/advance` | `{ type, ms, ticks, now }`                        |
| `start`        | `{ type }`                                        |
| `enable`       | `{ type }`                                        |
| `disable`      | `{ type }`                                        |
| `changed`      | `{ type, props }`: the names of the changed props |

A value of a reference field is the ID of the entity (`string`), and a reference list is `readonly string[]`. A view gets a picture for a reference; a script has no picture.

### D6. Each change of a handler is a store input inside the input of the event

The update subsystem turns each changed prop of a result into `set-field` (a value) or `clear-field` (`undefined`) with the ID of the component (#841 D4). It applies each one to its copy of the model with `store.apply`, so the next handler sees it and the store checks it, and it puts the list in `writes` of its part. The wrapped store applies the input of the store, and then each item of `writes`, with `store.apply`. The writes are not separate inputs in the record: the record holds the input of the event, and a replay of that input runs the handlers again.

Each item of `writes` holds `script`, the name of the script of the handler that made it. The record gives the source of the input of the event (`clock`, `construct-manager`), and the part `update` after that input gives the script of each write. The storage subsystem of the workbench construct (#845) reads `writes` of the applied event to give the script as the source of a change of the authored state (**Agreed**, #839: "The source of such a change is the script").

- Alternative: each write as an input in the record. Rejected: one tick then gives many records, a write could come between two ticks, and a replay must then skip the handlers.
- Alternative: the part `update` holds the new model, and the wrapped store takes it. Rejected: two copies of the model in the joined state and on each link.

### D7. The rules of the events, in one function

For one input, the update subsystem compares the model before and after the input of the store, and gives each component at most one event. `live` means: the component and its entity are enabled (`enabledComponents` of #841).

| Before        | After                  | In `started` | Event                                  |
| ------------- | ---------------------- | ------------ | -------------------------------------- |
| any           | live                   | no           | `start`                                |
| not live      | live                   | yes          | `enable`                               |
| live          | not live, in the model | yes          | `disable`                              |
| live          | live                   | yes          | `changed`, when a mapped field changed |
| live (a tick) | live                   | yes          | `time/advance`                         |

The events run after the input of the store, in the model order of the model after the input. A handler of `disable` gets the props, and its writes apply. A component that leaves the model gets no event. After the input, `started` holds each component that is in the model and was in `started`, and each component that got `start`. `update/start` sets `begun` and sends `start` to each live component. Before `update/start`, no handler runs.

The rule knows a component by its ID. A `replace-model` that keeps a component ID keeps that component in `started`, also when the component is now in a different entity. `productChanges` of #841 sends such a `replace-model` when an added entity reuses a component ID of a removed entity: that component gets `changed` for its changed mapped fields, not `start`. A component that keeps its ID and gets a different component type (for example by `replace-model`) is a removal of the old component and an addition of a new component: the script of the new type gets `start` when the component is live, and the old type gets no more events. A change of the product model that `productChanges` sends in phases gives the events in the order of the phases: `start` for each component of an added entity in its `add-entity`, `changed` in each field input, `enable` or `disable` in each flag input, and no event in `remove-entity`.

The input that clears a held fault (D10) uses the same rule, with one difference: "before" is `missed.live`, the components that were live for the scripts when the fault came, and the changed props are `missed.changed`, the names that the inputs of the store changed while the fault was held. Thus each `disable`, `enable`, `start`, and `changed` that the fault held back comes in the input of the clear, at most one for each component, in the model order. A component that was disabled and enabled again while the fault was held gets neither event: it got no event of the time in between, so for the script it did not stop getting events. The **Agreed** rule "`disable` is sent immediately before the component stops getting events" holds: a component that is not live at the clear gets `disable` in the input of the clear, and no event after it.

- Alternative: keep each held event in a queue, and send the queue at the clear. Rejected: one component can then get `disable` and then `enable` in one input, and the rule of D7 gives at most one event for each component.
- Alternative: drop the events of a held fault, and recover with Stop and Run. Rejected: it changes the **Agreed** rule of `disable`, and Resume continues the construct (**Agreed**, "Errors").
- Alternative: `enable` for a component that is enabled the first time. Rejected: the **Agreed** text says that `start` comes "the first time that the component is live and enabled".
- Alternative: `disable` for a removed component. Rejected: a removed component has no props in the model after the input, and #713 adds the removal of a component.
- Alternative: `changed` for each field, also an unmapped one. Rejected: a handler cannot see an unmapped field.

### D8. `update/start` is an input of the construct

The input subsystem `scripts` (`attachScripts(hub)`) submits `update/start` after the hub starts, before the clock starts and before the link serves. Thus the record holds the start of the scripts at a position, and a rewind and a replay apply it again there (**Agreed**). A product construct has the test option `holdScriptsStart`: a promise that the start waits for before it submits `update/start`. It is the hold point of the tests of an input during the start.

- Alternative: `start` in the first part (`initial`). Rejected: a rewind to the sequence number 0 would then not undo the start, and a component that is disabled at the start would get `start` at the wrong position.
- Alternative: `start` at the first input of any kind. Rejected: the start of the construct and the first tick become one input, and a paused construct would never start its scripts.

### D9. The seed of `random()` (question 2 of #839)

`createRandom(seq, component)` hashes the text `<seq>:<component>` with FNV-1a (32 bits) and gives the numbers of `mulberry32` from that seed, divided by 2^32. `seq` is the sequence number of the input of the event. The record holds the sequence number of each input, so a replay and a rewind give the same values. Each handler call gets a new generator.

- Alternative: a seed in the part `update` that each call advances. Rejected: each tick then changes the part, and two components in one input would depend on the order of the calls.
- Alternative: a seed of the construct in the record start, with the sequence number. Rejected for now: two constructs with one record then give the same values, which is the purpose. A later change can add a seed of the product to the text of the hash.

### D10. A fault is recorded in the part update, and the scripts port pauses the time

When a handler throws, returns a value that is not correct, or makes the store refuse a write, the update subsystem stops the handlers of that input. Its new part has `fault` (the script, the event, the entity, the component, the message, and `seq`; the message is `errorText` of the error: `<code>: <message>` when the error has a string `code`, so a denied operation gives a message that holds `ERR_ACCESS_DENIED`), `missed` (`live`: the started components that were live before the input; `changed`: the mapped props that the input of the store changed for them), `writes: []`, and the `begun` and `started` from before the input. For a fault in the input of a clear, `missed` keeps the `live` and `changed` of the earlier `missed`, so no held event is lost. The hub accepts the input: the input of the store applies, and no write of a handler of that input applies. For a tick, the part `time` has one more tick.

The input subsystem `scripts` reads each applied event and the state after each rewind. When the part `update` holds a fault and `running` of the part `time` is `true`, it submits `time/set-running` with `running: false`. The pause is an input, so the record holds it (rule R20). This rule also pauses after a rewind to a held fault with `running` `true`. It cannot loop: the pause sets `running` to `false`, and Resume clears the fault in the same input that sets `running` to `true`. `onFault` calls its listeners one time for each fault with a `seq` that the port did not see, so a rewind prints no fault line again.

While the part `update` holds a fault, the update subsystem runs no handler, the wrapped store applies each input of the store, the update subsystem adds the changed mapped props of each input of the store to `missed.changed`, and the update subsystem refuses each input that is not an input of the store and is not `time/set-running`, with `A fault of the script <name> holds the construct.`. These inputs are `time/advance` and `update/start`. Thus the other ticks of one call of the clock are refused, and the record holds one fault and one pause. `time/set-running` with `running: true` clears the fault and `missed`, and in that input sends the events that the fault held back (D7). When `begun` is `false` after the fault clears (a fault of `update/start`), the clear sends no event, and the input subsystem sends `update/start` again. A component that gets a different type while a fault is held (D7) leaves `started` and `missed.live`, and gets `start` at the clear when it is live. The scripts of the old type get no event. A fault that the same input causes keeps a retyped component out of `started` and `missed.live` in the same way.

When the hub refuses `update/start` because a fault is held, `onFault` gets a `ScriptFault` with `script` `update`, `event` `update/start`, empty `entity` and `component`, the text of the refusal as `message`, and the `seq` of the hub. The part `update` does not hold this fault.

The product construct process and the product process print one line for each new fault: `the script <name> failed at the event <event>: <message>`. The construct manager prints it after `wishem: construct <id>: `.

- Alternative: refuse the input of a fault. Rejected: no part could then hold the fault without a direct request between two subsystems (Approaches, 3), and a refused change of the panel would leave `play` without the change that the authored state holds.
- Alternative: the construct manager records the fault from the result of its pass. Rejected: the clock of the product construct sends most ticks, and the product process has no construct manager.
- Trade-off: the tick of a fault advances the time with no write of a handler. The designer corrects the script and continues from the next tick.

### D11. The workbench reads the fault from the stage link

`Content` of `Page.tsx` opens the stage link one time (`useStageLink`) and gives the stage to `RunTool` and to `ProductTool`. Both read the part `update` of the stage port (`usePart(stagePort, 'update')`). See "UI".

- Alternative: the construct manager copies the fault into the construct list. Rejected: a second copy of one state, which a rewind of `play` must also change.

### D12. `--product-scripts` replaces `--product-code`

The option names a folder, in the form of `--product-views`. `checkProductScripts(folder, { onLine })` of `construct-manager/node` loads the folder with `loadScripts` in a short child process, with the limit of 5 seconds of `checkProductCode`, and gives each output line of the child to `onLine`. The `start` script and `wishem start` print these lines after `wishem: check: `, so a designer sees the output of a script that loads, and a test can see the process ID of the check. The child process runs with the permission model (D18). Its result is `{ ok: true, count }` or `{ ok: false, reason: 'load' | 'scripts', message }`. `load` is a check that did not end or a child that failed; `scripts` is an error of `loadScripts`. `childProcessLauncher({ productScripts })` gives the absolute path to each product construct process. `wishem build` first checks the folder with `checkProductScripts`, so a script that Vite accepts and Node.js cannot strip (for example an `enum`) is an error of the build, as it is in the workbench. Then it bundles the scripts with the module `virtual:wishem-product-scripts`, which imports each code file and each sidecar of the folder, into `construct.mjs` (D19), and `src/run/construct.ts` checks them with `checkScripts`.

- Alternative: keep `--product-code` for a module that exports `scripts`. Rejected: see Approaches.

### D13. A script runs in Node.js with the type stripping of Node.js

A product construct process imports `<Name>.ts` with the type stripping of Node.js 24 (the `start` scripts of the repository already run this way). A script uses only TypeScript syntax that Node.js can strip, and imports types with `import type`. A script imports its generated types with a `.js` path (`./Color.script.gen.js`), which the stripping removes and the type check resolves. Type stripping does not map a `.js` path to a `.ts` file, so a value import of a helper file of the folder uses the `.ts` path (`import { COLORS } from './colors.ts'`). A folder of scripts with a value import of a `.ts` path needs `allowImportingTsExtensions` (with `noEmit`) in a tsconfig for that folder only; the README of `scripts` says this. The sample scripts import no value of a helper file (the list of colors is in `Color.ts`, D14), and `tsconfig.json` of `sample-product` already type-checks `scripts/`, so the sample product needs no new setting. A script imports no package other than the type of `@thrashplay/wishem-scripts`: a value import of a package does not resolve from a scripts folder outside the repository, and the read paths of D18 do not hold it. The README of `scripts` says this, and the loader gives the name of the file and `errorText` of the error of Node.js. `wishem build` uses the same loader for its check (D12), so a script that builds also loads.

- Alternative: a bundle of each script with Vite or esbuild in the product construct process. Rejected: a new dependency of the process, and the error of a script would name a bundle.

### D14. The sample scripts keep the results of the native behaviors

`Count` adds 1 to a number count. `Color` sets the color at `ticks` modulo 4 of `#1d4ed8`, `#b91c1c`, `#15803d`, `#a16207`. Thus each expected color and count of the tests of the renderers, of the end-to-end tests, and of the guides stays. The list of colors is in `Color.ts`. `src/colors.ts` holds `COLORS` for `color-cases.ts`, and a test checks that `Color` gives the colors of `COLORS` in order.

- Alternative: `Color` uses `random()`, as in the example of #839. Rejected: each test of a renderer expects a known color at each tick. The test of `random()` is in `update` (D9) and in the test guide.

### D15. The part `update`

```json
{
  "begun": true,
  "started": ["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73", "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94"],
  "fault": null,
  "missed": null,
  "writes": [
    {
      "type": "set-field",
      "payload": {
        "component": "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94",
        "field": "fld_694d6cb2-97e8-444e-961e-aa76744837fb",
        "value": "#b91c1c"
      },
      "script": "Color"
    }
  ]
}
```

`started` is in the model order. It holds each live component that got `start`, also a component of a type with no script, so that a script that #844 adds later does not send `start` again to a started component. The update subsystem and the wrapped store declare the same input types: each input type of the store, `time/advance`, `time/set-running`, and `update/start`. For each input, the update subsystem sets `writes` to the writes of that input or to an empty list, so the wrapped store never applies the writes of an earlier input again. The ID of the subsystem is `update` (`UPDATE_ID`). It is in the joined state of each product construct, so a client of the link gets it in `welcome`. The update subsystem holds the state of the scripts and runs the rules. The wrapped store runs no rule, so rule R22 (one update subsystem) holds.

### D16. The glossary changes the term "Script"

The table of rejected terms in `glossary.md` has `Script` → `Behavior` ("The prompt is the source, not a script"). #839 (**Agreed**) uses "script" for the code part of a behavior. This change removes that row, and adds **Script** (**Agreed**, #839): "The code part of a behavior: a code file and a sidecar, attached to a component type, with one handler for each event that it listens for." The prompt stays the source of a behavior that the agent writes.

### D17. Who checks a script that names a component type with no definition

The loader does not read the model. A script of a component type with no definition never gets an event. The generator gives the warning `<sidecar>: the component type <ID> has no definition, so the file is not written`. A name of the prop map whose field the definition does not have gives no value, and the generator gives the warning of #842 D6.

### D18. What a script can reach

A script is trusted code of the designer. The **Agreed** rule of #839 is "no network, no file, no secret". Each process that loads scripts enforces the parts that Node.js can enforce with stable flags:

| Process                                                  | Flags                                                                                                   | Environment                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------- |
| The child process of `checkProductScripts`               | `--permission`, `--allow-fs-read` for each package folder of the process and the folder of the scripts  | Empty (`SystemRoot` on Windows) |
| Each product construct process (`childProcessLauncher`)  | The same flags, and `--allow-net` on Node.js 25 or later                                                | Empty (`SystemRoot` on Windows) |
| The construct process `construct.mjs` of a product build | `--permission`, `--allow-fs-read` for the folder of the build, and `--allow-net` on Node.js 25 or later | Empty (`SystemRoot` on Windows) |

- The processes use `--permission` and `--allow-fs-read`, which are stable. They give no `--allow-fs-write`, `--allow-child-process`, `--allow-worker`, `--allow-addons`, `--allow-wasi`, or `--allow-inspector`, so `--permission` denies each of these.
- The versions of Node.js: the workbench of the checkout and the installed workbench need Node.js 24 (`engines` `24.x`; the launcher of the installed workbench refuses a different major version). A product build needs Node.js 24 or later (`README.txt` and the version check of `run.mjs`). Node.js 25 and later deny the network under `--permission` unless `--allow-net` is given, and Node.js 24 refuses `--allow-net` as a bad option. Thus the flags depend on the major version of the running Node.js: a process that serves a link (a product construct process, `construct.mjs`) gets `--allow-net` when the major version is 25 or more. The check serves no link, so it gets no `--allow-net`, and on Node.js 25 or later it has no network. `--allow-net` is Stability 1.1. It is the only flag with a Stability below 2, and only on Node.js 25 or later. The functions that make the flags take the version as an argument (default `process.versions.node`), so a test checks each branch on Node.js 24.
- The read paths of a product construct process and of a check are real paths of folders that `scriptProcessOptions(folder, { link })` of `construct-manager/node` computes at each call: the folder of `@thrashplay/wishem-construct-manager`, the folder of each package of the closure of its `dependencies` (each one found with `module.findPackageJSON(<name>, <URL of the package.json of the package that depends on it>)` and `realpath`; `findPackageJSON` is Stability 1.1, it computes the list and does not enforce it, and the probe of Task 12 checks the list), and the folder of the scripts. A package that `realpath` puts in a `node_modules` folder and whose `package.json` has no `dependencies` field (each bundled package of the installed workbench, because the archive keeps no `dependencies`) ends the walk and adds its nearest enclosing `node_modules` folder to the list. That folder holds only the code of the installed workbench, and no path above it is in the list. Thus each layout (the checkout with the links of pnpm, the installed workbench with `node_modules/<package>/`, and `wishem start`) gets its own list. The probe of Task 12 checks that this list is enough. It starts the process with the list, adds the package folder (real path) of each denied path, and runs again, until the process serves its link with the sample scripts. When the probe must add a folder, the closure is not correct: the task stops and reports it. The code of the workbench and of the packages is not a secret. The model folder, the workbench model, the home folder of the person, and the root of the repository are not in the list.
- The list is not the reach. Node.js follows symbolic links out of a granted path, and each `node_modules` folder of a package of the checkout holds links of pnpm to other packages of the repository (for example the link of a `devDependency` to `sample-product`). A script that follows such a link can read the files at its target. The READMEs say this.
- `childProcessLauncher` starts a reaper next to each product construct process and each check: a small detached Node.js process with no permission model. It gets the PID of the parent and the PID of the child, checks both with `process.kill(pid, 0)` each 500 ms, kills the child with `SIGKILL` when the parent is gone, and ends when the child is gone. A process under `--permission` can start no worker thread, so only the reaper ends a child with a blocked main thread after a `SIGKILL` of the parent. `construct.mjs` of a product build uses the same reaper (Task 14).
- The environment of each process holds no variable of its parent, except `SystemRoot` on Windows, where a Node.js process with no `SystemRoot` can fail to open a socket. `SystemRoot` is the folder of Windows, not a secret. A variable of the workbench process (for example a token) does not reach a script, and `NODE_OPTIONS` cannot add an `--allow-*` flag. The product construct process reads no variable (checked on `main`: no `process.env` in `construct-manager/src` or `product-build/src` other than tests).
- A denied operation throws an error with the code `ERR_ACCESS_DENIED`. In a handler, it is a fault (D10). In the code of a file when it loads, it is an error of the load. The text of each one is `errorText` of the error, so it holds `ERR_ACCESS_DENIED`.
- The model does not limit the network of a process that serves a link: Node.js 24 has no permission for the network, and on Node.js 25 or later the process gets `--allow-net`. A script can open a connection or call `fetch`. See "Open questions".
- The permission model is not a boundary against code that is written to attack (the documentation of Node.js says so): a script can use an open file descriptor (the IPC channel of the process), follow a symbolic link out of a read path, or call `process._debugProcess()` on a different Node.js process of the same user. The enforcement stops the mistakes of a designer and makes the rule of #839 visible. A script that the agent writes needs a real isolation. The finisher records a follow-up issue for it before #839 closes.
- The README of `scripts`, the README of `construct-manager`, the designer guide, and `README.txt` of a product build say this trust model.

- Alternative: the rule of the author only, with no enforcement. Rejected: the lead agent ruled that the plan enforces the rule where Node.js can.
- Alternative: limit the product build to Node.js 24 (`engines` and the version check of `run.mjs`), so that no process needs `--allow-net`. Rejected: a product build is for the end user, and Node.js 26 is the active LTS version. A product that refuses it costs the end user more than one version check in each of two functions.
- Alternative: a fixed list of read paths from the probe. Rejected: the checkout, the installed workbench, and `wishem start` have different layouts, so one fixed list cannot be correct for each.
- Alternative: `node:vm` contexts for the handlers. Rejected: the documentation of Node.js says that `node:vm` is not a security mechanism, and a script is a module with imports.
- Alternative: a loader hook that refuses the import of `node:fs`, `node:net`, and other built-in modules from a script. Rejected for this change: `process.getBuiltinModule` and the globals (`fetch`, `process`) bypass it, and `module.registerHooks` is Stability 1.1. It is an alternative of the open question for the network.

### D19. A product build has a construct process

The product process must start the Godot application, and a process that loads scripts must not start a process. Thus `run.mjs` is split into two processes.

- `run.mjs` (the product process, `src/run/main.ts`) registers its listeners of `SIGINT` and `SIGTERM` first, checks the version of Node.js, parses the options, and forks `construct.mjs` (next to `run.mjs`). The fork has an IPC channel, the standard output and the standard error of `run.mjs`, and the flags and the environment of D18 (`constructProcessOptions(buildFolder, { nodeVersion, platform, env })` of `src/run/construct-options.ts`). `run.mjs` loads no script and no module of the hub. It waits for the message `{ type: 'listening', linkUrl }`, then starts the Godot application with `--godot`.
- `construct.mjs` (the construct process, `src/run/construct.ts`) registers its listeners of `SIGINT` and `SIGTERM` before it reads `model/` and before it listens. It runs the hub, the subsystems, the clock, and the scripts with `startProductProcess`, serves the page and the link, prints the lines of the product, and sends `listening`. On a signal, or when its IPC channel disconnects, it stops the clock and the hub, closes each link, releases the port, and ends.
- The stop: on `SIGINT` or `SIGTERM`, `run.mjs` sends `SIGTERM` to the construct process, stops the Godot application, and ends with exit code 0 when the construct process ends, with each exit code or signal of the construct process. Ctrl+C also sends `SIGINT` to the construct process directly, because it is in the process group. A construct process that gets the signal before its listeners exist ends with the signal, and `run.mjs` still ends with exit code 0. The preload `hold-early.ts` (a top-level `await` and no signal listener) is the hold point of this case. When the construct process does not end in 5 seconds, `run.mjs` sends `SIGKILL`, prints `wishem: the construct process did not stop in 5 seconds`, and ends with exit code 1. When `run.mjs` ends with `SIGKILL`, the IPC channel disconnects, so the construct process ends and releases the port. A Godot application that `run.mjs` started stays until the end user closes it, or until its link closes and it ends by itself.
- The start: when the construct process ends before `listening`, `run.mjs` ends with its exit code (1 for a signal). When no `listening` comes in 20 seconds, `run.mjs` sends `SIGKILL`, prints `wishem: the construct process did not start in 20 seconds`, and ends with exit code 1.
- The end of Godot: `run.mjs` prints `wishem: the Godot application ended (exit code <code>)`, stops the construct process in the same way, and ends with exit code 0. When the construct process ends by itself after the start, `run.mjs` stops the Godot application and ends with the exit code of the construct process (1 for a signal).
- The test-only variables: `run.mjs` reads `WISHEM_TEST_CONSTRUCT_PRELOAD` (the path of a preload; `run.mjs` adds `--import=<path>` and `--allow-fs-read=<path>` to the flags of the construct process) and `WISHEM_TEST_START_LIMIT_MS` (the limit of the start in milliseconds). Only a test sets them. They give the hold points of Task 14: the preload `hold-listen.ts` holds the listen call of the construct process until a signal, and the preload `block-stop.ts` blocks the event loop at `SIGTERM`, so the construct process does not stop. `run.mjs` passes no variable to the construct process. `run.mjs` resolves the preload to the absolute path of a file and refuses a `WISHEM_TEST_START_LIMIT_MS` that is not a positive integer (a limit of 2000 ms prints `2` seconds). These variables cannot widen the permission model of a script: the preload runs under `--permission`, it adds read access to one path (a comma is not a list separator), and a script cannot set the environment of `run.mjs`. The end user can already run any code. The test builds give `buildProduct` a fake `exportPack`, so no Docker starts.
- The tests of the two processes run against a real build. The construct process cannot run from source under `--permission`: `ts-register.ts` calls `module.register()`, which throws `ERR_ACCESS_DENIED`, and the source needs read paths outside the folder of the build. Thus `main.test.ts` and `construct-permissions.test.ts` make each build that they need in `beforeAll` with `buildProduct` of `src/build/` (in the test process, with the scripts of the test), and run `node run.mjs` of that build.
- The builder writes two bundles: `run.mjs` holds no script and no hub, and `construct.mjs` holds the scripts (`virtual:wishem-product-scripts`). The builder gives the module IDs of the page, of `run.mjs`, and of `construct.mjs` to `findWorkbenchModule` (the module check, with the fix of #879 for a sub-folder) and to `writeNotices`, so `THIRD-PARTY-NOTICES.txt` also names each third-party package of `construct.mjs`. `construct.mjs` holds `construct-manager/product-construct`, so `product-construct.ts` imports no module of `construct-manager` other than `ids.ts`, and the allow list of `module-check.ts` does not change.

- Alternative: one process with `--allow-child-process` for Godot. Rejected: a script could then start a process.
- Alternative: one process that starts with `--allow-child-process`, starts the Godot application, and then calls `process.permission.drop('child')`. Rejected for this change: Node.js 24.16 has no `process.permission.drop` (the documentation of v24.22.3 has it), and the product build claims Node.js 24 or later, so the minimum version cannot use it. A later change can use it when the minimum version has it. The Godot application must then start before the scripts load.
- Alternative: the end user starts `node --permission … run.mjs`. Rejected: the end user must then give the flags, and a mistake removes the enforcement.
- Alternative: `ts-register.ts` with `module.registerHooks()`, so that a test runs `construct.ts` from source. Rejected: the source needs read paths outside the folder of the build, so the test would not check the flags of a real build.

## Interfaces

`@thrashplay/wishem-core` (`src/prop-names.ts`, moved from `renderer-react`):

```ts
export type PropMap = Readonly<Record<string, Id>>
export const isPropName: (name: string) => boolean
export const fieldName: (label: string) => string
export const propNames: (definition: ComponentTypeDefinition, reserved?: readonly string[]) => PropNames
export const newPropMap: (
  definition: ComponentTypeDefinition,
  reserved?: readonly string[],
) => { props: Record<string, Id>; problems: NameProblem[] }
export const mappedProps: (
  props: PropMap,
  definition: ComponentTypeDefinition,
  reserved?: readonly string[],
) => { props: { name: string; field: FieldDefinition }[]; problems: MapProblem[] }
```

`@thrashplay/wishem-scripts` (root entry, no Node.js API):

```ts
export const SCRIPT_EVENTS = ['time/advance', 'start', 'enable', 'disable', 'changed'] as const
export type ScriptEventType = (typeof SCRIPT_EVENTS)[number]

export type ScriptEvent =
  | { readonly type: 'time/advance'; readonly ms: number; readonly ticks: number; readonly now: number }
  | { readonly type: 'start' | 'enable' | 'disable' }
  | { readonly type: 'changed'; readonly props: readonly string[] }

export type PropValue = string | number | boolean | readonly string[] | undefined

export interface ScriptSelf {
  readonly component: Id
  readonly entity: Id
  readonly componentType: Id
}

export interface ComponentInfo {
  readonly id: Id
  readonly entity: Id
  readonly componentType: Id
  readonly enabled: boolean
  /** No value when the component type has no script. */
  readonly props: Readonly<Record<string, PropValue>> | undefined
}

export interface EntityInfo {
  readonly id: Id
  readonly enabled: boolean
  /** In their order. */
  readonly components: readonly ComponentInfo[]
}

export interface Lookups {
  entity(id: Id): EntityInfo | undefined
  component(id: Id): ComponentInfo | undefined
  /** In the order of the components. Empty for an entity that does not exist. */
  components(entity: Id, componentType: Id): readonly ComponentInfo[]
  /** In the model order. */
  entitiesWith(componentType: Id): readonly EntityInfo[]
}

export interface ScriptContext<E extends ScriptEvent = ScriptEvent> extends Lookups {
  readonly event: E
  readonly self: ScriptSelf
  /** From 0 to less than 1. The same values in a replay. */
  random(): number
}

export type Handler<P, E extends ScriptEvent = ScriptEvent> = (
  props: Readonly<P>,
  context: ScriptContext<E>,
) => Partial<P> | undefined | void

export interface Script<P = Record<string, PropValue>> {
  readonly 'time/advance'?: Handler<P, Extract<ScriptEvent, { type: 'time/advance' }>>
  readonly start?: Handler<P, { readonly type: 'start' }>
  readonly enable?: Handler<P, { readonly type: 'enable' }>
  readonly disable?: Handler<P, { readonly type: 'disable' }>
  readonly changed?: Handler<P, Extract<ScriptEvent, { type: 'changed' }>>
}

export interface ScriptSidecar {
  readonly componentType: Id
  readonly props: PropMap
}

/** The input of the check: what a loader or a bundle read. */
export interface ScriptSource {
  /** For example `Color`. */
  readonly name: string
  readonly sidecar: unknown
  /** The module namespace of the code file. */
  readonly code: unknown
}

export interface LoadedScript {
  readonly name: string
  readonly componentType: Id
  readonly props: PropMap
  /** Each own key of the default export whose value is a function. */
  readonly handlers: Readonly<Record<string, Handler<Record<string, PropValue>>>>
}

export class ScriptError extends Error {}

/** `<code>: <message>` when the error has a string `code`; else the message, or `String(error)`. */
export const errorText: (error: unknown) => string

/** Error texts: see the spec `wishem/scripts/script-contract`. */
export const parseScriptSidecar: (file: string, value: unknown) => ScriptSidecar
export const checkScripts: (sources: readonly ScriptSource[]) => readonly LoadedScript[]
export const createLookups: (model: Model, propMapOf: (componentType: Id) => PropMap | undefined) => Lookups
export const createRandom: (seq: number, component: Id) => () => number
```

`@thrashplay/wishem-scripts/node`:

```ts
/** Reads the sidecars and imports the code files of the folder, in the order of the names. */
export const readScriptSources: (folder: string) => Promise<ScriptSource[]>
/** `checkScripts(await readScriptSources(folder))`. Rejects with a `ScriptError`. */
export const loadScripts: (folder: string) => Promise<readonly LoadedScript[]>
```

`@thrashplay/wishem-scripts/script-types`:

```ts
export interface ScriptTypesOptions {
  definitions: readonly ComponentTypeDefinition[]
  /** The absolute path of the folder of the scripts. */
  scripts: string
  command: string
  check?: boolean
}
/** `ViewTypesFile` and `ViewTypesResult` of `renderer-react/view-types` have the same form. */
export interface ScriptTypesFile {
  file: string
  status: 'written' | 'changed' | 'removed' | 'current' | 'not-current'
  addedProps: string[]
  removedProps: string[]
}
export interface ScriptTypesResult {
  files: ScriptTypesFile[]
  warnings: string[]
  errors: string[]
}
export const generateScriptTypes: (options: ScriptTypesOptions) => Promise<ScriptTypesResult>
export const scriptTypesLines: (result: ScriptTypesResult) => string[]
```

`@thrashplay/wishem-update`:

```ts
export const UPDATE_ID = 'update'
export const UPDATE_START = 'update/start'

export interface ScriptFault {
  /** The name of the script, for example `Color`. */
  readonly script: string
  readonly event: string
  readonly entity: Id
  readonly component: Id
  readonly message: string
  /** The sequence number of the input of the fault. */
  readonly seq: number
}

export type StoreWrite = (
  | { readonly type: 'set-field'; readonly payload: SetFieldPayload }
  | { readonly type: 'clear-field'; readonly payload: ClearFieldPayload }
) & {
  /** The name of the script of the handler that made the write. */
  readonly script: string
}

/** The state of a held fault (D7, D10). */
export interface MissedEvents {
  /** The started components that were live for the scripts when the fault came, in the model order. */
  readonly live: readonly Id[]
  /** For each component of `live`, the names of the mapped props that an input changed, in the order of the map. */
  readonly changed: Readonly<Record<Id, readonly string[]>>
}

export interface UpdatePart {
  readonly begun: boolean
  /** In the model order. Also the components of a type with no script. */
  readonly started: readonly Id[]
  readonly fault: ScriptFault | null
  /** `null` when no fault is held. */
  readonly missed: MissedEvents | null
  /** The writes of the handlers of the last input. */
  readonly writes: readonly StoreWrite[]
}

export interface UpdateOptions {
  store: ModelSubsystem<Model>
  /** Default: none. */
  scripts?: readonly LoadedScript[]
}

/**
 * The update subsystem (ID `update`) and the wrapped store (the ID and the first part of `store`), in this order.
 * Put them after `time`.
 */
export const createUpdate: (options: UpdateOptions) => readonly [ModelSubsystem<UpdatePart>, ModelSubsystem<Model>]

export interface ScriptsPort {
  /** Calls the listener for each fault with a new `seq`. For the fault line of a process. */
  onFault(listener: (fault: ScriptFault) => void): () => void
  close(): void
}
/** Attaches the input subsystem `scripts` to a running hub, sends `update/start`, and pauses the time while a fault is held. */
export const attachScripts: (hub: Hub, options?: { onFault?: (fault: ScriptFault) => void }) => ScriptsPort
```

`Fields`, `Tick`, `NativeBehavior`, and `checkBehaviors` are removed.

The option `onFault` of `attachScripts` is a listener that exists before `update/start`, so it gets a fault of the event `start`. `ScriptsPort.onFault` adds listeners that get the faults after the call. `ScriptsPort.onFault` reads the applied events of the hub, so a process prints the line of a fault from the state (D10). It is not a request between two subsystems.

`@thrashplay/wishem-construct-manager/node`:

```ts
export interface ProductConstructOptions {
  // … the options of `main`, less `behaviors`
  scripts?: readonly LoadedScript[]
  /** For tests: the start waits for this promise before `update/start`. */
  holdScriptsStart?: Promise<void>
  /** Gets each fault line. Default: `console.error`. */
  onFaultLine?: (line: string) => void
}
export interface ProductHubOptions {
  model: Model
  scripts?: readonly LoadedScript[]
  running: boolean
  stepMs?: number
  onError?: (error: unknown) => void
}
export interface InProcessLauncherOptions {
  // … the options of `main` (`stepMs`, `timer`, `now`), less `behaviors`
  /** Default: no script. The fault line of a construct goes to `onLine` of the hooks of the launch. */
  scripts?: readonly LoadedScript[]
}
export interface ChildProcessLauncherOptions {
  // … the options of `main`, less `productCode`
  /** The absolute path of the folder of the product scripts. Default: no script. */
  productScripts?: string
}
export type ProductScriptsCheck =
  { ok: true; count: number } | { ok: false; reason: 'load' | 'scripts'; message: string }
export interface CheckProductScriptsOptions {
  /** Gets each line of the standard output and the standard error of the child process. */
  onLine?: (line: string) => void
}
export const checkProductScripts: (folder: string, options?: CheckProductScriptsOptions) => Promise<ProductScriptsCheck>

/** The fork options of a process that loads the scripts of `folder` (D18). */
export interface ScriptProcessOptions {
  /** `--permission`, one `--allow-fs-read=<path>` for each read path, and `--allow-net` for a link on Node.js 25 or later. */
  execArgv: string[]
  /** Empty, or only `SystemRoot` on Windows. */
  env: Record<string, string>
}
export interface ScriptProcessContext {
  /** `true` for a product construct process, which serves a link; `false` for a check. */
  link: boolean
  /** Default: `process.versions.node`. */
  nodeVersion?: string
  /** Default: `process.platform`. */
  platform?: NodeJS.Platform
  /** The environment of the parent. Default: `process.env`. */
  env?: NodeJS.ProcessEnv
}
export const scriptProcessOptions: (folder: string | undefined, context: ScriptProcessContext) => ScriptProcessOptions
```

`checkProductCode` and `ProductCodeCheck` are removed.

`@thrashplay/wishem-product-build`: `BuildProductOptions.productScripts?: string` replaces `productCodeUrl` and `productCodeName`. `BuildErrorReason` has `product-scripts` in place of `product-code`. `ProductProcessOptions.scripts?: readonly LoadedScript[]` replaces `behaviors`. The build writes `run.mjs` (`src/run/main.ts`, the supervisor) and `construct.mjs` (`src/run/construct.ts`, which calls `startProductProcess`). `run.mjs` starts `construct.mjs` with the options of `constructProcessOptions(buildFolder, { nodeVersion?, platform?, env?, preload? })` (`src/run/construct-options.ts`: `--permission`, `--allow-fs-read=<build folder>`, `--allow-net` on Node.js 25 or later, and for a test preload `--import=<path>` and `--allow-fs-read=<path>`; an environment with only `SystemRoot` on Windows, else empty) and an IPC channel; `construct.mjs` sends `{ type: 'listening', linkUrl }` when it serves (D19). `findWorkbenchModule` and `writeNotices(folder, moduleIds, options)` do not change; the builder gives them the module IDs of each bundle.

`@thrashplay/wishem-workbench-app` (`scripts/start.ts`): `WorkbenchOptions.productScripts?: string` replaces `productCode`. `RunToolProps` and `ProductToolProps` get `stage: StageState`.

`@thrashplay/wishem-workbench-archive` (`src/launcher/project-paths.ts`): `ProjectPaths.productScripts?: string` replaces `productCode`.

## Data Model

New: `Script`, `ScriptSidecar`, `LoadedScript`, `UpdatePart`, `ScriptFault`, `StoreWrite`. Removed: `NativeBehavior`, `Tick`, `Fields`.

```mermaid
classDiagram
  class ComponentTypeDefinition { id: Id; label; fields }
  class Component { id: Id; type: Id; enabled: boolean; fields }
  class ScriptSidecar { componentType: Id; props: PropMap }
  class LoadedScript { name; componentType: Id; props: PropMap; handlers }
  class UpdatePart { begun: boolean; started: Id[]; fault; missed; writes: StoreWrite[] }
  class MissedEvents { live: Id[]; changed: Record~Id, string[]~ }
  class ScriptFault { script; event; entity: Id; component: Id; message; seq }
  class StoreWrite { type: set-field or clear-field; payload; script }
  ComponentTypeDefinition "1" <-- "0..1" LoadedScript : is the type of
  LoadedScript "1" *-- "1" ScriptSidecar : read from
  Component "*" --> "1" ComponentTypeDefinition : type
  UpdatePart "1" o-- "*" Component : started
  UpdatePart "1" o-- "0..1" ScriptFault : fault
  UpdatePart "1" *-- "0..1" MissedEvents : missed
  UpdatePart "1" *-- "*" StoreWrite : writes
  ScriptFault --> Component : names
  StoreWrite --> Component : addresses
```

The lifecycle of one component, for its script:

```mermaid
stateDiagram-v2
  [*] --> NotStarted: in the model
  NotStarted --> Live: an input makes it live, or update/start [start]
  Live --> Live: tick [time/advance]; a field change by an input [changed]
  Live --> Off: it or its entity is disabled [disable]
  Off --> Live: enabled again [enable]
  NotStarted --> [*]: leaves the model
  Live --> [*]: leaves the model [no event]
  Off --> [*]: leaves the model [no event]
```

The lifecycle of a fault in the part `update`:

```mermaid
stateDiagram-v2
  [*] --> None
  None --> Held: a handler fails [the input applies with no write of a handler; missed.live is set]
  Held --> Held: an input of the store [no handler; missed.changed grows]; a tick [refused]
  Held --> None: time/set-running running true [the held events are sent]
  Held --> Held: a handler of a held event fails [missed is kept]
```

No store of persisted data changes. The entity diagram of the model folder does not change: a script is not a part of the model folder.

## The path of a tick and of a fault

```mermaid
sequenceDiagram
  participant Clock as Clock (input)
  participant Hub as Hub of play
  participant Time as time
  participant Update as update (model)
  participant Store as store (wrapped)
  participant Port as scripts (input)
  participant CM as Construct manager
  participant Page as Run controls and product panel
  Port->>Hub: update/start (seq 1)
  Hub->>Update: start for each live component; begun, started, writes
  Hub->>Store: apply writes
  Clock->>Hub: time/advance
  Hub->>Time: ticks + 1
  Hub->>Update: time/advance for each started live component, in the model order
  Update->>Update: handler result → writes (checked with store.apply on a copy)
  Hub->>Store: apply writes of the part update
  Hub-->>Page: applied (stage link)
  Note over Clock,Store: Fault path
  Clock->>Hub: time/advance
  Hub->>Time: ticks + 1
  Hub->>Update: handler throws → fault, writes []
  Hub->>Store: no write
  Hub-->>Port: applied: part update has a new fault
  Port->>Hub: time/set-running {running: false}
  Hub-->>Page: applied: part update with the fault, part time paused
  Page->>Page: callout on the component, alert line in the run controls
  Clock->>Hub: time/advance (the same call of the clock)
  Hub--xClock: invalid: a fault holds the construct
  CM->>Hub: store/set-field (a change of the panel)
  Hub->>Store: applied, no handler (a fault is held)
  Page->>CM: Resume → constructs/send time/set-running true
  CM->>Hub: time/set-running {running: true}
  Hub->>Update: fault null, missed null; the held disable, enable, start, and changed events, in the model order
  Hub->>Store: apply writes of the part update
```

The container diagram gets one container: the construct process `construct.mjs` of a product build, a child of the product process `run.mjs` (D19). The product process starts it and the Godot application; the construct process serves the page and the link, and runs the hub and the scripts. The relationships of the page and of the Godot application to the link move from the product process to the construct process. The product construct process loads the product scripts in place of the product code: its row in the table changes. The component diagram of the workbench process changes the label "Checks the product code" to "Checks the product scripts".

## Examples

`scripts/Color.script.json` and `scripts/Color.ts` of the sample product:

```json
{
  "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512",
  "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }
}
```

```ts
import type { Handlers } from './Color.script.gen.js'

/** The colors of the sample entity, in the order of the ticks. The first color is the color of the model. */
const COLORS = ['#1d4ed8', '#b91c1c', '#15803d', '#a16207']

export default {
  'time/advance': (_props, { event }) => ({ color: COLORS[event.ticks % COLORS.length] }),
} satisfies Handlers
```

`scripts/Color.script.gen.ts`:

```ts
// Generated from Color.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Color" (ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512). */
export interface Props {
  /** The field "color" (fld_694d6cb2-97e8-444e-961e-aa76744837fb). */
  readonly color: string | undefined
}

/** The handlers of a script of the component type "Color" (ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512). */
export type Handlers = Script<Props>
```

The start of the workbench:

```text
$ pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model --product-scripts nodejs/wishem/sample-product/scripts --product-views nodejs/wishem/sample-product/views/react
wishem: model /workspace/opus/nodejs/wishem/workbench/model
wishem: product /workspace/opus/nodejs/wishem/sample-product/model
wishem: product scripts /workspace/opus/nodejs/wishem/sample-product/scripts
wishem: product views /workspace/opus/nodejs/wishem/sample-product/views/react
wishem: product: 2 component types, 1 entity
wishem: link at ws://127.0.0.1:4747/link
wishem: workbench at http://localhost:5173/
wishem: construct play runs in the process 48213
wishem: construct play runs, link at ws://127.0.0.1:41377/link
wishem: construct play: the script Color failed at the event time/advance: boom
```

An error case:

```text
$ pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model --product-scripts ./broken
wishem: model /workspace/opus/nodejs/wishem/workbench/model
wishem: product /workspace/opus/nodejs/wishem/sample-product/model
wishem: product scripts /workspace/opus/broken
wishem: the product scripts are not correct: Count.script.json: the sidecar has no prop map. Run the generator to write it.
```

The record of `play` after a fault at the third tick, and the part `update` after it:

```jsonc
[
  { "seq": 1, "source": "scripts", "type": "update/start", "payload": null },
  { "seq": 2, "source": "clock", "type": "time/advance", "payload": { "ms": 50 } },
  { "seq": 3, "source": "clock", "type": "time/advance", "payload": { "ms": 50 } },
  { "seq": 4, "source": "clock", "type": "time/advance", "payload": { "ms": 50 } },
  { "seq": 5, "source": "scripts", "type": "time/set-running", "payload": { "running": false } },
]
```

```json
{
  "begun": true,
  "started": ["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73", "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94"],
  "fault": {
    "script": "Color",
    "event": "time/advance",
    "entity": "e_99969ed3-f499-4dbb-bf6d-958db4542884",
    "component": "c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94",
    "message": "boom",
    "seq": 4
  },
  "writes": []
}
```

The result of a pass of `constructs/send` with a tick while the fault is held: `{ "ok": false, "reason": "invalid", "problems": [{ "message": "A fault of the script Color holds the construct.", "path": ["update", "fault"] }] }`.

## UI

The look of a UI is the decision of the owner in the rule of `openspec/config.yaml`. In this autonomous run, the flow file gives the decision to the lead agent: the difference is easy to change later, so it does not pass "When to ask the owner". The planner selected the option that reuses the catalog with no new component and no new token.

Options:

1. **A callout in the group of the component, a badge in the list, and the alert line of the run controls (selected).** The designer sees the error where the component is, and the run controls say why the time stopped.
2. A banner above the product panel. Rejected: it does not show the component (**Agreed**: "the workbench shows the error on the component").
3. A red outline of the group. Rejected: a color alone does not give the message, and the catalog has no such state.

The inspector, at a width of 768 pixels or more (the groups of #841):

```text
┌ Entities ───────────────── 1 ┐ Counter, Color
│▌Counter, Color [SCRIPT ERROR]│ E_99969ED3-F499-4DBB-BF6D-958DB4542884
│ E_99969ED3                   │ [x] Enabled
│                              │
│                              │ Counter  C_3B9F1D2E
│                              │ [x] Enabled
│                              │ count    NUMBER  [ 0        ]  (Clear)
│                              │
│                              │ Color  C_8E2A5C71
│                              │ [x] Enabled
│                              │ ┃ Script error
│                              │ ┃ The script Color failed at the event
│                              │ ┃ time/advance: boom
│                              │ color    STRING  [ #1d4ed8  ]  (Clear)
└──────────────────────────────┘
```

The run controls:

```text
PRODUCT  PAUSED  [Stop] [Resume] [Step (disabled)] [Step back]   TICK 3  0.15 S
The script Color failed at the event time/advance: boom. Correct the script, then press Stop and Run.
```

- Components: the catalog `Callout` (variant `danger`, title `Script error`), the catalog `Badge` (variant `danger`), and the alert line of the `RunBar`. No new component and no new token.
- States: the callout has one state (shown or not). The badge has one state. The alert line uses the state "a line of a refusal or of a failure" of the run bar. While a fault is held, `Step` is disabled, because the update subsystem refuses each tick; thus the run bar shows only the line of the fault and no line of a refusal. Each in light and dark mode. With no stage link (`play` does not run), nothing shows. While the link is down, the last part shows, as for the stage.
- New specimens of the style guide: "Inspector, script fault" and "Entity list, script fault", and the run bar with the alert line of a fault in "Run controls". The screenshot baselines of the components section change in Task 8.
- Narrow viewport (390 pixels): the list is above the inspector, as now. The text of the callout wraps. The badge stays on one line after the name, and the name wraps.
- Keyboard and focus: the callout and the badge take no focus. The alert line has the role `alert`, so a screen reader announces it when it appears. The accessible name of a list item holds `Script error`.

## Failure Modes

| Failure                                                                          | Behavior                                                                                                                     | Recovery                                                                                   |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| A handler throws, or returns a prop that the map does not hold                   | The input applies with no write of a handler; the part `update` holds the fault; a pause follows; the page shows the error   | Correct the script, then Stop and Run; or Resume to run the same code                      |
| A handler does not end                                                           | The product construct does not answer; the construct manager ends it after 5 seconds with the status `failed` (as on `main`) | Correct the script, then Stop and Run                                                      |
| A handler calls `process.exit`                                                   | The product construct process ends; the status is `failed` (as on `main`)                                                    | Stop and Run                                                                               |
| A script file has an error of syntax at the start of `play`                      | The start of `play` fails with the message of the loader that names the file                                                 | Correct the file, then Run                                                                 |
| A script file has an error at the start of the workbench                         | The check in the child process fails; the workbench does not start                                                           | Correct the file, then start again                                                         |
| A fault of a tick that came from the construct manager (Step)                    | The pass result is `ok`; the run controls show the line of the fault                                                         | As for each fault                                                                          |
| A fault of a change of the panel that the construct manager passes               | The change applies in `play`, with no write of a handler                                                                     | As for each fault                                                                          |
| The clock sends five ticks in one call, and the first one faults                 | One fault and one pause; the hub refuses the other four ticks                                                                | As for each fault                                                                          |
| A rewind to a state with a fault and `running` `true`                            | The scripts port sends a pause; `onFault` prints no line again                                                               | Resume                                                                                     |
| An input disables, enables, or changes a component while a fault is held         | No handler runs; `missed` keeps the change                                                                                   | Resume sends the held `disable`, `enable`, `start`, or `changed` in the input of the clear |
| A handler of a held event fails at the clear                                     | A new fault; `missed` keeps the held events; a pause follows                                                                 | As for each fault                                                                          |
| Step while a fault is held                                                       | `Step` is disabled; the run controls show only the line of the fault                                                         | Resume, or Stop and Run                                                                    |
| A script reads a file outside its read paths, writes a file, or starts a process | `ERR_ACCESS_DENIED`: a fault in a handler, or an error of the load when the code file loads                                  | Correct the script                                                                         |
| A script reads a variable of the environment                                     | The variable has no value                                                                                                    | None                                                                                       |
| A script opens a network connection                                              | Not prevented in Node.js 24 (see "Open questions")                                                                           | None in this change                                                                        |
| A read path of D18 is missing, so the process cannot load its code               | The start of `play` fails with `ERR_ACCESS_DENIED` and the path                                                              | A bug of the list; Task 12 tests the start of each process                                 |
| The construct process of a product build ends                                    | `run.mjs` stops the Godot application and ends with the exit code of the construct process                                   | Run `node run.mjs` again                                                                   |
| The construct process does not send `listening` in 20 seconds                    | `run.mjs` kills it, prints `wishem: the construct process did not start in 20 seconds`, and ends with exit code 1            | Run `node run.mjs` again                                                                   |
| The construct process does not end in 5 seconds after a signal                   | `run.mjs` kills it, prints `wishem: the construct process did not stop in 5 seconds`, and ends with exit code 1              | None                                                                                       |
| `run.mjs` ends with `SIGKILL`                                                    | The IPC channel disconnects; the construct process stops and releases the port                                               | Run `node run.mjs` again                                                                   |
| The link of the page ends while a fault is held                                  | The page shows the last part `update`, and reads the new part when the link is back                                          | None                                                                                       |

`update/start` and `time/set-running` are idempotent in effect: a second `update/start` sends no `start` to a started component. The scripts port sends a pause only while a fault is held and the time runs, so a pause never follows a pause.

## Package Impact

Each package is private. The version of each is `0.0.0`. A break before `1.0.0` is a `minor` bump.

| Package                                | Bump  | Why                                                                                                                                                                                                 |
| -------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | minor | New package: the script contract, the check, the lookups, `random`, the loader, and the generator of the script types                                                                               |
| `@thrashplay/wishem-core`              | minor | The label rule of the prop names (`prop-names`)                                                                                                                                                     |
| `@thrashplay/wishem-renderer-react`    | patch | The label rule comes from `core`; the exports do not change                                                                                                                                         |
| `@thrashplay/wishem-update`            | minor | **Breaking**: the handlers of scripts and the events in place of `NativeBehavior`; the part `update`; `attachScripts`                                                                               |
| `@thrashplay/wishem-sample-product`    | minor | **Breaking**: the scripts `Count` and `Color` (the generated files import the type of `scripts`); the export `behaviors` is removed                                                                 |
| `@thrashplay/wishem-construct-manager` | minor | **Breaking**: `productScripts`, `checkProductScripts`, and `scripts` in place of the product code and `behaviors`; the fault and the pause; the permission model of each process that loads scripts |
| `@thrashplay/wishem-workbench-app`     | minor | **Breaking**: `--product-scripts`; `generate --scripts`; the fault in the run controls and the product panel                                                                                        |
| `@thrashplay/wishem-command`           | minor | **Breaking**: `--product-scripts` of `wishem start` and `wishem build`                                                                                                                              |
| `@thrashplay/wishem-product-build`     | minor | **Breaking**: the scripts in `construct.mjs` in place of the product code; the fault line; `run.mjs` starts the construct process with the permission model                                         |
| `@thrashplay/wishem-workbench-archive` | minor | `product/scripts/` of a new project, and `--product-scripts` of `wishem workbench`                                                                                                                  |
| `@thrashplay/wishem-three-renderers`   | patch | The sample construct runs the scripts of the sample product                                                                                                                                         |
| `@thrashplay/wishem-pixi-page`         | patch | The sample construct of the tests runs the scripts of the sample product                                                                                                                            |
| `@thrashplay/wishem-renderer-godot`    | patch | The Godot construct of the tests runs the script `Color` of the sample product (`scripts` in `devDependencies`)                                                                                     |

`docs-check` gets `scripts` in `devDependencies` and no bump: it changes no behavior. `hub` changes its spec only (`wishem/hub/construct`, the read of the later parts that `applyTo` already gives) and a test, so it gets no bump. `sample-product` gets `scripts` in `dependencies` (the type import of the generated files) and `update` and `hub` in `devDependencies`. `workbench` and `host-nodejs` do not change.

The changesets, one for each distinct change:

1. `scripts` minor: new package with the script contract of Wishem.
2. `scripts` minor: `checkScripts` and `parseScriptSidecar` check a script and its sidecar.
3. `scripts` minor: `createLookups` gives the lookups of the context of a handler.
4. `scripts` minor: `createRandom` gives the values of `random()` from the sequence number and the component.
5. `scripts` minor: `loadScripts` of the entry `node` loads the scripts of a folder.
6. `scripts` minor: `generateScriptTypes` of the entry `script-types` writes the type of the props and the prop map of each script.
7. `core` minor: the label rule of the prop names (`fieldName`, `propNames`, `newPropMap`, `mappedProps`).
8. `renderer-react` patch: the label rule of the prop names comes from `core`.
9. `update` minor: the update subsystem runs the handlers of scripts for `time/advance`, `start`, `enable`, `disable`, and `changed`, in the model order.
10. `update` minor: the part `update` and the input subsystem `attachScripts` record the start of the scripts and pause the construct at a fault.
11. `update` minor: a fault of a handler is recorded in the part `update`, and the input keeps no write of a handler.
12. `update` minor: `NativeBehavior` and `checkBehaviors` are removed.
13. `sample-product` minor: the count and the color are the scripts `Count` and `Color`, and the export `behaviors` is removed.
14. `construct-manager` minor: a product construct process loads the product scripts of `productScripts`, and `checkProductScripts` checks them.
15. `construct-manager` minor: a product construct records a fault of a script and pauses.
16. `workbench-app` minor: the option `--product-scripts` of the `start` script replaces `--product-code`.
17. `workbench-app` minor: the `generate` script writes the types of the scripts of `--scripts`.
18. `workbench-app` minor: the run controls and the product panel show the fault of a script on its component.
19. `command`, `product-build` minor: `--product-scripts` of `wishem start` and `wishem build` replaces `--product-code`.
20. `product-build` minor: the build holds the scripts of the product, and the product pauses at a fault.
21. `workbench-archive` minor: a new project has `product/scripts/`, and `wishem workbench` gives it to the workbench.
22. `three-renderers`, `pixi-page`, `renderer-godot` patch: the sample constructs run the scripts of the sample product.
23. `update` minor: the clear of a held fault sends the `enable`, `disable`, `start`, and `changed` events that the fault held back.
24. `construct-manager` minor: each product construct process and each check of the product scripts runs with the permission model of Node.js and an empty environment.
25. `product-build` minor: `run.mjs` runs the scripts in the construct process `construct.mjs` with the permission model of Node.js and an empty environment, and stops it on a signal.

## Issues of the same files

The open issues of the type `Bug` with the label `app:wishem` (checked on 2026-11-28 after the merge of `f9d40ec8`): #871 only. #869 is closed: #879 fixed `module-check.ts` on `main`, and D19 uses the fixed check for each bundle.

| Issue | What this change does                                                                                                                                                                                                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #871  | Not done. The scripts `a3-react-views/view-inputs.mjs` and `render-from-port.mjs` do not use product code or behaviors, and this change does not change them. The milestone scripts that this change changes (`a4-workbench/library-features.mjs`) get prop maps where they write a sidecar. |

The open pull request #881 (the stage folder of a stopped Godot export, and the Minors of #834) changes files of Tasks 9, 13, and 14: `product-build/src/run/main.ts` (the version check moves to `nodeVersionProblem` of the new `src/run/node-version.ts`; the new test support `src/run/reap.ts` gives `reapWhenParentDies`, which the tests of real processes of Tasks 13 and 14 can use), `src/run/main.test.ts`, `src/run/static-files.ts`, `src/build/notices.ts`, `src/build/build-product.test.ts`, `tests/support.ts`, `tests/build.guide.test.ts`, and `command/src/cli.ts` and `src/cli.build.test.ts`. When #881 merges before one of these tasks, the lead agent merges `main` into the branch before that task, and the task keeps the code of #881 (for example, `run.mjs` keeps the version check of `node-version.ts`).

Other open issues of the same files or behavior:

| Issue      | What this change does                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #844       | Not done. A reload, the event `reload`, and question 1 of #839. D8 and D10 give it `update/start` and the fault state. The finisher adds a comment to #844.                        |
| #845       | Not done. A custom name is kept (D4); the workbench construct gets the subsystems of this change. The finisher adds a comment to #845.                                             |
| #675       | Settled (see "#675" below). The finisher adds a comment to #675 with the tests of the fault line, and closes it when this change merges.                                           |
| #676, #677 | Not done. A handler write is one `set-field` (D6); one script for each component type replaces the order of a list, so #677 needs a new form. The finisher adds a comment to #677. |
| #608       | Not done. The lookups are in the root entry of `scripts` (D2), so a view can get them later.                                                                                       |
| #859       | Not done. The workbench does not keep the script types of the product current while it runs. The finisher adds a comment to #859.                                                  |
| #872       | Not done. The fields of a script come from the model.                                                                                                                              |
| #713       | Not done. A removed component gets no event (D7).                                                                                                                                  |
| #822, #716 | Not done. The panel changes stay inside the groups of #841.                                                                                                                        |

### #675: a refused tick prints no line

This change settles #675. On `main`, a fault of a native behavior refuses the tick, and the construct manager and the sample construct processes print no line. After this change:

- A fault of a handler does not refuse the tick. The hub accepts the input, and the part `update` holds the fault (D10).
- `startProductConstruct` prints one line for each new fault: `the script <name> failed at the event <event>: <message>` (`onFaultLine`, default `console.error`). The product construct process, the in-process launcher (through `onLine` of its hooks), the sample constructs of `three-renderers`, `pixi-page`, and `renderer-godot`, and the construct process of a product build each call `startProductConstruct`, so each one prints the line. The construct manager prints it after `wishem: construct <id>: `.
- `onFault` calls its listeners one time for each fault with a new `seq`, so the next refused ticks and a rewind print no second line.
- The ticks that the update subsystem still refuses are the ticks while a fault is held (after the fault line and the pause) and a tick with no part `time` (a construct with no time subsystem; a product construct always has one). These print no line, by design.

The tests: Task 6.1 (in process, one line for each fault), Task 6.3 (the product construct process, through the construct manager), and Task 13.3 (the construct process of a product build).

## The test guide

The expected results are the results after this change, with #841 merged. Each step uses real processes and real files. Run each command from the root of the repository.

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
GUIDE=$(mktemp -d)
cp -r nodejs/wishem/sample-product/scripts "$GUIDE/scripts"
```

1. Check the generated types. Run `pnpm --filter @thrashplay/wishem-workbench-app generate --model nodejs/wishem/sample-product/model --scripts nodejs/wishem/sample-product/scripts --check`. Result: `wishem: the generated files of 2 scripts are current`, exit code 0.
2. Start the workbench with the copy of the scripts:

   ```bash
   pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model --product-scripts "$GUIDE/scripts" --product-views nodejs/wishem/sample-product/views/react
   ```

   Result: the lines `wishem: product …/sample-product/model`, `wishem: product scripts <GUIDE>/scripts`, `wishem: product views …`, `wishem: product: 2 component types, 1 entity`, the link, and `wishem: workbench at http://localhost:5173/`.

3. Open `http://localhost:5173/`, and press `Run`. Result: the stage shows `Count N` that grows, and a color block that changes at each tick in the order `#1d4ed8`, `#b91c1c`, `#15803d`, `#a16207`.
4. Make the script `Color` throw at the third tick of the next start:

   ```bash
   node -e "const f=process.argv[1],fs=require('fs');fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(\"'time/advance': (_props, { event }) =>\",\"'time/advance': (_props, { event }) => { if (event.ticks === 3) throw new Error('boom'); return\").replace('COLORS.length] }),','COLORS.length] } },'))" "$GUIDE/scripts/Color.ts"
   ```

   Press `Stop`, then `Run`. Result: at the third tick, the run controls show `PAUSED` and `TICK 3`, and the line `The script Color failed at the event time/advance: boom. Correct the script, then press Stop and Run.` The list item shows `SCRIPT ERROR`. Select the entity. The group of the `Color` component shows the callout `Script error` with the same text, and the group of the `Counter` component shows none. The terminal shows `wishem: construct play: the script Color failed at the event time/advance: boom`.

5. Press `Resume`. Result: the line and the callout go, and come back at once, because the same code throws at the next tick.
6. Restore the script: `cp nodejs/wishem/sample-product/scripts/Color.ts "$GUIDE/scripts/Color.ts"`. Press `Stop`, then `Run`. Result: no line, no badge, and the color changes at each tick.
7. Press `Pause`, and note the color `X` on the stage and in the field `color` of the inspector. Disable the `Color` component with its checkbox `Enabled` (#841). Press `Step` two times. Result: the field `color` of the inspector still holds `X`. Enable the component again. Result: the stage shows the color block again with the color `X`: the script got no `time/advance` while the component was disabled. Press `Step`. Result: the color changes.
8. Press `Step back` two times, then `Step` two times. Result: the count and the color are the count and the color before the two steps back. (`Color` uses no `random()`. A script that uses `random()` can give different values here, because each new step gets a new sequence number.)
9. Stop the workbench with Ctrl+C. Run `pnpm --filter @thrashplay/wishem-update test`. Result: the tests pass, and the output has the tests of `random()` in a replay and after a rewind.
10. Make a script that reads a file of the person. Write `$GUIDE/scripts/Probe.ts` with `import { readFileSync } from 'node:fs'`, `import { homedir } from 'node:os'`, and the handler `start: () => { readFileSync(homedir() + '/.bashrc'); }`, and a sidecar `Probe.script.json` with the component type `Counter` (`ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d`) and the prop map of `Count.script.json`; remove `Count.*` from `$GUIDE/scripts`. Start the workbench as in step 2, and press `Run`. Result: the run controls show `The script Probe failed at the event start: ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.` (the check of a path comes before the read, so the result is the same when the file does not exist). Remove `Probe.*`, and copy the scripts again.

The automated tests of the guide:

- `workbench-app/tests/scripts.guide.spec.ts` (Playwright, on the server `--run`, port 4186) does steps 3, 4, 5, 6, and 7. The server copies the scripts of the sample product to `.e2e-run-scripts/` (ESLint ignores it) and gives it as `--product-scripts`. The test writes the throwing `Color.ts` into that folder and restores the original in a `finally` block and after each test. It presses `Stop` and `Run`, so the new process loads the file. Each wait has its own limit of at most 15 seconds, at least 3 times the expected time of 1 to 5 seconds, and less than the test timeout of 60 seconds. The server is a Playwright `webServer`, so Playwright ends it and its product construct processes after the run.
- `update/src/update.replay.test.ts` tests `random()` (step 9): a script sets `color` to `COLORS[Math.floor(random() * 4)]` at each tick, the hub applies `update/start` and five ticks, and the test notes the five colors. The hub has a checkpoint interval larger than the number of inputs, so no target of a rewind is a checkpoint, and each rewind applies inputs again. The test checks that the five colors are not all equal, so a rewind can restore a value that differs from the current value. A replay in a new hub gives the same five colors: the test rewinds the replayed hub to each tick and compares each of the five colors. A rewind of the first hub to the state after the second tick gives the second color, and the test checks that it differs from the fifth color (it selects a component ID for which they differ, and asserts that precondition first). A rewind to the sequence number before `update/start` gives `begun: false` and the count of the model, which differs from the count after the ticks.
- `update/src/fault.test.ts` tests the held events with values that differ from the current ones: at the fault the color is `#1d4ed8`, an input changes it to `#000000` while the fault is held, and the handler of `changed` at the clear gets `#000000`; a component that is live at the fault and disabled while it is held gets `disable` at the clear, and its handler writes a value that differs from the value of the store.
- `construct-manager/src/product-construct.scripts.test.ts` tests the start of the scripts with the hold point `holdScriptsStart`: the test starts a product construct with a promise that it resolves itself, sends `store/set-field` while the start waits, and then resolves the promise. No delay and no poll is a hold point. It tests the fault and the pause with a fake timer of the clock, so the number of ticks before the fault is known.
- `construct-manager/src/construct-manager.child.test.ts` and `command/src/cli.product-scripts.guide.test.ts` start real processes. Each one keeps the margin rule: each wait has a limit of at least 3 times the expected time and less than the test timeout, and each test ends each process that it starts (the construct manager, the command process group) in `afterEach`, on a pass and on a failure, and checks that no child process stays.
- A test of a check that does not end asserts an elapsed time of 7 seconds or less. Its wait has its own limit of 21 seconds (3 times the expected time of 7 seconds), and the test timeout is 30 seconds.
- `construct-manager/src/script-permissions.test.ts` and `product-build/src/run/construct-permissions.test.ts` start real processes with scripts of the test that read a secret file in a `mkdtemp` folder, write a file, call `spawnSync`, start a worker thread (`construct-manager`), and copy `process.env.WISHEM_TEST_SECRET` (set only in the environment of the test) into a field. `construct-permissions.test.ts` runs `run.mjs` of real builds that it makes in `beforeAll` (D19). Each wait has a limit of at least 3 times the expected time, and each test ends its processes in `afterEach`. The secret differs from each value of the model, so a field that holds it shows a leak.
- `product-build/src/run/main.stop.test.ts` (the stop on a signal), `main.end.test.ts` (the end of `run.mjs`, the start, the end of the construct process, Godot), and `main.test.ts` run `run.mjs` of a real build that the file makes in `beforeAll` (D19). It sends signals during a start only with a hold point: `WISHEM_TEST_CONSTRUCT_PRELOAD` gives `hold-listen.ts` to the construct process, which holds its listen call until a signal. The tests: Ctrl+C (`SIGINT` to the process group), `SIGTERM` to `run.mjs` only, `SIGTERM` during the hold, `SIGKILL` of `run.mjs` only (the construct process ends and the port is free), a construct process that does not stop (`block-stop.ts`), a start limit of 2000 milliseconds with the hold (`WISHEM_TEST_START_LIMIT_MS`), and the end of a fake Godot application. Each wait has its own limit of at least 3 times the expected time, the `beforeAll` limit of a file is at least 3 times the measured time of its builds (Task 13 measures one build first), the `beforeAll` limit plus the test limits of a file stay under 150 seconds, and each test ends the process group in `afterEach` and checks that no process of the build stays.

## Risks / Trade-offs

- [The change is large: 13 packages, a new package, two CLI options, and the permission model in three processes] → Fourteen tasks, each with one review. The native behaviors and the product code stay until Task 11, so each task before it is green with both paths.
- [The update subsystem reads the current part of the store, which is later in the order] → The delta of `wishem/hub/construct` adds this read to the requirement, `applyTo` gives it, a test of `hub` (Task 3) checks it, and a test of `update` checks it with a real hub.
- [A read path of D18 is missing in one way to start a process (the workbench from the checkout, the installed workbench, `wishem start`)] → `scriptProcessOptions` computes the list at run time from the real folders of the packages, Task 12 starts a product construct and a check in each way that the tests have, and the probe checks the list. The installed workbench of `workbench-archive` has its own tests in Task 12.
- [The permission model is not a boundary against code that is written to attack, and the network is not limited] → D18 says it, the READMEs say it, and the open question and the follow-up issue give the isolation for scripts of the agent.
- [The flags of Node.js 25 and later (`--allow-net`) are not run on this computer, which has only Node.js 24.16] → `scriptProcessOptions` and `constructProcessOptions` take the version as an argument, and a test checks the flags of `24.16.0` and of `26.1.0`. The final review notes that no process test ran on Node.js 25 or later.
- [A test of the construct process needs a real build, which is slower than a run from source] → One build for each set of scripts in `beforeAll` of each test file, with its own limit, and each file in its own command of less than 150 seconds.
- [An empty environment can break a process that needs a variable (for example `TZ` or a locale)] → The processes read no variable on `main`; a test of Task 12 runs the sample scripts with the empty environment.
- [A fault of a change of the panel leaves `play` without that change] → The failure modes say so; Stop and Run gives the authored state. #844 can revisit it with the reload.
- [Type stripping of Node.js limits the syntax of a script] → The README of `scripts` says it, and the loader names the file and the error of Node.js.
- [`random()` with the same record gives the same values in two products] → It is the requirement of a replay; D9 says how to add a seed of the product later.
- [The screenshot baselines of the style guide change] → Task 8 updates them in the Docker image of the tests, and the review compares the images.

## Migration Plan

1. A product with product code: for each native behavior, write `scripts/<Name>.ts` with the handler `time/advance` (the fields become props by name), and `scripts/<Name>.script.json` with the component type and no `props`. Run `pnpm --filter @thrashplay/wishem-workbench-app generate --model <model folder> --scripts <scripts folder>` to write the prop map and the types. Give `--product-scripts <scripts folder>` in place of `--product-code`. The README of `scripts` gives the steps.
2. A project of `wishem new` of an earlier version: make the folder `product/scripts/`. `product/behaviors.mjs` is not used.
3. A product build of an earlier version: build it again. The new build has `run.mjs` and `construct.mjs`, and `node run.mjs` stays the command.
4. A script that reads a file, writes a file, starts a process, or reads a variable of the environment: it now fails with `ERR_ACCESS_DENIED` or gets no value. Move the data into the model.
5. Rollback: revert the merge commit. No store of persisted data changes.

## Blueprint changes

- `glossary.md`: remove **Product code**; add **Product scripts** (the folder of the scripts of a product, `--product-scripts`); add **Script** (D16) and remove the row `Script` of the rejected terms; **Native behavior**: a behavior whose current version a person wrote by hand, in code a script that a person wrote; remove the text of the count behavior and the color behavior; **Update subsystem**: runs the handlers of the scripts for each event, in the model order; **Tick**: remove the type `Tick`, and say that a handler gets `time/advance` with `ms`, `ticks`, and `now`; **Event**: name the script events; **Sidecar** and **Prop map**: also the sidecar of a script.
- `concepts.md`: "The game loop" (the update of the rules is the handlers of the scripts), "Decision: the update subsystem" (the scripts `Count` and `Color`), and "Native behaviors" (a script that a person wrote).
- `rules.md` R22: "It gives each behavior the delta of the tick" becomes "It gives each handler of a script its event". The rule does not change. The wrapped store runs no rule, so it is not a second update subsystem.
- `architecture/README.md` and `render.mjs`: the package `scripts` in the layer "Model and subsystems" and its row in the table (Task 1); the dependencies (Tasks 2, 3, 5, 6, 9, 11); the rows of the product construct process, the product process, the sample construct process, and the Godot process in the table of the containers; the paragraph of `--product-code` (Task 6 and Task 7); the label "Checks the product scripts" of the component diagram of the workbench process (Task 7); the rows of `update`, `sample-product`, and `construct-manager` in the table of the packages.
- `docs/milestones/a4-workbench.md` and `a4-workbench/library-features.mjs`, `docs/designer-guide.md`, and `docs/examples/interactions.md`: the text and the commands of `--product-code` and of the behaviors.
- `docs/designer-guide.md`, the README of `scripts`, the README of `construct-manager`, and `README.txt` of a product build: the trust model of D18 (what a script can reach, what is not enforced, and that a script is trusted code).
- `architecture/README.md` and `render.mjs`: the construct process `construct.mjs` in the container diagram and the table of the containers, and the flags of each process that loads scripts (Tasks 12, 13, and 14).
- **Proposed** items of #839 that this change settles: the form of a script, one script for each component type, the handler and its two arguments, the returned props, the context, the seed of `random()` (D9), the lookups in one module, the folder `scripts/`, and the generated type. #839 is the brief of the owner, so this change does not edit it.

## Open Questions

Question 1 of #839 belongs to #844. Question 2 of #839 is settled by D9.

### Q1. How does a script get no network?

The **Agreed** rule of #839 is "no network, no file, no secret". D18 enforces the file and the secret parts, and also denies child processes and worker threads. Node.js 24 has no permission for the network: `--permission` does not limit `node:net`, `node:http`, `node:dgram`, or `fetch`, and no `--allow-net` flag exists in Node.js 24. Node.js 25 and later have `--allow-net`, but the process that runs the scripts must also serve the link, so it gets `--allow-net` (D18). A permission for the whole process cannot deny the network. Thus this change cannot enforce the network part of the rule. The owner decides in Question #885; the plan follows option 1 of #885 until then.

Recommendation: keep the network part as a rule of the author in this milestone, written in the READMEs and the designer guide (D18), and plan the enforcement with the isolation of the scripts of the agent (the follow-up of D18): the handlers run in a separate script host process with no link and no network.

Alternatives:

1. A script host process for each construct: the handlers run in a child process with no network, and the hub calls it for each event. It needs a network permission (a later Node.js with a stable network permission) or an operating system sandbox, and each event becomes a call between two processes (slower, and the hub applies inputs one at a time with no wait).
2. An operating system sandbox for each product construct process (a Linux network namespace with only a Unix socket for the link). Linux only, and it needs privileges or a tool on the machine of the end user.
3. A module hook and the removal of the network globals in the process that loads scripts. Not a boundary: `process.getBuiltinModule` and the IPC channel bypass it, and `module.registerHooks` is Stability 1.1.
4. Node.js 25 or later, with a script host process that gets no `--allow-net` (alternative 1). Node.js 25 and later have the flag now (Stability 1.1); the minimum version of the workbench must then move from Node.js 24.

This changes an **Agreed** item until it is settled, so it is a question for the owner. Question #885 is the Question issue.

## Follow-up

- The finisher adds a comment to #844: `update/start` and the part `update` (D8, D15), the fault (D10), and the change of a script needs a Stop and a Run until the reload.
- The finisher adds a comment to #845: a custom name is kept (D4), the two subsystems of `createUpdate` and `attachScripts` (D10) are the parts that the workbench construct gets, and `script` of each item of `writes` (D6) gives the script as the source of a change of the authored state.
- The finisher records a follow-up issue before #839 closes: the isolation of a script that the agent writes, and the network part of the rule (D18, Q1).
- The finisher adds a comment to #675, #677, and #859 (see "Issues of the same files").
- The finisher adds a comment to #608: the lookups are `createLookups` of `@thrashplay/wishem-scripts`.
