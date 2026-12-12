---
issue: https://github.com/twin-digital/opus/issues/1396
milestone: https://github.com/twin-digital/opus/milestone/52
---

# Proposal

## Why

`util.inspect` cuts a string after 10000 characters. When a task logs an object whose string crosses the cut inside a secret value, the line holds the first characters of the value. The parent mask needs the whole value, so it does not mask that prefix (finding T2-M10 of #1272). The secret store also accepts values that no task can use (#1389), and no test fails when the reader check of a secret name uses a key of `Object.prototype` (#1539).

## What Changes

- The task process shows each string in full in the output of `util.inspect`. `serveTasks` sets `inspect.defaultOptions.maxStringLength` to `Infinity` before it loads a script. The parent mask of each line then finds the whole value. This covers the two entries of a task process: `task-process-entry.ts` of construct-manager and `construct.mjs --tasks` of product-build.
- `secretValueProblem` of host-nodejs is the one rule of a secret value. It refuses a value that is not a string, has fewer than 8 or more than 4096 characters, is not well formed, or has a character in U+0000 to U+001F, U+007F to U+009F, U+2028, or U+2029.
- The parent of the task process uses `secretValueProblem` for the reader check. A reader value of more than 4096 characters now fails the task with `The secret "<name>" has no usable value.`
- A store file that holds a value that the rule refuses is not correct. Each read of that store fails with the reason of the form.
- A new test covers a declared secret name that is a key of `Object.prototype` (`constructor`) and that the reader result does not hold.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/update/task-secrets`: the output lines of a task process show no part of a value when a string crosses the cut of `util.inspect`; the reader check uses the rule of the store; a name of `Object.prototype` that the reader does not give is missing.
- `wishem/host-nodejs/secret-store`: the rule of a value refuses the same values as the reader check of a task.

## Impact

- `nodejs/wishem/construct-manager`: `src/task-process-child.ts`, `src/task-process.ts`, their tests, and the fixture `src/fixtures/tasks/Keyed.ts`.
- `nodejs/wishem/host-nodejs`: `src/secret-store.ts`, `src/secret-store.test.ts`, `README.md`.
- `nodejs/wishem/construct-manager`: `README.md`, section "The secrets of a task and the secret guard".
- `nodejs/wishem/product-build`: a test and a fixture task of `construct.mjs --tasks`. No source change.
- The text of `VALUE_RULE` does not change, so the workbench routes, the panel `Settings`, and their tests keep the same text.
- No new package and no new dependency between packages.
