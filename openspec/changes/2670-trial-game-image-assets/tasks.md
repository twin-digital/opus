# Tasks

## Task 1: The fixture is an image project with named slot assets

Read: design.md "Context", D1, D2, D3, D4, "Data Model", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/trial-game` requirements "The fixture has an image type", "Each slot asset is a named image asset", and "The workbench gives each slot asset its pipeline"

Files: `nodejs/wishem/trial-game/project/product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json` (Image), a new `nodejs/wishem/trial-game/project/product/model/definitions/ct_<uuid>.json` (Name), `nodejs/wishem/trial-game/project/product/model/state.json`, `nodejs/wishem/trial-game/src/test-support.ts`, `nodejs/wishem/trial-game/src/asset-slots.test.ts`, `nodejs/wishem/trial-game/README.md`, new `nodejs/wishem/image-trial/src/fixture.test.ts`
Interfaces: consumes `readAssetSlots`, `slotFile`, `projectFolder` (`trial-game`); `imageType`, `actions`, `builtInDefinitions`, `FILE_TYPE` (`image-pipeline`); `readCopy`, `assetOfSlot` (`image-trial/src/made.ts`); `nameOf` (`core`). Produces the type `Name` of the fixture and the named slot assets that Task 2 compares against.

- [ ] 1.1 Add tests and show the failing run: in `trial-game/src/asset-slots.test.ts`, the type `Image` has `bytes` (`image/*`), `width`, and `height` with the field IDs of design.md "Context" (`fld_3d0f6c1e-9a7b-4e52-8c41-6b2f9d0a7e13`, `fld_a4c82f57-1b3d-4c9e-95f0-7e6a1d2b8c44`); the product has one type with the label `Name` and one `string` field `Name`; each slot of the manifest has exactly one asset with its name, and that asset holds `assets/<slot>.png`; no slot asset has a `width` or a `height` value (D3). Put the new IDs in `test-support.ts`. In the new `image-trial/src/fixture.test.ts`, read the project of `trial-game` with `readCopy`, add `builtInDefinitions` to the workbench definitions, and check: `imageType(product)` is the type `Image`; `actions.newImageAsset` with `source: 'empty'` does not refuse; for each slot, `assetOfSlot` gives an asset whose `nameOf` is the slot name, and `actions.adopt` gives a plan with one `File` stage whose `file` is the hash of the placeholder of the slot and no write to the product definitions. Verify that both test files fail on `main` (`heavy.mjs`)
- [ ] 1.2 Add `width` and `height` to the type `Image`; add the type `Name` (new fixed `ct_` and `fld_` UUIDs); give each slot asset one `Name` component (new fixed `c_` UUID) after its `Image` component, with the slot name; verify each test of `trial-game` passes, with each kept play-test, and each test of `image-trial` passes (`heavy.mjs`, one package for each command)
- [ ] 1.3 Change `trial-game/README.md`: in "The project", the product model is an image project as `wishem new` writes it; in "The art slots", each slot asset is a named image asset (type `Image` with `width` and `height`, a `Name` component with the slot name), and the workbench gives each one a pipeline with one `File` stage at its start; and the bullet of `src/asset-slots.test.ts` in "The tests of the package" (it also checks the type `Image`, the type `Name`, and the slot names); run Prettier on each changed file, and the type check and lint of `trial-game` and `image-trial` (`heavy.mjs`)

## Task 2: The measure of the product type changes

Read: design.md D5, "Interfaces", "Examples", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-measures` requirement "The product type changes of a run"

Files: `nodejs/wishem/image-trial/src/measures.ts`, `nodejs/wishem/image-trial/src/measures.test.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes the fixture of Task 1 (`projectFolder` of `trial-game` in the checkout that runs `measures`) and `readModelFolder` (`host-nodejs`); produces the measure `product type changes` in `measureRun` and in `private/measures.json`

- [ ] 2.1 Add tests in `measures.test.ts` and show the failing run: a copy whose product definitions equal the fixture gives `added 0, changed 0, removed 0` (spec scenario "A run that changes no product type"); a copy with one new type and a field `scale` added to `Image` gives `added 1, changed 1, removed 0` (spec scenario "A run in which the agent changes the type Image"); a copy with a definition file of the fixture reformatted (same JSON, other spaces) gives `changed 0`; a copy with no readable product model gives `not recorded (product/model/definitions)` and the other measures keep their values (spec scenario "A copy with no product model"); the measure holds no type label
- [ ] 2.2 Add the measure to `measureRun` (D5: compare by ID, a parse-equal JSON is not a change); verify each test of `image-trial` passes (`heavy.mjs`)
- [ ] 2.3 Add the row `product type changes` to the table of `measures` in `image-trial/README.md` (source: the product definitions of the copy and of the fixture; the target is 0 for each key), and in the section of `measures`, replace "It only reads the run folder and the copy." with "It reads the run folder, the copy, and the fixture project of `trial-game` in the checkout that runs it. Run it from the checkout of the pin."; run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`); do steps 1 to 3 of "The test guide"

## Workflow follow-up

- Start the build after #2664 merges (design "Risks / Trade-offs").
- Add one changeset for each distinct change: `@thrashplay/wishem-trial-game` patch (the fixture is an image project with named slot assets) and `@thrashplay/wishem-image-trial` minor (the measure `product type changes`, and the test of the real fixture).
- Step 4 of "The test guide" needs a workbench and the model of the in-app agent; the dry run of #2671 does it.
- Archive the change after the final review.
