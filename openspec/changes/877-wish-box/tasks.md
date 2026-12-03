# Tasks

Order: 1; 2 (after 1); 3 (after 2); 4 (after 3); 5 (after 4); 6 (after 2 and 4). No break-test step (the owner paused break-tests). No Godot work.

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. When a name of design.md "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes or a browser that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with no pipe. Exit code 75: run the same command again, at most 40 times. Exit code 124: stop and report it. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes or a browser keeps a margin: each time limit is at least 3 times the expected time in CI (CI is about 6 times slower than a local run, so the limit is at least 18 times the local time; measure each local time first, and give it in the report). Each wait has its own limit, the sum of the waits is less than the test timeout, and the test leaves no process, on a pass or on a failure: it kills each process that it knows, or its process group.
- A hold point is an event: an `applied` event, a change of the part `agent` that the page shows, a call of `onCodeSync`, a tool event of the adapter, or the line `fake: waiting`. A delay or a poll is not a hold point. A test that proves that something does not occur waits for a later known event, not for a time.
- A test of a step that restores a state (an undo, a rewind) uses a history in which each restored value differs from the current value.
- No test starts the real `claude` command, and no test calls the npm registry. A test of the Claude adapter uses the fake command `agent/tests/fake-claude.mjs`. Known flaky: #1201 (two start guide tests). A failure of those two is not a finding of the task.
- Run the tests with real processes with Node.js 24 and Node.js 26: `PATH="/home/sean/.nvm/versions/node/v26.13.1/bin:$PATH" node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Give the version of each run in the report. When a guide test of `workbench-app` fails under Node.js 24 for the known reason of #968 T4-M5 (the workbench needs Node.js 26), give the failing line in the report.
- UI: design tokens and semantic classes only, no raw color. Reuse the components that design.md "UI" names. Each new component and state is in the style guide in the same task, with its screenshot baselines (`node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui:update tests/style-guide.spec.ts`, then `test:ui` with the same file), and the axe test passes. Look at each new baseline image in each theme.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree, the report as `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it. No command removes a path that comes from a variable or a glob.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Task 1: The tool reply and the answer of the session

Read: design.md "Context", D1, "Interfaces" (the parts `answer.ts`, `sessions.ts`, `tool-server.ts`, `tools/types.ts`, `tools/reply.ts`), "Examples" (the call of `reply`), "Security"; spec `wishem/agent/tool-server` (all of this delta); spec `wishem/agent/guide` (all of this delta)

Files: `agent`: `src/wishes/answer.ts` (new), `src/wishes/index.ts`, `src/tools/schemas.ts`, `src/tools/reply.ts` (new), `src/tools/reply.test.ts` (new), `src/tools/types.ts`, `src/sessions.ts`, `src/sessions.test.ts`, `src/tool-server.ts`, `src/mcp.ts`, `src/tool-server.test.ts` (the tool list), `prompt/system.md`, `guide/workbench-and-product.md`, `src/system-prompt.test.ts`, `src/guide-topics.test.ts`, `README.md` ("The tools": `reply`); `.changeset/877-01-reply-tool.md`

Interfaces: consumes `liveInputs` (`runner/undo.ts`), `ToolContext`; produces `WishAnswer`, `AnswerTarget`, `ANSWER_LIMITS`, `isWishAnswer`, `TAG_OF`, `replySchema`, `reply`, `WishSession.answer()`, `OpenSession.setAnswer`

- [ ] 1.1 Write failing tests in `reply.test.ts` with the fixture of `test-support.ts`: each scenario of the tool-server delta (an answer of a product change, the arguments that are not correct at each limit of `ANSWER_LIMITS` plus one, a tag with no change, a change with no tag, a wish with no change, a write after the reply), also a wish whose change a rewind removed (no live input, so a tag of that target is an error), and a reply of a second session that does not change the answer of the first. Then write `answer.ts`, `replySchema`, `reply`, and the answer of the session. Verify the tests pass.
- [ ] 1.2 Add `reply` as the last tool of `TOOLS`. Update the scenario "The list of the tools" in `tool-server.test.ts`. Verify that the test fails before the change and passes after it.
- [ ] 1.3 Update `prompt/system.md` ("Your tools" and "Your reply": call `reply` after the last change, with each change and its target and each assumption, and again after a later change) and `guide/workbench-and-product.md` (the section "Tag each change in the reply" with one JSON example of `reply`, and a new section "The context of a wish" with the three lines and the form `<target>:<entity ID>`). Add tests for the two guide requirements in `guide-topics.test.ts` and `system-prompt.test.ts`. Verify the tests pass, also the test that the system prompt names each tool.
- [ ] 1.4 Document `reply` in `agent/README.md`. Add the changeset (minor of `agent`, patch of `@thrashplay/wishem`). Run lint, the type check, the tests, and the build of `agent`.

