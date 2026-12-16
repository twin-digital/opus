# Design

## Context

See proposal.md, "Why". The facts below come from a probe on Node.js 26.13.1 and from the code on `main`.

- `util.inspect` cuts a string after `maxStringLength` (default 10000) characters and adds `'... N more characters`. `{ a: 'x'.repeat(9995) + 'fake-key-5f2c' }` gives `...xxxxxfake-'... 8 more characters`. With `inspect.defaultOptions.maxStringLength = Infinity`, the same call gives the whole value. `console.log` and `console.error` of an object, `%o`, `%O`, and `inspect(error)` in `endWith` of `scripts/src/script-errors.ts` all read `inspect.defaultOptions`.
- The parent masks each line of the standard output and the standard error of the task process (`lines` in `construct-manager/src/task-process.ts`). The mask finds only the whole value (and its URL and JSON forms).
- Two entries start a task process. `construct-manager/src/task-process-entry.ts` and `product-build/src/run/construct.ts` (`--tasks`, function `serveTaskProcess`). Both call `serveTasks` of `construct-manager/src/task-process-child.ts` before a script loads.
- The reader check is `isUsableValue` in `construct-manager/src/task-process.ts`, with the local constants `MIN_SECRET_LENGTH` and `UNUSABLE_CHARACTER`. The store rule is `secretValueProblem` in `host-nodejs/src/secret-store.ts`. The store uses it for `set` and for each value of the file at each read. `workbench-app/scripts/secret-routes.ts` uses it for the route PUT. construct-manager depends on host-nodejs.
- The cut of 500 characters of an asynchronous error line masks before the cut (`safeText` in `scripts/src/script-errors.ts`). This change keeps it.

## Goals / Non-Goals

**Goals:**

- No line of a task process holds a part of a value because of the cut of `util.inspect`.
- One rule of a secret value for the store and for the reader check of a task.
- A test fails when the reader check reads a name from `Object.prototype`.

**Non-Goals:**

