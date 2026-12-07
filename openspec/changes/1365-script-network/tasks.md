# Tasks

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, the sum of the limits of a test is less than its timeout, and each test that starts a process or a server closes it, also on a failure, and then checks that no process of its folder stays. A test of a stop holds the request at a known point: the service gets the request (an event, not a poll), and only then the test sends the stop. A test with real processes that is written after its code is broken on purpose once, and the report gives the failing run. Before the review, the implementer runs each new or changed test with real processes 5 times: 3 plain runs and 2 runs with `under-load.mjs`, and the report gives the result line of each run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. No test uses a fixed port. A test value of a secret is `fake-key-5f2c`; no real key and no outside service.

The apply starts when #952 and #1272 are on `main`. Task 2 needs Task 1 (the types). Task 3 needs Tasks 1 and 2.

## Task 1: The fetch of a task context

Read: "Context", D1, D2, "Interfaces", "Data Model", "The flow", "Failure Modes", "Package Impact", "Other work and open bugs"; spec `wishem/update/tasks` (all); spec `wishem/scripts/script-contract` (all).

Files: `nodejs/wishem/scripts/src/task.ts`, `src/index.ts`, `src/task.types.test.ts`, `task-types-fixture/consumer.ts`, `nodejs/wishem/scripts/README.md` (the tasks); `nodejs/wishem/update/src/run-task.ts`, `src/run-task.test.ts`, `src/index.ts`, `nodejs/wishem/update/README.md`; `nodejs/wishem/construct-manager/src/task-process-child.ts`, `src/task-process.fetch.test.ts` (new), `src/fixtures/tasks/Widget.ts`, `src/fixtures/tasks/Fetcher.ts` with its sidecar (new), `nodejs/wishem/construct-manager/README.md` (the task process); `nodejs/wishem/product-build/src/run/fixtures/task-scripts/Image.ts`; `nodejs/wishem/workbench-app/tests/fixtures/chains/scripts/Stage.ts`, `tests/fixtures/tasks/product/scripts/Shot.ts`, `tests/fixtures/tasks/workbench/scripts/Generator.ts`; `nodejs/wishem/docs/glossary.md` (the terms Task and Task process); `.changeset/1365-01-task-fetch.md`
Interfaces: produces `TaskFetch`, `TaskRequestInit`, `TaskResponse`, `TaskContext.fetch`, `TaskServices.fetch`, and `TASK_ENDED`.

