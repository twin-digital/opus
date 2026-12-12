---
issue: https://github.com/twin-digital/opus/issues/2090
milestone: https://github.com/twin-digital/opus/milestone/52
---

# Proposal

## Why

`util.inspect` writes a string in quotes and escapes some characters. When a string holds `'`, `"`, and `` ` ``, it writes `'` as `\'`. It writes each `\` as `\\`. When a task logs an object that holds such a secret value, the line holds the escaped text. The guard finds only the exact text, the URL-encoded text, and the JSON-escaped text of a value, so the terminal shows the secret (#2090).

## What Changes

- The secret guard finds a fourth form of each value: the text of `util.inspect(value)` with no quotes. The guard uses it in each check and each mask: the result, the error, the progress, the bytes, and the lines of the parent, and the asynchronous error text of the task process.
- The value rule does not change. A value with `'`, `"`, and `` ` `` stays usable.
- The docs that list the forms of the guard name the fourth form: the README of construct-manager, the topic `tasks` of the agent guide, `concepts.md`, `glossary.md`, and `designer-guide.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/update/task-secrets`: the guard finds and masks the inspect form of a value in a result, an error, a progress message, bytes, and a line.
- `wishem/agent/guide`: the topic `tasks` names the inspect form in the forms that the guard finds.

## Impact

- `nodejs/wishem/construct-manager`: `src/secret-guard.ts`, `src/secret-guard.test.ts`, `src/fixtures/tasks/Keyed.ts`, `src/task-process.secrets.test.ts`, `README.md`.
- `nodejs/wishem/agent`: `guide/tasks.md`, `src/guide-topics.test.ts`.
- `nodejs/wishem/docs`: `concepts.md`, `glossary.md`, `designer-guide.md`.
- No new package, no new dependency between packages, and no change of a signature.
