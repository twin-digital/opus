# Tasks

Rules for each task:

- `design.md` gives the decisions (D1 to D15), the interfaces, the examples, and the test guide. The specs in `specs/` give the behavior. Read both before the first step. The plan builds on #841 and #842, which are on `main`. Four planned changes touch the same files (see "Changes of the same files" in `design.md`). When `main` has one of them and the branch does not, stop before the next task and report it, so that the lead agent merges `main` first. Task 8 needs #874 Task 1 on `main`: when `main` does not have it, stop before Task 8 and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Exit code 75: each slot is busy; run the same command again, at most 40 times. Exit code 124, or no lock after 40 tries: stop and report it with the output of `lslocks`. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file (for example `pnpm --filter <package> exec vitest run <file>`, or `pnpm --filter <package> exec playwright test <file>` inside `test:ui`).
- An automated test with real processes or a browser keeps a margin: each time limit is at least 3 times the expected time, each wait has its own limit that is less than the test timeout, and the test leaves no process and no container behind, on a pass or on a failure (it kills each process or process group that it starts, and removes each container of its own run, selected by a label or a name that is unique to the run).
- A test of a signal or of an event during a start holds the start at a known point (an option or an environment variable that only the test sets). A delay or a poll is not a hold point. No test of this change sends a signal or an event during a start: each test waits for the line of the link, or for the end of the start, before its first input. A task that adds such a test adds a hold point in the same task and reports it.
- A test of a step that restores a state (a rewind, an undo, a replay) uses a history in which each restored value differs from the current value. Example: a hash `H1` (`sha256-e3b0c442…b855`) before the input and `H2` (`sha256-ba7816bf…15ad`) after it, an asset that exists before a `remove-asset`, and `enabled: true` before a `set-asset-enabled` with `false`.
- Ports: this change adds no port. Each test server uses port 0 or its port of the table in `nodejs/wishem/docs/autonomous-flow.md`.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree. The report file has the extension `.txt`. Write no file to `/tmp` or to a shared folder. A test can make its own temporary folder with `mkdtemp`, and removes it after the test.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not run the hooks. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The collection assets in core, and each consumer keeps it

Files:

- `core`: `src/model.ts`, `src/validate-model.ts`, `src/validate-model.test.ts`, `src/enabled.ts`, `src/enabled.test.ts`, `src/store.ts`, `src/store.test.ts`, `src/index.ts`, `src/index.test.ts`, `README.md` (the model, an asset, and the form of `state.json`)
- The models that the type check finds with no `assets` (D1): the source files `renderer-react/src/view-warnings.ts`, `construct-manager/src/product-changes.ts` (only the type, no behavior), `workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`, and the test files that make a `Model` or compare a validated model with a literal, in `core`, `clock`, `command`, `construct-manager`, `host-nodejs`, `product-build`, `renderer-pixi`, `renderer-react`, `sample-product`, `update`, and `workbench-app` (the list of "Files" in the report)
- Docs: `nodejs/wishem/docs/glossary.md` (**Asset**, **Entity**, **ID**, **Asset prompt** of "Blueprint changes" in `design.md`), `nodejs/wishem/docs/concepts.md` ("Entities and components": an entity is live, an asset is not)

Interfaces: produces `ComponentOwner`, `Entity`, `Asset`, and `Model.assets` (design.md, Interfaces); `enabledComponents(owner: ComponentOwner)`; the store keeps `assets` in each part

