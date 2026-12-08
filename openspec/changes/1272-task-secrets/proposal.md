---
issue: https://github.com/twin-digital/opus/issues/1272
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

A task calls a service that needs a key. #950 added the secret store and the declared secrets of a script, and #949 added the task runner and the task process. A task still gets no secret, and nothing keeps the value of a secret out of a task result. This change gives the declared secrets to a task and adds the secret guard of #948.

## What Changes

- The context of a task gets `secrets`: the values of exactly the secrets that the sidecar of its script declares. The types give the declared names (`Secrets` of the generated file goes into `Handlers`).
- The mark of a task holds the declared names. The parent of the task process reads the values from the secret store at each run and sends them only to the task process. A missing secret fails the task with `The secret "<name>" is not in the secret store.`
- The secret guard is in the parent of the task process, before the result becomes an input. A task result that holds the value of a secret is refused with `The task result holds the value of the secret "<name>". The result is refused.` The task becomes `failed`, and no write applies.
- The parent replaces each value in the error text, in the progress messages, and in the output lines of a task with `[secret <name>]`. It refuses a put or a get of bytes that holds a value.
- The record, the joined state, and the files of the project hold no value of a secret.
- The store is connected in the script host and the launcher of the workbench (the store of the workbench), in the launcher of `wishem start` (the store of the user), and in `run.mjs` of a product build (the store of the user who runs it).
- Tests with real processes run on Node.js 24 and 26.
- The architecture document gets the relationships from the product process of a build and from the Wishem command process to the secret store, and from the script host and the launcher to the store in the component diagram of the workbench process. The designer guide, the `README.txt` of a product build, the concepts, the glossary, and the READMEs change.

## Capabilities

### New Capabilities

- `wishem/update/task-secrets`: the secrets of a task (the declared names in the mark, the read at each run, the context) and the secret guard in the parent of a task process.

### Modified Capabilities

- `wishem/scripts/script-contract`: the generated `Handlers` type gives the declared secrets to the context of a task.
- `wishem/agent/guide`: the topic `pixellab` says that the call is in a task that reads a declared secret.
- `wishem/architecture/diagrams`: the secret store has relationships from the product process, the Wishem command process, the script host, and the launcher.

## Impact

- `scripts` (the generic `S`, `TaskContext.secrets`, the generator), `update` (`TaskMark.secrets`, `TaskServices.secrets`, `runTask`), `construct-manager` (the guard in `startTaskProcess`, the options of the script host and of the launcher), `product-build` (`run.mjs`, `README.txt`), `command` (`wishem start`), `workbench-app` (`start.ts`, the guide test, a fixture), `docs-check` (the architecture document), and the dependents of these packages.
- No new package, no new process, and no new dependency between packages. No UI changes.
- The fact of the final review of #950 stays true: page code can read the names of the store and no value (design D8).
