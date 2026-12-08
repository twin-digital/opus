# Tasks

Start the apply only when #952, #1272, #951, and #1365 are on `main` (design D6). Before Task 1, read the main spec `wishem/agent/guide` again and copy each changed requirement into the delta of this change. Run heavy commands with `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Node.js 24 is not installed here: report a run on Node.js 24 as "not run: not installed". No server that a person or a test starts by hand uses the ports 4199 to 4208, 4300 to 4399, or 4771 to 4773; the mode `--task-wish` takes the port of `--port`. Use only the test key `fake-key-5f2c`; no key may show in a snapshot, a report, or a commit message. Write ASD-STE100 in each guide text.

Order: Task 1, Task 2, Task 3, Task 4.

## Task 1: The secrets and the example in the guide

Read: D1, D2, D3, D4, "Other work and open bugs"; spec `wishem/agent/guide` (requirements "The topic tasks gives a task handler and its context", "The topic tasks gives the network behavior and the declared secrets", "The system prompt gives the rules of a task and a secret", "The topic pixellab gives the API of PixelLab", "The topic pixellab places the call in a task").

Files: `nodejs/wishem/agent/guide/tasks.md` (sections 1, 7, and 8 of D3), `nodejs/wishem/agent/guide/pixellab.md`, `nodejs/wishem/agent/prompt/system.md`, `nodejs/wishem/agent/src/guide-topics.test.ts`, `src/guide-check.test.ts` (add an optional `name` to `GuideCase`, default `Example`; give the case of `tasks.md` `name: 'Picture'`, the sidecar `secrets: ['pixellab']`, and the fields `description` and `service` (`string`) and `image` (`bytes`)), `src/guide-pixellab.test.ts`, `src/system-prompt.test.ts`; `.changeset/1358-01-task-secrets-guide.md`

Interfaces: produces the `ts` example of the topic `tasks` (D2). Task 3 compares its fixture with it.

- [x] 1.1 Write failing tests: `tasks` names each item of the scenario "The secrets in the topic" and holds no text with `comes with #1272` or `not documented`; the example passes the real check with the script name `Picture` and a sidecar that declares `pixellab` and uses `fetch` and `secrets` of the context and `atob`; `pixellab` says that a task calls the service with `context.secrets.pixellab` and points to the example of `tasks`, and holds no `ts` block; the system prompt names `context.secrets` and holds no rule about a key that is not documented. Verify each fails for the right reason.
- [x] 1.2 Write the text of D3 (sections 1, 7, and 8), D4, and the example of D2. Read the diff of the merge of #1272 under `nodejs/wishem/agent/guide/` and `nodejs/wishem/agent/prompt/`. Replace or remove each text that it added, in any section of `tasks.md`, `pixellab.md`, or `system.md`. List each text in the report. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent` passes.
- [x] 1.3 Add the changeset (`@thrashplay/wishem-agent` patch).

## Task 2: The status and the chain in the guide

Read: D3, "Other work and open bugs"; spec `wishem/agent/guide` (requirements "The topic tasks gives the status of a task in a view", "The topic tasks gives a chain of tasks"); spec `wishem/update/tasks` (from "A task result sends changed to its targets").

Files: `nodejs/wishem/agent/guide/tasks.md` (sections 2 to 5 of D3), `nodejs/wishem/agent/src/guide-topics.test.ts`; `.changeset/1358-02-task-status-chain-guide.md`

