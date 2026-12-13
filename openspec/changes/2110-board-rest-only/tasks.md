# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or calls GitHub. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`). Tasks 1 and 2 can run at the same time. Task 3 needs both.

## Task 1: The REST board module and board.mjs

Read: design.md "Context", D1, D2, D7, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/project-board` "Each board call of the flow is REST", "board.mjs adds an issue to the board", "board.mjs sets the status of an issue", "board.mjs refuses a bad argument", "A board fault of board.mjs names the issue"

Files: `board-rest.mjs` (new), `board-rest.test.mjs` (new), `board.mjs`, `board.test.mjs`, `nodejs/wishem/docs/autonomous-flow.md` (line 66 only), `nodejs/wishem/docs/flow/scripts.md` ("The commands for the project", the `board.mjs` sentence of "The scripts"), `nodejs/wishem/docs/flow/lead-card.md` ("The board")
Interfaces: produces `ITEMS_PATH`, `STATUS_FIELD`, `STATUS_OPTIONS`, `defaultGh`, `findItem`, `addIssue`, `setStatus` of `board-rest.mjs`, and `main` of `board.mjs`.

- [ ] 1.1 Write `board-rest.test.mjs` and the new `board.test.mjs` with the cases of design.md "Tests and fixtures". Give each `spawnSync` of a child process (exit-2 and exit-1 cases, fake-`gh` runs) `timeout: 30_000`, assert that `result.error` is undefined, and give each test `{ timeout: 60_000 }`. Show the failing run.
- [ ] 1.2 Add `board-rest.mjs` (D1). Rewrite `board.mjs` (D2): remove `readItems` and its query. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/board-rest.test.mjs nodejs/wishem/docs/flow-scripts/board.test.mjs nodejs/wishem/docs/flow-scripts/break-test-issue.test.mjs` (the copy test of `break-test-issue.test.mjs` copies `board.mjs`; it must still pass).
- [ ] 1.3 Update the documents of D7 that name `board.mjs` and `gh project item-add`/`item-edit`/`item-list`: `autonomous-flow.md` line 66, `flow/scripts.md` "The commands for the project" and the `board.mjs` sentence of "The scripts" (add one sentence for `board-rest.mjs`), `flow/lead-card.md` "The board". Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`, and it passes.
- [ ] 1.4 Run the test files of 1.2 5 times in one `heavy.mjs` call, and the 5 runs pass.

## Task 2: The board section of state.mjs with REST

Read: design.md "Context", D5, "Failure Modes", "Tests and fixtures"; spec `wishem/flow/project-board` "The board section of state.mjs is a REST read", "Each board call of the flow is REST"

Files: `state.mjs`, `state.test.mjs`

- [ ] 2.1 In `state.test.mjs`, make the fake `gh` answer the path `orgs/twin-digital/projectsV2/6/items` (pages of items with `content` and `fields`), and refuse a `project` or `graphql` call. Add the tests of design.md "Tests and fixtures" for `state.test.mjs`, and change the test of the refused read to the REST text. Give the `spawnSync` of `state()` (`state.test.mjs:93`) `timeout: 30_000`, assert that `result.error` is undefined, and give each test `{ timeout: 60_000 }`. Show the failing run.
- [ ] 2.2 Change the board section of `state.mjs` (D5), with no new import. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/state.test.mjs`, 5 runs in one call, and the 5 runs pass.

## Task 3: ui-sweep, rate-limit, the guard test, and the last documents

Read: design.md "Context", D1, D3, D4, D6, D7, "Interfaces", "Tests and fixtures", "The test guide"; spec `wishem/flow/project-board` "The flow uses no gh project", "Each board call of the flow is REST"

Files: `ui-sweep.mjs`, `ui-sweep.test.mjs`, `rate-limit.mjs`, `rate-limit.test.mjs`, `no-gh-project.test.mjs` (new), `nodejs/wishem/docs/autonomous-flow.md` (line 191), `nodejs/wishem/docs/flow/scripts.md` ("A call that a rate limit refuses")
Interfaces: consumes `addIssue` and `ITEMS_PATH` of Task 1.

- [ ] 3.1 Change `ui-sweep.test.mjs` and `rate-limit.test.mjs` to the cases of design.md "Tests and fixtures", and write `no-gh-project.test.mjs` (D6). Each process that these tests start gets the same limits: `spawnSync` `timeout: 30_000`, an assert that `result.error` is undefined, and `{ timeout: 60_000 }` on each test. Show the failing run.
- [ ] 3.2 Change `ui-sweep.mjs` (D3) and `rate-limit.mjs` (D4). Update `autonomous-flow.md` line 191 and `flow/scripts.md` "A call that a rate limit refuses" (D7). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/ui-sweep.test.mjs nodejs/wishem/docs/flow-scripts/rate-limit.test.mjs nodejs/wishem/docs/flow-scripts/no-gh-project.test.mjs nodejs/wishem/docs/flow-scripts/state.test.mjs nodejs/wishem/docs/flow-scripts/break-test-issue.test.mjs`, 5 runs in one call, and the 5 runs pass.
- [ ] 3.3 Run `grep -rn "gh project" nodejs/wishem/docs/autonomous-flow.md nodejs/wishem/docs/flow nodejs/wishem/docs/flow-scripts --include=*.md --include=*.mjs`. Result: matches only in `no-gh-project.test.mjs` and other `*.test.mjs` files.
- [ ] 3.4 Add no changeset: the empty changeset `.changeset/2110-00-plan.md` of the plan commit covers the change (one change, no package). Verify with `git status --short`.

## Workflow follow-up

- The gate runner does each step of design.md "The test guide".
- Archive the change after the final review.
- After the merge, the lead agent copies the new board text to `<state>/lead-card.md` and `<state>/lead-resume-full.md`.