- [ ] 1.1 Write failing tests in `validate-model.test.ts` for each scenario of "An asset has an ID and an ordered list of components" and of the modified requirements "A model is definitions and authored state", "IDs do not change and labels can change" (an asset with an `e_` ID), "An entity and a component have the flag enabled" (a disabled asset, the default `true`), and "The ID of a component is unique in the model" (a component of an entity and a component of an asset) of the delta `wishem/core/model`, with the exact problem texts of `design.md` and paths that start with `assets`. Add a test that a `reference` field of a component of an asset names an entity, and that a reference to an entity that does not exist from an asset names the asset. Then change `model.ts` and `validate-model.ts` (D1, D7: one function reads an owner, `a` is a known prefix). Verify the tests pass.
- [ ] 1.2 Write failing tests in `enabled.test.ts` for the scenario "A disabled asset" of "A component is enabled only when its entity is enabled", and in `store.test.ts` for each input of `main` (`replace-model`, `add-entity`, `remove-entity`, `set-field`, `clear-field`, `add-reference`, `remove-reference`, `set-entity-enabled`, `set-component-enabled`) on a model with one asset: the part after the input holds the asset, and the list of assets is the same object as before (the scenario "An input of an entity keeps the assets" of "The part of the store does not change in place"). Add the scenario "An entity that an asset refers to" of "An input removes an entity", and the scenarios "A hub with a store" and "No first model" of the modified requirements of `wishem/core/store`. Then change `enabled.ts` and `store.ts` so that each new part keeps `assets` (D7). Verify the tests pass.
- [ ] 1.3 Run the type check of each Wishem package, one package in each command, and add `assets: []` to each model that it names. Run the tests of each Wishem package (split by file where a run is longer than 150 seconds), and add `assets: []` to each literal that a test compares with a validated model. Change no behavior and no assertion other than the key `assets`. Verify `typecheck` and `test` pass for each Wishem package, and `test:godot` passes for `@thrashplay/wishem-renderer-godot` (Docker).
- [ ] 1.4 Write the model and the form of an asset in the README of `core`, and the glossary and concepts entries of this task. Verify `lint` passes for `@thrashplay/wishem-core`.

## Task 2: The field types bytes and asset

Files: `core`: `src/model.ts`, `src/media-types.ts` (new), `src/media-types.test.ts` (new), `src/validate-model.ts`, `src/validate-model.test.ts`, `src/enabled.ts` (`assetComponent`), `src/enabled.test.ts`, `src/index.ts`, `src/index.test.ts`, `README.md`; Docs: `nodejs/wishem/docs/glossary.md` (**Field**, **Content hash**, **Use**), `nodejs/wishem/docs/concepts.md` (the section "Assets" and the list of relations of "Blueprint changes" in `design.md`)

Interfaces: consumes `Model.assets` and `ComponentOwner` (Task 1); produces `FieldType` with `bytes` and `asset`, `FieldDefinition.accept` and `FieldDefinition.requires`, `isBytesHash`, `isMediaTypePattern`, `acceptsMediaType`, and `assetComponent` (design.md, Interfaces)

- [ ] 2.1 Write failing tests in `media-types.test.ts` for `isBytesHash` (a hash in lowercase, in uppercase, of 8 digits, with no prefix, a number), `isMediaTypePattern` (`image/png`, `image/*`, `*/*`, `image`, `*/png`, `Image/PNG`, `image/svg+xml`), and `acceptsMediaType` (each scenario of "A bytes field has a list of the media types that it accepts"). Then write `media-types.ts` (D4). Verify the tests pass.
- [ ] 2.2 Write failing tests in `validate-model.test.ts` for each scenario of "A value of a bytes field is a content hash", "A bytes field has a list of the media types that it accepts", "A value of an asset field is the ID of an asset", "An asset field can require a component type", "The keys accept and requires belong to their field types", and the modified "Definitions are data" (seven field types, and the text of the problem of the type `date` with the seven types), with the exact problem texts and paths of `design.md` (Examples). Add a test that the validated model holds `accept` and `requires`, and that a `bytes` field of a component of an entity is correct. Then change `model.ts` and `validate-model.ts` (D4, D5, D6). Verify the tests pass.
- [ ] 2.3 Write failing tests in `enabled.test.ts` for each scenario of "A use of an asset reads its enabled components", and for an asset ID that no asset has. Then write `assetComponent` (D2). Verify the tests pass.
- [ ] 2.4 Write the two field types, `accept`, `requires`, the helpers, and the rule of a use in the README of `core`, and the glossary and concepts entries of this task. Verify `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-core`, and `typecheck` passes for `@thrashplay/wishem-renderer-react`, `@thrashplay/wishem-construct-manager`, and `@thrashplay/wishem-workbench-app` (they switch on `FieldType`).

## Task 3: The store inputs of the assets

Files: `core`: `src/store.ts`, `src/store.test.ts`, `src/store.hub.test.ts`, `src/index.ts`, `README.md` (the list of the inputs)

Interfaces: consumes the validation of Tasks 1 and 2; produces `add-asset`, `remove-asset`, `set-asset-enabled`, `NewComponentOwner`, `NewAsset`, `AddAssetPayload`, `RemoveAssetPayload`, `SetAssetEnabledPayload`, and `storeInputs().addAsset`, `removeAsset`, `setAssetEnabled` (design.md, Interfaces)

