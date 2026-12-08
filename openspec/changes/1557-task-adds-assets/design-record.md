# Design record

The alternatives of the decisions of design.md. No implementer needs this text.

## D2. The key newAssets

- The name is `newAssets`, not `assets`. Reason: `assets` is the collection of each model, and a field with the label `Assets` is more likely than `New assets`.
- Rejected: placeholder keys in the result that the task runner replaces with IDs. The result would need a second pass, and the task knows each ID before it returns (D3).

## D3. The IDs

- Rejected: a `crypto` global for scripts. It adds a global to the check and to each runtime of a task.
- Rejected: IDs from `Math.random` in the task. The form is weak, and each script would repeat the code.

## D4. The product

- Rejected: a store ID in the result. A script does not know the IDs of the stores.
- Rejected: a new option of `createUpdate` that names the product store. Each place that makes the update subsystem (the script process, `test/replay-record.ts`, the tests) needs it, and a place that forgets it gives a different replay.
