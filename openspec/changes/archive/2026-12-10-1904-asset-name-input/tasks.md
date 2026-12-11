# Tasks

## Task 1: The name rule in core and the input set-asset-name

Read: design.md D1, D2, D4, "Interfaces", "Rules of the tests"; spec `wishem/core/store` requirement "The name field of an asset", requirement "An input sets the name of an asset", requirement "A name input adds a Name component", requirement "An empty name clears the name of an asset", requirement "The store refuses a name input that it cannot apply", requirement "The name input and the removal with clear are in the record"

Files: `core`: `src/names.ts`, `src/names.test.ts`, `src/store.ts` (the handler `setAssetName`, `OPERATIONS`, `handlers`, `SetAssetNamePayload`, `StoreInputs`, `storeInputs`), `src/store.test.ts`, `src/store.hub.test.ts`, `src/index.ts` (the four functions, `NameFieldPlace`, `SetAssetNamePayload`), `src/index.test.ts` (when it lists the exports), `README.md` (the name rule, and the row `store/set-asset-name` of the table of the inputs: twenty-one inputs); `workbench-app`: `src/components/entity-name.ts`, `src/components/entity-name.test.ts`, `README.md` (the line on `nameOf`); `.changeset/1904-01-core-name-rule.md`, `.changeset/1904-02-core-set-asset-name.md`
Interfaces: produces `isNameField`, `nameFields`, `nameFieldOf`, `nameOf`, `NameFieldPlace`, `SetAssetNamePayload`, `storeInputs(id).setAssetName` (Task 3 consumes `nameOf`; Task 4 consumes the input type `<store>/set-asset-name`).

- [x] 1.1 Write `src/names.test.ts` first: each scenario of "The name field of an asset", and the tests of `nameOf` that `workbench-app/src/components/entity-name.test.ts` has (move them; keep the tests of `entityName`, `typeLabels`, `fileStem`, and `shortId` in `workbench-app`). Add cases for `nameFields` (each `Name` field in order, also with no value, also in a disabled component, no field of a component whose type has no definition) and `nameFieldOf` (the place that `nameOf` reads). Show the failing run, then write `src/names.ts`, and export it from `src/index.ts`.
- [x] 1.2 Make `workbench-app/src/components/entity-name.ts` import `nameOf` from `@thrashplay/wishem-core` for `entityName` and re-export it, and remove its own `isNameField` and `nameOf`. Verify that typecheck and test of `@thrashplay/wishem-workbench-app` pass with no other change of the page.
- [x] 1.3 Write the tests of `store.test.ts` first, one for each scenario of the four requirements of `set-asset-name` (the rename, the spaces, the empty `Name` field, the same name keeps the part, the disabled asset, the new type and component, the type that exists, the refusal when the type `Name` has no `Name` field, the unused `ids`, the clear, the two `Name` values, nothing to clear keeps the part, and each refusal with its message and path). Check that each entity, each other asset, and the definitions stay the same object where the scenario says so. Show the failing run, then write the handler of D2.
- [x] 1.4 Write the tests of `store.hub.test.ts` first: the scenario "A rewind of a new Name component", and a replay of `set-asset-name` that adds the type and a component, and of a second `set-asset-name` with a new name. Name each test so that `-t "asset name"` selects it. Show the failing run.
- [x] 1.5 Update the README of `core` and the line on `nameOf` in the README of `workbench-app`. Add the two changesets (minor of `@thrashplay/wishem-core`: the name rule, with the line "`workbench-app` uses the name rule of `core`"; minor: the input `set-asset-name`). Run build, typecheck, lint, and test of `@thrashplay/wishem-core` and `@thrashplay/wishem-workbench-app`, each in a slot.

## Task 2: remove-asset with clear

Read: design.md D3, D4, "Rules of the tests"; spec `wishem/core/store` requirement "An input removes an asset", requirement "A removal with clear clears each use of the asset", requirement "The name input and the removal with clear are in the record"

