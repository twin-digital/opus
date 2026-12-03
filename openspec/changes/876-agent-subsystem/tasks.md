# Tasks

Order: 1; 2 (after 1); 3 (after 2); 4 (after 3). No break-test step (the owner paused break-tests).

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. When a name of design.md "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with no pipe. Exit code 75: run the same command again, at most 40 times. Exit code 124: stop and report it. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes keeps a margin: each time limit is at least 3 times the expected time in CI (CI is about 6 times slower than a local run, so the limit is at least 18 times the local time; measure each local time first, and give it in the report). Each wait has its own limit, the sum of the waits is less than the test timeout, and the test leaves no process, on a pass or on a failure (also the Claude command, the fake command, and its children): it kills each process that it knows, or its process group.
- A hold point is an event: an `applied` event, a call of `onCodeSync`, a tool event of the adapter, or a line of the output (`fake: waiting`). A delay or a poll is not a hold point. A test that proves that something does not occur waits for a later known event, not for a time.
- A test of a step that restores a state (an undo, a rewind) uses a history in which each restored value differs from the current value.
- No test starts the real `claude` command. A test of the Claude adapter uses the fake command `agent/tests/fake-claude.mjs`.
- Run the tests with real processes with Node.js 24 and Node.js 26: `PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH" node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Give the version of each run in the report. The build minimum of the product stays Node.js 24.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree, the report as `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it. No command removes a path that comes from a variable or a glob.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The wish list

Read: design.md "Context", D1, D2, "Interfaces" (the part `src/wishes/`), "Data Model", "Examples"; spec `wishem/agent/wish-list` (all)

Files: `agent`: `src/wishes/wish-list.ts`, `src/wishes/ids.ts`, `src/wishes/index.ts`, `src/wishes/wish-list.test.ts` (new), `src/wish-id.ts` (`isWishId` from `src/wishes/ids.ts`), `src/index.ts`, `package.json` (only when the subpath `./wishes` needs an entry; the `./*` export covers `src/wishes.ts`, so put the barrel at `src/wishes.ts` if that is simpler), `README.md` ("The wish list"); `docs/glossary.md` ("Wish", "Adapter (of the agent)"); `.changeset/876-01-wish-list.md`

Interfaces: produces `AGENT_ID`, `AGENT_RUNNER_ID`, `createWishList`, `agentInputs`, `AgentPart`, `WishEntry`, `UndoEntry`, `WishPayload`, `WishPlace`, `WishTurn`, `WishStatus`, `AgentProblem`, `AgentProblemCode`, `isWishId`

- [ ] 1.1 Write failing tests in `wish-list.test.ts` with a hub that has `createStore()` and `createWishList()`: each scenario of `wishem/agent/wish-list`, with the exact texts and paths of the problems, also the limits (20000 characters, 100 IDs, 20 turns, 100 wishes), a stop and an undo of each refused case, the selection of the undo over a wish with 0 changes, a report from a source that is not `agent-runner`, and a replay of the record in a second hub that gives an equal part. Then write the model subsystem. Verify the tests pass.
- [ ] 1.2 Add a test that no file of `src/wishes/` imports a `node:` module or a module that uses one. Verify it fails when a file imports `node:crypto`, then restore it.
- [ ] 1.3 Document the part and its inputs in `agent/README.md` with the example of design.md "Examples". Add "Wish" and "Adapter (of the agent)" to `docs/glossary.md`. Add the changeset (minor of `agent`, patch of `@thrashplay/wishem`). Run lint, the type check, the tests, and the build of `agent`.

## Task 2: The agent subsystem and the scripted adapter

Read: design.md "Context", D3, D4, D5, D6, D7, "Interfaces", "Sequence", "Failure Modes", "Issues of the same files"; spec `wishem/agent/agent-subsystem` (all); `wishem/agent/wish-list` "Only the agent subsystem reports"

Files: `agent`: `src/adapters/types.ts`, `src/adapters/prompt.ts` and `prompt.test.ts` (`wishPrompt`), `src/adapters/scripted.ts` and `scripted.test.ts`, `src/runner/attach.ts`, `src/runner/undo.ts` (the later changes and the text), `src/runner/attach.test.ts`, `src/runner/undo.test.ts` (new), `src/test-support.ts` (a fixture with the code parts, the stores, `createWishList`, a tool server, and `attachAgent`), `src/index.ts`, `package.json` (the subpath `./adapters/scripted` when the `./*` export does not cover it), `README.md` ("The agent subsystem", "The adapters"); `.changeset/876-02-agent-subsystem.md`

