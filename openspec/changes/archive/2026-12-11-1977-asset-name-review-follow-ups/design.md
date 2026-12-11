# Design

## Context

The handler `setAssetName` in `nodejs/wishem/core/src/store.ts` applies the input `set-asset-name` (change #1904, archived as `2026-12-10-1904-asset-name-input`). It has three paths:

- The clear: the trimmed name is empty. The handler removes each string value of a `Name` field.
- The rename: the asset has a `Name` field. The handler writes the trimmed name to the name field, or else to the first `Name` field.
- The add: the asset has no `Name` field. The handler adds the type `Name` (when the model has none) and a component.

Each of the three paths calls the local `commit`, which is `check` (`validateModel` of the whole model) and `deepFreeze`. The final review of #1904 found the gaps that proposal.md lists. The tests of the handler are in `src/store.test.ts` (`describe('set-asset-name')`), `src/store.write-check.test.ts` (`describe('the calls of validateModel')`, with `validateModel` mocked), and `src/store.hub.test.ts`.

## Goals / Non-Goals

**Goals:**

- The rename and the clear make no call of `validateModel`.
- A type ID that exists gives one problem, with a path in `ids`.
- The tests cover each scenario of the requirements of `set-asset-name`.

**Non-Goals:**

- The agent tool `removeAsset` with `clear` (#2049).
- A different rule for a value of spaces. The current behavior stays.
- A change of a different input, of `remove-asset`, or of `validateModel`.

## Decisions

### D1: The rename and the clear do not check the model

In the clear path and the rename path, replace `commit(next)` with `deepFreeze(next)`. The add path keeps `commit`. Reason: the rename writes one string value, and the clear removes each held value (the string values of the string fields that the model already has). That is a scalar write, and `isScalarWrite` gives no check for a scalar write either. The model before the input is correct, so the model after it is correct.

Alternative: keep `check` and change the text of D2 of #1904. Rejected, because the check costs a walk of the whole model for each key stroke of the name input, and the input of a field already has no check.

### D2: A value of spaces is a value

A `Name` field that holds `   ` holds a value. An empty name removes that value and gives a new part. This is the current behavior, and the requirement text "each `Name` field of the asset that holds a value" already says it. The change adds a test and a scenario only. The asset has no name before and after the input (`nameOf` gives `undefined`), but the record shows the removal, and the file of the asset loses the value.

Alternative: treat a value of spaces as no value, and give the same part. Rejected: then the value of spaces stays in the file, and an empty name cannot remove it.

### D3: One problem for a type ID that exists

In the add path, when the model has no type `Name`, read `ids.componentType` with `requireId` as now. Then, before the build of the new type, refuse when a definition of the model has that ID:

- Message: `A component type has the ID "<ID>"`.
- Path: `payload`, `ids`, `componentType`.

The refusal comes after the read of `ids.component` (so after the refusals of the missing IDs), and before the check `takenComponentIds`. An `ids.componentType` of the wrong form (for example `Name`) is not the ID of a definition, so the check of the whole model still refuses it with the problem that names the prefix `ct_`.

Alternative: filter the second problem out of the result of `check`. Rejected: the store then reads the text of the problems of the validation.

### D4: One replay test for the record

Add one test to `describe('remove-asset with clear in a hub')` of `store.hub.test.ts`, on the model `useModel` (the entity `HERO` uses `RING`, and `GEM` is a second asset):

1. `set-asset-name` for `GEM` with the name `Gem` and `ids` (the model has no type `Name`, so the input adds the type and a component). The test uses the IDs `NAME_T` `ct_50000000-0000-4000-8000-0000000000a3`, `NAME_F` `fld_50000000-0000-4000-8000-0000000000b3`, and `NAME_C` `c_50000000-0000-4000-8000-0000000000d4` for `ids`.
2. `set-asset-name` for `GEM` with the name `Blue gem`.
3. `remove-asset` for `RING` with `clear: true`.

Then `createHub` with `record: { start: { seq: 0, state: { store: useModel } }, inputs: record }`, as the test "gives the same part in a new hub that replays a record with clear true" does. The part of the replay equals the part of the first hub, the name of `GEM` is `Blue gem`, and the field `pick` of `HERO` has no value. The test name holds "asset name" and "clear".

## Interfaces

No exported function, type, or payload changes. `SetAssetNamePayload`, `StoreInputs`, and `storeInputs` stay the same. Only the problems of a refusal of `set-asset-name` change (D3).

## Package Impact

| Package                                     | Published or private            | Bump  | Why                                        |
| ------------------------------------------- | ------------------------------- | ----- | ------------------------------------------ |
| `@thrashplay/wishem-core`                   | private                         | patch | D1: no check for the rename and the clear. |
| `@thrashplay/wishem-core`                   | private                         | patch | D3: one problem for a type ID that exists. |
| Each dependent of `@thrashplay/wishem-core` | each as its `package.json` says | patch | The dependents changeset of the gate.      |

Two changesets for `core` (one for each change), and the dependents changeset that the gate runner writes.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code. A test that pins current behavior (D2, D4) passes at once. For such a test, break the code on purpose one time, show the failing run, and restore the code.
- A unit test builds the model with the fixed IDs of `describe('set-asset-name')`. It checks the part, the same object where the spec says so, and the message and the path of each problem.
- A test of the calls of `validateModel` uses the mock of `store.write-check.test.ts`, clears the mock before the input, and counts the calls.

## The test guide

The change has no step that a person runs: it changes no command, no page, and no file format. The tests of `core` cover each scenario.

## Risks / Trade-offs

- [A future path of the rename writes a value that is not a string, and nothing checks it] → The test of D1 runs a rename and a clear and expects zero calls. The add path keeps one call, and a test expects it.
- [The new refusal comes before a refusal that a test expects] → D3 gives the order. The existing refusal tests stay and must pass with no change.

## Migration Plan

No migration. The record format and the payloads stay the same. A record from before the change replays to the same part.