Files: `core`: `src/store.ts` (`removeAsset`, `RemoveAssetPayload`, `RemoveAssetOptions`, `StoreInputs`, `storeInputs`), `src/store.test.ts`, `src/store.hub.test.ts`, `src/index.ts` (`RemoveAssetOptions`), `README.md` (the row `store/remove-asset`); `.changeset/1904-03-core-remove-asset-clear.md`
Interfaces: produces `storeInputs(id).removeAsset(asset, { clear: true })` and the payload key `clear` (Task 4 consumes the input).

- [x] 2.1 Write the tests of `store.test.ts` first, one for each scenario of "A removal with clear clears each use of the asset" and the scenario "A use with clear false". Include a use in a disabled component, an `image-list` item that keeps its `image` and `notes`, and `storeInputs` with and without `options` (the payload `{ asset }` with no `options`). Show the failing run, then write D3 and D4.
- [x] 2.2 Write the tests of `store.hub.test.ts` first: the scenario "A rewind of a removal with clear" (the field `pick` names `ring` again), and a replay that holds `remove-asset` with `clear: true`. Name each test so that `-t "clear"` selects it. Show the failing run.
- [x] 2.3 Update the row `store/remove-asset` of the README of `core`. Add the changeset (minor of `@thrashplay/wishem-core`). Run build, typecheck, lint, and test of `@thrashplay/wishem-core`, each in a slot.

## Task 3: The name of an asset in the tool query

Read: design.md D5, "Interfaces"; spec `wishem/agent/tool-server` requirement "The tool query gives the name of each asset"

Files: `agent`: `src/tools/query.ts`, `src/tools/query.test.ts`, `README.md` (the line on `query`); `.changeset/1904-04-agent-query-name.md`
Interfaces: consumes `nameOf` of `@thrashplay/wishem-core` (Task 1).

- [x] 3.1 Write the tests of `query.test.ts` first, in the `describe` block `the assets`: one for each scenario of the requirement, and a check of the key order `id`, `name`, `enabled`, `uses`, `components`. Show the failing run, then write D5.
- [x] 3.2 Update the line on `query` in the README of `agent`. Add the changeset (minor of `@thrashplay/wishem-agent`). Run build, typecheck, lint, and test of `@thrashplay/wishem-agent`, each in a slot.

## Task 4: The guide test of the asset name and the removal with clear

Read: design.md "Rules of the tests", "The test guide"; spec `wishem/core/store` requirement "A name input adds a Name component", requirement "A removal with clear clears each use of the asset"

Files: `command`: `src/cli.asset-name.guide.test.ts`
Interfaces: consumes the inputs `product/set-asset-name` and `product/remove-asset` with `clear` (Tasks 1 and 2), and the helpers of `src/test/bytes-guide.ts`.

- [x] 4.1 Write `src/cli.asset-name.guide.test.ts` on the model of `src/cli.asset-components.guide.test.ts`: the command as a child process with `--product`, the steps 1 to 5 of the test guide on the store `product` (the type `Holder` and the asset in the product, the new type `Name` and its definition file, the rename and a stop and a start, the empty name, the refused removal and the removal with clear, with `state.json` read after each write line). After the removal with clear, check that `state.json` has no key `assets` (not `assets: []`). Write the comment with the count of the waits and the timeout, as the model test does. Tasks 1 and 2 are done before this task, so break the code on purpose (the handler ignores `clear`), show the failing run, and restore the code.
- [x] 4.2 Run the test 5 times: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`. Give the result line of each run in the report. Run build, typecheck, lint, and test of `@thrashplay/wishem-command`, each in a slot.

## Workflow follow-up

- The gate runner writes the dependents changeset (patch of each other dependent of `core`, see "Package Impact" of design.md) and runs the test guide.
- Archive the change after the final review, and open the pull request with `superpowers:finishing-a-development-branch`.
