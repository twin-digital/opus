# Design

## Context

See `proposal.md` for the reason. The marker issue #924 gives the decisions of the owner (**Agreed**), the **Proposed** items, and the open questions 1 and 2. The issue #926 gives the scope, and says that this change decides the questions 1 and 2.

This change builds on two planned changes that are not on `main` (6ddaf294, with #550):

- #925 (the field type `component`), branch `origin/worktree-925-component-field`, `openspec/changes/925-component-field/`, fully planned (draft PR #928).
- #845 (scripts in the workbench), branch `origin/worktree-845-workbench-scripts`, `openspec/changes/845-workbench-scripts/`, in apply (Tasks 1 to 12 complete on the local branch, ee580f8d).

**The apply of this change starts when #925 and #845 are on `main`.** Task 1 checks it. Reason: each task uses the code of both, and the delta `wishem/workbench/workbench-scripts` modifies a requirement that #845 adds (`openspec validate` gives the note "Archive would refuse this delta" until #845 is archived).

These are the facts that shape the design. Each name is the name of the code of `main`, or of the branch that the line names.

- `update/src/update.ts` (`main`): `runHandlers` makes the lookups with `createLookups(model, propMapOf)`, runs the handlers of the events in the model order, and applies each write at once with `store.apply(model, writeInput(input, write), context)`. A later handler reads the writes of the earlier handlers (spec "The handlers run in the model order", scenario "A lookup sees an earlier write"). For each key of a result, `script.props[name]` gives the field; a key that the map does not hold throws `TypeError('The prop "<name>" is not in the prop map.')`. Each error of a handler becomes a fault with `errorText(error)`, and the input keeps no write of a handler.
- `update/src/events.ts` (`main`): `changedProps(before, after, propMapOf)` compares the model before and after the input of the store. A write of a handler is not in that comparison, so it sends no `changed`.
- `update` (#845): `createUpdateSubsystem(options)` and `createWritesStore(store)` (`src/write-store.ts`). The wrapped store declares `updateInputTypes(store.inputs)` and applies each item of `writes` of the part `update` to its store. `scriptWrites(part)` gives `{ script, component, field, value }`. `update/send` and `update/resume` are new inputs.
- `construct-manager/src/script-host/` (#845): the workbench script process runs `createUpdateSubsystem({ store: createStore(), library })`. The proxy (`proxy.ts`) sends `{ id, type: 'apply', part, input, state }`, and `stateOf` gives `{ store, time? }`: the parts `store` and `time`, and no other part (D3 and D11 of #845). An answer `refused` makes the proxy throw `InputRefusedError`, so the hub gives `invalid` and records nothing. `attach.ts` prints `wishem: the script <name> set <label> of <component ID> (input <seq>, <type>)` for each write, with the label from the definitions of the part `store`.
- A fault in the workbench construct (#845, "A fault of a workbench script holds the scripts"): the part `update` holds the fault, and the input applies with no write of a handler.
- `host-nodejs/src/start-construct.ts` (#845): the hub gets `options.wrapStore?.(store) ?? [store]`, then `createStore({ id: PRODUCT_ID, model })` when a product is mounted, then `options.subsystems`. No option wraps the store `product`.
- `core/src/references.ts` (#925, D4 and D8): `checkComponentReference(scope, field, value)` gives `{ ok: true, target, props }` (`target.store` is the name of the store of the target, `props` maps each name of the requirement to the field ID of the target), or `{ ok: false, reason: 'no-target' }`, or `{ ok: false, reason: 'requirement', target, unmet }`. A scope is a list of `{ store, model }`, with the own model first. The check does not read the flag `enabled` (D6 of #925). `describeRequirementItem(item)` gives `"image" of the type "bytes" that accepts "image/*"`.
- `construct-manager/src/construct-manager.ts` (`main`): after each change of the part `product`, `submitChanges` sends `productChanges(item.given, product)` to each running product construct. In a product construct, these are inputs of the store, so they send `changed` there.
- `workbench-app` (`main`): `EntityInspector` shows the callout `Script error` in the group of the component of a fault of `play` (`faultText`). `RunTool` shows `faultLine(fault, update)` in the run bar. A refused change of a row shows `outcomeText` (the message of the first problem) in a line with the role `alert` below the row.

A real run on `main` on 2026-11-29 (a one-off script that runs `createUpdate` and `attachScripts` with a script whose handler of `time/advance` returns `{ through: { target: { image: 'sha256-…' } } }`, bundled with esbuild from the sources) gave: the tick result `{"ok":true,"seq":2}`, and the fault `{"script":"Painter","event":"time/advance",…,"message":"The prop \"through\" is not in the prop map.","seq":2}`.

## Goals / Non-Goals

**Goals:**

- Each **Agreed** item of #924 that #926 covers is a requirement (the table below).
- The results 2, 4, and 5 of #924, and the write steps of the test guide of #924, work with real processes.
- The questions 1 and 2 of #924 are decided (D4, D5), and the **Proposed** items of #924 that #926 covers are settled (D1, D2, D3).
- Each task leaves the branch green.

**Non-Goals:**

- References to entities. A list of references. Interfaces of component types. A requirement for the field type `asset`.
- A new UI for the error of a refused input: the row of the change already shows the problem in the group of the component of the script (D9).
- A write through a reference from a view. A view has no `through` (only a handler has).
- A write through a chain of references (the target of the target). A handler writes only through a `component` field of its own component (**Agreed**).
- The bytes of a written hash. With #896, a written hash needs an entry of the byte index; this change writes hashes that the fixture holds (see "What to reconcile").

## What the Agreed items give

| **Agreed** item of #924                                                                                                   | Where                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A read through a reference that is not valid gives no component                                                           | `wishem/scripts/script-contract` "The context reads the target of a reference", D1                                                                                                         |
| … and the component of the script has a problem "reference not valid"                                                     | The error state of #925 (D12 of #925) on the row of the field, in the group of the component of the script; D1                                                                             |
| A write through a reference that is not valid is refused, and is a handler error                                          | `wishem/scripts/script-contract` "A write through a reference that is not valid is an error of the handler", D8                                                                            |
| In a product construct, the construct pauses and the workbench shows the error on the component                           | `wishem/update/update-subsystem` "… is a fault"; `wishem/workbench/product-panel` "The inspector shows the fault …"; D8                                                                    |
| In the workbench construct, the input is refused and the workbench shows the error on the component                       | `wishem/workbench/workbench-scripts` "… refuses the input of the workbench"; `wishem/workbench/product-panel` "A refused …"; D9. Exception: `update/start` gives a fault (Open question 1) |
| A handler can write to its own component, and also to a component that a `component` field of its own component refers to | "A handler writes through a reference", "A write through a reference goes to the store of its target", D2, D7                                                                              |
| A handler cannot write to a different component                                                                           | D2: a handler names only its own props and the props of `through`; each key of `through` is a `component` prop of its own map                                                              |
| A reference from the workbench store can go to a component of the product store (a script writes through it)              | "The update subsystem gets the other stores of its construct", "A workbench script writes through a reference into the product"                                                            |
| The product does not refer to the workbench                                                                               | D6: a product construct gives no `targets`                                                                                                                                                 |
| References to entities do not change                                                                                      | No change to `reference` and `reference-list`                                                                                                                                              |
| #839: a change that a handler makes does not send `changed`                                                               | D5                                                                                                                                                                                         |

## What this change takes from #925 and #845

| Interface (file, change)                                                                                               | Use in this change                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `checkComponentReference`, `ReferenceCheck`, `ComponentTarget.store`, `props` (`core/src/references.ts`, #925 D4/D8)   | D1 (the read), D2 (the write): the field IDs of the target come only from `props`                         |
| `ScopeModel`, `ReferenceScope` (#925)                                                                                  | D6: the scope of the update subsystem                                                                     |
| `describeRequirementItem` (#925)                                                                                       | D8: the reason of a target that does not meet the requirement                                             |
| `isFieldRequirementList`, `FieldRequirement`, `FieldType` `component` (#925)                                           | D2: the generator writes `Refs` from the requirement                                                      |
| The script type of a `component` field, `string \| undefined` (#925 D13)                                               | The props of a `component` field stay strings; `Refs` is new                                              |
| The select `Model`, the error state of a row (#925 D10, D12)                                                           | D1 and D9: the problem of a reference shows on the component of the script                                |
| The fixture `workbench-app/tests/fixtures/refs/` (#925 Task 8)                                                         | The fixture `refs-write/` of this change starts from it                                                   |
| `createUpdateSubsystem`, `createWritesStore`, `updateInputTypes`, `scriptWrites` (`update`, #845)                      | D6, D7: the targets, the wrapped store of a target, the store of a write                                  |
| `Script<P, Custom>`, `Handlers<Custom>`, `CustomEvent` (`scripts`, #845 D7)                                            | D2: `Script<P, Custom, R>` and `Handlers<Custom>` = `Script<Props, Custom, Refs>`                         |
| The script host: `startScriptHost`, the proxy, `stateOf`, the protocol, `attachScriptHost` (`construct-manager`, #845) | D10: the part `product` in the request, the targets in `start`, the mode `refuse`, `onRefused`, the lines |
| `startConstruct({ wrapStore, onStart })` (`host-nodejs`, #845 D5)                                                      | D7: the option `wrapProduct`                                                                              |
| `--scripts` of `start.ts`, the workbench scripts folder (#845 D12)                                                     | The test guide gives `--scripts` with the fixture `Generator` script                                      |

## Approaches

1. **A write through a reference is a separate input of the store of the target, that the update subsystem submits after the input.** Rejected: a write then comes after its event, a replay does not run it, and the record holds a state that is not a function of the first inputs (D6 of #843 rejects this for each write).
2. **The wrapped store of the target applies the writes of the part `update` (selected).** Each write names its store. The update subsystem applies each write to a local copy of each model of its scope, so a later handler reads it, and each wrapped store applies the writes of its own store in the same input. The record holds only the event. This is the form of #843 and #845, with one more store.
3. **A view of the target in the context, with a function `write(target, props)`.** Rejected: a handler is a pure function that returns its writes (#839, **Proposed** form). A function with effects breaks the rule of one returned result.

## Decisions

Each decision here is a decision of the planner, not of the owner. Each one obeys the **Agreed** items of #924 and #839, except the exception of D9 for `update/start`, which is Open question 1.

### D1. The read: ref(name) (a Proposed item of #924, settled)

The context of a handler gets `ref(name)`. `name` is a prop of the prop map of the script whose field is a `component` field of the definition of the component type.

- With a value and a valid reference (`checkComponentReference(scope, field, value)` gives `ok: true`), `ref` gives a frozen object with one key for each name of the requirement: the value of the field `props[name]` of the target, or `undefined`. A list value is frozen, as in `createLookups`.
- With no value, or a reference that is not valid, `ref` gives `undefined`. The handler does not fail. Reason: **Agreed** "a read through a reference that is not valid gives no component".
- A `name` that is not a prop of the map, or whose field is not a `component` field, throws `TypeError('The prop "<name>" is not a field of the type "component".')`, which is a fault of the handler.
- A disabled target, or a target of a disabled entity or asset, is read. Reason: the **Agreed** rule gives two causes of a reference that is not valid (no target, the requirement), and #925 D6 does not read `enabled`. A third cause changes the **Agreed** definition. `enabled` stops the events and the drawing of a component, not the data.
- `ref` reads the models of the scope after the writes of the earlier handlers of the same input (D4).
- **The problem "reference not valid".** The **Agreed** item says that the component of the script has a problem "reference not valid". The panel of #925 shows it: the row of the `component` field, in the group of the component of the script, shows the error state and the reason line `The reference is not valid: …` at each render (D12 of #925). The state comes from the model, so the read keeps no state and adds no part. Reason: the validity of a reference changes with the model, not with a read. A read of the same reference in each tick would give the same problem each time.

Rejected: `ref` gives `{ id, props }`. The **Proposed** item gives the props, and a handler needs no ID of the target: it writes by the names of the requirement.

Rejected: a read through a reference that is not valid fails the handler. The **Agreed** text says that the read gives no component.

### D2. The write: the key through of a result (a Proposed item of #924, settled)

The exact form is the **Proposed** example: `{ color: '#fff', through: { target: { image: 'sha256-…' } } }`.

- `through` is a reserved name of a script prop map. `parseScriptSidecar` refuses a map with the name `through` (`<file>: the prop map has the reserved name "through"`), and the generator gives the label `Through` the problem `reserved-name` (the rule of the view sidecars, which reserve `wishem` and `key`). `SCRIPT_RESERVED_PROP_NAMES` of `scripts` is `['through']`. Reason: the result is one object of the own props, so a prop with the name `through` and the key `through` cannot both exist. **BREAKING** for a sidecar with that name; no sidecar of the repository has it.
- The value of `through` is an object. Each key is a prop of a `component` field (the check of D1). Each value is an object whose keys are names of the requirement of that field. Each value of a name gives a write of the field `props[name]` of the target; `undefined` gives `clear-field`; a value equal to the current value gives no write.
- A handler names only its own props and the `component` props of its own map, so it cannot write to a different component (**Agreed**).
- The texts of the errors are in "Examples".
- Types (`scripts/src/types.ts`): `Script<P, Custom extends string = never, R extends object = ScriptRefs>`. The handlers get `ScriptContext<E, R>` with `ref<K extends keyof R & string>(name: K): Readonly<R[K]> | undefined`, and return `HandlerResult<P, R>` (`Partial<P> & { readonly through?: { readonly [K in keyof R]?: Partial<R[K]> } }`). The default `ScriptRefs` is `Readonly<Record<string, Readonly<Record<string, PropValue>>>>`, so an untyped script keeps working.
- The generator writes `export interface Refs` with one member for each `component` prop of the map, in the order of the map: `readonly target: { readonly image: string | undefined }`, with the type of each item from the `propType` of its field type. A `component` field with no `requires` gives `{}` (`Record<string, never>`), and a script with no `component` prop gives an empty `Refs`. `Handlers<Custom extends string = never> = Script<Props, Custom, Refs>`. Each `.script.gen.ts` of the repository is written again.

Rejected: a `component` prop with an object value (`{ target: { image } }`). An object value and a string value then mean two different things for one key, and a type of a prop becomes a union of a value and a write.

Rejected: a key that is not a prop name, such as `$through`. It needs no reserved name, but the **Proposed** form uses `through`, and the view sidecars already have reserved names.

### D3. The names of a write and of a read are the names of the requirement (a Proposed item of #924, settled)

A script uses the names of the requirement, and never the IDs of the fields of the target. The map `props` of `checkComponentReference` (#925 D4) gives the field ID of each name. Reason: the **Agreed** rule "a requirement matches the name of a field of the target and its type" makes the name the contract, and #839 says "the code of a view or a script uses only the names of the map".

### D4. Question 1 of #924: the order of the writes

The writes of one input apply in the order in which the handlers run: the events in the model order (each entity, then each component, #839 **Agreed**), and in one result the own props first, in the order of the keys, then `through`, in the order of its keys. Each write applies at once to the model of its store in the scope of the update subsystem, so a later handler reads it, and the list `writes` keeps that order. When two writes change one field, the last write gives the value.

Thus a write through a reference and a write of the own handler of the target in the same event: the handler that runs later wins. When the component of the script comes before the target in the model order, the own handler of the target wins.

Reason: one rule for all writes, and the rule of `main` ("Each handler gets the props after the writes of the handlers before it") stays true. The record and a replay give the same order. A rewind of the hub (`hub/rewind`) takes the last checkpoint at or before the target and applies the recorded inputs forward from it. Thus the writes of an input apply in the same order again, and no write is undone in reverse order. The designer controls the order with the order of the entities and the components.

Rejected: the own handler of the target always wins. It needs a second pass, or a buffer of the writes through a reference, and a handler that reads with `ref` after a write gets a value that changes later in the same input.

Rejected: the write through a reference always wins. The same cost, and a target cannot protect its own state.

This decision does not change an **Agreed** item. An item from a component of an asset gets no event (#895), so in the first use (an image of an asset) only one writer exists.

### D5. Question 2 of #924: no changed on the target

A write through a reference sends no `changed` to its target. This is the default of #924 and the **Agreed** rule of #839: "In this milestone, only an input sends `changed`. A change that a handler makes does not send `changed`." `changedProps` compares only the model before and after the input of the store, so the code of `main` gives this.

A write of the workbench into the store `product` reaches a running product construct as a part input of the construct manager (D11). In that product construct, it is an input, so a script there gets `changed` with the rule of that construct. This is the rule for each change of the product on `main`, and not a `changed` of the write.

Rejected: `changed` for a write through a reference. Two scripts that write each other through references can loop in one input, and the **Agreed** rule of #839 then changes (a question for the owner).

### D6. The scope: the option targets of the update subsystem

`UpdateOptions` gets `targets?: readonly ModelSubsystem<Model>[]`: the other stores whose models a `component` field of the store can name. For each input, `runHandlers` makes the scope `[{ store: store.id, model }, ...targets.map((t) => ({ store: t.id, model: context.read()[t.id] }))]`. Each target store comes after the update subsystem in the order of the hub, so `context.read()` gives its part before the input, as it gives the part `store`. `runHandlers` keeps one model for each store of the scope, and applies each write with the `apply` of the subsystem of its store and the `context` of the input, so the rules of each store (the validation, and with #896 the byte gate) check each write, and a refusal of a write is a fault of the handler (the rule of `main`).

- A product construct gives no `targets`. Its scope is its own store. The product names only the product (**Agreed**).
- The workbench construct gives `targets: [product store]` when a product is mounted (D10).
- With no target in the scope, a workbench reference into the product is a reference that is not valid (`no-target`).
- `targets` change no part `update` and no input type of the update subsystem.

### D7. The store of a write, and the wrapped store of a target

- `StoreWrite` gets `store?: string`. A write to the store of the update subsystem has no `store`, so the JSON of the part `update` of `main` and of each test of `main` stays the same. A write to a target holds `store: '<target ID>'`. The payload holds the ID of the target and the field ID from `props`.
- `createWritesStore(store, options?)` gets `WritesStoreOptions`: `owner` (the ID of the store of the update subsystem; default `store.id`) and `inputs` (more input types; default none). It applies each write whose `write.store ?? owner` is `store.id`, and no other write. It declares `updateInputTypes(store.inputs)` and the `inputs` of the option, with no repeat.
- The wrapped store of a target is `createWritesStore(product, { owner: 'store', inputs: update.inputs })`. Reason: the hub gives an input only to a subsystem that declares its type, and an input of the store `store` (for example `store/set-field`) can give a write into the product.
- `host-nodejs` gets `ConstructOptions.wrapProduct?: (store: ModelSubsystem<Model>) => ModelSubsystem<Model>`. With a product, the hub gets `wrapProduct(productStore)` in place of the store `product`; a result with an ID that is not `product` rejects the start. Reason: the order of the hub stays `update`, `store`, `product`, so the wrapped product store reads the part `update` of the same input. The storage subsystem of the product writes the part `product` with no change.
- `scriptWrites(part, store = 'store')` gives each item `store: write.store ?? store`.

### D8. An error of a write through a reference

`update/src/through.ts` checks each key of `through` with `checkComponentReference`. An error is a `ReferenceWriteError` (a subclass of `Error` in `update`), with `prop`, `reason`, `detail`, and the message `The reference "<prop>" is not valid: <reason>.`. The reasons:

- `the field has no value`: the `component` field has no value. Reason: a write through it has no target, so it is the case "the target does not exist" of the **Agreed** definition (`reason: 'no-value'`).
- `no component has the ID <ID>` (`reason: 'no-target'`).
- `the component <ID> of the type "<label>" has no field <describeRequirementItem(unmet)>` (`reason: 'requirement'`).

In the default mode (`invalidReference: 'fault'`), the error is a fault of the handler with the rules of `main`: the input keeps no write of a handler, `begun` and `started` keep their values, and the scripts port pauses the time (**Agreed**: "the construct pauses"). The fault gets `reference: '<prop>'`. A different error gives no `reference`.

The workbench shows the fault on the component (**Agreed**, with "Errors" of #839):

- The inspector of `play` shows the callout `Script error` in the group of the component of the script (`main`), with `faultText`, which holds the message of the reason.
- The run bar shows `faultLine(fault, update)`. For a fault with `reference`, the second sentence is `Select a different component, or repair the target, then press Resume.` Reason: the designer repairs the reference, not the script. When the reload of a script corrected it, the text of a reload of `main` comes first.
- The callout `Script error` of the workbench (#845) also uses `faultLine`. Thus a fault with `reference` at `update/start` of the workbench (D9) shows the same second sentence there. The requirement "A write through a reference that is not valid at the start of the workbench is a fault" covers it.

A write that a store refuses (for example a value of the wrong form) stays a fault of `main`, with no `reference`.

### D9. The refusal in the workbench construct: the mode refuse

`UpdateOptions` gets `invalidReference?: 'fault' | 'refuse'` (default `fault`). With `refuse`, in each input other than `update/start`, `runHandlers` turns a `ReferenceWriteError` into `InputRefusedError` with one problem:

```text
The script <name> cannot write through the reference "<prop>" of the component <ID>: <reason>.
```

with the path `["through", <component ID of the script>, <prop>]`. The hub refuses the input with the reason `invalid`, records nothing, and keeps each part. Reason: **Agreed** "In the workbench construct, the input is refused". A refusal keeps the authored state as it was, and the designer sees the reason at once.

The mode applies to each input of the workbench whose handler writes through a reference that is not valid: an input of the page, of a hand edit (`store/replace-model` from the source `files`), of the agent, of a link client, `update/send`, `update/resume`, and `update/reload`. The code of #845 can refuse each of them:

- `update/send` and `update/resume`: the page and `wishem.send` already show a refusal (#845, "Resume that the hub refuses").
- A hand edit: the storage subsystem logs the problem and `wishem: the last correct model stays`, and keeps the file. Its next read sends the model again.
- `update/reload`: the scan gets the refused result, the watch prints `wishem: the scripts cannot be loaded again: invalid` (the text of #845 for a refused `ReloadResult` with no message), and the part `update` keeps the earlier version. The scripts port of #845 keeps the version of the refused load as its last load, so the next save of a script, or a rewind, sends `update/reload` again.

- **The exception: `update/start`.** For `update/start`, the error stays a fault with `reference`. This narrows the **Agreed** text for one input, so it is Open question 1 for the owner. Reason: the code of #845 cannot refuse `update/start` and keep a workbench that the designer can continue from the page. A refused `update/start` leaves `begun` `false`. The scripts port of #845 (`attachScripts`) gives a fault with the script `update` only to its `onFault` listeners, so the terminal prints it, but no part holds it. The callout of #845 shows only a fault of the part `update`, so the page shows nothing and has no `Resume`. After the repair of the target, the port sends `update/start` again only after a `hub/rewind`, an applied `update/resume`, or `time/set-running` with `running` `true` (the workbench has no part `time`). No control of the page sends one of these with no fault. With a fault, the callout of #845 shows it, and `Resume` continues after the repair.
- **Each other error of a handler** stays a fault of #845 (the input applies, the scripts hold).
- **The page.** The page sends the change and gets the result `invalid` with the problem. The row or the check box of the change shows the problem in its line with the role `alert` (`outcomeText` of `main`). With the select `Model` at `Workbench` (#925), that row is in the group of the component of the script, and the row of the `component` field shows the error state of #925. Thus the workbench shows the error on the component of the script with no new UI. A `wishem.send` of a workbench view gets the outcome with the problem.
- **The terminal.** The proxy calls `onRefused(input, problems)` of the host for each answer `refused`. `attachScriptHost` prints `wishem: <message> The input <type> is refused.` for each problem whose path starts with `through`. Reason: a refused input of a hand edit, of the agent, or of a client of the link shows no page state, and the terminal shows each one. A refused input has no sequence number in the record, so the line names the type.
- **The record.** The record never holds the refused input. A replay never refuses an input of the record: the state before each recorded input is the state of the first run. The kept answers of #845 (D4) keep only answered inputs.

Rejected: a page state that keeps the last refusal and shows a callout on the component. The row already shows the problem in the group of the component, and a refusal of a different sender has no page state to show.

Rejected: the mode `refuse` also for `update/start`, with a page state for a refused start and a `Resume` for it. It adds a page state and a control that #924 and #845 do not plan (option C of Open question 1).

Rejected: the mode `refuse` for each fault of the workbench. #845 decides that a fault holds the scripts and the input applies, so that the designer can still edit the workbench. **Agreed** #924 names only the write through a reference.

### D10. The workbench script process gets the part product

`ScriptHostOptions` gets `targets?: readonly string[]` (default none). `startWorkbench` gives `['product']` when a product is mounted.

- The message `start` of the protocol holds `targets`. The script process makes `createUpdateSubsystem({ store: createStore(), library, targets: targets.map((id) => createStore({ id })), invalidReference: 'refuse' })`.
- `stateOf` of the proxy adds the part of each target: `{ store, product?, time? }`. The script process gives a context whose `read()` gives these parts (#845 D3).
- This changes D3 and D11 of #845 ("a script sees only the parts `store` and `time`, so it does not see the product model"). A workbench script now reads the product model through `ref`, and through no other lookup: the lookups of the context read only the model of the store (`createLookups` of `main`). Reason: the check of a reference needs the whole product model (`findComponent` reads each entity and asset), and a smaller copy gives a second form of the check. The **Agreed** rule "no network, no file, no secret" does not change: the product model is not a secret, and the page and the tool server already read it.
- The size: each call now carries the product model. A product model of the size of a product takes about as much time to copy as the workbench model (Task 4 measures the time of one call with the fixture product and gives it in the report; the limit of a call stays 5 seconds).
- A forged answer of a script (#845 D11, #913) can now write into the product too. The permission model is not a boundary against code that attacks (#843 D18). The limit of #913: it checks only the shape of each IPC message. A forged answer with a correct shape and a write with `store: "product"` passes that check, so #913 does not stop it. This change plans no fix of this limit. It stays under #843 D18, and the Follow-up comment to #913 names it.

### D11. A write into the product reaches a running product construct

A write of the workbench into the store `product` changes the part `product`. The construct manager sends `productChanges` to each running product construct (`main`), so the stage shows the change at the next draw (**Agreed** result 2 of #924, "the renderers show the change"). A rewind of the workbench that removes the write changes the part `product` again, and the construct manager sends the change back. The storage subsystem of the product writes the `state.json` of the product folder.

### D12. No change of core, product-build, and command

`core` gives the check and the lookup (#925). `product-build` and `command` run `createUpdate` with no `targets`, so a product script reads and writes through a reference in its own store with the new `update` and no code change. They get a patch bump.

## Interfaces

`@thrashplay/wishem-scripts` (root entry, no Node.js API):

```ts
/** The names that a script prop map cannot hold. */
export const SCRIPT_RESERVED_PROP_NAMES: readonly ['through']

/** The props of the target of one `component` prop, by the names of the requirement. */
export type RefProps = Readonly<Record<string, PropValue>>
/** The default type of the references of a script: each `component` prop gives its `RefProps`. */
export type ScriptRefs = Readonly<Record<string, RefProps>>

export interface ScriptContext<
  E extends ScriptEvent | CustomEvent = ScriptEvent,
  R extends object = ScriptRefs,
> extends Lookups {
  readonly event: E
  readonly self: ScriptSelf
  random(): number
  /**
   * The props of the target of the `component` prop `name`, by the names of the requirement. `undefined` when the field
   * has no value or the reference is not valid.
   */
  ref<K extends keyof R & string>(name: K): Readonly<R[K]> | undefined
}

/** The result of a handler: the own props that it changes, and the props of each target that it writes. */
export type HandlerResult<P, R extends object = ScriptRefs> = Partial<P> & {
  readonly through?: { readonly [K in keyof R]?: Partial<R[K]> }
}

export type Handler<P, E extends ScriptEvent | CustomEvent = ScriptEvent, R extends object = ScriptRefs> = (
  props: Readonly<P>,
  context: ScriptContext<E, R>,
) => HandlerResult<P, R> | undefined | void

export type Script<P = Record<string, PropValue>, Custom extends string = never, R extends object = ScriptRefs> = {
  // … the six handlers of #843 and #844, each `Handler<P, <event>, R>`
} & { readonly [Name in Custom]?: Handler<P, CustomEvent<Name>, R> }
```

`@thrashplay/wishem-scripts/script-types`: a generated file has the form:

```ts
// Generated from Generator.script.json and the definition of its component type. Do not edit.
// To write this file again: pnpm generate

import type { Script } from '@thrashplay/wishem-scripts'

/** The props of the component type "Generator" (ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e). */
export interface Props {
  /** The field "target" (fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f). */
  readonly target: string | undefined
  /** The field "prompt" (fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d). */
  readonly prompt: string | undefined
}

/** The props of the target of each component field, by the names of its requirement. */
export interface Refs {
  /** The target of the field "target" (fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f). */
  readonly target: { readonly image: string | undefined }
}

/** The handlers of a script of the component type "Generator" (ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e). */
export type Handlers<Custom extends string = never> = Script<Props, Custom, Refs>
```

A script with no `component` prop gets `export type Refs = Record<string, never>`.

`@thrashplay/wishem-update`:

```ts
export interface UpdateOptions {
  // … `store`, `scripts`, `library` of `main`
  /** The other stores whose models a `component` field of the store can name, in the order of the scope. Default: none. */
  targets?: readonly ModelSubsystem<Model>[]
  /** What an error of a write through a reference does: a fault (default), or a refusal of the input. */
  invalidReference?: 'fault' | 'refuse'
}

/** One store input that a handler made. */
export type StoreWrite = (
  | { readonly type: 'set-field'; readonly payload: SetFieldPayload }
  | { readonly type: 'clear-field'; readonly payload: ClearFieldPayload }
) & {
  readonly script: string
  /** The ID of the store of a write through a reference into a different store. No value: the store of the update subsystem. */
  readonly store?: string
}

export interface ScriptFault {
  // … the keys of `main`
  /** The prop of the reference of a write through a reference that is not valid. */
  readonly reference?: string
}

/** The error of a write through a reference that is not valid. */
export class ReferenceWriteError extends Error {
  override name: 'ReferenceWriteError'
  readonly prop: string
  /** The kind of the reason. */
  readonly reason: 'no-value' | 'no-target' | 'requirement'
  /** The text of the reason. */
  readonly detail: string
}

export interface WritesStoreOptions {
  /** The ID of the store of the update subsystem. A write with no `store` goes to it. Default: the ID of `store`. */
  owner?: string
  /** More input types, for the wrapped store of a target: the input types of the update subsystem. Default: none. */
  inputs?: readonly string[]
}
export const createWritesStore: (store: ModelSubsystem<Model>, options?: WritesStoreOptions) => ModelSubsystem<Model>

export interface ScriptWrite {
  // … `script`, `component`, `field`, `value` of #845
  readonly store: string
}
/** `store` is the ID of the store of the update subsystem. Default `store`. */
export const scriptWrites: (part: UpdatePart, store?: string) => readonly ScriptWrite[]
```

`update/src/through.ts` (not exported):

```ts
/** The read `ref` of the context of one handler. */
export const createRef: (
  scope: ReferenceScope,
  script: LoadedScript,
  definition: ComponentTypeDefinition,
  component: Component,
) => (name: string) => RefProps | undefined
/** The writes of `through`, in the order of its keys. Throws `TypeError` or `ReferenceWriteError`. */
export const throughWrites: (
  scope: ReferenceScope,
  script: LoadedScript,
  definition: ComponentTypeDefinition,
  component: Component,
  through: unknown,
) => StoreWrite[]
```

`@thrashplay/wishem-construct-manager/node` (the script host of #845):

```ts
export interface ScriptHostOptions {
  // … the options of #845
  /** The IDs of the other stores that a workbench script can name, for example `['product']`. Default: none. */
  targets?: readonly string[]
}
export interface ScriptHost {
  // … the members of #845
  /** Runs for each answer `refused` of the script process, with the input and the problems. */
  onRefused(listener: (input: RecordedInput, problems: readonly InputProblem[]) => void): () => void
}
```

The protocol (`construct-manager/src/script-host/protocol.ts`, not exported): `{ type: 'start'; folder; targets: readonly string[]; quietMs?; warnEvery? }`, and `ApplyRequest.state: { store: Model; product?: Model; time?: unknown }`.

`@thrashplay/wishem-host-nodejs`:

```ts
export interface ConstructOptions {
  // … the options of #845
  /** Replaces the store `product` when a product is mounted. The result has the ID `product`. */
  wrapProduct?: (store: ModelSubsystem<Model>) => ModelSubsystem<Model>
  /** For tests: the `onIdle` of the storage subsystem of each store, with the ID of the store. */
  onStorageIdle?: (store: 'store' | 'product') => void
}
```

`startConstruct` gives `onStorageIdle` to `attachModelFolderStorage` of each store as its `onIdle` (#845 adds `onIdle` there). It is the known event of a write of a `state.json`: the queue of reads and writes of that storage subsystem is empty.

`@thrashplay/wishem-workbench-app`: `faultLine(fault, update)` of `src/tools/script-fault.ts` gives the sentence of D8 for a fault with `reference`. `startWorkbench` gives `wrapProduct` and `targets` (D7, D10). `WorkbenchOptions` gets `onStorageIdle` (only a test sets it), which `startWorkbench` gives to `startConstruct`. No new prop and no new component.

## Data Model

No store of persisted data changes. The model folder keeps its form, and a `component` value is the relationship "names" of #925. The part `update` is state of the hub, not a persisted file. New: `RefProps`, `ScriptRefs`, `HandlerResult`, `ReferenceWriteError`, `WritesStoreOptions`. Modified: `StoreWrite` (`store`), `ScriptFault` (`reference`), `ScriptContext` (`ref`), `Script` (the type argument `R`), `UpdateOptions` (`targets`, `invalidReference`), `ScriptWrite` (`store`).

```mermaid
classDiagram
  class UpdateOptions {
    store: ModelSubsystem
    targets?: ModelSubsystem[]
    invalidReference?: fault | refuse
  }
  class UpdatePart {
    writes: StoreWrite[]
    fault: ScriptFault | null
  }
  class StoreWrite {
    type: set-field | clear-field
    payload: component, field, value
    script: string
    store?: string
  }
  class ScriptFault {
    script: string
    component: Id
    message: string
    reference?: string
  }
  class WrappedStore {
    id: store | product
    owner: string
  }
  class ReferenceCheck {
    ok: boolean
    target?: ComponentTarget
    props?: PropMap
  }
  UpdateOptions --> WrappedStore : targets
  UpdatePart o-- StoreWrite
  UpdatePart o-- ScriptFault
  WrappedStore ..> StoreWrite : applies the writes of its store
  StoreWrite ..> ReferenceCheck : field from props
```

A write through a reference in one input:

```mermaid
stateDiagram-v2
  [*] --> Checked: the handler returns through
  Checked --> Written: the reference is valid, and the store accepts the value
  Checked --> NoWrite: the value is equal to the current value
  Checked --> Fault: not valid, mode fault, or update/start
  Checked --> Refused: not valid, mode refuse
  Written --> [*]: the wrapped store of the target applies it
  Fault --> [*]: the input applies with no write of a handler, and the time pauses
  Refused --> [*]: the hub refuses the input and records nothing
```

## The path of a write into the product

```mermaid
sequenceDiagram
  participant P as Page (product panel)
  participant H as Workbench hub
  participant X as Update proxy
  participant S as Workbench script process
  participant W as Wrapped store product
  participant M as Construct manager
  participant C as Product construct play
  P->>H: store/set-field (prompt of Generator = "b")
  H->>X: apply(part update, input)
  X->>S: apply (parts store and product)
  S->>S: changed of Generator: ref('target'), through target.image = H2
  S->>S: checkComponentReference: valid, props.image = fld_8d2f…
  S-->>X: part (writes: set-field c_8e9f… with store product)
  X-->>H: part update
  H->>H: wrapped store store: set-field prompt
  H->>W: input
  W->>W: applies the write of the store product
  H-->>P: applied (seq n)
  H-->>M: the part product changed
  M->>C: store/set-field (productChanges)
  C-->>P: the stage draws image H2
```

The error paths:

```mermaid
sequenceDiagram
  participant P as Page (product panel)
  participant H as Workbench hub
  participant X as Update proxy
  participant S as Workbench script process
  participant T as Terminal
  P->>H: store/set-field (prompt = "c"), the target is gone
  H->>X: apply
  X->>S: apply (parts store and product)
  S->>S: checkComponentReference: no-target
  S-->>X: refused (problem with the path through)
  X->>T: onRefused: "wishem: The script Generator cannot write … The input store/set-field is refused."
  X-->>H: InputRefusedError
  H-->>P: invalid, the problem
  P->>P: the row prompt shows the line, the row target shows the error state
```

```mermaid
sequenceDiagram
  participant M as Construct manager
  participant C as Product construct play
  participant U as Update subsystem of play
  participant R as Run bar and inspector
  M->>C: product/remove-asset (the asset of the target of Painter)
  C->>C: time/advance
  C->>U: handler of time/advance of Painter: through target
  U->>U: checkComponentReference: no-target
  U-->>C: part update with the fault (reference target), no write
  C-->>R: the scripts port pauses the time; the run bar and the inspector show the fault
```

The C4 context level and the container level do not change: no process, store, or relationship is added or removed. The workbench script process gets more data over the same IPC channel. The component diagram of the workbench process keeps its elements and labels, and its description and table say that the call holds the parts `store` and `product` (Task 8).

## Examples

The texts of the errors. Each text is in a code block, so that Prettier does not change it.

- A key of `through` or an argument of `ref` that is not a `component` prop:

  ```text
  The prop "prompt" is not a field of the type "component".
  ```

- A key of `through` that the prop map does not hold: the same text with that name.
- A name that the requirement does not hold:

  ```text
  The reference "target" has no name "picture" in its requirement.
  ```

- A value of `through`, or of one of its keys, that is not an object:

  ```text
  The value of "through" is not an object.
  The value of "through.target" is not an object.
  ```

- A write through a reference that is not valid (the message of the fault):

  ```text
  The reference "target" is not valid: the field has no value.
  The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a.
  The reference "target" is not valid: the component c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a of the type "Sprite" has no field "image" of the type "bytes" that accepts "image/*".
  ```

- The problem of a refusal in the workbench (path `["through", "c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a", "target"]`):

  ```text
  The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b.
  ```

- The sidecar with the reserved name:

  ```text
  Generator.script.json: the prop map has the reserved name "through"
  ```

The script of the fixture of the workbench (`refs-write/scripts/Generator.ts`):

```ts
import type { Handlers } from './Generator.script.gen.js'

const IMAGES: Readonly<Record<string, string>> = {
  a: 'sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae',
  b: 'sha256-cfe82242eac1b52b5dd717913f0811d7d7c256d6261b41f8ade200c9afbe9184',
}

export default {
  changed: ({ prompt }, { event, ref }) => {
    if (!event.props.includes('prompt')) {
      return undefined
    }
    console.log(`target image before: ${ref('target')?.image ?? 'no value'}`)
    return { through: { target: { image: prompt === undefined ? undefined : IMAGES[prompt] } } }
  },
} satisfies Handlers
```

The script of the fixture of the product (`refs-write/product-scripts/Painter.ts`):

```ts
import type { Handlers } from './Painter.script.gen.js'

const H1 = 'sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae'
const H2 = 'sha256-cfe82242eac1b52b5dd717913f0811d7d7c256d6261b41f8ade200c9afbe9184'

export default {
  'time/advance': (_props, { event }) => ({ through: { target: { image: event.ticks % 2 === 0 ? H1 : H2 } } }),
} satisfies Handlers
```

The fixture `workbench-app/tests/fixtures/refs-write/` (Task 5). It starts from the fixture `refs/` of #925 and adds:

```jsonc
// model/definitions/generator.json: the field prompt after target
{ "id": "ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e", "label": "Generator", "fields": [
  { "id": "fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f", "label": "target", "type": "component",
    "requires": [{ "name": "image", "type": "bytes", "accept": "image/*" }] },
  { "id": "fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d", "label": "prompt", "type": "string" } ] }
// model/state.json: the Generator refers to the Sprite of the Poster entity of the product, and has no prompt
{ "id": "c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a", "type": "ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e", "enabled": true,
  "fields": { "fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f": "c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b" } }
// scripts/Generator.script.json
{ "componentType": "ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e",
  "props": { "target": "fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f", "prompt": "fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d" } }
// product/definitions/painter.json
{ "id": "ct_5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f", "label": "Painter", "fields": [
  { "id": "fld_7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a", "label": "target", "type": "component",
    "requires": [{ "name": "image", "type": "bytes", "accept": "image/*" }] } ] }
// product/state.json: the entities and the asset of refs/, and the Poster entity after the sample entity
{ "id": "e_7f8a9b0c-1d2e-4f3a-9b4c-5d6e7f8a9b0c", "enabled": true, "components": [
  { "id": "c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b", "type": "ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f", "enabled": true, "fields": {} },
  { "id": "c_6e7f8a9b-0c1d-4e2f-8a3b-4c5d6e7f8a9b", "type": "ct_5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f", "enabled": true,
    "fields": { "fld_7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a": "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a" } } ] }
// product-scripts/Painter.script.json
{ "componentType": "ct_5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f", "props": { "target": "fld_7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a" } }
// product-views/Sprite.view.json: the React view of Sprite shows "image <first 15 characters>" or "image no value"
{ "componentType": "ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f", "props": { "image": "fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a" } }
```

The two `Sprite` components: `c_8e9f0a1b…` of the Poster entity is the target of `Generator` (the stage draws it), and `c_9d8c7b6a…` of the asset `a_5f0e1d2c…` is the target of `Painter` (no renderer draws an asset).

A terminal session after this change (the e2e server of Task 7 prints the lines of `startWorkbench`; the folders are of the server):

```
$ node nodejs/wishem/workbench-app/scripts/e2e-server.ts --refs-write
wishem: model …/workbench-app/.e2e-refs-write-model
wishem: scripts …/workbench-app/.e2e-refs-write-scripts
wishem: product …/workbench-app/.e2e-refs-write-product
wishem: product scripts …/workbench-app/.e2e-refs-write-product-scripts
wishem: product views …/workbench-app/.e2e-refs-write-views
wishem: workbench scripts run in the process 41822
wishem: product: 5 component types, 3 entities, 1 asset
wishem: link at ws://127.0.0.1:38411/link
wishem: tool server at http://127.0.0.1:33471/mcp
wishem: workbench at http://127.0.0.1:4193/
wishem: the script Generator set image of c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b in the product (input 2, store/set-field)
wishem: scripts: target image before: no value
wishem: The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b. The input store/set-field is refused.
wishem: scripts: target image before: no value
```

An input through the link, and its refusal:

```jsonc
// sent
{ "t": "submit", "request": 1, "subsystem": "raw-1234",
  "input": { "type": "store/set-field", "payload": { "component": "c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a",
    "field": "fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d", "value": "c" } } }
// received while the target is gone
{ "t": "result", "request": 1, "result": { "ok": false, "reason": "invalid", "problems": [
  { "message": "The script Generator cannot write through the reference \"target\" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b.",
    "path": ["through", "c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a", "target"] } ] } }
```

The same input with a valid target gives `{ "ok": true, "seq": <n> }`, and the part `update` after it holds `{ "type": "set-field", "payload": { "component": "c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b", "field": "fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a", "value": "sha256-…" }, "script": "Generator", "store": "product" }` in `writes`.

## UI

The look and feel uses only the tokens and the components of the catalog. The lead agent decided it alone (`docs/autonomous-flow.md`, "How a change is made"). The options were three: (A) no new UI: the line of the refused change in its row, and the run bar and the inspector of `main` with one new sentence (selected); (B) a callout `Write refused` in the group of the component of the script that the page keeps after a refusal; (C) a badge on the list item of the component of the script. A shows the error on the component of the script with no new state of the page. B adds a state of the page for a refusal that the row already shows, and shows nothing for a refusal of a different sender. C adds a badge for an outcome that is not a state of the model.

The product panel with the select `Model` at `Workbench`, after a refused change (wide, 768 pixels or more):

```text
┌──────────────────────────────┬──────────────────────────────────────────────────────────────────┐
│ Model                        │ Generator                                                        │
│ [ Workbench             ▾ ]  │ E_5E6F7A8B-9C0D-4E1F-8A2B-4C5D6E7F8A9B                           │
│──────────────────────────────│ [x] Enabled                                                      │
│  AppBar          E_C0D5E6F1  │ Generator C_4D5E6F7A                                             │
│ ▌Generator       E_5E6F7A8B  │ [x] Enabled                                                      │
│                              │ target  COMPONENT [ c_8e9f0a1b (not valid)           ▾ ]  Clear  │
│                              │                   The reference is not valid: no component has   │
│                              │                   the ID c_8e9f0a1b-…. Select a different        │
│                              │                   component.                                     │
│                              │ prompt  STRING    [ c                                  ]  Clear  │
│                              │                   The script Generator cannot write through the  │
│                              │                   reference "target" of the component            │
│                              │                   c_4d5e6f7a-…: no component has the ID          │
│                              │                   c_8e9f0a1b-….                                  │
└──────────────────────────────┴──────────────────────────────────────────────────────────────────┘
```

The line of `prompt` is the `alert` line of a rejected change of `main` (`danger-text`). The line of `target` is the reason line of #925. This change adds no component and no token to the panel.

The run bar with a fault of a write through a reference (the line of `main` with the new second sentence):

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ play  PAUSED   [ Resume ] [ Step ] [ Step back ] [ Stop ]                                    │
│ The script Painter failed at the event time/advance: The reference "target" is not valid:    │
│ no component has the ID c_9d8c7b6a-…. Select a different component, or repair the target,    │
│ then press Resume.                                                                           │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

The inspector of `play` with the select `Model` at `Product`, the entity `Sprite, Painter` selected: the group `Painter C_6E7F8A9B` shows the callout `Script error` of `main` with the text of `faultText`, after its check box `Enabled` and before its row `target`.

Additions to the style guide:

- `src/style-guide/sections/components/RunControls.tsx`: the specimen "Run bar, reference fault" (the status `Paused` and the line of a fault with `reference`).
- `src/style-guide/sections/components/ProductPanelSpecimens.tsx`: the specimen "Inspector, reference fault" (the callout `Script error` with the message of a reference fault in the group of a `Painter` component).

The states: the run bar line is the `alert` state of `main` (the role `alert`, `danger-text`), in light and dark. The callout is the `danger` callout of `main`, in light and dark. No loading, empty, or disabled state is new.

Narrow (below 768 pixels): the run bar line wraps below the buttons, and the callout takes the width of the group, as on `main`.

Keyboard and focus: no new control. `Resume` keeps its place in the tab order. The `alert` line of a row is not focusable, and a screen reader reads it when it shows (the rule of `main`). After a refused commit, the focus stays in the row.

## Failure Modes

| Failure                                                                                              | Behavior                                                                                                                                                                                                                            | Recovery                                                             |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A product script writes through a reference whose target is gone                                     | A fault with `reference`; the time pauses; the run bar and the inspector show it                                                                                                                                                    | Repair or select a target, then `Resume`                             |
| A workbench input makes a write through a reference that is not valid                                | The hub refuses the input (`invalid`); no part changes; the row and the terminal show the problem                                                                                                                                   | Repair or select a target, then send the change again                |
| `update/start` of the workbench writes through such a reference                                      | A fault of #845 with `reference`; the callout of #845 shows it (Open question 1)                                                                                                                                                    | Repair the target, then `Resume`                                     |
| `update/reload` of the workbench writes through such a reference                                     | The hub refuses `update/reload`; the earlier code stays; the terminal shows the refused line and `wishem: the scripts cannot be loaded again: invalid`                                                                              | Repair the target, then save the script again                        |
| A hand edit of the workbench `state.json` (or an input of the agent) writes through such a reference | The hub refuses the input. The storage subsystem keeps the file, which the hub does not hold. The terminal shows the refused line (type `store/replace-model`), the problem of the read, and `wishem: the last correct model stays` | Repair the target, then save the file again (the next read sends it) |
| The store of the target refuses the value (a value of the wrong form)                                | A fault of `main` (no `reference`)                                                                                                                                                                                                  | Correct the script                                                   |
| No product is mounted, and a workbench script writes into the product                                | A reference that is not valid: the input is refused                                                                                                                                                                                 | Mount the product                                                    |
| The workbench script process ends or does not answer                                                 | #845 D4: the scripts hold, no write into the product                                                                                                                                                                                | Restart the workbench                                                |
| A forged answer of a script writes into the product                                                  | The write applies (#845 D11, #913)                                                                                                                                                                                                  | #913                                                                 |
| A running product construct refuses the change of the product (a part input)                         | The construct manager logs `the change of the product was refused` (`main`)                                                                                                                                                         | Stop and Run                                                         |

Each write through a reference is a `set-field` or a `clear-field` with the value of the handler, and is idempotent in the same way: the same value gives no write. A refused input records nothing, so a resend after the repair has no duplicate effect.

## Package Impact

Each package is private. The version of each is `0.0.0`. A break before `1.0.0` is a `minor` bump.

| Package                                | Bump  | Why                                                                                                                   |
| -------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | minor | `ref`, `through`, `Script<P, Custom, R>`, the type `Refs` of the generator; **breaking**: the reserved name `through` |
| `@thrashplay/wishem-update`            | minor | The read and the writes through a reference, `targets`, `StoreWrite.store`, the fault `reference`, the mode `refuse`  |
| `@thrashplay/wishem-construct-manager` | minor | The script host: `targets`, the part `product` in a call, `onRefused`, the write and refusal lines                    |
| `@thrashplay/wishem-host-nodejs`       | minor | `wrapProduct`, and `onStorageIdle` for tests                                                                          |
| `@thrashplay/wishem-workbench-app`     | minor | A workbench script writes into the product; the run bar line of a reference fault; the style guide specimens          |
| `@thrashplay/wishem-agent`             | patch | The guide topic `script-api`                                                                                          |
| `@thrashplay/wishem-sample-product`    | patch | The generated `.script.gen.ts` files get `Refs`                                                                       |
| `@thrashplay/wishem-workbench`         | patch | The generated `AppBar.script.gen.ts` gets `Refs`                                                                      |
| `@thrashplay/wishem-product-build`     | patch | A product script reads and writes through a reference (the new `update` and `scripts`)                                |
| `@thrashplay/wishem-command`           | patch | A product construct of `wishem start` runs a script that reads and writes through a reference                         |

The changesets, one for each distinct change:

1. `scripts` minor: the context of a handler reads the target of a reference with `ref(name)`.
2. `scripts` minor: a handler returns `through` to write the props of a target.
3. `scripts` minor: **breaking**: a script prop map cannot hold the reserved name `through`.
4. `scripts` minor: the generator writes the type `Refs` of the targets of the `component` props.
5. `update` minor: a handler reads and writes through a reference.
6. `update` minor: the option `targets` lets a handler write into a different store of the construct.
7. `update` minor: `createWritesStore` takes `owner` and `inputs`, and applies only the writes of its store.
8. `update` minor: a write through a reference that is not valid is a fault with `reference`.
9. `update` minor: the mode `invalidReference: 'refuse'` refuses the input of such a write.
10. `update` minor: `scriptWrites` gives the store of each write.
11. `construct-manager` minor: the workbench script process gets the part `product` and writes into it.
12. `construct-manager` minor: the terminal line of a write into the product.
13. `construct-manager` minor: `onRefused` and the terminal line of a refused write through a reference.
14. `host-nodejs` minor: the options `wrapProduct` and `onStorageIdle` of `startConstruct`.
15. `workbench-app` minor: a workbench script writes through a reference into the product store.
16. `workbench-app` patch: the run bar tells the designer to repair the reference for a fault of a write through a reference.
17. `agent` patch: the guide topic `script-api` gives the reads and the writes through a reference.
18. `sample-product`, `workbench` patch: the generated script types hold `Refs`.
19. `product-build`, `command` patch: a product script reads and writes through a reference.

The plan commit adds the empty changeset `926-write-through-reference-plan.md`.

## Changes of the same files

Three planned changes are not on `main`: #925 and #845 (this change applies after both, Context), and #896. #550 is on `main` (the archive `2026-11-29-550-release-workflow`), and this branch has it. The change that merges second merges `main` first and reconciles with "What to reconcile".

| Change           | Shared files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Shared requirements                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #925             | `scripts/src/script-types.ts`, `script-types.test.ts`, `README.md` (#925 adds `component` to `propType`; this change adds `Refs`); `update/src/update.test.ts` (#925 Task 4 adds a test of a `component` value); `workbench-app/scripts/e2e-server.ts`, `playwright.config.ts`, `.gitignore`, `README.md` (#925: the server `--refs` on 4192; this change: `--refs-write` on 4193); `workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`; `tests/style-guide.spec.ts` with the baselines `components-light.png` and `components-dark.png`; `docs/autonomous-flow.md` (the table of the ports); `docs/glossary.md` and `docs/concepts.md` (the section "Component references" of #925 gets "Reads and writes"); `workbench-app/tests/fixtures/refs/` (read only: `refs-write/` copies it); `host-nodejs/src/start-construct.ts` and `start-construct.test.ts` (D9 of #925; this change: `wrapProduct` and `onStorageIdle`); `workbench-app/src/tools/ProductTool.test.tsx` and `src/components/EntityInspector.test.tsx` (Task 6 of this change); `docs/architecture/render.mjs` (#925 changes the entity diagram and the component diagram of the page; this change: the component diagram of the workbench process) | `wishem/scripts/script-contract`: #925 ADDS "The type of a component field in a script is a string"; this change MODIFIES four requirements of `main` and the generator requirement of #845, and ADDS four. `wishem/workbench/product-panel`: #925 MODIFIES fourteen and ADDS five; this change ADDS two. `wishem/design-system/component-catalog`: both ADD. `wishem/architecture/diagrams`: #925 MODIFIES the entity diagram and the component diagram of the page; this change ADDS one requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| #845             | `update/src/update.ts`, `write-store.ts`, `script-writes.ts`, `script-writes.test.ts`, `part.ts`, `index.ts`, `README.md`; `scripts/src/types.ts`, `script-types.ts`, `README.md`; `workbench/scripts/AppBar.script.gen.ts`; `construct-manager/src/script-host/protocol.ts`, `proxy.ts`, `process.ts`, `host.ts`, `attach.ts`, `proxy.test.ts`, `attach.test.ts`, `README.md`; `host-nodejs/src/start-construct.ts`, `start-construct.test.ts`, `README.md`; `workbench-app/scripts/start.ts`, `src/start.test.ts`, `scripts/e2e-server.ts`, `playwright.config.ts`, `README.md`; `docs/architecture/render.mjs` and `README.md` (the component diagram of the workbench process); `docs/autonomous-flow.md` (the ports 4189 and 4191)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `wishem/workbench/workbench-scripts`: #845 ADDS the capability; this change MODIFIES three requirements of #845 ("The workbench process calls the script process one time for each input", "A handler of the workbench writes the authored state", "A fault of a workbench script holds the scripts") and ADDS four. `wishem/scripts/script-contract`: #845 MODIFIES "The generator writes a type of the props of each script"; this change MODIFIES it again from the text of #845. `wishem/update/update-subsystem`: #845 MODIFIES "The two subsystems of the update declare the same input types" and "A held fault stops the handlers until the time runs again", and ADDS seven; this change MODIFIES three requirements of `main` and three of #845 (see "The modified requirements" below), and ADDS six. `wishem/host-nodejs/server`: both ADD. `wishem/architecture/diagrams`: #845 MODIFIES the container diagram and the component diagram of the workbench process; this change ADDS one requirement and changes only the description and the table of the component diagram |
| #896             | `update/src/update.ts` (#896: `byteIndex` in `runHandlers` and `createLookups`; this change: the scope, `ref`, and `through` in `runHandlers`), `update/src/index.ts`, `update.test.ts`, `README.md`; `scripts/src/types.ts` (#896: `Lookups.bytes`; this change: `ref`, `HandlerResult`), `scripts/README.md`; `agent/guide/script-api.md` (#896 names the lookup `bytes`); `construct-manager/src/script-host/proxy.ts` and `process.ts` (#896: the part of the byte index in the request; this change: the part `product`); `host-nodejs/src/start-construct.ts` (#896: the byte indexes `bytes` and `product-bytes` before the stores; this change: `wrapProduct`), `start-construct.test.ts`, `README.md`; `docs/glossary.md`, `docs/concepts.md`; `docs/architecture/render.mjs` and `README.md` (#896 changes the container diagram and the component diagram of the workbench process)                                                                                                                                                                                                                                                                                                                                                | `wishem/update/update-subsystem`: both ADD. `wishem/scripts/script-contract`: #896 ADDS "The context gives the entry of the bytes of a hash"; this change MODIFIES "A handler gets the props of its component and a read-only context" (`ref`), whose text says "and the lookups", so `bytes` fits with no edit. `wishem/host-nodejs/server`: #896 changes the scenario "No option" of #845; this change ADDS one requirement. `wishem/architecture/diagrams`: #896 MODIFIES the container diagram and the component diagram of the workbench process; this change ADDS one requirement. `wishem/workbench/construct-manager`: #896 ADDS "The construct manager sends the entries of the byte index of the product" (`bytes/add` before the inputs of a change of the product); D11 and step 3 of the test guide use this path; the bytes forwarding of #896 is in `construct-manager/src/construct-manager.ts`, which this change does not change                                                                                                                                       |
| #550 (on `main`) | `docs/architecture/render.mjs` and `README.md`; the build filter of "The test guide" (`"@thrashplay/wishem*"`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `wishem/architecture/diagrams`: #550 MODIFIES the container diagram and the package view; this change ADDS one requirement and changes no package                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

A screenshot baseline is a binary file, and git cannot merge it as text. The baselines that this change and a different change both change: `components-light.png` and `components-dark.png` (`tests/style-guide.spec.ts`), with #925 (Tasks 6 and 7) and #845 (the narrow section and the callout). This change changes no other baseline. The second change to merge makes them again with `test:ui:update`, one project in each command, and looks at each one in light and dark.

## What to reconcile

The lead agent does each reconcile before the apply or before the merge. No task of this change does it.

### #925 and #845 (before the apply)

Both are on `main` before Task 1 (Context). When either one changed a name of "What this change takes from #925 and #845" in its apply, the lead agent edits `design.md`, the specs, and `tasks.md` of this change first: the delta of `wishem/workbench/workbench-scripts` and of the generator requirement copy the archived text of `main`.

### The modified requirements

Each MODIFIED delta of this change copies the text and each scenario of its source, and adds only the exception of this change and its new scenarios. When the source changes before the apply, the lead agent copies the new text.

| Spec                                 | Requirement                                                                | Source          |
| ------------------------------------ | -------------------------------------------------------------------------- | --------------- |
| `wishem/update/update-subsystem`     | The event changed comes for a change of a field by an input                | `main`          |
| `wishem/update/update-subsystem`     | The update subsystem wraps the store one time                              | `main`          |
| `wishem/update/update-subsystem`     | A fault of a handler is recorded and the input keeps no write of a handler | `main`          |
| `wishem/update/update-subsystem`     | The two subsystems of the update declare the same input types              | #845 (MODIFIED) |
| `wishem/update/update-subsystem`     | The update subsystem and the wrapped store can be made one by one          | #845 (ADDED)    |
| `wishem/update/update-subsystem`     | scriptWrites gives the script of each write                                | #845 (ADDED)    |
| `wishem/workbench/workbench-scripts` | The workbench process calls the script process one time for each input     | #845 (ADDED)    |
| `wishem/workbench/workbench-scripts` | A handler of the workbench writes the authored state                       | #845 (ADDED)    |
| `wishem/workbench/workbench-scripts` | A fault of a workbench script holds the scripts                            | #845 (ADDED)    |
| `wishem/scripts/script-contract`     | The generator writes a type of the props of each script                    | #845 (MODIFIED) |
| `wishem/scripts/script-contract`     | The four other MODIFIED requirements                                       | `main`          |

`openspec validate --strict` gives one INFO for each delta whose source is #845 (ADDED) until #845 is archived.

### #896 (byte storage)

When #896 merges first, this change needs these edits:

- Task 2: `runHandlers` of #896 reads the byte index for `createLookups`. Keep it, and add the scope beside it.
- Task 4: the request of the proxy holds the part of the byte index of #896 and the part `product`. The store `product` that the script process makes gets `byteIndex: 'product-bytes'`, and the request holds `product-bytes` too, so that a write of a hash with no entry into the product is a fault, as the gate of #896 gives.
- Task 5: `wrapProduct` wraps the store `product` of #896 (with `byteIndex: 'product-bytes'`), which comes after `product-bytes`.
- Task 5: the fixture holds two PNG files in `product/.wishem/blobs/` (D14 of #896), and `H1` and `H2` are their hashes. `Generator.ts` and `Painter.ts` use these hashes.
- Task 3: `script-api.md` keeps the text of #896 on `bytes`.
- D11: the construct manager of #896 sends `bytes/add` for each entry of `product-bytes` that a product construct does not hold, before the inputs of a change of the product ("The construct manager sends the entries of the byte index of the product"). A write of the workbench into the product thus reaches `play` with its bytes. The Task 7 tests wait for the stage, so they need no change.

When this change merges first, #896 needs these edits: the same four places, from the other side. The request of the proxy keeps the part `product`.

### #550 (the CI release)

Done. `main` has #550, and this branch merged it. The build filter of "The test guide" is `"@thrashplay/wishem*"`, so it selects `@thrashplay/wishem` too. Task 8 (the diagram text) renders the diagrams with the `render.mjs` of `main`.

## Issues of the same files

One open issue of the type `Bug` has the label `app:wishem` (checked on 2026-11-29): #919, "The diagrams spec has two scenarios that disagree about the product scripts folder". It is in `openspec/specs/wishem/architecture/diagrams/spec.md`, in the requirement of the container diagram. This change adds a different requirement to that file and does not fix #919.

Two more open issues of the type `Bug` have the label `app:wishem` (created on 2026-11-29, after the plan check):

- #941, "The state of the update subsystem after a failure of the script process during a replay or a reload". This change does not fix it. Item 2 of #941 (a refused `reloaded` overwrites a good last load) is now reachable in normal use: the mode `refuse` (D9) refuses an `update/reload` for a write that is not valid, and the refused load stays the last load, so a rewind retries it.
- #943, "The label "Starts [child process, detached]" crosses a group boundary in the container diagram". This change does not touch that label and does not fix it.

A mismatch of `main` that this change does not fix: the scenario "A name that is not in the map" of `wishem/scripts/script-contract` gives the message `The handler returned the prop "colour", which the prop map of Color.script.json does not hold.`, and the code of `main` gives `The prop "colour" is not in the prop map.` (the real run of "Context" gives this form). The delta copies the scenario of `main` with no change. The implementer of Task 2 does not change the message, and reports it. The finisher makes a `Bug` issue (Follow-up).

These open issues of other types touch the same files or behavior:

| Issue | What this change does                                                                                                                                                            |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #913  | Not done. A forged IPC answer can now write into the product too (D10). #913 checks only the shape of the IPC messages, so it does not stop a forged answer with a correct shape |
| #911  | Not done. A script of the agent writes through a reference with the same rules                                                                                                   |
| #872  | Not done. A script that declares its fields in its source would declare the requirement there; the names of D3 stay                                                              |
| #875  | Not done. Code as state does not change the writes through a reference                                                                                                           |
| #761  | Not done. A view on the stage sends no input; a write through a reference comes only from a handler                                                                              |
| #711  | Not done. The model holds no source of a write; `scriptWrites` gives the store and the script                                                                                    |
| #676  | Not done. The writes of a tick stay one write for each field, in the order of D4                                                                                                 |
| #906  | Not done. The removal of the target in the test guide is `remove-component` of an entity component, or `remove-asset`                                                            |
| #492  | Not done. The Static sprite pipeline uses the write of an image through a reference into an asset                                                                                |

## The test guide

The expected results are the results **after this change**, except the line marked "on `main`", which comes from the real run of "Context". Run each command from the root of the repository. Terminal 1 runs the workbench. Terminal 2 runs the other commands. The steps 1 to 9 do the results 2, 4, and 5 of #924, and the write steps of its test guide.

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem*"
W=nodejs/wishem/workbench-app
RAW=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
REWIND=nodejs/wishem/docs/milestones/a2-time/rewind-client.mjs
H1=sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae
H2=sha256-cfe82242eac1b52b5dd717913f0811d7d7c256d6261b41f8ade200c9afbe9184
# Prints the image of the Poster Sprite in a state.json, or "no value", or "no component".
IMAGE='node -e "const s=JSON.parse(require(\"fs\").readFileSync(process.argv[1],\"utf8\"));const c=s.entities.flatMap(e=>e.components).find(c=>c.id===\"c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b\");console.log(c?(c.fields[\"fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a\"]??\"no value\"):\"no component\")"'
# Prints the prompt of the Generator in a state.json, or "no value".
PROMPT='node -e "const s=JSON.parse(require(\"fs\").readFileSync(process.argv[1],\"utf8\"));const c=s.entities.flatMap(e=>e.components).find(c=>c.id===\"c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a\");console.log(c.fields[\"fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d\"]??\"no value\")"'
```

0. On `main`: a handler that returns `{ through: { target: { image: <hash> } } }` at a tick gives the fault message `The prop "through" is not in the prop map.`, and the tick result `ok` (the real run of "Context").
1. Terminal 1: `node $W/scripts/e2e-server.ts --refs-write`. Result: the lines of the terminal session of "Examples", from `wishem: model` to `wishem: workbench at http://127.0.0.1:4193/`. Note the address of the line `wishem: link at` as `L`. Open `http://127.0.0.1:4193/`. Select `Workbench` in the select `Model`, and select `Generator`. Result: the row `target` shows `Sprite · c_8e9f0a1b in Sprite, Painter · e_7f8a9b0c` with no reason line, and the row `prompt` shows no value.
2. Commit `a` in the row `prompt`. Result: the terminal shows `wishem: the script Generator set image of c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b in the product (input <n>, store/set-field)` and then `wishem: scripts: target image before: no value`. `eval $IMAGE $W/.e2e-refs-write-product/state.json` prints `$H1`, and `eval $PROMPT $W/.e2e-refs-write-model/state.json` prints `a`. Select `Product` in the select `Model`, and select `Sprite, Painter`. Result: the row `image` of the `Sprite` group shows `$H1`.
3. Press `Run`. Result: the stage shows `image sha256-a3239354`. Select `Workbench` and `Generator` again, and commit `b` in the row `prompt`. Result: the terminal shows `wishem: scripts: target image before: sha256-a32393543759cd58a1b5dbb5078eccd45fd69814cd60e3773e37e259f068e4ae`, and the stage shows `image sha256-cfe82242`. Note the `seq` of the line of the write as `S`.
4. Undo the write: `node $REWIND --url $L --seq <S-1>`. Result: `"ok":true`. The row `prompt` shows `a`, `eval $IMAGE $W/.e2e-refs-write-product/state.json` prints `$H1`, and the stage shows `image sha256-a3239354`: the restored value differs from `$H2`.
5. Remove the target: `node $RAW --url $L --once --send '{"type":"product/remove-component","payload":{"component":"c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b"}}' | grep '"result"'`. Result: `"ok":true`. Note the `seq` as `R`. The row `target` shows `c_8e9f0a1b (not valid)` and the line `The reference is not valid: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b. Select a different component.`
6. Commit `c` in the row `prompt`. Result: the row `prompt` shows the line `The value is not saved. The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b.`, the terminal shows the refused line of "Examples" and then the line `wishem: scripts: target image before: no value` (the refused handler ran), and `eval $PROMPT $W/.e2e-refs-write-model/state.json` prints `a`: the input is refused.
7. Repair: `node $REWIND --url $L --seq <R-1>`. Result: `"ok":true`, the row `target` shows no reason line, and `eval $IMAGE $W/.e2e-refs-write-product/state.json` prints `$H1`. Commit `b` in the row `prompt`. Result: the row `prompt` shows no line, and `eval $IMAGE $W/.e2e-refs-write-product/state.json` prints `$H2`.
8. A product script through a reference whose target is gone: `play` runs, and `Painter` writes through `target` at each tick. `node $RAW --url $L --once --send '{"type":"product/remove-asset","payload":{"asset":"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f"}}' | grep '"result"'`. Result: `"ok":true` (note the `seq` as `Q`). The run bar shows `Paused` and the line `The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component, or repair the target, then press Resume.` Select `Product`, and select `Sprite, Painter`. Result: the group `Painter C_6E7F8A9B` shows the callout `Script error` with the text `The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a.`
9. Repair and continue: `node $REWIND --url $L --seq <Q-1>`. Result: the asset is in `$W/.e2e-refs-write-product/state.json` again. Press `Resume`. Result: the line goes, the status is `Running`, and no new fault comes. Stop terminal 1 with Ctrl+C. Result: exit code 0, and no workbench script process and no product construct process stays.

The automated tests of the guide:

- **The Playwright files (Task 7).** Three new files, each with one test, in its own project, on the new server `scripts/e2e-server.ts --refs-write` (port 4193, folders `.e2e-refs-write-model/`, `.e2e-refs-write-scripts/`, `.e2e-refs-write-product/`, `.e2e-refs-write-product-scripts/`, `.e2e-refs-write-views/`):
  - `tests/refs-write.guide.spec.ts` (project `refs-write`): the steps 1, 2, and 4 to 7.
  - `tests/refs-play.guide.spec.ts` (project `refs-play`): first it commits `a` in the row `prompt` and waits for the `applied` event of that input whose part `update` holds the write with `store: 'product'` (the state of step 2). Then the step 3.
  - `tests/refs-fault.guide.spec.ts` (project `refs-fault`): the steps 8 and 9. `Painter` writes its own target, so these steps need no state of step 2.
- **The servers of a run.** `playwright.config.ts` (after #845 and #925) has one `webServer` list of seven workbenches (4180, 4184, 4186, 4188, 4189, 4191, 4192), and this change adds 4193. Playwright starts each server of the list for each run, also with `--project` and one file. Thus Task 7 adds the environment variable `WISHEM_E2E_SERVERS` to `playwright.config.ts`: a list of the names of the servers, separated by commas (for example `refs-write`). With it, the `webServer` list holds only the named servers. With no value, the list holds each server, so CI does not change. Each command of a new file runs only the server `refs-write`: `WISHEM_E2E_SERVERS=refs-write node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui --project refs-write`, then the same with `refs-play` and with `refs-fault`. Playwright stops the server at the end of the run, also on a failure.
- **The time budget of a Playwright file.** The server `refs-write` has the `webServer` `timeout` of 20 seconds. The test timeout is 100 seconds, and it holds the test and its `afterEach` (Playwright gives the hooks the time of the test). The stop of the server has the `gracefulShutdown` limit of 10 seconds. The sum is 130 seconds, plus the start of the browser container. Task 7.1 measures the start of the browser container and the start of the server `refs-write` alone. When the browser container takes more than 8 seconds, the implementer lowers the test timeout by the difference, so that the sum stays less than 140 seconds (the limit of `heavy.mjs`). The limit of 20 seconds is at least 3 times the measured start of the server; when it is not, the implementer reports it and does not raise the limit.
- **The waits of a Playwright file.** Each test waits for a state of the page (a row, a line, the stage, the run bar), or for an event of the hub on the link client, never for a time. Each `expect` and each wait for an event has a limit of 8 seconds; a change of the panel is expected to show in the page in less than 1 second (Task 7.1 measures it with `tests/product.spec.ts`, and the start of `play` with `tests/run.guide.spec.ts`). The test and its `afterEach` have at most 11 waits together, so the sum of their limits (88 seconds) is less than the test timeout. When a file needs more waits, the implementer splits it into two files, each with its own project. The removals and the rewinds go through a link client of the hub library, which the test closes in `afterEach`. The rewinds use the `seq` of the `applied` event of the input, minus 1, as `tests/product.spec.ts` does. The rewinds restore values that differ from the current values: `H1` against `H2`, and a component and an asset that exist against ones that are removed.
- **The restore in `afterEach`.** The tests of `refs-play` and `refs-fault` first press `Stop` and wait for the status `Stopped`. Then each test restores the fixture state in this order:
  1. The product. When the part `product` of the link client is not equal (`isEqual`) to the fixture product model, the test writes the fixture product `state.json` in one step (a temporary file in `.e2e-refs-write-tmp/` and a rename) and waits for the `applied` event of the input from the source `product-files`. That input goes only to the store `product`, so it runs no handler of the workbench.
  2. The workbench model. When the part `store` is not equal to the fixture workbench model, the test writes the fixture workbench `state.json` in one step and waits for the `applied` event of the input from the source `files`. That input sends `changed` of `prompt` to `Generator`, and the handler writes through `target` in the same input. The target exists again after step 1, so the write is valid, and the `applied` event is the known event of the result of that handler. The fixture has no prompt, so the handler clears `image`, which has no value in the fixture product: no write.
  - The test subscribes to the events of the link client before it writes a file. A restore that the hub refuses gives no `applied` event, so the wait fails at its limit and the failure names the restore.
- `workbench-app/src/start.refs.test.ts` (new, Task 5) does the steps 2, 4, 6, and 7 with real processes and no browser: `startWorkbench` with `scripts`, `product`, and `productScripts` of the fixture on `mkdtemp` copies, `hubPort: 0`, a link client, the terminal lines through `log`, and `onStorageIdle`. Each test has its own copies, so no test restores a file. The known event of a write of a `state.json` is the next call of `onStorageIdle('product')` (or `'store'`) after the `applied` event of the input; then the test reads the file. The file has two tests:
  - The check of the fixture: `validateModel` of the workbench model with the product as a target gives no error and no warning. No process. Test timeout 5 seconds.
  - The steps: the start of `startWorkbench` is one wait with a limit of 3 times its measured time on `main` with `src/start.test.ts` (at most 30 seconds). Then at most 7 waits with a limit of 10 seconds each (at least 3 times the measured time). The sum of the limits is at most 100 seconds, and the test timeout is 105 seconds.
  - `afterEach` has the hook timeout of 10 seconds. It closes each link client and the workbench, and checks that no workbench script process stays (the `pid` of the host is gone).
  - The sum of the test timeouts and the hook timeouts of the file is 5 + 105 + 10 + 10 = 130 seconds, less than 140 seconds.
  - The rewinds restore `H1` against `H2`, and a removed component against an existing one.
- `construct-manager/src/script-host/host-refs.test.ts` (new, Task 4) runs a real workbench script process with `targets: ['product']` in a hub with the stores `store` and `product`. It has four tests: a write into the product with the part `product` in the call, a refusal with its problem and `onRefused`, a fault at `update/start` with `reference`, and a rewind across the stores (`H1` against `H2`). Each test has at most four waits: the start of the script host (a limit of 5 seconds) and at most three calls (a limit of 5 seconds each, the limit of a call). The test timeout is 25 seconds, more than the sum (20 seconds). `afterEach` has the hook timeout of 6 seconds: it closes the host (`close`, then `SIGKILL` after 5 seconds) and checks that the process ended. The sum for the file is 4 × (25 + 6) = 124 seconds. Each limit is at least 3 times the expected time: the start of the script process is expected in less than 1.5 seconds, and a call in less than 1 second. The test measures both, and the time of one call with the fixture product, and the report gives them. When a measured time is more than the expected time, the implementer reports it.
- `construct-manager/src/product-construct.refs.test.ts` (new, Task 4) runs a product construct with `inProcessLauncher` (no child process) and the `Painter` script, in one test: a tick writes through `target`, a `remove-asset` gives a fault with `reference` and the pause, and a rewind of the input of the construct restores the asset (an asset that exists against one that is removed). It has at most five waits (the write of the first tick, the fault, the pause, the applied rewind, the asset), each with a limit of 5 seconds, at least 3 times the expected time of 1 second (a tick of the real clock and its input). The test timeout is 40 seconds, more than the sum (25 seconds). `afterEach` stops the construct with the hook timeout of 10 seconds.
- `update` (Tasks 2 and 3) tests each rewind and replay with a history in which the restored value differs from the current value: `H1` against `H2` in the own store and across the stores `store` and `product`.
- No test of this change sends a signal or an event during a start: each test waits for the line `link at`, the end of `startWorkbench` or of `startScriptHost`, or the page, before its first input. Thus no hold point is necessary. A task that adds such a test adds a hold point in the same task and reports it.

## Risks / Trade-offs

- [Each call of the workbench now carries the product model] → A product model of the size of a product is small; Task 4 measures one call. The limit of a call stays 5 seconds.
- [The reserved name `through` breaks a sidecar with that name] → No sidecar of the repository has it; the error names the file and the name, and the generator never writes it.
- [The order of D4 depends on the model order] → It is the **Agreed** order of #839, and the designer sets it. The guide of the agent says it.
- [A refused input in the workbench is not in the record, so an undo cannot show it] → The terminal and the row show each refusal (D9).
- [A refused hand edit or reload leaves a file that the hub does not hold] → The terminal names it; the next save sends it again (Failure Modes).
- [The owner can select B or C of Open question 1] → The plan names the places to revise before the apply.
- [A forged answer of a script can write into the product] → The permission model is not a boundary against code that attacks (#843 D18); #913.
- [The read gives `undefined` for a target that does not exist and for a field with no value, and the script cannot tell them apart] → The panel shows the reason (D1); a script can read its own prop to see whether it has a value.

## Migration Plan

1. The generated `.script.gen.ts` files of the repository are written again (Task 1). No model folder changes.
2. Rollback: revert the merge commit. A handler that returns `through` then gives the fault of "Context" again.

## Blueprint changes

- `glossary.md`:
  - **Write through a reference** (new): "A write of a handler into the target of a `component` field of its own component, with the names of the requirement. The handler returns it in `through`. A write through a reference that is not valid pauses a product construct, and the workbench refuses its input."
  - **Script**: a handler also reads the target of a reference with `ref(name)`.
- `concepts.md`, the section "Component references" of #925: a new part "Reads and writes" (**Agreed** where #924 has it): the read, the write, the names of the requirement, the order of D4, no `changed` (D5), the errors of D8 and D9, and a workbench script that writes into the product. The **Proposed** items of #924 that this change settles (the form of `through`, the names of the requirement, `ref`) are marked as settled by this change.
- `architecture/README.md` and `render.mjs`: the description and the table of the component diagram of the workbench process (Task 8).
- No text with the label **Agreed** changes in this change. Open question 1 asks the owner about one exception to the **Agreed** item "In the workbench construct, the input is refused": `update/start`. When the owner accepts the exception, the lead agent records it in #924 and in `concepts.md`.

## Open Questions

Question 1 of #924 is decided in D4, and question 2 in D5 (the default of #924, and the **Agreed** rule of #839). One choice of this plan narrows an **Agreed** item, so it is a question for the owner.

### Open question 1 (for the owner): update/start of the workbench

The **Agreed** text of #924 says: "In the workbench construct, the input is refused and the workbench shows the error on the component." This plan refuses each such input of the workbench, also `update/reload`, `update/send`, and `update/resume`, but not `update/start` (D9). The code of #845 cannot refuse `update/start` and keep a workbench that the designer can continue from the page: a refused start leaves `begun` `false`, no part holds the problem, the page shows nothing, and no control of the page starts the scripts again (D9, "The exception").

- **A. A fault at `update/start` (the plan).** The part `update` holds the fault with `reference`. The callout `Script error` of #845 shows it on the component of the script, with the sentence of D8, and `Resume` continues after the repair. The start input is in the record. Cost: the **Agreed** text gets one exception.
- **B. A refusal of `update/start`.** It obeys the **Agreed** text. The terminal shows the refusal. The page shows nothing, and the scripts start again only after a `hub/rewind` or an `update/resume` from a link client. Cost: the designer cannot continue from the page.
- **C. A refusal of `update/start`, and a new page state and `Resume` for a refused start.** It obeys the **Agreed** text and the designer can continue. Cost: a new state of the page, a new control, and a change of the scripts port, which #924 and #845 do not plan (not in the scope of #926).

The plan does A. When the owner selects B or C, the lead agent revises D9, the requirement "The update subsystem can refuse an input for a write through a reference that is not valid" (scenario "The start"), "A write through a reference that is not valid at the start of the workbench is a fault", and Task 3.2 before the apply.

## Follow-up

- The finisher makes a `Bug` issue with the label `app:wishem` for the mismatch of the scenario "A name that is not in the map" of `wishem/scripts/script-contract` and the message of `main` ("Issues of the same files").
- The finisher adds a comment to #913: a forged IPC answer of a workbench script can now write into the store `product` (D10). A check of the shape of each message does not stop a forged answer with a correct shape and a write with `store: "product"`. This limit stays under #843 D18. Ask also for a check in the workbench process that each write with `store: "product"` follows a valid reference of the component of its script (`checkComponentReference` with the scope `[store, product]`). #926 plans no fix of it.
- The finisher adds a comment to #492: a generator in the workbench writes an image hash into an asset through `through` (D2), and the hash needs bytes in the byte index after #896.