- [x] 2.1 Write failing tests: `tasks` names each item of the scenarios "The status in the topic" and "The chain in the topic"; it holds no `except one`, no `(#1358)`, and no `The full text of a chain of tasks comes`; the text of a stop, an interrupt, and a held fault that empty the pending marks is in the section "A chain of tasks"; the cycle text says that only a write that changes a field enters a cycle; the warning text equals the message of `validate-model.ts` with its placeholders. Verify each fails for the right reason.
- [x] 2.2 Write sections 2 to 5 of D3. Check each fact against the spec `wishem/update/tasks` and the topic `view-api` of `main`, and report each difference that you find. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent` passes.
- [x] 2.3 Add the changeset (`@thrashplay/wishem-agent` patch).

## Task 3: The calls of the wish and the real-process test

Read: D1, D2, D5, "Failure Modes", test guide; spec `wishem/agent/guide` (requirement "The example of the topic tasks runs in the workbench").

Files: `nodejs/wishem/workbench-app/tests/fixtures/task-wish/wishes.json`, `tests/fixtures/task-wish/wb/state.json`, `src/task-wish.fixture.test.ts`, `src/start.task-wish.guide.test.ts`, `nodejs/wishem/workbench-app/README.md` (the tests of the guide); `.changeset/1358-03-task-wish-test.md`

Interfaces: consumes the example of Task 1; produces `wishes.json` (Task 4 reads it).

- [x] 3.1 Write `wishes.json` and `wb/state.json` (D5), and `task-wish.fixture.test.ts`: the code of the call `writeScript` equals the `ts` example of `readGuideTopic('tasks')`. Verify the test passes, and fails when one character of the fixture code changes.
- [x] 3.2 Write `start.task-wish.guide.test.ts`: start the workbench with `startGuide` of `src/test/code-guide.ts`, its own `WISHEM_SECRETS_FILE`, and the in-process fake service (`key: 'fake-key-5f2c'`, port 0); run the calls of the wish with `resolveArguments` and `<SERVICE>`; send `generate` through the link and check the failed entry with the missing-secret text and an empty service log; set the key with `PUT /@wishem/secrets/pixellab`, with the headers `Origin` and `Host` of `guide.workbench.pageUrl`; send `generate` and check the entry `idle`, `image` equal to `FAKE_PNG_HASH`, and one request with `auth` `ok` and status 200; set `description` and check `outOfDate` `true`; stop, and check that no file of the folders and no line holds `fake-key`. Limits: start 30 s (expected 8 s), each of 8 calls 10 s (under 1 s), the reload 10 s (2 s), each of 3 sends 5 s (under 1 s), each of 2 task waits 10 s (2 s), the key 5 s (under 1 s), out of date 10 s (1 s), close 20 s (3 s), no process 10 s (1 s): the sum is 200 s, and the test timeout is 240 s. The test kills each process that it starts, also on a failure. Break the code once (for example, give the fixture no `secrets` in its sidecar), show the failing run, and restore it.
- [x] 3.3 Run the test 5 times: 3 plain runs and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`, on Node.js 26. Report the result line of each run, and the run on Node.js 24 as "not run: not installed". Document the tests in `README.md`. Add the changeset (`@thrashplay/wishem-workbench-app` patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 4: The wish box in the page

Read: D5, "Examples", test guide; spec `wishem/agent/guide` (scenario "The example makes a picture").

Files: `nodejs/wishem/workbench-app/scripts/e2e-server.ts` (mode `--task-wish`, option `--service`, the header comment), `src/e2e-server.modes.test.ts`, `.gitignore`, `tests/tasks-support.ts` (the mode and its arguments), `tests/task-wish.guide.spec.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `nodejs/wishem/workbench-app/README.md` (the mode); `.changeset/1358-04-task-wish-page.md`, `.changeset/1358-05-dependents.md`

Interfaces: consumes `wishes.json` of Task 3.

- [x] 4.1 Write a failing test in `e2e-server.modes.test.ts` for the mode: `--port`, the folders, the ignore lines, `--service` in place of `<SERVICE>`, and the removal of the folders at the stop. Add the mode (D5). Verify the test passes.
- [x] 4.2 Write `task-wish.guide.spec.ts` for steps 2 to 7 of the test guide: it starts the fake service in its process and the server with `tests/tasks-support.ts` in its own process group, uses the page for each action and each result, holds the service to see `WORKING` and then releases it, and ends the server group at the end and on a failure (SIGTERM, then SIGKILL, and each folder that remains is removed). Limits (expected): the start of the fake service 10 s (1 s), the start of the server 45 s (15 s), the page and the wish box 15 s each (3 s), the reply 20 s (2 s), each of 5 status waits 10 s (2 s), the saved key 10 s (1 s), the request 10 s (2 s), each of 3 log or file waits 10 s (1 s), the folders 10 s (under 1 s), the stop 15 s (3 s), each of 19 quick waits 3 s (under 1 s): 287 s. The teardown: the stop 15 s (3 s), the kill 5 s (under 1 s), the close of the fake service 10 s (under 1 s): 30 s. The sum is 317 s, and the spec timeout is 360 s. Break the code once (for example, the fixture view does not pass `wishem.task`), show the failing run, and restore it.
- [x] 4.3 Run the spec 5 times: 3 plain runs and 2 runs under `under-load.mjs`. Report the result line of each run. Do the steps of the test guide by hand once, and write the real result of each step in the report. Document the mode in `README.md`. Add the changeset (`@thrashplay/wishem-workbench-app` patch) and the dependents changeset (`@thrashplay/wishem` patch, and each other dependent that the graph gives). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test:ui --filter @thrashplay/wishem-workbench-app` passes (at least `tests/task-wish.guide.spec.ts`).

## Workflow follow-up

- The gate runner does steps 1 to 7 of the test guide on the branch. The owner step stays with the owner.
- Read the main spec `wishem/agent/guide` again before the archive, and copy each scenario that another change added.
- The lead tells #1272 that this change owns `agent/guide/pixellab.md` and the topic `tasks` (design D6).