- [ ] 3.1 Write failing tests in `store.test.ts` for each scenario of "An input adds an asset", "A new asset has components with new IDs and flags", "An input removes an asset", and "An input sets the flag enabled of an asset" of the delta `wishem/core/store`, with the exact problem texts and paths, and the check that each part that does not change is the same object as before. Then add the three inputs to `store.ts` (D8). Verify the tests pass.
- [ ] 3.2 Write failing tests in `store.test.ts` for each scenario of "The inputs of a component apply to a component of an asset" and the scenario "An input of an asset keeps the entities" of "The part of the store does not change in place". Then change the search of a component in `store.ts` (D7). Verify the tests pass.
- [ ] 3.3 Write failing tests in `store.hub.test.ts` with a real hub for each scenario of "The inputs of the assets are in the record" (each restored value differs from the current value: `H1` against `H2`, the removed asset `ring` at its position, `enabled: true` against `false`; give the hub a checkpoint interval larger than the number of inputs, so that no target of a rewind is a checkpoint) and of "A link carries the assets of a store", with the in-memory link of `hub`. Verify the tests pass.
- [ ] 3.4 Add the three inputs to the list of the inputs in the README of `core`. Verify `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-core`, and `typecheck` passes for `@thrashplay/wishem-construct-manager` and `@thrashplay/wishem-host-nodejs` (they use `storeInputs`).

## Task 4: No behavior and no picture for an asset, the view types, and the product panel

Files:

- `update`: `src/update.test.ts`
- `renderer-react`: `src/view-types.ts`, `src/view-types.test.ts`, `src/generated-types.test.ts`, `src/Renderer.test.tsx`, `src/hold.test.ts`, `README.md` (the types of the two field types)
- `workbench-app`: `src/components/FieldRow.test.tsx`, `src/tools/ProductTool.test.tsx`

Interfaces: consumes `Model.assets` (Task 1), the field types (Task 2), and `add-asset` (Task 3); produces the view types of D13

- [ ] 4.1 Write a test in `update.test.ts` for each scenario of "A native behavior does not run for a component of an asset" of the delta `wishem/update/update-subsystem`. It passes on the code of Task 1 (D9): break the loop of the update subsystem on purpose so that it reads the components of the assets, show that the test fails, restore the code, and give the failing run in the report. Verify `test` passes for `@thrashplay/wishem-update`.
- [ ] 4.2 Write tests in `Renderer.test.tsx` and `hold.test.ts` for each scenario of "The React renderer draws no asset" and "A React view gets the value of a bytes field or of an asset field" of the delta `wishem/renderer-html/renderer`, with a test that an `asset` field holds no entity. Break the renderer on purpose for the tests that pass on the code of Task 1, show the failure, and restore it. Write failing tests in `view-types.test.ts` and `generated-types.test.ts` for each scenario of the modified "The type of a member follows the type of its field" and the ADDED "The type Values gives a string for a bytes field and for an asset field" of `wishem/renderer-html/view-types`. Then change `view-types.ts` (D13). Verify the tests pass, and `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-renderer-react`.
- [ ] 4.3 Write tests in `FieldRow.test.tsx` and `ProductTool.test.tsx` for each scenario of "A bytes field and an asset field have a text field" of the delta `wishem/workbench/product-panel`: the text field with the ID of the asset, a commit that sends the string, and the refusal of the store that the row shows with `The value is not saved.` and the problem. Break the text path of `FieldRow.tsx` on purpose for the two field types, show the failure, and restore it (D14: no code change). Verify `test` passes for `src/components/FieldRow.test.tsx` and `src/tools/ProductTool.test.tsx` of `@thrashplay/wishem-workbench-app`, and that no screenshot baseline changes.
- [ ] 4.4 Write the types of the two field types in the README of `renderer-react`. Verify `lint` passes for `@thrashplay/wishem-renderer-react`.

## Task 5: The assets in state.json, the count line, and the entity diagram

Files:

- `host-nodejs`: `src/read-model-folder.ts`, `src/read-model-folder.test.ts`, `src/model-folder-storage.ts`, `src/model-folder-storage.test.ts`, `src/format.ts`, `src/format.test.ts`, `src/start-construct.test.ts`, `README.md` (`state.json` with `assets`, the count line)
- `command`: `src/cli.test.ts`, `README.md` (the count line)
- Docs: `nodejs/wishem/docs/architecture/render.mjs` (the entity diagram of the model folder), `nodejs/wishem/docs/architecture/README.md` (the text and the table of the entity diagram) and the SVG files `entities-model-folder-light.svg` and `entities-model-folder-dark.svg`

