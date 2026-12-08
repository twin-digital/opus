# Tasks

Start the apply after #1258 is merged: merge `main` into this branch first, so that `agent/guide/generators.md`, `workbench-app/scripts/topic-calls.ts`, the fixture `tests/fixtures/generators/`, and `src/start.generators.guide.test.ts` exist.

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout; each test that starts a process or a server closes it, also on a failure, and leaves no process behind. A test of a rewind uses a history in which each restored value differs from the current value. Each new or changed test with real processes runs 5 times before the review: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`; the report gives the result line of each run. A test with real processes written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The tests run on Node.js 26; a run on Node.js 24 is reported as "not run: not installed". No test uses the ports 4771 to 4773 or a port of `nodejs/wishem/docs/flow/ports.md`. No key value is printed or copied, except the fake key `fake-key-5f2c`.

Task 2 needs Task 1. Task 3 needs Tasks 1 and 2.

## Task 1: The topic generators gets the batch, the list setting, and the select step

Read: D1, D2, D3, D4, D5, D7, "Other work and open bugs"; spec wishem/agent/guide (all).

Files: `nodejs/wishem/agent/guide/generators.md`, `nodejs/wishem/agent/src/guide-generators.test.ts`, `nodejs/wishem/agent/src/guide-check.test.ts`, `nodejs/wishem/docs/glossary.md`, `.changeset/974-01-topic-generators-batch.md`
Interfaces: produces the sections `## The calls`, `## The script`, `## The view`, and `## The select step` of `generators.md`, with the placeholders of D5 and the ID comments with the call numbers of D5 (Task 2 reads them).

- [x] 1.1 Write failing tests: each scenario of the delta of `wishem/agent/guide` that a test of `agent` can check (the words of the pattern, of the batch and the list, and of the select step; the 10 calls in order; the placeholders and their sections; the batch of the example; the two `wish` values of D4; the rule of a wish with no selection; the text of an empty list); the three `guide-check.test.ts` entries of D7 and the copy that pushes `images: 'x'`. Verify they fail.
- [x] 1.2 Change `generators.md` (D1 to D5). Add the link to the topic `image-filters` only when `agent/guide/image-filters.md` exists after the merge of `main`. If it does not exist, the change that merges second adds the link. Each `ct_`/`fld_` value of each block has its comment `// <path> of call <n>` with the call numbers of D5. Verify that the tests of 1.1, `guide-examples.test.ts`, `guide-topics.test.ts`, and `guide.test.ts` pass.
- [x] 1.3 Add **Batch size**, **List setting**, and **Select step** to `docs/glossary.md` (**Agreed**, the owner, 2026-11-29, #492). Add changeset `974-01` (agent minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-agent` passes.

## Task 2: A placeholder of topicCalls names the section of its block

Read: D5, D6, "Examples"; spec wishem/workbench/start (all).

Files: `nodejs/wishem/workbench-app/scripts/topic-calls.ts`, `nodejs/wishem/workbench-app/src/topic-calls.test.ts`, `nodejs/wishem/workbench-app/src/call-tools.test.ts`, `nodejs/wishem/workbench-app/README.md`, `.changeset/974-02-topic-calls-sections.md`
Interfaces: consumes `generators.md` of Task 1; keeps `topicCalls(text, service): ToolCall[]` and `TopicCallsError`.

- [x] 2.1 Write failing tests: `topicCalls` of the real topic `generators` gives 10 calls in the order of D5, with the block of each named section in place of its placeholder and `{{$n.path}}` in place of each ID; a topic text with a placeholder of a missing section, and one with a section that has no block of that language, each throw `TopicCallsError` with the text of D6; `call-tools.ts` with such a topic prints one line and stops with exit code 1. Verify they fail.
- [x] 2.2 Implement D6. Verify the tests pass, and that each other test of `topic-calls.test.ts` and `call-tools.test.ts` passes.
- [x] 2.3 Change the text of the placeholders in the section of `call-tools.ts` of `workbench-app/README.md`. Add changeset `974-02` (workbench-app patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 3: The example with a batch runs in the workbench

Read: "The test guide", D1, D2, D3, D5; spec wishem/agent/guide "The example of the topic generators runs in the workbench" and "The example of the topic generators follows the rule of the stored wish".

Files: `nodejs/wishem/workbench-app/src/start.generators.guide.test.ts`, `nodejs/wishem/workbench-app/tests/fixtures/generators/` (only when the fixture needs a change), `nodejs/wishem/workbench-app/README.md` (the section "Test the generator example"), `.changeset/974-03-dependents.md`
Interfaces: consumes `topicCalls` of Task 2 and the topic of Task 1.

- [x] 3.1 Change `start.generators.guide.test.ts` to the steps 5 to 15 of "The test guide" (with the dropped items, the `generate` after a hand edit, and the stop and start) and each scenario of the requirement "The example of the topic generators runs in the workbench", with `FAKE_PNG_HASHES` and the limits of "The test guide" (test timeout 360 s). Use no API that Node.js 24 does not have. Break the list setting on purpose once (for example push `all` for `this batch` in the generator block) and give the failing run, then restore it. Verify it passes, and give the 5 runs.
- [x] 3.2 Do steps 1 to 16 of "The test guide" by hand, and write the real result of each step in the report.
- [x] 3.3 Change the section "Test the generator example" of `workbench-app/README.md` (the batch, `Latest`, and the 10 calls). Check that the architecture document needs no change with `node nodejs/wishem/docs/architecture/render.mjs --check`. Add changeset `974-03` (patch for `@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, and `@thrashplay/wishem-three-renderers`). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-agent --filter ...@thrashplay/wishem-workbench-app` passes.

## Workflow follow-up

- Run the gate before the final review, then the final review, the archive, and `superpowers:finishing-a-development-branch`.
- Before the archive, compare each MODIFIED requirement with the main spec, which #1258 and #975 can change first.
- The PR body and the final report say that the Node.js 24 run was not done.