## Task 2: The answer in the entry, and the last turns

Read: design.md "Context", D2, D3, "Interfaces" (the parts `wish-list.ts` and `turns.ts`), "Data Model"; spec `wishem/agent/wish-list` (all of this delta); spec `wishem/agent/agent-subsystem` (all of this delta)

Files: `agent`: `src/wishes/wish-list.ts`, `src/wishes/wish-list.test.ts`, `src/wishes/turns.ts` (new), `src/wishes/turns.test.ts` (new), `src/wishes/index.ts`, `src/runner/attach.ts`, `src/runner/attach.test.ts`, `README.md` ("The wish list": the answer and `lastTurns`); `nodejs/wishem/docs/glossary.md` ("Answer (of a wish)"); `.changeset/877-01-reply-tool.md` (the same changeset)

Interfaces: consumes `WishAnswer`, `isWishAnswer`, `TAG_OF`, `WishSession.answer()`; produces `WishEntry.answer`, `WishReport.answer`, `lastTurns`, `turnReply`, `TURN_COUNT`, `TURN_TEXT_LIMIT`

- [ ] 2.1 Write failing tests in `wish-list.test.ts`: each scenario of "The entry holds the answer of the agent", each limit of the answer, and a replay of the record in a second hub that gives an equal part with the answer. Then change `parseWishReport` and `setEntry`. Verify the tests pass.
- [ ] 2.2 Write failing tests in `turns.test.ts`: each scenario of "The last turns of a new wish" and "The reply of a turn", also an entry that runs (not a turn), a stopped entry with the problem of the time limit, an entry with no reply and no problem, a cut at 2000 with a surrogate pair at 1998, and a text of exactly 2000 characters (no cut). Then write `turns.ts`. Verify the tests pass, and that the test of 1.2 of #876 (no `node:` import in `src/wishes/`) still passes.
- [ ] 2.3 Write failing tests in `attach.test.ts` with the scripted adapter: each scenario of the agent-subsystem delta (a wish that calls `reply`, a stop after the reply, a rewind to a position where the wish ran), a failed adapter after a reply, and a wish with no call of `reply` (no answer). Use a rewind history in which the answer differs. Then change `attach.ts` (`reportOf`, `wishKey`, the end report). Verify the tests pass.
- [ ] 2.4 Update `agent/README.md` and the glossary. Run lint, the type check, the tests, and the build of `agent`.

## Task 3: The components of the wish box

Read: design.md "Context", D5, "Interfaces" (the parts `WishTurn.tsx`, `UndoCheck.tsx`, `WishDock.tsx`), "UI"; spec `wishem/design-system/component-catalog` (all of this delta); spec `wishem/workbench/wish-box` "Each text of the agent shows as plain text", "The wish dock with a keyboard"

Files: `workbench-app`: `src/components/WishTurn.tsx`, `WishTurn.test.tsx`, `UndoCheck.tsx`, `UndoCheck.test.tsx`, `WishDock.tsx`, `WishDock.test.tsx` (all new), `src/style-guide/sections/components/WishBoxSpecimens.tsx` (new), `src/style-guide/sections/Components.tsx`, `tests/style-guide.spec.ts` (only when a new specimen needs a fixed state), `tests/__screenshots__/components-light.png`, `components-dark.png`, `README.md` ("Components")

Interfaces: consumes `WishAnswer`, `WishStatus` (`@thrashplay/wishem-agent/wishes`), `PromptBox`, `MakerLine`, `SpiritLine`, `Badge`, `Callout`, `Button`; produces `WishTurn`, `WishTurnProps`, `UndoCheck`, `UndoCheckProps`, `WishDock`, `WishDockProps`

