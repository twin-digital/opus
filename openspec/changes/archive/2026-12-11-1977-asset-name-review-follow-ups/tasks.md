# Tasks

## Task 1: The rename and the clear with no model check, and the clear of a value of spaces

Read: design.md "Context", D1, D2, "Rules of the tests"; spec `wishem/core/store` requirement "An empty name clears the name of an asset"

Files: `core`: `src/store.ts` (the handler `setAssetName`), `src/store.write-check.test.ts`, `src/store.test.ts`; `.changeset/1977-01-core-name-no-check.md`

- [x] 1.1 In `describe('the calls of validateModel')` of `store.write-check.test.ts`, write three tests first: a rename of an asset with a `Name` value makes no call of `validateModel`; a clear (the name `  `) of that asset makes no call; a `set-asset-name` that adds the type `Name` and a component makes one call. Show the failing run of the first two, then write D1. Verify that the three tests pass.
- [x] 1.2 In `describe('set-asset-name')` of `store.test.ts`, write the test of the scenario "A Name value of spaces": the only `Name` field of `ring` holds `   `, the name is ``, the input is accepted, the part is a new object, and the field holds no value. Break the code on purpose one time (the clear keeps a value of spaces), show the failing run, and restore the code.
- [x] 1.3 Add the changeset (patch of `@thrashplay/wishem-core`: the rename and the clear of `set-asset-name` do not check the whole model). Run build, typecheck, lint, and test of `@thrashplay/wishem-core`, each in a slot.

## Task 2: One problem for a type ID that exists

Read: design.md "Context", D3, "Rules of the tests"; spec `wishem/core/store` requirement "The store refuses a type ID that exists in a name input"

Files: `core`: `src/store.ts` (the handler `setAssetName`), `src/store.test.ts`; `.changeset/1977-02-core-name-type-id.md`

- [x] 2.1 In `describe('set-asset-name')` of `store.test.ts`, change the test "refuses an ID of a type that exists" first: it expects exactly one problem, the message `A component type has the ID "<ID>"`, the path `payload`, `ids`, `componentType`, and the same part object. Show the failing run, then write D3. Add the case ids `{componentType: IMG, field: NEW_F}` (no `component`): it expects only the problem `The payload has no string "component" key in "ids"`. Verify that each other refusal test of `set-asset-name` passes with no change (the order of D3).
- [x] 2.2 Add the changeset (patch of `@thrashplay/wishem-core`: `set-asset-name` refuses a type ID that exists with one problem). Run build, typecheck, lint, and test of `@thrashplay/wishem-core`, each in a slot.

## Task 3: A record replay of the name inputs and the clear

Read: design.md "Context", D4, "Rules of the tests"; spec `wishem/core/store` requirement "The name input and the removal with clear are in the record"

Files: `core`: `src/store.hub.test.ts`

- [x] 3.1 In `describe('remove-asset with clear in a hub')` of `store.hub.test.ts`, write the test of D4 (scenario "A replay"): three inputs in the first hub, a new hub from the record, an equal part, the name `Blue gem` of `GEM`, and no value in the field `pick` of `HERO`. Its name holds "asset name" and "clear". Break the code on purpose one time (for example, the clear path of `remove-asset` keeps the use), show the failing run, and restore the code.
- [x] 3.2 Run typecheck, lint, and test of `@thrashplay/wishem-core`, each in a slot.

## Workflow follow-up

- The gate runner writes the dependents changeset (patch of each dependent of `core`, see "Package Impact" of design.md).
- Archive the change after the final review, and open the pull request with `superpowers:finishing-a-development-branch`.
