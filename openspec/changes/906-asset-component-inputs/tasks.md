# Tasks

Rules for each task:

- Write each test first, and show its failing run in the report before the code. A test with real processes that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with no pipe. Exit code 75: run the same command again, at most 40 times. Exit code 124, or no lock after 40 tries: stop and report it with the output of `lslocks`. Each other exit code is the result of the command. Each command ends in less than 150 seconds: split a long test run by file (`pnpm --filter <package> exec vitest run <file>`).
- A test of a rewind uses a history in which each restored value differs from the current value. The hub of a rewind test has a checkpoint interval that is larger than the number of inputs (50), so the target is not a checkpoint.
- A test with real processes keeps a margin: each wait has its own limit of at least 3 times the expected time, the sum of the limits is less than the test timeout, and the test leaves no process behind on a pass or on a failure.
- Write notes and the report only in `.superpowers/` of the worktree, as `.txt`. Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it. Use ASD-STE100 in each document and comment.

## Task 1: The four store inputs for an asset

Read: design.md "Context", D1, D2, D3, D4, D5, "Interfaces", "Package Impact"; the four requirements of `specs/wishem/core/store/spec.md`.

Files: `nodejs/wishem/core/src/store.ts`, `store.test.ts`, `store.hub.test.ts`, `nodejs/wishem/core/README.md`, `.changeset/906-01-core-component-inputs.md`, `.changeset/906-02-core-remove-field.md`, `.changeset/906-03-core-remove-component-type.md`

Interfaces: produces `AddComponentPayload` (union of `entity` and `asset`); the four inputs act on the assets.

- [ ] 1.1 In `store.test.ts`, write failing tests for each scenario of "An input adds a component to an entity" and "An input removes a component" that this change adds or changes, with the exact problem texts and paths. Change the tests of `main` that the delta replaces: "refuses a component of an asset" (remove-component) becomes the removal, and the unknown ID gives `No component has the ID "<ID>"`. Then change `addComponent` (D1) and `removeComponent` (D2) and the type (D5). Verify the tests pass.
- [ ] 1.2 In `store.test.ts`, write failing tests for each scenario of "An input removes a field from a component type" and "An input removes a component type" that this change adds or changes, with the exact problem texts, the order of D4, and the same-object checks. Change the tests of `main` "refuses a field with a value in an asset" and "refuses a component type that only an asset has". Then change `removeField` (D3) and `removeComponentType` (D4). Verify the tests pass.
- [ ] 1.3 In `store.hub.test.ts` (block "the inputs of the component types, fields, and components in a hub"), add a model with an asset and write the scenarios "A rewind restores the hash" (the restored value `H1` differs from the current state: no value) and "A rewind restores the component of an asset" (the asset has the component again at the first position with its hash; the current state has no such component). Verify that each test fails when you break the change of 1.1 or 1.2, then passes.
- [ ] 1.4 In `core/README.md`, change the rows of the four inputs in the table "The store applies eighteen inputs.", and remove the paragraph "The inputs `add-component`, `remove-component`, `remove-field`, and `remove-component-type` act only on the components of the entities ...". Describe `asset` of `add-component`, the order of the keys of D1, the problems for an asset in `remove-component-type`, and the text `No component has the ID "<ID>"`.
- [ ] 1.5 Add the three `core` minor changesets 1 to 3 of "Package Impact". Verify `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-core`, and `typecheck` passes for `@thrashplay/wishem-agent`, `@thrashplay/wishem-host-nodejs`, and `@thrashplay/wishem-construct-manager`.

## Task 2: The agent texts for a component of an asset

Read: design.md "Context" (the item `agent`), D6, "Package Impact".

Files: `nodejs/wishem/agent/src/mcp.ts`, `nodejs/wishem/agent/src/tools/entities.test.ts`, `nodejs/wishem/agent/guide/model-contract.md`, `.changeset/906-04-agent-asset-components.md`

Interfaces: consumes `remove-component` of Task 1.

- [ ] 2.1 In `entities.test.ts`, write a test: the tool `removeComponent` with the ID of a component of an asset (the asset has two components) gives `{ ok: true, seq }`, and the asset keeps only its other component. Verify that it passes with Task 1, and that it fails when the store refuses an asset component (break `removeComponent` of the store on purpose, and restore it).
- [ ] 2.2 Change the description of `removeComponent` in `src/mcp.ts` and the two sentences of "The assets" in `guide/model-contract.md` (D6). Add the `agent` patch changeset 4. Verify `lint`, `typecheck`, and `test` pass for `@thrashplay/wishem-agent` (the test of the guide examples also).

## Task 3: The automated test of the test guide

Read: design.md "The path of an input", "The test guide", "Failure Modes"; the scenarios "A component that a use requires", "A rewind restores the component of an asset", and "A rewind restores the hash".

Files: `nodejs/wishem/command/src/cli.asset-components.guide.test.ts`

Interfaces: consumes the four inputs of Task 1 through the link of `wishem start`; uses `command/src/test/bytes-guide.ts` (`makeFolders`, `writeProduct`, `save`, `started`, `connect`, `line`, `welcome`, `endRuns`, `WAIT_MS`, `HOOK_TIMEOUT_MS`).

- [ ] 3.1 Write `cli.asset-components.guide.test.ts`: steps 1 to 9 of "The test guide" with the command as a child process. Wait for each write line with `line` from a mark before the input. Assert the results of each step: the problem texts, the files of `assets/`, the hash in `state.json`, the field in the definition file of `Image`, and the order `CA`, `CN` after the rewind. Give the test a timeout larger than the sum of its waits (for example 9 waits of `WAIT_MS` and 2 starts: 90000), and end each run in `afterEach` with `endRuns` and `HOOK_TIMEOUT_MS`.
- [ ] 3.2 Break `removeComponent` of the store on purpose (it refuses an asset component again), build `core`, and show that the test fails; restore the code. Verify that `build` of `@thrashplay/wishem-command` and its dependencies passes, that the file passes, and that it passes also with Node.js 26: `pnpm --filter @thrashplay/wishem-command exec npx -y node@26 node_modules/vitest/vitest.mjs run src/cli.asset-components.guide.test.ts` (the `vitest.mjs` of the package; `npx -y node@26 --version` gave v26.14.0 on 2026-12-03). Verify `lint` and `typecheck` pass for `@thrashplay/wishem-command`.

## Workflow follow-up

- The final reviewer does the steps of "The test guide" on the branch and reports the real result of each step.
- Archive the change after the final review. Before the archive, read `openspec/specs/wishem/core/store/spec.md` on `main` again and copy each scenario that a later change added to the four requirements.
