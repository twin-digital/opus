# Design

## Context

See proposal.md, "Why". The facts below come from a probe on Node.js 26.13.1 and from the code on `main`.

- `util.inspect` of a string selects the quote character from the content: `'` when the string holds no `'`, else `"` when it holds no `"`, else `` ` `` when it holds no `` ` ``, else `'` with each `'` escaped as `\'`. It always escapes `\` as `\\`, and it escapes control characters. The quote selection depends only on the string, so the escaped text is the same in an object value, an object key, an array, a `Map`, and an error property.
- Probe results (value, then `inspect(value)`):
  - ``ab'cd"ef`gh`` gives ``'ab\'cd"ef`gh'``.
  - `ab"cd\ef` gives `'ab"cd\\ef'`.
  - `ab'cd"ef\gh` gives `` `ab'cd"ef\\gh` ``.
- The guard is `createSecretGuard` in `construct-manager/src/secret-guard.ts`. `formsOf(value)` gives the forms of a value: the exact text, `encodeURIComponent(value)`, and `JSON.stringify(value).slice(1, -1)`. `found`, `mask`, `resultHolds`, and `bytesHold` all use the forms of `formsOf`. The parent guard (`task-process.ts`), the guard of the task process (`task-process-entry.ts`, `task-process-child.ts`), and the guard of `construct.mjs --tasks` (`product-build/src/run/construct.ts`) all come from `createSecretGuard`.
- The value `ab"cd\ef` matches none of the three forms in its inspect text. So the leak is not only the case of the three quote characters: each value with `\` and `"`, and each value with all three quote characters, shows in a logged object.
- Change #1396 (plan merged, not applied) sets `inspect.defaultOptions.maxStringLength` to `Infinity` in the task process, and modifies the requirement "The guard replaces a value in the output lines of a task process". This change does not modify that requirement.

## Goals / Non-Goals

Goals:

- The guard finds and masks the inspect text of each value, in each check and each mask.
- A test logs an object that holds such a value, and the line shows `[secret <name>]`.

Non-Goals:

- A change of the value rule. The issue allows a rule that refuses the combination. That rule does not cover the value `ab"cd\ef`, and it refuses keys that a service can give. So the guard adds a form.
- A form of `util.inspect` with options that a task sets (`colors`, `%o` of `console.log`, a custom `inspect.defaultOptions`). The guard does not cover code that attacks (#1356).

## Decisions

### D1: The inspect form of a value

`formsOf` of `construct-manager/src/secret-guard.ts` adds a fourth form: `inspect(value, { maxStringLength: Infinity }).slice(1, -1)`, with `inspect` of `node:util`. It keeps the rule of no copy of a form. The option `maxStringLength: Infinity` makes the form independent of `inspect.defaultOptions` of the process. The slice removes the quote character at each end, whichever character `inspect` selected.

The doc comment of `formsOf` and of `createSecretGuard` names the inspect form. Each existing use of `formsOf` gets the form with no other change: `found`, `mask`, `resultHolds`, `bytesHold` (its `buffers`), and the order of `mask` (the longest form first).

Example: the value ``fake-'key"5f2c`9b`` has the forms ``fake-'key"5f2c`9b``, `fake-'key%225f2c%609b`, ``fake-'key\"5f2c`9b``, and ``fake-\'key"5f2c`9b``. ``guard.mask("{ key: 'fake-\\'key\"5f2c`9b' }")`` gives `{ key: '[secret fake-image]' }`.

### D2: The docs name the inspect form

Each text that lists the forms of the guard names the inspect text, with the same words:

- `construct-manager/README.md`, section "The secrets of a task and the secret guard": "For each value it checks the exact text, the URL-encoded text, the JSON-escaped text, and the text of `util.inspect` with no quotes."
- `agent/guide/tasks.md`: "The guard finds the exact text of a key, its URL-encoded text, its JSON-escaped text, and its inspect text (the text that `console.log` of an object shows). It finds no other form." The test "gives the secret guard and its limits" of `agent/src/guide-topics.test.ts` expects the new sentence.
- The delta spec of `wishem/agent/guide` moves the refusal texts, the mask, the forms, and the record items of "The topic tasks gives the network behavior and the declared secrets" into "The topic tasks gives the secret guard and its limits". It moves the error `The secret "<name>" is not in the secret store.`, the path of the store file in the error of a store, and the store that each place reads into the new requirement "The topic tasks gives the errors of a secret and the store of each place". The topic `tasks` holds each item already, so no other sentence of the topic changes.
- `docs/concepts.md`, `docs/glossary.md` (entry **Secret guard**), and `docs/designer-guide.md`: the same list of four forms in the words of each paragraph.

## Interfaces

No signature changes. `SecretGuard` and `createSecretGuard` of `@thrashplay/wishem-construct-manager` keep their types. The behavior of each member changes as D1 says.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                        |
| -------------------------------------- | -------------------- | ----- | ---------------------------------------------------------- |
| `@thrashplay/wishem-construct-manager` | private              | patch | D1: the guard finds and masks the inspect text of a value. |
| `@thrashplay/wishem-agent`             | private              | patch | D2: the topic `tasks` names the inspect form.              |
| dependents of construct-manager        | private              | patch | D1 changes the mask of each task process that they start.  |

The dependents are `@thrashplay/wishem`, `@thrashplay/wishem-agent`, `@thrashplay/wishem-bench`, `@thrashplay/wishem-command`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-workbench-app`. The files of `nodejs/wishem/docs/` are in no package.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- A test of the guard uses `createSecretGuard` in `construct-manager/src/secret-guard.test.ts` and builds each expected text with `inspect` of `node:util`, not by hand. Each test also checks that the inspect text is not equal to the exact text and not equal to the JSON-escaped text, so that the test fails before D1.
- A test of the task process uses `setup` of `describe('the secret guard of a task process')` in `construct-manager/src/task-process.secrets.test.ts`, with `current.value` for the value and a new task type in the fixture `src/fixtures/tasks/Keyed.ts`. It waits for a line with `lineOf` (each wait has its own limit through `within`), and it checks `lines.join('\n')`.

## The test guide

The expected results are the results after the change. Each step uses the repository root as the working folder and Node.js 26. Each step is also an automated test. Run each command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

1. Run `pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/secret-guard.test.ts -t "inspect"`. Result: the tests of the inspect form pass.
2. Run `pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/task-process.secrets.test.ts -t "the inspect form"`. Result: the tests "masks a logged value with three quote characters" and "masks a logged value with a double quote and a backslash" pass.
3. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/guide-topics.test.ts -t "secret guard"`. Result: the test "gives the secret guard and its limits" passes.

The tests of step 2 start processes. Their limits follow the margin rule: each limit is at least 3 times the expected time, each wait has its own limit below the test timeout, and no process stays after a pass or a failure (the `afterEach` of the file). They need no hold point: each waits for a line, with its own limit. Expected time: about 3 s for each test (limits: `WAIT_MS` 20 s, `TEST_MS` 90 s). Run each of them 5 times: 3 plain, 2 under load.

## Risks / Trade-offs

- [A task logs with `colors: true` or with `inspect.defaultOptions` changed] → The line can hold a form that the guard does not know. This is code that attacks or code that sets options on purpose, which the guard does not cover (#1356).
- [The inspect form of a short value is a part of a longer text that holds no secret] → The mask replaces it. The value rule asks for at least 8 characters, so a match by chance is as rare as with the other forms.
- [#1396 and this change both edit `Keyed.ts`, `task-process.secrets.test.ts`, and `construct-manager/README.md`] → The edits are in different places of each file. The change that merges second rebases on the first.

## Migration Plan

No migration.
