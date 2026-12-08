# Tasks

Start the apply after #974 is merged: merge `main` into this branch first, so that `agent/guide/generators.md` has the select step `Latest`, and `workbench-app/src/start.generators.guide.test.ts` has the batch.

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout; each test that starts a process or a server closes it, also on a failure, and leaves no process behind. A test of a rewind uses a history in which each restored value differs from the current value. Each new or changed test with real processes runs 5 times before the review: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`; the report gives the result line of each run. A test with real processes written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The tests run on Node.js 26; a run on Node.js 24 is reported as "not run: not installed". No test uses the ports 4771 to 4773 or a port of `nodejs/wishem/docs/flow/ports.md`. No key value is printed or copied, except the fake key `fake-key-5f2c`.

Task 2 needs Task 1. Task 3 needs Tasks 1 and 2.

## Task 1: The lookup assetComponent

Read: "Context", D1, "Interfaces", "Package Impact"; spec wishem/scripts/script-contract "The context gives a component of an asset".

Files: `nodejs/wishem/scripts/src/types.ts`, `nodejs/wishem/scripts/src/lookups.ts`, `nodejs/wishem/scripts/src/lookups.test.ts`, `nodejs/wishem/scripts/src/index.ts`, `nodejs/wishem/scripts/README.md`, `nodejs/wishem/update/src/run-task.ts`, `nodejs/wishem/update/src/run-task.test.ts`, `nodejs/wishem/update/src/update.test.ts`, `nodejs/wishem/update/README.md`, `nodejs/wishem/agent/guide/tasks.md`, `.changeset/1615-01-asset-lookup.md`
Interfaces: produces `Lookups.assetComponent(asset, componentType): AssetComponentInfo | undefined` and the type `AssetComponentInfo` (Task 2 uses them in the topic blocks).

- [ ] 1.1 Write failing tests in `lookups.test.ts`: each scenario of the requirement (the frozen result and `fields`, a field with no value, no asset, a disabled asset, no enabled component of the type, two fields of one label, an asset of a different model by a model with no such asset). Write one failing test in `run-task.test.ts`: a task reads the `Image` of an asset of its workbench model with `assetComponent`. Write one failing test in `update.test.ts`: a pure `changed` handler reads `assetComponent` and gets the frozen result. Verify they fail.
- [ ] 1.2 Implement D1 in `lookups.ts` and `types.ts`, and export the type from `index.ts`. Verify that the test of 1.1 in `run-task.test.ts` still fails, for the missing member of the task context.
- [ ] 1.3 Add `assetComponent: (asset, componentType) => lookups.assetComponent(asset, componentType)` to the task context in `run-task.ts`. Add `assetComponent` to the list of the context in the `runTask` paragraph of `update/README.md`, and to the list of lookups in `agent/guide/tasks.md`. Verify the tests of 1.1 and each other test of `scripts` and `update` pass.
- [ ] 1.4 Add the lookup to the list of lookups of `scripts/README.md`. Add changeset `1615-01` (see "Package Impact"). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-scripts` passes.

## Task 2: The select step pushes each shared field

Read: D2, D3, D4, D5, "Other work and open bugs"; spec wishem/agent/guide (all).

Files: `nodejs/wishem/agent/guide/generators.md`, `nodejs/wishem/agent/guide/script-api.md`, `nodejs/wishem/agent/src/guide-generators.test.ts`, `nodejs/wishem/agent/src/guide-check.test.ts`, `nodejs/wishem/agent/src/guide-asset-lookup.test.ts`, `.changeset/1615-02-topic-push-fields.md`
Interfaces: consumes `assetComponent` of Task 1; produces the calls 1, 2, and 4 with the field `prompt`, and the `ts` blocks of `## The script` and `## The select step` (Task 3 runs them through `topicCalls`).

- [ ] 2.1 Write failing tests: each scenario of the delta of `wishem/agent/guide` that a reader of the text checks (the words of the pattern, the push of the select step, the prompt in the types of the example, the words of the lookup in `script-api`, the wish of `Latest`); the `guide-check.test.ts` fixtures with the fields of D2, and the copy of the select block that pushes `prompt: 1`. Verify they fail.
- [ ] 2.2 Change `generators.md` (D2, D3, D4) and `script-api.md` (D4). Each new `ct_`/`fld_` value has its comment `// <path> of call <n>`. Verify that the tests of 2.1, `guide-examples.test.ts`, `guide-topics.test.ts`, and `guide.test.ts` pass, and that `src/topic-calls.test.ts` of `workbench-app` passes.
- [ ] 2.3 Add changeset `1615-02` (see "Package Impact"). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-agent` passes.

## Task 3: The example pushes the prompt in the workbench

Read: "The test guide", D2, D3; spec wishem/agent/guide "The example of the topic generators runs in the workbench".

Files: `nodejs/wishem/workbench-app/src/start.generators.guide.test.ts`, `nodejs/wishem/workbench-app/README.md` (the section "Test the generator example"), `.changeset/1615-03-generator-prompt-test.md`
Interfaces: consumes the topic of Task 2 through `topicCalls`.

- [ ] 3.1 Change `start.generators.guide.test.ts` to each scenario of the requirement "The example of the topic generators runs in the workbench": the prompt of the product image after each `generate` and each hand edit, the item with no candidate, the candidate with other bytes, and the prompt of the rewound state (PNG 6, `a small blue fox`), with the limits of "The test guide" (test timeout 360 s). Use no API that Node.js 24 does not have. Break D3 on purpose twice, and restore it after each break. First, remove the condition `image?.fields.bytes === item.image`, and give the failing run (the step of the mode `other` fails on `a small blue fox`). Second, push `bytes` only, and give the failing run. Verify it passes, and give the 5 runs.
- [ ] 3.2 Do steps 1 to 14 of "The test guide" by hand, and write the real result of each step in the report.
- [ ] 3.3 Add the prompt and the item with no candidate to the section "Test the generator example" of `workbench-app/README.md`. Check that the architecture document needs no change with `node nodejs/wishem/docs/architecture/render.mjs --check`. Add changeset `1615-03` (see "Package Impact"). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-agent --filter ...@thrashplay/wishem-workbench-app` passes.

## Workflow follow-up

- Run the gate before the final review, then the final review, the archive, and `superpowers:finishing-a-development-branch`.
- Before the archive, compare each MODIFIED requirement with the main spec, which #974, #1258, and #975 can change first.
- The PR body and the final report say that the Node.js 24 run was not done.
