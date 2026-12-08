# Tasks

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout; each test that starts a process or a server closes it, also on a failure, and leaves no process behind. A test of a rewind uses a history in which each restored value differs from the current value. Each new or changed test with real processes runs 5 times before the review: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`; the report gives the result line of each run. A test with real processes written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The tests run on Node.js 26; step 10 of "The test guide" also runs on Node.js 24. No test uses the ports 4771 to 4773 or a port of `nodejs/wishem/docs/flow/ports.md`. No key value is printed or copied, except the fake key `fake-key-5f2c`.

Task 2 needs Task 1. Task 3 needs Tasks 1 and 2.

## Task 1: The topic generators and its checks

Read: D1, D2, D3, D4, D5, D7, D8, D9, "Other work and open bugs"; spec wishem/agent/guide (all).

Files: `nodejs/wishem/agent/guide/generators.md` (new), `src/guide-generators.test.ts` (new), `src/guide-check.test.ts`, `src/guide-topics.test.ts`, `src/guide-pixellab.test.ts`, `src/system-prompt.test.ts`, `prompt/system.md`, `nodejs/wishem/agent/README.md`, `nodejs/wishem/workbench-app/src/call-tools.guide.test.ts`, and each other test of a dependent of agent that lists the topic names; `nodejs/wishem/docs/glossary.md`; `.changeset/1258-01-topic-generators.md`, `.changeset/1258-02-prompt-generators.md`
Interfaces: produces the sections `## The calls`, the `ts` block, and the `tsx` block of `generators.md`, with the placeholders and the ID comments of D3 and D5 (Task 2 reads them).

- [x] 1.1 Write failing tests: each scenario of the ADDED requirements of the delta of `wishem/agent/guide` that a test of `agent` can check (the words of the pattern, the order and the tools of the calls, the sidecar secret, the code placeholders, `wish` of 1 to 20000 characters, the panel rule, the system prompt line); the two `guide-check.test.ts` entries of D9 and the test with no secret; the new topic list and error text in `guide-topics.test.ts` and `guide-pixellab.test.ts` (the MODIFIED requirements); the topic list of `call-tools.guide.test.ts` and of each other test that lists the topic names (`generators` after `assets`). Verify they fail.
- [x] 1.2 Write `generators.md` (D1 to D5, D7, D8) and the line of `prompt/system.md`. Each `ct_`/`fld_` value of the `ts` and `tsx` blocks has its comment `// <path> of call <n>`. Verify that the tests of 1.1, `guide-examples.test.ts`, and `guide.test.ts` pass.
- [x] 1.3 Add the row `generators` to the table of `agent/README.md` (the count of topics on `main` plus one). Add **Generator**, **Candidate**, and **Generation component** to `docs/glossary.md` (**Agreed**, the owner, 2026-11-29, #954). Add changesets `1258-01` (agent minor) and `1258-02` (agent patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-agent` passes.

## Task 2: The calls of a topic in call-tools

Read: D5, D6, "Interfaces", "Examples"; spec wishem/workbench/start (all).

Files: `nodejs/wishem/workbench-app/src/test/call-references.ts`, `src/test/call-references.test.ts` (new or existing), `scripts/topic-calls.ts` (new), `src/topic-calls.test.ts` (new), `scripts/call-tools.ts`, `src/call-tools.test.ts`, `nodejs/wishem/workbench-app/README.md`; `.changeset/1258-03-call-tools-topic.md`, `.changeset/1258-04-inner-references.md`
Interfaces: consumes `generators.md` of Task 1 and `readGuideTopic` of `@thrashplay/wishem-agent`; produces `topicCalls(text, service): ToolCall[]`, `TopicCallsError`, and `{{$n.path}}` in `resolveArguments`.

- [x] 2.1 Write failing tests: `{{$n.path}}` inside a text (a string value, a number value as JSON, two parts in one text, a part that does not resolve gives `UnresolvedReference` with the call and the field); `topicCalls` of the real topic `generators` gives 7 calls in the order of D5, with `$n.path` for each placeholder (also a key of `fields`), the service of the argument, and code with `{{$n.path}}` in place of each ID; each `TopicCallsError` of D6; `call-tools.ts` refuses `--topic assets`, `--topic` with `--calls`, and `--topic` with no `--service`, with one line and exit code 1, and starts no workbench. Verify they fail.
- [x] 2.2 Implement D6. Verify the tests pass, and that the tests of `start.task-wish.guide.test.ts` and `start.task-tools.guide.test.ts` that use `resolveArguments` still pass.
- [x] 2.3 Document `--topic`, `--service`, and `{{$n.path}}` in the section of `call-tools.ts` of `workbench-app/README.md`. Add changesets `1258-03` and `1258-04` (workbench-app patch each). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 3: The example runs in the workbench

Read: test guide, D2, D3, D5, D6, "Package Impact"; spec wishem/agent/guide "The example of the topic generators runs in the workbench" and "The example of the topic generators follows the rule of the stored wish".

Files: `nodejs/wishem/workbench-app/tests/fixtures/generators/` (new: `wb/state.json`, `product/state.json`), `src/start.generators.guide.test.ts` (new), `nodejs/wishem/workbench-app/README.md`; `.changeset/1258-05-dependents.md`
Interfaces: consumes `topicCalls` and `resolveArguments` of Task 2.

- [x] 3.1 Write the fixture and `start.generators.guide.test.ts` of "The test guide": the refused call 5 with no `wish`, the 7 calls, steps 5 to 9 with link inputs, the rewind with restored values that differ, the replay with equal models and no new request, and no key in a file or a line. Use the limits of "The test guide" (test timeout 150 s). Use no API that Node.js 24 does not have (`Uint8Array.fromBase64`, `toBase64`, `Temporal`). Break the push on purpose once (for example `through` in the `ts` block) and give the failing run, then restore it. Verify it passes, and give the 5 runs.
- [x] 3.2 Do steps 1 to 10 of "The test guide" by hand, and write the real result of each step in the report.
- [x] 3.3 Add a section "Test the generator example" to `workbench-app/README.md` that names the fixture and the test. Check that the architecture document needs no change with `node nodejs/wishem/docs/architecture/render.mjs --check`. Add changeset `1258-05` (patch for `@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, and `@thrashplay/wishem-three-renderers`). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-agent --filter ...@thrashplay/wishem-workbench-app` passes.

## Workflow follow-up

- Run the gate before the final review, then the final review, the archive, and `superpowers:finishing-a-development-branch`.
- Before the archive, compare each MODIFIED requirement with the main spec. PR #1566 can modify the topic list first. This includes the requirement "guide with no argument gives the list of topics".
- The PR body and the final report give the Node.js 24.23.0 run: 5 test files of `workbench-app` (48 tests, with `start.generators.guide.test.ts`) and 5 test files of `agent` (164 tests) passed.