- [ ] 3.1 Write failing tests for `WishTurn`: each state of the catalog requirement "The turn of a wish" (working with and with no tool, reply with an answer, reply with no answer and changes, stopped with 0, 1, and 2 changes and with a problem, failed with and with no changes, undone), and the HTML reply of the spec scenario "A reply with HTML" in the wish, the reply, the answer text, a change, an assumption, and a problem: the text shows with each character, the turn has no `img`, `script`, `a`, or `b` element, and a `window` flag stays unset. Then write `WishTurn`. Verify the tests pass.
- [ ] 3.2 Write failing tests for `UndoCheck` (the scenario of the catalog, each note alone, the buttons, `busy`, and focus on `Cancel` at the first draw) and for `WishDock` (the empty dock, the working state with `Stop`, `canUndo`, `undoBusy`, the lines `Not sent.` and `Not undone.`, the disabled reasons, the log with `tabIndex` 0 and the name `Conversation`, the scroll to the end when a turn is added, the focus order of the spec "The wish dock with a keyboard", and the return of focus to `Undo last wish` when the check closes). Then write both. Add a test that reads each new `.tsx` file of the wish box and fails when it holds `dangerouslySetInnerHTML`. Verify the tests pass.
- [ ] 3.3 Add `WishBoxSpecimens` with each specimen of the catalog requirement "The style guide shows the wish box" (a fixed spinner state, as the prompt box specimens have), and add it to `Components.tsx`. Update the baselines, look at each image in each theme, and verify that `test:ui` passes `style-guide.spec.ts` with no axe violation.
- [ ] 3.4 Document the three components in `workbench-app/README.md`. Run lint, the type check, and the tests of `workbench-app`.

## Task 4: The wish tool and the place in the shell

Read: design.md "Context", D4, D6, D7, D8, "Interfaces" (the parts `WishTool.tsx` and `ProductTool.tsx`), "Data Model" (the state diagram), "Sequence", "Failure Modes", "UI" (the wireframe and "Keyboard and focus"); spec `wishem/workbench/wish-box` (all)

Files: `workbench-app`: `src/tools/WishTool.tsx` (new), `src/tools/WishTool.test.tsx` (new), `src/tools/ProductTool.tsx`, `src/tools/ProductTool.test.tsx`, `src/Page.tsx`, `src/Page.test.tsx`, `README.md` ("The page": the wish box); `.changeset/877-02-wish-box.md`

Interfaces: consumes `WishDock`, `agentInputs`, `lastTurns`, `AgentPart`, `usePart`, `sendInput`, `outcomeText`; produces `WishTool`, `WishToolProps`, `ProductToolProps.onSelection`

- [ ] 4.1 Write failing tests in `ProductTool.test.tsx`: `onSelection` gets `[]` at the start, `["product:<id>"]` after a select, `["workbench:<id>"]` after a change of the model and a select, and `[]` after the removal of the selected entity. Then change `ProductTool`. Verify the tests pass.
- [ ] 4.2 Write failing tests in `WishTool.test.tsx` with a real hub (`createStore`, `createWishList`) and a port of the page: a send gives `agent/wish` with a wish ID of the right form, the text, the place, the selection, and `lastTurns` of the part; a refused wish shows `Not sent.` with the problem and keeps the text; the working state from a report of `agent-runner` (also a wish of a different port); `Stop` sends `agent/stop`; the turn shows each tool name of each report; a failed report shows the problem; `Undo last wish` enabled and disabled per the spec; a refused undo with `laterSeqs` opens the check; `Undo all` sends `includeLater`; a new refusal replaces the list; `Cancel` sends nothing; a refusal with no list shows `Not undone.`; a done undo closes the check. A test reports for `agent-runner` through its own port, as the agent subsystem does. Then write `WishTool`. Verify the tests pass.
- [ ] 4.3 Add the dock to `Page` (D7) and pass the selection. Update `Page.test.tsx`: the region `Wishes` with a part `agent`, no region with no part, and the order of the regions. Verify each test of `workbench-app` passes.
- [ ] 4.4 Document the wish box in `workbench-app/README.md`. Add the changeset (minor of `workbench-app`, patch of `@thrashplay/wishem`). Run lint, the type check, the tests, and the build of `workbench-app`.

