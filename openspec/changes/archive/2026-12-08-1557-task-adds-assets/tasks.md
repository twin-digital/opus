# Tasks

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout; each test that starts a process or a server closes it, also on a failure, and leaves no process behind. A test of a rewind uses a history in which each restored value differs from the current value. Each new or changed test with real processes runs 5 times before the review: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`; the report gives the result line of each run. A test with real processes written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The tests run on Node.js 26; a run on Node.js 24 is reported as "not run: not installed". No test uses the ports 4771 to 4773 or a port of `nodejs/wishem/docs/flow/ports.md`. No new Godot feature.

Task 2 needs Task 1. Task 3 needs Task 1, and starts after PR #1418 merges: merge `main` into this branch first. Task 4 needs Tasks 1 and 2.

## Task 1: The script contract of a task result with new assets

Read: D2, D3, "The types of scripts", "Migration Plan", "PR #1566"; spec wishem/scripts/script-contract (all).

Files: `nodejs/wishem/scripts/src/types.ts`, `src/task.ts`, `src/sidecar.ts`, `src/index.ts`, `src/index.test.ts`, `src/sidecar.test.ts`, `src/script-types.test.ts`, `src/task.types.test.ts`, `src/types.test.ts`, `nodejs/wishem/scripts/README.md`; `.changeset/1557-01-task-result-types.md`
Interfaces: produces `TaskResult`, `ResultAsset`, `ResultAssetComponent`, `TaskContext.newId`, and `SCRIPT_RESERVED_PROP_NAMES` with `newAssets`.

- [x] 1.1 Write failing tests: the load of a prop map with `newAssets` gives `Color.script.json: the prop map has the reserved name "newAssets"`; the generator gives the reserved-name error for the label `New assets`; the type tests of each scenario of "The types of a task result give new assets" (a task with `newId` and `newAssets` passes; `const result: HandlerResult<Props> = { newAssets: [] }` fails; a new asset with no `components` or with `product: 'yes'` fails; `ScriptContext` has no `newId`; a task of a script with untyped props returns `newAssets`); the root entry exports the three types. Verify they fail.
- [x] 1.2 Implement D2 and the types of D3 (the context type only; `runTask` is Task 2). Search each fixture, sample, and test model for a prop name `newAssets`, and report the result. Verify the tests pass and `no-node-types.test.ts` passes.
- [x] 1.3 Document `TaskResult`, `newId`, and the reserved name in `scripts/README.md`. Add the changeset (`scripts` minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-scripts` passes.

## Task 2: The apply of new assets in the update subsystem

Read: D3, D4, D5, D6, "The signatures of update", "PR #1566"; spec wishem/update/tasks (all); spec wishem/update/update-subsystem (all).

Files: `nodejs/wishem/update/src/part.ts`, `src/task-result.ts`, `src/write-store.ts`, `src/update.ts`, `src/run-task.ts`, `src/run-task.test.ts`, `src/result-keys.test.ts`, `src/tasks.assets.test.ts` (new), `src/tasks.assets.replay.test.ts` (new), `src/write-store.test.ts`, `src/script-writes.ts`, `src/script-writes.test.ts`, `src/through.test.ts`, `nodejs/wishem/update/README.md`; `nodejs/wishem/construct-manager/src/product-changes.test.ts`, `src/script-host/attach.ts`; `nodejs/wishem/bench/src/tick-case.ts`, `src/frame-case.ts`, `src/full-size.test.ts`; `nodejs/wishem/docs/concepts.md`, `docs/glossary.md`; `.changeset/1557-02-task-result-assets.md`
Interfaces: consumes the types of Task 1; produces the `StoreWrite` variant `add-asset`, the option `newAssets` of `writeResult`, and `newId` in the context of `runTask`.

