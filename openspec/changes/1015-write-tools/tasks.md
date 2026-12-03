# Tasks

Order: 1; 2 (after 1); 3 (after 2). When #901 (PR #1187) is on `main`, merge `main` into the branch before Task 1 (design.md "Open work in the same files"). Task 3 needs the mode `--agent-ring` of `scripts/e2e-server.ts` from #901: when #901 is not on `main` at Task 3, stop and report it.

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. When a name of design.md "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes or a browser that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with no pipe. Exit code 75: run the same command again, at most 40 times. Exit code 124: stop and report it. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes or a browser keeps a margin: each time limit is at least 3 times the expected time in CI (CI is about 6 times slower than a local run, so the limit is at least 18 times the local time), each wait has its own limit, the sum of the waits is less than the test timeout, and the test leaves no process, on a pass or on a failure (it kills each process that it knows, or its process group).
- A hold point is an event: a promise of `holdBeforeSubmit`, a call of `onCodeSync`, an `applied` event, or a line of the output. A delay or a poll is not a hold point. A test that proves that something does not occur waits for a later known event, not for a time.
- A test of a step that restores a state uses a history in which each restored value differs from the current value.
- A test that edits a file that a watch reads says how it saves: in place with `writeFile`, or by rename (a temporary name that starts with `.`, in the same folder).
- The code check process runs `dist/` of `agent`. Build `@thrashplay/wishem-agent` before the first failing run and after each change of a source.
- Run the tests with real processes with Node.js 24 and Node.js 26. Put the other version first in the path: `PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH" node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Give the version of each run in the report.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree, the report as `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it. No command removes a path that comes from a variable or a glob.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The tools writeScript and writeView

Read: design.md "Context", D1, D2, D3, D4, "Interfaces", "Examples", "Security", "Failure Modes", "Open work in the same files"; spec `wishem/agent/code-write` (all); `wishem/agent/tool-server` "The tool server is an MCP endpoint on the loopback address"; `wishem/workbench/start` (the delta)

Files: `agent`: `src/tools/types.ts`, `src/tools/schemas.ts`, `src/tools/code-state.ts` (new: `codeTexts`), `src/tools/write-code.ts` and `write-code.test.ts` (new), `src/tools/change.ts` (a `submit` for a ready input), `src/mcp.ts`, `src/tool-server.ts`, `src/test-support.ts`, `src/tool-server.test.ts`, `src/index.ts`, `README.md` ("The write tools"); `workbench-app`: `scripts/start.ts`, `src/start.write-tools.test.ts` (new); `.changeset/1015-01-write-tools.md`

Interfaces: produces `writeScript`, `writeView`, `TargetFolders.readOnly`, `ToolServerOptions.codeParts`, `ToolContext.codeParts`, `ToolContext.record`, `codeTexts`

- [ ] 1.1 Write failing tests in `write-code.test.ts` with a hub that has the parts `store`, `product`, `code`, and `product-code` and a real checker: each scenario of `wishem/agent/code-write`, with the exact texts. Check the source of the input (the wish ID), that the input holds only the changed files, the sidecar text and key order of D3, and that each refusal sends no input and changes no file. Then write the tools, and register them in `mcp.ts` after `checkView`. Verify the tests pass.
- [ ] 1.2 Change the scenario "The list of the tools" in `tool-server.test.ts`, and add the session test: a write through the MCP transport has the wish ID as the source. Verify that `system-prompt.test.ts` now fails on the missing names, and leave it for Task 2: report the failing run, and mark the test `it.todo` with a comment that names Task 2. Verify the other tests of `agent` pass.
- [ ] 1.3 In `start.ts`, give `readOnly: ['views']` to the workbench folders of the tool server when `writeViews` is `false`. Write `start.write-tools.test.ts` (real processes): `startWorkbench({ writeViews: false })` with a copy of the views, a session, `writeView` of `AppBar` gives the text of a folder that is only read, no input, and the same bytes of `AppBar.tsx`; with the default, `writeView` gives `ok`. Verify it with Node.js 24 and 26.
- [ ] 1.4 Document the tools in `agent/README.md` with the example of design.md. Add the changeset (minor of `agent`, minor of `workbench-app`, patch of `@thrashplay/wishem`). Run lint, the type check, the tests, and the build of `agent` and `workbench-app` (the tests of `workbench-app` by file: the new test and `start.tools.test.ts`).

## Task 2: The reads from the state and the guide

Read: design.md "Context", D2 (the last paragraph), D5, D6, "Interfaces", "Open work in the same files"; spec `wishem/agent/tool-server` "The tools readScript and readView give the code and the sidecar", "readScript and readView say when the last change was a hand edit", "query gives the scripts and the views of the state"; `wishem/agent/code-check` (the delta); `wishem/agent/guide` (the delta)

Files: `agent`: `src/tools/code-state.ts` (`readCodeSidecars`, `lastCodeChange`) and `code-state.test.ts` (new), `src/tools/read-code.ts`, `read-code.test.ts`, `src/tools/query.ts`, `query.test.ts`, `src/tools/check-code.ts`, `check-code.test.ts`, `guide/script-api.md`, `guide/view-api.md`, `guide/sidecars.md`, `guide/workbench-and-product.md`, `prompt/system.md`, `src/system-prompt.test.ts`, `src/guide-check.test.ts`, `src/guide-topics.test.ts`, `README.md` ("The read tools", "The check tools"); `.changeset/1015-02-reads-from-state.md`