## Task 5: The browser test of the wish box

Read: design.md D9, "The test guide", "Issues of the same files"; spec `wishem/workbench/wish-box` (all)

Files: `workbench-app`: `scripts/e2e-server.ts` (the mode `--wish-box`), `src/e2e-server.modes.test.ts`, `tests/wish-box-agent.ts` (new), `tests/fixtures/wish-box/scripts.json` (new: `make the color fill flicker`, `wait`, `show html`, `no tags`, and `make me an iron ring sprite` with the calls of `tests/fixtures/asset-calls.json`; each script that changes the model ends with `reply`, except `no tags`), `tests/wish-box.guide.spec.ts` (new), `playwright.config.ts` (the server at port 4198)

Interfaces: consumes `createScriptedAdapter`, `AgentScript`, the option `agent` of `start.ts`, the region `Wishes`; produces the mode `--wish-box` and the route `/__wish-requests`

- [ ] 5.1 Write a failing test in `e2e-server.modes.test.ts` for the mode `--wish-box` (its port, its folders from `mkdtemp`, the removal of its folders when it stops, and the route). Then add the mode and the adapter. Verify the test passes.
- [ ] 5.2 Write `wish-box.guide.spec.ts`: steps 1 to 7 and 9 of "The test guide", each with its result, through the page only (the files are read from the folders of the server). Hold points: the tool names and the badges that the page shows. Verify that it passes with `test:ui` (`WISHEM_E2E_SERVERS=wish-box`), then break the send of the selection and the plain text of the reply on purpose, show the two failures, and restore the code.
- [ ] 5.3 Run `test:ui` of `workbench-app` for `style-guide.spec.ts` and `wish-box.guide.spec.ts`, one file in each command, and verify that both pass. Give the time of the new spec and of its longest wait in the report. The final review runs the full `test:ui`.

## Task 6: The fake Claude command path, and the documents

Read: design.md D3, D9, "The test guide" (the automated forms), "Open work in the same files"; spec `wishem/agent/agent-subsystem` (all of this delta); spec `wishem/agent/wish-list` "The last turns of a new wish"

Files: `agent`: `tests/fake/reply.json` (new), `tests/claude-stream/html-reply.ndjson` (new); `workbench-app`: `src/start.wish-box.guide.test.ts` (new); `nodejs/wishem/docs/designer-guide.md` (new section "Make a wish"), `nodejs/wishem/CLAUDE.md` (the line of `workbench-app`)

Interfaces: consumes `startGuide`, `drive` (`src/test/code-guide.ts`), `copyFakeScript`, `FAKE_COMMAND` (`tests/start-fake.ts`), `lastTurns`, `agentInputs`

- [ ] 6.1 Write `start.wish-box.guide.test.ts` with the Claude adapter and the fake command: wish 1 with `reply.json` gives an entry with the answer of the call of `reply` and the reply text of `html-reply` with each character; wish 2 with a payload from `lastTurns` gives a record of the fake whose standard input has `The last turns:`, the wish of wish 1, the line `[game] ...`, `The selection: product:<id>.`, and `The place of the wish: the wish box.`; no process of the fake is left. Run it with Node.js 24 and Node.js 26. Break the copy of the answer in `attach.ts` on purpose, show the failure, and restore it.
- [ ] 6.2 Write the section "Make a wish" of `designer-guide.md`: the dock, Enter and Shift+Enter, the working state and `Stop`, the tags `game` and `workbench`, the assumptions, the line `The agent did not tag its changes.`, `Undo last wish` and the undo check, what each wish carries (the last 6 wishes, the selection), and that the conversation lasts for the run. Change the line of `workbench-app` in `nodejs/wishem/CLAUDE.md` to name the wish box. Run lint, the type check, and the tests of `agent` and `workbench-app`.

## Workflow follow-up

- The final review does steps 1 to 9 of "The test guide", runs `node nodejs/wishem/docs/architecture/render.mjs --check`, and runs `build typecheck test` and `test:ui` with the filters `...@thrashplay/wishem-agent` and `...@thrashplay/wishem-workbench-app`.
- Step 10 waits for the owner.
- Archive the change after the reviews, and update #870 (question 4 is decided).
