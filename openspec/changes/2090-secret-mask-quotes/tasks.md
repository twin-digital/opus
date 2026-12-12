# Tasks

## Task 1: The guard finds the inspect form of a value

Read: design.md "Context", D1, "Interfaces", "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/update/task-secrets` requirement "The guard finds four forms of a value"; spec `wishem/update/task-secrets` requirement "The guard refuses a task result that holds a value"; spec `wishem/update/task-secrets` requirement "The guard replaces a value in the error and the progress of a task"

Files: `construct-manager`: `src/secret-guard.ts`, `src/secret-guard.test.ts`, `src/fixtures/tasks/Keyed.ts`, `src/task-process.secrets.test.ts`, `README.md`; `.changeset/2090-01-construct-manager-inspect-form.md`, `.changeset/2090-02-inspect-form-dependents.md`
Interfaces: changes the behavior of `createSecretGuard` of `construct-manager/src/secret-guard.ts`; no signature change

- [ ] 1.1 In `src/fixtures/tasks/Keyed.ts` of construct-manager, add the task type `log-object` (`console.log({ key: secretOf(context) })`, returns `{}`). In `src/task-process.secrets.test.ts`, add `describe('the inspect form (L)')` with the tests "masks a logged value with three quote characters" (`current.value = QUOTES_KEY`, where `QUOTES_KEY` is `` `fake-'key"5f2c\`9b` ``) and "masks a logged value with a double quote and a backslash" (`current.value = BACKSLASH_KEY`, where `BACKSLASH_KEY` is `'fake-"key\\5f2c'`). Each test runs `log-object`, waits with `lineOf("{ key: '[secret fake-image]' }")`, and checks that `lines.join('\n')` holds neither the value nor `inspect(value).slice(1, -1)`. Show the failing run.
- [ ] 1.2 In `src/secret-guard.test.ts`, add `describe('the inspect form')` with these tests, each built with `inspect` of `node:util`: "finds and masks the inspect form of a value with three quote characters" (`found` and `mask` of `inspect({ key: value })`), "finds and masks the inspect form of a value with a double quote and a backslash", "finds the inspect form in a key and a string of a result" (`resultHolds({ note: inspect({ key: value }) })` and `resultHolds({ [inspect(value).slice(1, -1)]: 1 })`), and "finds the inspect form in bytes" (`bytesHold(Buffer.from(inspect([value])))`). Each test first expects that the inspect text is not equal to the value and not equal to `JSON.stringify(value).slice(1, -1)`. Show the failing run.
- [ ] 1.3 Write D1 in `src/secret-guard.ts`: the fourth form of `formsOf`, and the doc comments of `formsOf` and `createSecretGuard`. Verify that the tests of 1.1 and 1.2 pass, and that `src/secret-guard.test.ts`, `src/task-process.secrets.test.ts`, and `src/task-process.guard-failure.test.ts` pass.
- [ ] 1.4 Write the README sentence of D2 in `README.md` of construct-manager, section "The secrets of a task and the secret guard". Add the changesets of Task 1 in "Package Impact": `2090-01-construct-manager-inspect-form.md` (patch of `@thrashplay/wishem-construct-manager`: the secret guard finds and masks the text of `util.inspect` of a value, so a logged object that holds a value with `'`, `"`, and `` ` ``, or with `\`, shows `[secret <name>]`) and `2090-02-inspect-form-dependents.md` (patch of each dependent that "Package Impact" names). Run Prettier on the changed files. Run build, typecheck, lint, and test of `@thrashplay/wishem-construct-manager`, one command in each slot. Run the tests of 1.1 5 times: 3 plain, 2 under load.

## Task 2: The docs name the inspect form

Read: design.md D2, "Package Impact"; spec `wishem/agent/guide` requirement "The topic tasks gives the secret guard and its limits"; spec `wishem/agent/guide` requirement "The topic tasks gives the network behavior and the declared secrets"

Files: `agent`: `guide/tasks.md`, `src/guide-topics.test.ts`; `docs`: `concepts.md`, `glossary.md`, `designer-guide.md`; `.changeset/2090-03-agent-guide-inspect-form.md`

- [ ] 2.1 In the test "gives the secret guard and its limits" of `agent/src/guide-topics.test.ts`, replace the expected sentence with the sentence of D2 for `guide/tasks.md`. Show the failing run.
- [ ] 2.2 Write D2 in `agent/guide/tasks.md`. Verify that `src/guide-topics.test.ts` passes.
- [ ] 2.3 Write D2 in `nodejs/wishem/docs/concepts.md`, `nodejs/wishem/docs/glossary.md` (entry **Secret guard**), and `nodejs/wishem/docs/designer-guide.md`. Use ASD-STE100 Simplified Technical English. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-docs-check test` (exit 0).
- [ ] 2.4 Add the changeset `2090-03-agent-guide-inspect-form.md` (patch of `@thrashplay/wishem-agent`: the topic `tasks` of the guide names the inspect text in the forms that the secret guard finds). Run Prettier on the changed files. Run lint and test of `@thrashplay/wishem-agent`, one command in each slot.