- [ ] 1.1 Write failing type tests in `task.types.test.ts` and `consumer.ts`: a task with `{ fetch, bytes }` and `satisfies Handlers<'generate'>` passes; a helper with a `TaskFetch` parameter passes; `fetch` of a pure handler context is a type error; `TaskResponse` is the global `Response` in the fixture project (lib `DOM`). Verify they fail.
- [ ] 1.2 Write failing tests in `run-task.test.ts` with a fake `services.fetch`: the context has `fetch`; a call with no `signal` gives the task signal; a call with a `signal` gives a signal that aborts when either one aborts; a call after `runTask` resolves rejects with `TASK_ENDED` and the fake gets no call, also after a handler that throws. Verify they fail.
- [ ] 1.3 Implement D2 and the types of Interfaces. Verify 1.1 and 1.2 pass, and each test of `scripts` and `update` passes.
- [ ] 1.4 Write `task-process.fetch.test.ts` with a local HTTP server on port 0 that holds each response and records a closed client, and the fixture `Fetcher.ts`: a run that gets an answer gives the result; a stop after the server got the request (the hold point) makes the server see the closed client and gives `The task was stopped.`; a call `signal` that aborts closes the request while the task signal stays not aborted. Limits: the start of the task process 20 s (expected under 2 s), each run 10 s (expected under 1 s), each server event 5 s, the close 10 s, the check of no process 10 s; the test timeout 90 s. Break the code once (give `init.signal` with no join), show the failing run, and restore it.
- [ ] 1.5 Change `task-process-child.ts` to give `fetch: globalThis.fetch`. Change the five fixtures to the `fetch` of the context; `Generator.ts` gives no `signal`, and `Widget.ts` keeps its `signal`. Verify 1.4, `launchers.tasks.test.ts`, `task-process.test.ts`, `product-build` `main.tasks.test.ts`, and `workbench-app` `start.tasks.guide.test.ts` and `start.chains.guide.test.ts` pass. Run the 5 runs of each test with real processes that this task adds or changes.
- [ ] 1.6 Update the READMEs and the glossary (a task uses the network with the `fetch` of its context). Add the changeset (Package Impact rows of `scripts`, `update`, `construct-manager`, `product-build`, `command`, `workbench-app`, `@thrashplay/wishem`). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-scripts --filter @thrashplay/wishem-update --filter @thrashplay/wishem-construct-manager` passes.

## Task 2: The check refuses a global fetch, and the guide says so

Read: "Context", D1, D3, D4, "Interfaces", "Examples", "Other work and open bugs"; spec `wishem/agent/code-check` (all); spec `wishem/agent/guide` (all).

Files: `nodejs/wishem/agent/src/check/host.ts`, `src/check/check-program.ts`, `src/check/check-program.test.ts`, `src/check/script-cases.test.ts`, `nodejs/wishem/agent/guide/tasks.md`, `guide/script-api.md`, `src/guide-topics.test.ts`, `src/guide-check.test.ts`, `nodejs/wishem/agent/README.md` (the rules of the check); `nodejs/wishem/workbench-app/tests/fixtures/task-tools/write-1.json`; `.changeset/1365-02-check-global-fetch.md`
Interfaces: consumes `TaskFetch` and `TaskContext.fetch` of Task 1; produces `GLOBAL_FETCH_PROBLEM`.

- [ ] 2.1 Write failing script cases through the real check: top-level `await fetch(...)` gives one problem with `GLOBAL_FETCH_PROBLEM` and `TS2304`; a pure handler that calls `fetch` gives the same; `globalThis.fetch` in a task gives the text with `TS2339`; a helper file with a `TaskFetch` parameter called from a task passes; a local name `fetch` gives no problem; the task of the 952 cases with `fetch` of its context and with `atob` passes. Change the case of #952 "a synchronous handler that calls fetch passes" to the problem. Verify they fail.
- [ ] 2.2 Implement D3. Verify 2.1 passes, the test of the declared globals (`task-globals.process.test.ts`) passes, and each test of `src/check/` passes.
- [ ] 2.3 Write failing guide tests: `tasks` names `fetch` in the context, `TaskFetch`, and the problem text; its `ts` example calls the `fetch` of the context and passes the real check; `tasks` and `script-api` say that the check refuses a global `fetch`, and `tasks` keeps the text of each host as the reason. Change the topics. Change the two scripts of `write-1.json` to the `fetch` of the context. Use ASD-STE100. Verify the guide tests, `guide-examples.test.ts`, and `start.task-tools.guide.test.ts` of `workbench-app` pass.
- [ ] 2.4 Update `agent/README.md`. Add the changeset (`agent` minor, `workbench-app` patch, `@thrashplay/wishem` patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent` passes.

## Task 3: The test guide of the script network

Read: D3, "Examples", test guide; spec `wishem/agent/code-check` (requirement "The check refuses a global fetch"); spec `wishem/update/tasks` (requirement "The context of a task gives fetch").

Files: `nodejs/wishem/workbench-app/src/start.script-network.guide.test.ts` (new), `tests/fixtures/script-network/` (new: `wb/state.json` with a model with no definition, `write-1.json`, `write-2.json`), `nodejs/wishem/workbench-app/README.md` (the test); `.changeset/1365-03-script-network-guide.md`
Interfaces: consumes the check of Task 2 and the context of Task 1.

- [ ] 3.1 Write the fixtures of steps 2 and 3 of the test guide, and do the steps by hand once. Correct a text of the guide only where the guide is wrong, and report it.
- [ ] 3.2 Write `start.script-network.guide.test.ts` for steps 1 to 4, with the client and the helpers of `start.task-tools.guide.test.ts`, and the in-process fake image service (`key: 'fake-key-5f2c'`, port 0). Limits (expected times from `start.task-tools.guide.test.ts`): each start 30 s (expected 8 s), each of 7 calls 10 s (expected under 1 s), the reload line 20 s, the failed task line 10 s (expected 2 s), the log entry 5 s, each close 20 s, the check of no process 10 s; the sum is 2 x 30 + 70 + 20 + 10 + 5 + 2 x 20 + 10 = 215 s; the test timeout is 300 s. Break the test once (give the global `fetch` to the script of call 5), show the failing run, and restore it. Run the 5 runs.
- [ ] 3.3 Update `workbench-app/README.md`. Add the changeset (`workbench-app` patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint --filter @thrashplay/wishem-workbench-app` passes, and the new test file passes.

## Workflow follow-up

- The gate runner does steps 1 to 4 of the test guide on the branch.
- Read the main specs of `wishem/agent/code-check`, `wishem/agent/guide`, `wishem/update/tasks`, and `wishem/scripts/script-contract` on `main` again before the archive, and copy each scenario that another change added.
- Archive the change, then finish the branch with `superpowers:finishing-a-development-branch`.