- A value whose own characters `util.inspect` escapes (for example a `'` in a string that holds `'`, `"`, and `` ` ``). Bug #2090 holds it. See "Risks / Trade-offs".
- A cut of a long line in the parent after the mask.
- A change of the text of `VALUE_RULE`.

## Decisions

### D1: serveTasks turns off the string cut of inspect

The first statement of `serveTasks` after the check of `process.send` is `inspect.defaultOptions.maxStringLength = Infinity` (`import { inspect } from 'node:util'`). The doc comment of `serveTasks` gets one sentence: the process shows each string in full in the output of `util.inspect`, so that the parent can mask each value.

- One place covers both entries, because each entry calls `serveTasks` before it loads a script or gets a value.
- The parent mask does not change.
- A mask in the task process before the cut is not possible: `console` calls `inspect` inside Node.js, and the text gets to the stream already cut.
- Rejected: a line in each entry. Two places can differ, and a third entry can forget it.
- A script can set `maxStringLength` again. The limit of the context does not cover code that attacks (requirement "The limit of the context does not cover code that attacks" of `wishem/update/task-secrets`).

### D2: secretValueProblem is the one rule of a value

`secretValueProblem` in `host-nodejs/src/secret-store.ts` refuses a value that:

- is not a string,
- has fewer than 8 (`MIN_VALUE_LENGTH`) or more than 4096 (`MAX_VALUE_LENGTH`) characters,
- is not well formed (`!value.isWellFormed()`),
- has a character in `/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/`.

Its doc comment names each refused class. `construct-manager/src/task-process.ts` imports `secretValueProblem` from `@thrashplay/wishem-host-nodejs/secret-store`. `isUsableValue` becomes `(value: unknown): boolean => secretValueProblem(value) === undefined`. Remove `MIN_SECRET_LENGTH` and `UNUSABLE_CHARACTER` from `task-process.ts`.

- The reader check now refuses a value of more than 4096 characters. The production reader (`userSecretReader`) reads the store, which never gives such a value. Only a test reader can.
- The read of the store file uses the same function, so a file that holds a refused value is not correct (reason `the form is not { "version": 1, "secrets": { ... } }`). A person corrects the file. The error text holds no value.
- Rejected: a new shared module of constants in host-nodejs. The existing export is the rule, and the workbench route already uses it.
- Rejected: the rule in `@thrashplay/wishem-core` beside `secretNameProblem`. That moves an export that the workbench and the README name, for no gain in this change.

### D3: The text of VALUE_RULE stays

`VALUE_RULE` stays `A secret value has 8 to 4096 characters and no line break or control character.` U+0080 to U+009F are control characters. U+2028 and U+2029 are line breaks. A lone surrogate is the one new class that the text does not name. A person cannot type it in the field of the panel. The panel `Settings`, the route tests, the fake of the workbench, the style guide specimen, and `tests/secrets.guide.spec.ts` show this text, so a new text changes the screenshots and the UI tests for no gain.

### D4: The README of host-nodejs

In `host-nodejs/README.md`, section "The secret store", the sentence of the value becomes: `A value is a well-formed string of 8 to 4096 characters, with no character in U+0000 to U+001F, U+007F to U+009F, U+2028, or U+2029, and the store does not trim it.` Add: `A file that holds a value that the rule refuses is not correct.` Add: `The task process of construct-manager uses the same rule for the values that a reader gives.`

## Interfaces

No signature changes. The owner of each item is in the comment.

```ts
// @thrashplay/wishem-host-nodejs/secret-store (unchanged signature, wider rule)
export const secretValueProblem: (value: unknown) => string | undefined

// @thrashplay/wishem-construct-manager/task-process (unchanged signature)
export const serveTasks: (load: (digest: string) => Promise<ScriptSet>, guard?: Pick<SecretGuard, 'add'>) => void
```

## Package Impact

| Package                                  | Published or private | Bump  | Why                                                                 |
| ---------------------------------------- | -------------------- | ----- | ------------------------------------------------------------------- |
| `@thrashplay/wishem-construct-manager`   | private              | patch | D1: no part of a value shows when a string crosses the inspect cut. |
| `@thrashplay/wishem-host-nodejs`         | private              | patch | D2: the store refuses each value that no task can use.              |
| `@thrashplay/wishem-construct-manager`   | private              | patch | D2: the reader check uses the rule of the store.                    |
| dependents of construct-manager (Task 1) | private              | patch | D1 changes the output of each task process that they start.         |
| dependents of the value rule (Task 2)    | private              | patch | D2 changes which values the store and the reader check accept.      |

The dependents are `@thrashplay/wishem`, `@thrashplay/wishem-agent`, `@thrashplay/wishem-bench`, `@thrashplay/wishem-command`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-workbench-app`. Task 3 changes only a test and has no changeset.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code. Task 3 tests code that is correct: show the failing run with `held` changed to `values[name]`, then restore the code.
- A test of the task process uses `setup` of `describe('the secret guard of a task process')` in `construct-manager/src/task-process.secrets.test.ts`, with a new task type in the fixture `src/fixtures/tasks/Keyed.ts`. It waits for a line with `lineOf` (each wait has its own limit through `within`), and it checks `lines.join('\n')`.
- The check "no prefix of the value" is: the text does not hold `'x'.repeat(20) + KEY.slice(0, 2)`. Before D1, the line ends in `x` characters and a prefix of the key, so the check fails.
- A test of the store uses the fixtures of `host-nodejs/src/secret-store.test.ts` and the constant `VALUE_RULE` of that file.

## The test guide

The expected results are the results after the change. Each step uses the repository root as the working folder and Node.js 26. Each step is also an automated test. Run each command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/task-process.secrets.test.ts -t "inspect cut"`. Result: the two tests of `describe('the inspect cut (L)')` pass: "masks a value in a logged object whose string crosses the inspect cut" and "masks a value in a long property of a logged error".
2. Run `pnpm --filter @thrashplay/wishem-product-build exec vitest run src/run/construct.tasks.test.ts`. Result: the test "writes the whole value of a logged object whose string crosses the inspect cut" passes.
3. Run `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/secret-store.test.ts`. Result: each test passes, also a test for each refused class of `secretValueProblem` and the tests of `set` and of the read of the store.
4. Run `pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/task-process.secrets.test.ts -t "the read of the store"`. Result: the tests of the 4097-character value, of U+2028, of a value that is not a string, and of the name `constructor` pass.

The tests of steps 1 and 2 start processes. Their limits follow the margin rule: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and no process stays after a pass or a failure (the `afterEach` of each file). They need no hold point: each waits for a line, with its own limit. Expected times: a test of `task-process.secrets.test.ts` takes about 3 s (limits: `WAIT_MS` 20 s, `TEST_MS` 90 s); the test of `construct.tasks.test.ts` takes about 3 s (limits: `LINE_MS` 10 s, `TEST_MS` 40 s). The limit of each wait is more than 3 times the expected time. Run each of them 5 times: 3 plain, 2 under load.

## Risks / Trade-offs

- [A task logs a string of many megabytes, and the line is long] → The line goes through the mask and to the terminal in full. The cut of `util.inspect` never protected the terminal from a long `console.log` of a plain string.
- [A store file that a person wrote by hand holds a value with U+0080 to U+009F, U+2028, U+2029, or a lone surrogate] → Each read of the store fails with the form reason, and no task with a secret runs until the person corrects the file. No task could use such a value before this change, so no working setup breaks.
- [`util.inspect` escapes a `'` in a value when the string holds `'`, `"`, and `` ` ``, and the escaped form does not match the mask] → Not in this change. Bug #2090 holds it. This change does not fix it: Task 2 keeps `'`, `"`, and `` ` `` valid, and #2090 decides between a mask of the escaped form and a rule that refuses the combination.

## Migration Plan

No migration. A store file with only values that the earlier rule and the new rule both accept reads the same.