Interfaces: consumes `Model.assets`, the field types, and the inputs of Tasks 1 to 3; produces the read and the write of `assets` in `state.json` (D10) and the count line (D11)

- [ ] 5.1 Write failing tests in `read-model-folder.test.ts` for the scenario "A state file with assets" of "Model folder layout", the scenario "A problem of an asset" of "A problem names its file" (`withSource` names `state.json` for a path that starts with `assets`), and "A model folder with an asset" of "state.json holds the assets", of the delta `wishem/host-nodejs/model-folder`. Then change `read-model-folder.ts`. Verify the tests pass.
- [ ] 5.2 Write failing tests in `model-folder-storage.test.ts` for each scenario of "A change of the assets is written to state.json" and the scenarios "A hand edit of a hash" and "A hand edit that removes an asset that an entity uses" of "state.json holds the assets": the order of the keys `entities` and `assets` in the file, no key `assets` for a model with no asset, a rewind from `H2` to `H1` whose file holds `H1`, an asset input while the definitions differ (no write), and an asset input that writes `state.json` one time and comes back as no input. Keep the waits of the file of `main` (each one at least 3 times the expected time). Then change `model-folder-storage.ts`: compare and write the entities and the assets together, and make `sameDefinitions` compare only `definitions` (D10). Verify each test of `host-nodejs` passes, split by file, also `model-folder-storage.controlled.test.ts`.
- [ ] 5.3 Write failing tests in `format.test.ts` and `command/src/cli.test.ts` for each scenario of "The count line names the assets" of the delta `wishem/host-nodejs/cli`. Then change `describeCounts` (D11). Verify `test` passes for `@thrashplay/wishem-host-nodejs` and `src/cli.test.ts` of `@thrashplay/wishem-command`.
- [ ] 5.4 Change the entity diagram in `render.mjs` for the requirement "The entity diagram of the model folder" of the delta `wishem/architecture/diagrams`: the entity `Asset` with `id`, the foreign key `Asset.id` of `Component`, the marks "zero or one" at `Entity` and at `Asset` of their relationships to `Component`, and the relationship "Uses" from `FieldValue` to `Asset`. Update the text, the alt text, the list of the fields that the diagram does not show (`accept`, `requires`, the seven field types, the flag of an asset), the rules (a `bytes` value is a content hash that refers to no record; an `asset` value names one asset), and the table of the entities (`Asset`, `model.ts`) in the architecture document. Say that `state.json` holds the entities and the assets. Run `node nodejs/wishem/docs/architecture/render.mjs` two times, and look at a rendered image of the entity diagram in each theme (the `diagrams` skill). Verify `render.mjs --check` passes and `test` passes for `@thrashplay/wishem-docs-check`.
- [ ] 5.5 Update the READMEs of `host-nodejs` and `command`. Verify `lint` and `typecheck` pass for `@thrashplay/wishem-host-nodejs` and `@thrashplay/wishem-command`.

## Task 6: No picture for an asset in the PixiJS renderer and the Godot renderer

Files: `renderer-pixi`: `src/renderer.test.ts`; `renderer-godot`: `godot/tests/test_renderer.gd`, `godot/tests/test_views.gd`

Interfaces: consumes `Model.assets` (Task 1) and the field types (Task 2)

- [ ] 6.1 Write tests in `renderer-pixi/src/renderer.test.ts` for each scenario of "The PixiJS renderer draws no asset" of the delta `wishem/renderer-pixi/renderer`. They pass on the code of Task 1 (D9): break the loop of the renderer on purpose so that it reads the components of the assets, show that the test of the asset fails, restore the code, and give the failing run in the report. Verify `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-renderer-pixi`.
- [ ] 6.2 Write GDScript tests in `test_renderer.gd` and `test_views.gd` for each scenario of "The Godot renderer draws no asset" of the delta `wishem/renderer-godot/renderer`, in the same way: break `renderer.gd` on purpose, show the failure, and restore it. Verify `test:godot` passes for `@thrashplay/wishem-renderer-godot` (Docker; the runner removes its container on a pass and on a failure).

## Task 7: The construct manager sends the changes of the assets

