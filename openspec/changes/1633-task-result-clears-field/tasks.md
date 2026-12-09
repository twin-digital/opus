# Tasks

Task 2 needs Task 1. Task 3 needs Tasks 1 and 2.

Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The changesets follow `~/.claude/rules/changesets.md`.

## Task 1: A task result clears a field with undefined

Read: "Context", D1, D2, D3, "Interfaces", "Failure Modes", "Package Impact"; spec wishem/update/tasks "A task result clears a field with undefined", "A task result with null where a prop value goes fails the task".

Files: `nodejs/wishem/update/src/run-task.ts`, `nodejs/wishem/update/src/run-task.test.ts`, `nodejs/wishem/update/src/task-result.ts`, `nodejs/wishem/update/src/update.ts`, `nodejs/wishem/update/src/tasks.result.test.ts`, `nodejs/wishem/update/src/tasks.replay.test.ts`, `nodejs/wishem/update/README.md`, `.changeset/1633-01-task-result-clears-field.md`, `.changeset/1633-03-update-dependents.md`
Interfaces: produces `WriteResultOptions.clearNull`; `runTask` gives `null` at the two places of D1 (Task 2 relies on the clear through `through`).

- [ ] 1.1 Write failing tests in `run-task.test.ts`: `{ image: undefined }` gives `{ result: { image: null } }`; `{ through: { target: { prompt: undefined } } }` gives `null` there; the object of the script is not changed; a `null` of the script at each place gives the two error texts of D2; `undefined` in `newAssets` and in a list item still gives `The task gives a value that is not JSON data.` Write failing tests in `tasks.result.test.ts` for each scenario of the two ADDED requirements of `wishem/update/tasks` (own prop, through, no value, `made`), and one for a pure handler that returns `null` (still `not a prop value`). Write one failing test in `tasks.replay.test.ts`: the rewind and the replay of a clear, with a history in which the restored value differs from the current value. Verify they fail.
- [ ] 1.2 Implement D1 and D2 in `checkResult` of `run-task.ts`, and D3 in `task-result.ts` and the task call of `update.ts`. Verify the tests of 1.1 pass with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-update test`.
- [ ] 1.3 In the `runTask` paragraph of `update/README.md`, replace the last two sentences ("A JSON copy does not keep ..." and "A task cannot clear a field with `undefined`.") with the rule of D1 and D2. Verify with `grep -n "cannot clear" nodejs/wishem/update/README.md` (no match).
- [ ] 1.4 Add the changesets `1633-01` (update, minor, with the replay note of "Risks / Trade-offs") and `1633-03` (each dependent of "Package Impact", patch; check the list with `pnpm ls -r --depth -1 --filter "...@thrashplay/wishem-update"`). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-update --filter @thrashplay/wishem-construct-manager` passes.

## Task 2: The select step Latest clears stale fields

Read: D4, "Package Impact"; spec wishem/agent/guide "The topic generators gives the select step latest", "The select step latest clears each shared field that it does not write", "The topic tasks gives the clear of a field".

Files: `nodejs/wishem/agent/guide/generators.md`, `nodejs/wishem/agent/guide/tasks.md`, `nodejs/wishem/agent/src/guide-generators.test.ts`, `nodejs/wishem/agent/src/guide-check.test.ts`, `nodejs/wishem/agent/src/guide-topics.test.ts`, `.changeset/1633-02-latest-clears-fields.md`
Interfaces: consumes the clear of Task 1; produces the `ts` block of `## The select step` (Task 3 runs it through `topicCalls`).

- [ ] 2.1 Write failing tests: the scenario "The push of the select step" with the new words (line 155 of `guide-generators.test.ts`), the scenario "A shared number field and boolean field" (a candidate with no value of a name of `PUSHED` gives `undefined` for it in `through.target`), and the scenario "The clear in the topic tasks". Change the test 'leaves out a field with no value' to 'gives undefined for a field with no value', with `{ bytes: 'sha256-a', prompt: undefined, width: undefined }`. Change 'pushes only bytes for a candidate with other bytes' to expect `{ bytes: 'sha256-a', width: undefined }`. Keep `toStrictEqual`, so that the key with the value `undefined` is checked. Verify they fail.
- [ ] 2.2 Change `generators.md` (the rule of line 28, the text and the code of "## The select step") and `tasks.md` as D4 says. Verify that the tests of 2.1, `guide-examples.test.ts`, `guide-topics.test.ts`, `guide.test.ts`, and `src/topic-calls.test.ts` of `workbench-app` pass.
- [ ] 2.3 Add changeset `1633-02` (agent, minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent` passes.

## Task 3: The guide test of the generators checks the clear

Read: "The test guide", "Examples"; spec wishem/agent/guide "The example of the topic generators runs in the workbench".

Files: `nodejs/wishem/workbench-app/src/start.generators.guide.test.ts`, `nodejs/wishem/workbench-app/README.md`

- [ ] 3.1 Change steps 7, 8, and 9 of `start.generators.guide.test.ts` as "The test guide" says (the product image has no `prompt`; the count of `latestLines('cleared')` for the product image grows by 1, then by 0), and the comment of `addItem`. Step 9 expects `[H2, undefined]`. Change the comments at lines 479 and 491. Change the words of the paragraph of the test in `workbench-app/README.md`. Break `D4` on purpose (restore the filter of `shared`), show that the test fails at step 7, and restore it. Verify the test passes 5 times: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`.
- [ ] 3.2 Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app typecheck` and `lint` pass.
