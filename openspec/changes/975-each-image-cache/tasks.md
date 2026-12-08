# Tasks

Task 1 comes first. Tasks 2 and 3 need Task 1 and are independent of each other. Task 4 needs Tasks 2 and 3.

Rules for each implementer:

- Each test with real processes keeps the margin: each wait has its own limit of at least 3 times its expected time, each limit is less than the test timeout, and the sum of the limits is less than the test timeout. A test with real processes kills each process that it started, or its process group, on a pass and on a failure, and removes its folders.
- A test of a rewind uses restored values that differ from the current values.
- Each new or changed test with real processes runs 5 times before the review: 3 plain runs, and 2 runs with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`. The report gives the result line of each run. A test that fails one time is not done: find the cause.
- A test with real processes that is written after its code is broken on purpose once. The report gives the failing run.
- Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. Node.js 24 is not installed: report a run on Node.js 24 as "not run: not installed". A server that a test starts uses port 0. No test uses the ports 4771 to 4773.

## Task 1: eachImage in the context of a task, and its cache

Read: design.md "Context", D1, D2, D3, "Interfaces", "Data Model", "Failure Modes"; spec wishem/update/tasks (all); spec wishem/scripts/script-contract (all).

Files: `nodejs/wishem/scripts/src/task.ts`, `scripts/src/index.ts`, `scripts/src/task.types.test.ts`, `nodejs/wishem/scripts/README.md` (sections "The tasks" and "The context"), `nodejs/wishem/update/src/each-image.ts` (new), `update/src/each-image.test.ts` (new), `update/src/run-task.ts`, `update/src/run-task.test.ts`, `update/src/task-runner.ts`, `update/src/task-runner.test.ts`, `update/src/index.ts`, `nodejs/wishem/update/README.md`.
Interfaces: consumes `TaskServices.bytes`, `TaskServices.signal`, the mark (`script`, `event`, `props`), `script.props`, and the definition of the component type in `runTask`; produces `EachImage`, `ImageListItem`, `ImageResult`, `EachImageOptions`, `TaskContext.eachImage`, `createImageCache`, `ImageCache`, `ImageCacheValue`, `ImageCounts`, `TaskServices.images`, and `TaskOutcome.images`.

- [x] 1.1 Write failing type tests in `task.types.test.ts` for each scenario of "The types of eachImage". Add the types of "Interfaces" to `task.ts` and export them. Verify the tests pass.
- [x] 1.2 Write failing tests in `each-image.test.ts` for `createImageCache`: the default limits, the order of removal at the entry limit and at the byte limit, a hit that makes a value the most recent, and a value larger than the byte limit that is not kept. Implement it. Verify.
- [x] 1.3 Write failing tests in `run-task.test.ts` with fake `bytes` services that count the calls: each scenario of "The context of a task gives eachImage" (each error text of D1 once), and each scenario of "eachImage keeps a cache of results" (a change of a `component` field and of the list still hits; the key holds the event type and the call index). Implement `eachImage` in `runTask` (D1, D2). Verify.
- [x] 1.4 Write failing tests of the counts: `runTask` gives `images` only for a successful run that called `eachImage`; `task-runner.test.ts` checks the line with the counts, the line with no counts, a failed run, and that the payload of `tasks/result` has no `images`. Implement D3. Verify.
- [x] 1.5 Add a test in the replay tests of `update` (for example `tasks.replay.test.ts`) for "A replay never uses the cache of eachImage": a fake executor that counts calls, a rewind and a replay, and no call.
- [x] 1.6 Document `eachImage`, its results, its errors, the cache, and the line in the READMEs of `scripts` and `update`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-scripts --filter @thrashplay/wishem-update`.

## Task 2: The task process keeps the cache and passes the counts

Read: design.md "Context", D2, D3, D5, "Interfaces", "Sequence", "Failure Modes", "Package Impact"; spec wishem/workbench/construct-manager (all).

Files: `nodejs/wishem/construct-manager/src/task-process-child.ts`, `construct-manager/src/task-process.ts`, `construct-manager/src/task-process.test.ts`, `construct-manager/src/launcher-tasks.ts` and `construct-manager/src/product-construct.ts` (the relays, when they copy the outcome), their tests, `nodejs/wishem/construct-manager/README.md` (the line of the runner and the task process), `nodejs/wishem/product-build/src/run/task-relay.ts` (only when it copies the outcome), `nodejs/wishem/docs/architecture/README.md` (the paragraph of the task process and the rows `Task process` and `Task process of a build`).
Interfaces: consumes `createImageCache`, `TaskServices.images`, and `TaskOutcome.images` of Task 1; produces the cache of a task process and `images` in `done` and in each relay.

