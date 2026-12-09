# Design record

The context, the reasons, and the rejected alternatives of design.md. No implementer needs this text.

## The path of a task result on main

- The task runs in a task process (`runTask` of `@thrashplay/wishem-update/run-task`). `checkResult` accepts only JSON data. The secret guard of the parent walks each key and each string of the whole result. The runner sends `tasks/result` with `result`.
- The update subsystem (in the workbench, in the script process) applies `result` with `writeResult` in a `WriteSession`: the own props, then `through`. A throw in `writeResult` ends the input with `done(errorText)`: the entry is `failed`, and no write applies.
- `createWritesStore` applies each `StoreWrite` of `writes` to its store with `writeInput`. In the workbench, `wrapProduct` wraps the store `product` in the same way. The storage subsystems write the model folders. The construct manager diffs the part `product` with `productChanges` and sends the inputs to each running product construct.
- A script has no `crypto` global: the check knows only the web globals of a task and the libs `SCRIPT_LIBS`. A task can use `Math.random`.

## D1. The Agreed item

The brief of #948 has the **Agreed** item: a task "returns writes, in the same form as the writes of a pure handler: the fields of its own component, and writes through a reference. The writes are applied as one recorded input, the task result." The reason of the item stays true: the record holds the IDs, so a replay gives the same result and runs no task. The design records the change of an **Agreed** text, as "When to ask the owner" permits: a user of Wishem does not see the mechanism, and it is not difficult to change later.

## D2. The key newAssets

- The name is `newAssets`, not `assets`. Reason: `assets` is the collection of each model, and a field with the label `Assets` is more likely than `New assets`.
- The fields of a new component use field IDs, as `entitiesWith` uses type IDs. Reason: only the own component type has a prop map in a script.
- Rejected: placeholder keys in the result that the task runner replaces with IDs. The result would need a second pass, and the task knows each ID before it returns (D3).

## D3. The IDs

- The form of the IDs is the form of the agent tools. A task that makes its own ID still works. The guide tells the agent to use `newId`.
- Rejected: a `crypto` global for scripts. It adds a global to the check and to each runtime of a task.
- Rejected: IDs from `Math.random` in the task. The form is weak, and each script would repeat the code.

## D4. The product

- Rejected: a store ID in the result. A script does not know the IDs of the stores.
- Rejected: a new option of `createUpdate` that names the product store. Each place that makes the update subsystem (the script process, `test/replay-record.ts`, the tests) needs it, and a place that forgets it gives a different replay.