Files: `construct-manager`: `src/product-changes.ts`, `src/product-changes.test.ts`, `src/construct-manager.test.ts`, `README.md` (the phases of `productChanges`)

Interfaces: consumes `add-asset`, `remove-asset`, `set-asset-enabled`, and `storeInputs` (Task 3); produces the phases of `productChanges` of D12

- [ ] 7.1 Write failing tests in `product-changes.test.ts` for each scenario of "The inputs of a change of the assets are accepted in order" and the new scenarios of the modified "A change that cannot keep the live values replaces the model" of the delta `wishem/workbench/construct-manager`: for each test, apply the inputs that `productChanges` gives to a store that holds the model `before`, check that the store accepts each one, and that its part is equal to the model `after`. Then change `product-changes.ts` (D12). Verify the tests pass, and each test of `main` in the file still passes.
- [ ] 7.2 Write failing tests in `construct-manager.test.ts` (with `inProcessLauncher`) for each scenario of "The construct manager sends each change of the assets" and the scenario "A disabled asset" of the modified "The construct manager sends each change of a flag enabled": the source `construct-manager`, no `store/replace-model`, the live count `25` that stays, and the rewind of the workbench from `H2` to `H1` that gives one `store/set-field` with `H1`. Verify the tests pass.
- [ ] 7.3 Write the phases of D12 in the README of `construct-manager`. Verify `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-construct-manager` (split by file).

## Task 8: add-component and remove-component for an asset

Files: `core`: `src/store.ts`, `src/store.test.ts`, `src/index.ts`, `README.md`

Interfaces: consumes `add-component`, `remove-component`, and `AddComponentPayload` of #874 Task 1; produces `AddComponentPayload` with `asset` (design.md, Interfaces)

- [ ] 8.1 Check that `main` has `add-component` and `remove-component` of #874 in `core/src/store.ts`, and that the branch has `main`. If not, stop and report it (see the rules at the top).
- [ ] 8.2 Write failing tests in `store.test.ts` for each scenario of "An input adds a component to an asset" and "An input removes a component of an asset" of the delta `wishem/core/store`, with the exact problem texts, and a rewind of `remove-component` of a component of an asset whose restored component differs from the current state (the asset has it again at its position). Then change `add-component` and `remove-component` (D8). Verify the tests pass, each test of #874 for an entity still passes, and `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-core`.
- [ ] 8.3 Write `asset` of `add-component` in the README of `core`. Verify `typecheck` passes for `@thrashplay/wishem-construct-manager`, `@thrashplay/wishem-host-nodejs`, and, when it is on `main`, `@thrashplay/wishem-agent`.

## Task 9: The automated test of the test guide

Files: `command`: `src/cli.assets.guide.test.ts` (new)

Interfaces: consumes the behavior of Tasks 1 to 7

- [ ] 9.1 Write `cli.assets.guide.test.ts` with real processes for steps 1 to 11 of "The test guide" of `design.md`: the command `dist/cli.js start` with `--port 0` on a `mkdtemp` folder, a link client of the hub library, the exact lines and problem texts of the guide, the undo of step 6 (the restored use names the first asset, and differs from the use of step 5), the live count `25` of `play` that stays after the new hash, the hand edit with a hash in uppercase, and the keys of each `state.json` after the stop. Keep the margin rule: each wait has its own limit of 6 seconds, the test timeout is 60 seconds, and `afterEach` kills the process group of each command and checks that no process of it stays. Break the write of `assets` in `model-folder-storage.ts` on purpose, show that the test fails, restore it, and give the failing run in the report. Verify `build` and `test` pass for `src/cli.assets.guide.test.ts` of `@thrashplay/wishem-command`.
- [ ] 9.2 Run the test guide of `design.md` by hand one time, with the commands of the guide, and record in the report each result that differs from the guide. Correct the guide in `design.md` to the real results.

## Workflow follow-up

- Run the break-test of each package that the change changes and that other packages depend on (`core`, `host-nodejs`, `construct-manager`) before the final review.
- The final review runs `build typecheck test` with the turbo filters `...@thrashplay/wishem-core` and `...@thrashplay/wishem-host-nodejs`, because each Wishem package depends on `core`.
- Add the changesets of "Package Impact" in `design.md`, one for each distinct change.
- Before the archive, compare each requirement that a delta spec modifies with `openspec/specs/wishem/` of `main` again, because a change that archives first can change it (#843, #844, #845, #874).
- Archive the change after the final review, with the sync of its specs.