- [ ] 2.1 Write failing tests with a real task process in `task-process.test.ts`, with a scripts folder whose script calls `eachImage` and a byte service that counts `bytes-get`: each scenario of "A task process keeps one cache of eachImage for its life" except the product construct. Implement D5 in `serveTasks` and in the parent. Verify. Break the cache once (no version) and give the failing run.
- [ ] 2.2 Write a failing test for the scenario "A task of a product construct" with the test support of the product construct tasks (`product-construct.tasks.test.ts` or `launchers.tasks.test.ts`). Pass `images` in each relay. Verify. Check that `task-relay.ts` of `product-build` passes the outcome unchanged, and add a test there only when it copies it.
- [ ] 2.3 Give the 5 runs of each changed test file with real processes.
- [ ] 2.4 Document the cache in the README of `construct-manager` and in the architecture document: a task process keeps the cache of `eachImage` in its memory (4096 values, 64 MiB), a new process starts empty, and the task process of a build has no cache because its set has no digests. Run `node nodejs/wishem/docs/architecture/render.mjs --check`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-construct-manager --filter @thrashplay/wishem-product-build`.

## Task 3: The guide topic image-filters

Read: design.md "Context", D1, D2, D3, D4, D6, D7, "Examples", "Other work and open bugs"; spec wishem/agent/guide (the first 5 requirements); spec wishem/agent/guide "The topic tasks and the system prompt point to the topic image-filters".

Files: `nodejs/wishem/agent/guide/image-filters.md` (new), `agent/guide/tasks.md` (one item), `agent/prompt/system.md` (one line), `agent/src/guide-check.test.ts`, `agent/src/guide-topics.test.ts`, `agent/src/guide-pixellab.test.ts` and each other test that lists the topic names, `agent/src/system-prompt.test.ts`, `nodejs/wishem/agent/package.json` (devDependency `fast-png` `catalog:`), `pnpm-workspace.yaml` (catalog `fast-png: 8.0.0`), `pnpm-lock.yaml`, `nodejs/wishem/agent/README.md` (the list of topics, when it has one).
Interfaces: consumes `TaskContext.eachImage`, `ImageListItem`, and the line of D3 of Task 1; produces the topic `image-filters` and its three examples, which Task 4 runs.

- [ ] 3.1 Add `fast-png` to the catalog and as a devDependency of `agent`, and install.
- [ ] 3.2 Write the failing tests of D7: the describe of `guide-check.test.ts` (the copy of the real `fast-png`, `fflate`, and `iobuffer` into the pnpm layout of `makeProject`, the three fixtures, and the copy of `Snap` with a type error), the topic tests of `guide-topics.test.ts`, the topic lists, and the line of `system-prompt.test.ts`. Verify they fail.
- [ ] 3.3 Write `image-filters.md` (D6), the item of `tasks.md`, and the line of the system prompt. Verify that the tests pass, and that `guide-examples.test.ts` skips the three blocks.
- [ ] 3.4 Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent`.

## Task 4: The fixture image-filters and the chain test

Read: design.md "Context", D4, D6, D8, "Examples", "Failure Modes", test guide; spec wishem/agent/guide "The examples of the topic image-filters run as a chain against the fake image service".

Files: `nodejs/wishem/workbench-app/tests/fixtures/image-filters/` (`pnpm-workspace.yaml`, `workbench/package.json`, `workbench/model/`, `workbench/scripts/` with `Source.ts`, the sidecars of `Source`, `Snap`, `Fill`, and `Best`, and the generated `*.script.gen.ts`, `workbench/views/Source.tsx` and its sidecar), `nodejs/wishem/workbench-app/src/start.image-filters.guide.test.ts` (new), `nodejs/wishem/workbench-app/package.json` (devDependency `fast-png` `catalog:`), `nodejs/wishem/workbench-app/README.md` (the fixture and the test), `pnpm-lock.yaml`.
Interfaces: consumes the topic `image-filters` of Task 3 (through `GUIDE_FOLDER` of `@thrashplay/wishem-agent`), the line of D3, the cache of Task 2, `startFakeImageService` with `images: 'sequence'`, `FAKE_PNG_HASHES`, `createSecretStore`, `connectLink`, and `scripts/link-rewind.ts`; produces the fixture and the test.

- [ ] 4.1 Write the fixture of D8. Generate the `*.script.gen.ts` files with the generator of the scripts, and check `Source.tsx` with `scripts/call-tools.ts` (a `checkView` call of the target `workbench`). Verify that a copy of the fixture, with the three blocks of the topic and a copy of `fast-png`, starts and prints no line of a failed load or check.
- [ ] 4.2 Write `start.image-filters.guide.test.ts` (D8): steps 3 to 9 of the test guide through the link. Step 7 runs `link-rewind.ts` as a child process and checks that the rewound `palette` of `Snap` is `#3b82f6 #ef4444` and the replayed `palette` is `#ef4444 #22c55e`. The header comment gives each limit, its expected time, the sum, and the test timeout. Verify it passes.
- [ ] 4.3 Break the code once (for example, no cache in `serveTasks`, so step 5 prints `4 run, 0 from the cache`) and give the failing run. Give the 5 runs.
- [ ] 4.4 Document the fixture and the test in the README of `workbench-app`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-workbench-app`.