Interfaces: consumes `createWishList`, `agentInputs`, `startToolServer`, `openSession`, `SYSTEM_PROMPT_FILE`; produces `attachAgent`, `AgentOptions`, `AgentRunner`, `AgentAdapter`, `WishRequest`, `AdapterEvent`, `AdapterResult`, `wishPrompt`, `createScriptedAdapter`, `AgentScript`

- [ ] 2.1 Write failing tests of `wishPrompt` (each line of D7, a line with no value is not written, the place of a panel) and of the scripted adapter (the calls go through the tool server with the token, a tool event for each call, the reply, `waitAfter` waits until the abort and resolves with no reply). Then write them. Verify the tests pass.
- [ ] 2.2 Write failing tests in `attach.test.ts` with a real hub, a real tool server, the code parts `code` and `product-code`, and the scripted adapter: each scenario of `wishem/agent/agent-subsystem` except the undo scenarios, with the exact texts and the terminal lines of D3. The stop: hold on the `applied` event of the write, then `agent/stop`; expect the status `stopped`, 1 change, the write stays, and `401` for the token. The time limit: `timeoutMs` 200 with a script that waits. The rewind: a rewind during a wish, and a rewind to a position while an earlier wish ran (a history in which the restored status differs from the current one). `close()` during a wish. Then write `attachAgent`. Verify the tests pass.
- [ ] 2.3 Write failing tests in `undo.test.ts`: an undo of a wish that wrote `Count.ts`, added `Hold`, and set a field (each restored value differs from the current one); two undos in a row; a later `code/set-files` from a second port (the refusal text of D5 with one change, then with two changes and `the model of the product`); `includeLater` with `later` in the result; a record whose start is after the first input of the wish (`recordLimit` and `checkpointInterval` of the hub); and the entry after the undo keeps `done`, its reply, and `undone`. Then write the undo. Verify the tests pass.
- [ ] 2.4 Document the agent subsystem, the adapter interface, and the scripted adapter in `agent/README.md`. Add the changeset (minor of `agent`, patch of `@thrashplay/wishem`). Run lint, the type check, the tests, and the build of `agent`.

## Task 3: The Claude adapter

Read: design.md "Context", D7, D8, D9, "Problems", "Interfaces" (the adapters), "Security", "Failure Modes"; spec `wishem/agent/claude-adapter` (all); `design-record.md` "The check of the flags of `claude -p`"

Files: `agent`: `src/adapters/claude.ts`, `src/adapters/claude-stream.ts` (the parser and the problems), `src/adapters/claude-stream.test.ts`, `src/adapters/claude.test.ts`, `src/adapters/reaper.ts` (new), `tests/fake-claude.mjs`, `tests/fake/*.json` (scripts of the fake), `tests/claude-stream/*.ndjson` (fixtures: `success`, `not-logged-in`, `usage-limit`, `failure`, `tools-not-allowed`, `no-tool-server`), `src/index.ts`, `README.md` ("The Claude adapter"); `.changeset/876-03-claude-adapter.md`

Interfaces: consumes `AgentAdapter`, `WishRequest`, `wishPrompt`, `SYSTEM_PROMPT_FILE`; produces `createClaudeAdapter`, `ClaudeAdapterOptions`