Interfaces: consumes `codeTexts`, `ToolContext.codeParts`, `ToolContext.record`; produces `readCodeSidecars`, `lastCodeChange`, the fields `changedBy` and `warnings` of a read

- [ ] 2.1 Write failing tests of `lastCodeChange`: no input (`start`), a write of a wish (`wish`), a hand edit (`person`), a rewind past the hand edit (`wish` again), a rewind to before each input (`start`), and an input of a different part (no effect). Each rewind test restores a value that differs from the current one. Then write it.
- [ ] 2.2 Write failing tests: `readScript` and `readView` read the part when the file on the disk differs; the scenarios of the hand edit with the exact warning; `query` from the part (a new script of the part that is not on the disk, a sidecar that does not parse); `checkScript` with no `sidecar` uses the sidecar of the part, and a helper text of the part replaces the file. Then change the tools. Keep each existing text of an error. Verify the tests of `agent` pass.
- [ ] 2.3 Change the topics and the system prompt (spec `wishem/agent/guide`, the delta): remove each sentence that says that no tool writes code, name `writeScript` and `writeView`, give the rule "read the code first, and keep each hand edit that the wish does not change", say that a write always writes a prop map, and say in `workbench-and-product` that a write is live, that one undo of the wish restores the code, and that a view of the installed workbench cannot be written. Restore the test of Task 1.2, and change `guide-check.test.ts` and `guide-topics.test.ts` to the new scenarios. Verify that the examples of the guide still pass the check.
- [ ] 2.4 Update the README sections. Add the changeset (minor of `agent`, patch of `@thrashplay/wishem`). Run lint, the type check, the tests, and the build of `agent`.

## Task 3: The joined test guide and the documents

Read: design.md D7, "Sequence", "Container diagram", "Issues of the same files", "Open work in the same files", "The test guide"; spec `wishem/workbench/code-state` (the delta), `wishem/agent/code-write` "writeScript and writeView write checked code as one input of the wish"

Files: `workbench-app`: `src/start.write-tools.guide.test.ts` (new), `tests/write-tools.guide.spec.ts` (new), `tests/fixtures/write-tools/write.json`, `read.json`, `leak.json` (new), `scripts/e2e-server.ts` (a mode `--write-tools` after the mode `--agent-ring`), `playwright.config.ts`, `.gitignore`, `README.md`; `docs/designer-guide.md` ("Undo", the agent), `docs/glossary.md` ("Tool (of the agent)"), `docs/architecture/README.md` and `render.mjs` (the text of the tool server), `nodejs/wishem/CLAUDE.md` (the line of `agent`); `.changeset/1015-03-write-guide.md`

Interfaces: consumes `writeScript`, `writeView`, `readScript` (`changedBy`), `query`

- [ ] 3.1 Write the fixtures of the guide with the code of the steps (the `Hold` script: `export default { 'time/advance': () => undefined } satisfies Handlers` with the type import of `./Hold.script.gen.ts`; confirm that the check passes it). Do steps 1 to 6 of the test guide by hand on the branch, and give each real result in the report.
- [ ] 3.2 Write `start.write-tools.guide.test.ts` (real processes, `startWorkbench` with copies in a `mkdtemp` folder, `play` started before the writes, one session): steps 1, 3, 4, 5, and 6, with `readScript` after the hand edit (`changedBy: "person"` and the warning) and after the restart (`changedBy: "start"`). Each wait has its own limit (a file or a part after `onCodeSync`: 5 s; a reload line: 15 s; the start: 20 s), and the test timeout is above the sum. Break the code on purpose (for example, send the input with no sidecar), show the failing run, and restore it. Verify it with Node.js 24 and 26.
- [ ] 3.3 Add the mode `--write-tools` to `e2e-server.ts` in the pattern of `--agent-ring` (its own folders, its port, the calls of `write.json` through `callThroughClient`, a path that answers the `seq` of call 1), and write `tests/write-tools.guide.spec.ts`: the page shows `Total` after the writes, and the first text after a rewind to `P`. Run it with `test:ui` of `workbench-app` (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/write-tools.guide.spec.ts`).
- [ ] 3.4 Update the documents of the Files line: the tool server reads and writes the code through the workbench construct, and reads the folders only for a check and for a file that is not state. Run `node nodejs/wishem/docs/architecture/render.mjs --check`. Add the changeset (patch of `workbench-app`). Run lint, the type check, and the tests of `workbench-app` (by file) and of `docs-check`.

## Workflow follow-up

- Before the archive, copy the requirement "The tool server is an MCP endpoint on the loopback address" from `main` again (#901 changes it), and insert `writeScript` and `writeView` after `checkView`.
- Break-test `agent` (the `break-test` skill) before the final review.
- Archive the change, then finish with `superpowers:finishing-a-development-branch`.