- [x] 2.1 Write failing tests with a hub, a store, and a target store `product`: each scenario of the delta of `wishem/update/tasks` (the order and the references of a result, a candidate, a product asset with `store: 'product'`, the copy of a list value, no event for a new asset, each refusal text, a taken ID in each place, `product: true` in a product construct and in a workbench with no product, `scriptWrites` with an `add-asset` write, the store refusal of the second asset with no write at all and an empty `writes`, a value that is not JSON data, the fault of a pure handler with `newAssets`, `newId` of `runTask`, the rewind between two results with restored values that differ, and a replay in a new hub with equal models and no run). Add a test of `productChanges` for an added asset whose image component holds a hash, with a `set-field` of a kept component in the same diff. Verify they fail.
- [x] 2.2 Implement D3 (`runTask`), D4, and D5, with the narrowing of each reader of `writes`. In `attach.ts`, only skip an `add-asset` write (Task 4 adds its line). In `through.test.ts` and the three `bench` files, narrow on `type`. Verify that the tests and the type check of `update`, `construct-manager`, and `bench` pass.
- [x] 2.3 Document the key `newAssets`, the write `add-asset`, the refusals, and `newId` in `update/README.md` (sections "The writes" and "The tasks"), and that `scriptWrites` gives writes of fields only. In `docs/concepts.md`, add the new assets to the order of a task result (before the own props) and to the section of a chain of tasks. In `docs/glossary.md`, add the new assets to "Task result". Add the changeset (`update` minor, `bench` patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-update` passes.

## Task 3: The check and the guide

Read: D8, D9, "PR #1418", "PR #1566", "Open bugs"; spec wishem/agent/code-check (all); spec wishem/agent/guide (all).

Files: `nodejs/wishem/agent/src/check/default-export.ts`, `src/check/script-cases.test.ts`, `nodejs/wishem/agent/guide/tasks.md`, `guide/script-api.md`, `src/guide-topics.test.ts`, `src/guide-check.test.ts`, `nodejs/wishem/agent/README.md`; `nodejs/wishem/workbench-app/src/task-wish.fixture.test.ts`; `.changeset/1557-03-check-new-assets.md`, `.changeset/1557-04-guide-new-assets.md`
Interfaces: consumes the types of Task 1.

- [x] 3.1 Make sure that PR #1418 is merged, and merge `main` into this branch. Compare the three MODIFIED requirements of the delta of `wishem/agent/guide` with the merged text. Write failing tests: the check of each scenario of `wishem/agent/code-check` (a pure handler with no annotation that returns `newAssets` gives the exact problem; a task with `newAssets` passes); a second fixture of `tasks.md` in `guide-check.test.ts` for the new example; the topic checks of `wishem/agent/guide` (`tasks` names `newAssets`, `product: true`, `newId`, and the product refusal text, and its list of differences names `newAssets`; `script-api` names both reserved names and the topic `tasks`). Verify they fail.
- [x] 3.2 Implement D8 and write the text of D9, with the `ts` example of the new assets after "Example" (it passes `guide-examples.test.ts` with no change of that test). In `guide-topics.test.ts` and `task-wish.fixture.test.ts`, read the first `ts` block only, in place of the check of exactly one block. Verify the tests pass.
- [x] 3.3 Document the problem in `agent/README.md`. Add the two changesets (`agent` minor each). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-agent` passes.

## Task 4: The terminal line and the test guide in the workbench

Read: D7, "The test guide"; spec wishem/workbench/workbench-scripts (all).

Files: `nodejs/wishem/construct-manager/src/script-host/attach.ts`, `src/script-host/attach.test.ts`, `nodejs/wishem/construct-manager/README.md`; `nodejs/wishem/workbench-app/tests/fixtures/task-assets/` (new: `workbench/model`, `workbench/scripts/Generator.ts`, `Generator.script.json`, `workbench/views/Generator.tsx`, `Generator.view.json`), `src/start.task-assets.guide.test.ts` (new), `nodejs/wishem/workbench-app/README.md`; `.changeset/1557-05-asset-line.md`, `.changeset/1557-06-dependents.md`
Interfaces: consumes `add-asset` writes (Task 2) and `newId` (Task 1).

- [x] 4.1 Write a failing test of the line of each scenario of "The terminal shows the assets that a task result adds" in `attach.test.ts`, also no line after `hub/rewind`. Implement D7. Verify it passes.
- [x] 4.2 Write the fixture of "The test guide" and the failing test `start.task-assets.guide.test.ts`: steps 3 to 8 with link inputs, the product construct `play` holds the new product asset, the rewind to the input before the mark of the second `generate` with restored values that differ, the replay in a new hub with `src/test/replay-record.ts` with equal models and the same IDs, the service request count, and no key in the files. Use the limits of "The test guide" (test timeout 130 s). Break the apply of `newAssets` on purpose once and give the failing run, then restore it. Verify it passes, and give the 5 runs.
- [x] 4.3 Do steps 1 to 8 of "The test guide" by hand and write the real result of each step in the report.
- [x] 4.4 Add the line to `construct-manager/README.md` and the table of lines of `workbench-app/README.md`, and a section "Test the new assets of a task" in `workbench-app/README.md` that names the fixture and the test. Check that the architecture document needs no change, and run `node nodejs/wishem/docs/architecture/render.mjs --check`. Add the changesets (`construct-manager` minor; a patch for `workbench-app`, `@thrashplay/wishem`, and `@thrashplay/wishem-command`, `-docs-check`, `-pixi-page`, `-product-build`, `-renderer-godot`, `-renderer-react`, `-sample-product`, `-three-renderers`, and `-workbench`). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-construct-manager --filter ...@thrashplay/wishem-workbench-app` passes.

## Workflow follow-up

- Run the gate before the final review, then the final review, the archive, and `superpowers:finishing-a-development-branch`.
- Before the archive, compare each MODIFIED requirement with the main spec. A different change can modify it first.
