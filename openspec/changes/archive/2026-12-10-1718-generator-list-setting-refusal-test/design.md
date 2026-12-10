# Design

## Context

See proposal.md, "Why". The test `nodejs/wishem/workbench-app/src/start.generators.guide.test.ts` runs the calls of the topic `generators` against a real workbench and the fake image service. It reads the script from `nodejs/wishem/agent/guide/generators.md` through `readGuideTopic('generators')`. The script does these checks in this order before the first request:

```ts
if (!Number.isInteger(batch) || batch < 1 || batch > 8) {
  throw new Error('The batch size is not an integer from 1 to 8.')
}
if (list !== 'this batch' && list !== 'all') {
  throw new Error('The list setting is not "this batch" or "all".')
}
```

The field `list` has the type `string`. So `some` is a value that a field write accepts.

At the end of step 12 (the rewind, the replay, and `requests(8)`), the batch size is 2, the list setting is `this batch`, and 8 requests are in the log of the service. Step 11 records `startedBefore`. Step 13 sets the batch size to 9 and expects `startedTasks()` to have the length `startedBefore + 1`.

## Goals / Non-Goals

**Goals:**

- A step that fails when the list check is not in the script.

**Non-Goals:**

- No change to the script, the guide text, or `guide-generators.test.ts`.
- No new test file and no new test case. The step goes in the one test of the file.

## Decisions

### D1: The place of the step

The step goes after step 12 and before step 13. Its comment is `// Step 12b: a list setting that is not valid fails before a request, and writes nothing.` Step 13 keeps its number.

The step cannot go after step 13. Step 13 leaves the batch size 9, and the script checks the batch size first. So a list check after step 13 gets the batch error.

### D2: The steps and the checks

1. Move the definition of `state` (the generator fields, the `Latest` fields, the product, and the store asset ids) from step 13 to the start of step 12b. Step 13 uses the same function.
2. `await setField(G, F_LIST, 'some')`.
3. `const before = state()` (a new name, for example `beforeList`, because step 13 declares `before`).
4. Call `generate` with the end `failed: <LIST_NOT_VALID>` and the run count 1. The new constant `LIST_NOT_VALID = 'The list setting is not "this batch" or "all".'` goes next to `BATCH_NOT_VALID`. The run count is 1: this is the first `failed: <list text>` line of the terminal.
5. `expect(entryOf(G)).toMatchObject({ status: 'failed', error: LIST_NOT_VALID })`.
6. `expect(state()).toEqual(beforeList)` and `requests(8)`.
7. `await setField(G, F_LIST, 'this batch')` and `expect(fieldsOf(G)[F_LIST]).toBe('this batch')`. Step 13 then has a valid list setting, so the batch size is the one value that is not valid in step 13.

### D3: The count of the started tasks

The step starts one more task. Step 13 expects `startedTasks()` to have the length `startedBefore + 2`. Its comment changes to: the two `generate` after the rewinds (the list setting `some` and the batch size 9) are the tasks that started after them.

### D4: The time limits

The step adds 2 field writes of 4 s and 1 failed `generate` of 8 s. In the header comment of the file: 12 field writes (not 10), 3 failed `generate` (not 2), and the sum 334 s (not 318). The test timeout stays 360 s.

## Rules of the tests

- The implementer shows the failing run before the commit: remove the `if (list ...)` block from the `ts` block of `nodejs/wishem/agent/guide/generators.md`, run the test, and record the failure (expected: `timeout: generate`, because the task ends `ended` and the service logs more requests). Then put the block back. `git diff nodejs/wishem/agent` is empty at the commit.
- Run the test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.generators.guide.test.ts`. The test starts real processes. It is not a `test:ui` test and runs no Playwright.
- Run the test 5 times: 3 plain runs with the command above, and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.generators.guide.test.ts`. Report the result line of each run.

## Package Impact

| Package                              | Published | Bump  | Why                                            |
| ------------------------------------ | --------- | ----- | ---------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | private   | patch | A test file only. No behavior changes.         |
| `@thrashplay/wishem`                 | private   | patch | Depends on `@thrashplay/wishem-workbench-app`. |
| `@thrashplay/wishem-docs-check`      | private   | patch | Depends on `@thrashplay/wishem-workbench-app`. |
| `@thrashplay/wishem-three-renderers` | private   | patch | Depends on `@thrashplay/wishem-workbench-app`. |

The change has one changeset for the four packages. `review-gate.mjs` refuses an empty changeset for a change to a file of a package.

## Risks / Trade-offs

- [The step adds about 16 s to the worst case of a slow test] → The sum 334 s stays below the timeout 360 s.
- [A later reorder of the two checks of the script] → Step 12b sets a valid batch size and step 13 sets a valid list setting, so each step gets its own error in each order.
