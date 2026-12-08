---
issue: https://github.com/twin-digital/opus/issues/1557
milestone: https://github.com/twin-digital/opus/milestone/29
---

# Proposal

## Why

Two **Agreed** items of the brief of #954 need a task result that adds assets: each result is a candidate asset of the workbench with an image component and a Generation component, and the first result of a generator with no target makes a new asset of the product. On `main`, a task result writes only the fields of its own component and writes through a reference. No task result can add an asset, so the guide topic `generators` (#1258) cannot give the pattern of #954.

## What Changes

- A task result can hold the key `newAssets`: a list of new assets, each with its components. A new asset goes into the model of the component of the task, or, with `product: true`, into the product when the task runs in a workbench with a product.
- The same result can refer to the new assets and to their components: in its own props (`asset`, `asset-list`, and `component` fields) and in writes `through`. The new assets apply first, then the own props, then `through`.
- The new assets and the other writes are one recorded input, the task result. When one write is refused, no write of the result applies, and the task fails with the error.
- The context of a task gets `newId('asset' | 'component')`. The task runner makes the IDs when the task calls it. The record holds the IDs in the result, so a rewind and a replay add the same assets with the same IDs and run no task.
- The result of a pure handler cannot add assets: the update subsystem gives a fault, and the check of a script gives a problem.
- `newAssets` is a reserved name of a prop map, beside `through`. **BREAKING** for a script whose prop map holds the name `newAssets` (a field with the label `New assets`): its load fails until the field gets a different label.
- The terminal shows one line for each new asset.
- The script types, the check of `writeScript` and `checkScript`, and the guide topics `tasks` and `script-api` give the new form of the result.
- A test with real processes: a workbench task adds a candidate asset and a new product asset, and refers to them. A rewind and a replay add no new asset, make no new ID, and send no request.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/update/tasks`: a task result applies `newAssets` before its other writes; the refusals; only a task result adds assets; the context has `newId`; a rewind and a replay keep the IDs.
- `wishem/update/update-subsystem`: `scriptWrites` gives the writes of fields only.
- `wishem/scripts/script-contract`: the reserved name `newAssets`; the result of a task can hold it; the types `TaskResult`, `ResultAsset`, `ResultAssetComponent`, and `newId`.
- `wishem/agent/code-check`: the problem for `newAssets` in the result of a pure handler.
- `wishem/agent/guide`: the topics `tasks` and `script-api` give the new key.
- `wishem/workbench/workbench-scripts`: the line of a new asset in the terminal, and a workbench task that adds assets to the workbench and to the product.

## Impact

- Packages: `@thrashplay/wishem-scripts` (types, reserved name), `@thrashplay/wishem-update` (the apply, the refusals, `newId` of `runTask`), `@thrashplay/wishem-construct-manager` (the terminal line), `@thrashplay/wishem-bench` (it reads the writes of fields only), `@thrashplay/wishem-agent` (the check, the guide), `@thrashplay/wishem-workbench-app` (the test with real processes, its fixture, the README), and each package that depends on `@thrashplay/wishem-scripts`. All are private.
- No new package, process, relationship, or import between packages. The construct manager sends a new product asset with the `productChanges` that exists.
- The change extends one **Agreed** item of #948 (design D1).
- Not in scope: the topic `generators` and its example (#1258), the removal of assets, new assets in the result of a pure handler, and the fix of #1058 (design "Other work and open bugs").