- [ ] 3.1 Write the fixtures from the documented shapes of design-record.md (a comment line in no fixture: each line is JSON or a deliberate line that is not JSON). Write failing tests of the parser: each item of D9, each problem text of "Problems" with the exact text, `resetsAt` in seconds and in milliseconds, a line that is not JSON, an unknown type, and a text of more than 300 characters. Then write the parser. Verify the tests pass.
- [ ] 3.2 Write `tests/fake-claude.mjs`: it writes its arguments and the names of its environment variables (not their values, except a check that `WISHEM_TOOL_TOKEN` is set) to a file that the test names, reads the standard input, reads the script of `WISHEM_FAKE_CLAUDE`, calls the tools of the script through the URL and the header of `--mcp-config` with the expanded token (MCP client), prints the lines of a fixture, prints `fake: waiting` to its error output and waits when the script says so (also with a child process `node -e "setInterval(() => {}, 1000)"`), and ends with the exit code of the script.
- [ ] 3.3 Write failing tests in `claude.test.ts` with the fake command (real processes, a real hub and tool server): the arguments of D8 exactly, no token and no wish text in the arguments, the prompt on the standard input, a tool call of the fake that reaches the hub with the wish ID as the source, the reply, each problem fixture, `not-installed` with a command that does not exist, `tools-not-allowed` stops the fake before a call, an exit with no result (`boom`, exit code 3), a stop at `fake: waiting` that ends the fake and its child (check each PID with `process.kill(pid, 0)` after the `exit` event), and the reaper: a parent Node.js process that runs the adapter gets `SIGKILL`, and the group ends within the limit. The working folder of the fake is gone after the run. Then write the adapter and the reaper. Verify the tests pass with Node.js 24 and 26.
- [ ] 3.4 Document the Claude adapter in `agent/README.md`: the arguments, the token, the tools, the problems, and that a test replaces the command. Add the changeset (minor of `agent`, patch of `@thrashplay/wishem`). Run lint, the type check, the tests, and the build of `agent`.

## Task 4: The workbench runs wishes, the test guide, and the documents

Read: design.md "Context", D3, D4, D8 (the command), "C4 diagrams", "Open work in the same files", "Issues of the same files", "The test guide"; spec `wishem/workbench/start` (the delta), `wishem/architecture/diagrams` (the delta), `wishem/agent/agent-subsystem` "One undo removes each change of one wish" and "An undo does not remove a later change of a person with no sign"

Files: `workbench-app`: `scripts/start.ts` (`createWishList` in the subsystems also with no product, `attachAgent` after the tool server, the option `agent`, the variable `WISHEM_TEST_CLAUDE_COMMAND`, `close` in the order agent, tool server), `src/start.agent.guide.test.ts` (new), `src/test/code-guide.ts` (the option `agent` for `startGuide`), `tests/fixtures/agent/` (new: the scripts of the guide), `README.md`; `agent/tests/fake/flicker.json`, `agent/tests/fake/wait.json`; `docs/architecture/README.md`, `docs/architecture/render.mjs`, and the SVG files it writes; `docs/designer-guide.md` (the requirement of the Claude command and the three problems); `nodejs/wishem/CLAUDE.md` (the lines of `agent` and `workbench-app`); `.changeset/876-04-workbench-agent.md`

Interfaces: consumes `createWishList`, `attachAgent`, `createClaudeAdapter`, `createScriptedAdapter`; produces `WorkbenchOptions.agent`

- [ ] 4.1 Write the failing test `start.agent.guide.test.ts` (real processes, `startGuide` with copies in a `mkdtemp` folder, `play` started first): steps 1 to 5 of the test guide with the scripted adapter through the option `agent` (the same calls as `flicker.json` and `wait.json`), with the exact texts and lines; then steps 1, 4, and 6 with the Claude adapter and `WISHEM_TEST_CLAUDE_COMMAND` set to the fake command, also the stop of the workbench during a wish of the fake (no process of `fake-claude` is left). Then change `start.ts`. Verify the test passes with Node.js 24 and 26.
- [ ] 4.2 Do steps 1 to 6 of the test guide by hand on the branch, and give each real result in the report. Do not do step 7: it needs the approval of the owner.
- [ ] 4.3 Change `render.mjs` and the text of `docs/architecture/README.md`: the context diagram (Claude command, Anthropic), the container diagram (the agent process and its reaper, the count of containers), and the component diagram of the workbench process (the agent subsystem; the MCP client is the agent process), as the spec delta says. Run `node nodejs/wishem/docs/architecture/render.mjs`, look at each changed diagram in each theme (the `diagrams` skill), and run `render.mjs --check`.
- [ ] 4.4 Update the READMEs, `docs/designer-guide.md`, and `nodejs/wishem/CLAUDE.md`. Add the changeset (minor of `workbench-app`, patch of `@thrashplay/wishem`). Run lint, the type check, and the tests of `workbench-app` (by file: the new test, `start.tools.test.ts`, `start.test.ts`) and of `docs-check`.

## Workflow follow-up

- Before the archive, read the main specs `wishem/workbench/start` and `wishem/architecture/diagrams` on `main` again (this change only adds requirements to them).
- Ask the owner for step 7 of the test guide (a real call of `claude -p`), and record the real lines of the stream in `design-record.md`.
- Archive the change, then finish with `superpowers:finishing-a-development-branch`.
