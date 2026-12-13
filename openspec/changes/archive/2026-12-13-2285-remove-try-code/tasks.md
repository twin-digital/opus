# Tasks

## Task 1: removeScript and removeView

Read: design.md "Context", D2, D3, D4, D6, "Interfaces", "Examples", "Failure Modes", "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/agent/code-write` requirement "removeScript and removeView remove a code file as one input of the wish"; spec `wishem/agent/tool-server` requirement "The tool server is an MCP endpoint on the loopback address"

Files: `nodejs/wishem/agent/src/tools/remove-code.ts` (new), `nodejs/wishem/agent/src/tools/remove-code.test.ts` (new), `nodejs/wishem/agent/src/tools/code-importers.ts` (new), `nodejs/wishem/agent/src/tools/code-importers.test.ts` (new), `nodejs/wishem/agent/src/tools/schemas.ts`, `nodejs/wishem/agent/src/mcp.ts`, `nodejs/wishem/agent/src/tool-server.test.ts`, `nodejs/wishem/agent/README.md`, `nodejs/wishem/docs/architecture/README.md`, `.changeset/2285-01-remove-code-tools.md`, `.changeset/2285-04-dependents.md`
Interfaces: produces `removeScriptSchema`, `removeViewSchema`, `RemoveCodeArgs`, `codeImportersOf`, and the tools `removeScript` and `removeView`

- [x] 1.0 Check PR 2193 (#2147). If it is merged, rebase on `main`, use `importersOf` of `helper-files.ts` and `readOnlyRefusal` and `noCodePartRefusal` of `code-refusals.ts` (`done = 'removed'`), do not create `code-importers.ts` or `code-importers.test.ts` (skip 1.1, and step 1 of the test guide runs only `remove-code.test.ts`), and make the helper refusal of D2 step 5 agree with the helper refusal of `write-code.ts` if that text changed. Else follow D2 and D3. In each case, make the tool list of the MODIFIED requirement of the tool-server delta name each tool that `mcp.ts` of `main` registers, in that order, with `removeScript` and `removeView` after `editView`
- [x] 1.1 Write `code-importers.test.ts` (a static import, an `export from`, a `.js` path to a `.ts` file, a dynamic import, a file that imports nothing, the order of the result); show the failing run, then implement `codeImportersOf` (D3) and verify the tests pass
- [x] 1.2 Write `remove-code.test.ts` with each scenario of the requirement except "The change list shows a removal" and "Undo of the wish" (those need the agent subsystem and are in 1.3), plus a sidecar with no code file and a closed session; show the failing run
- [x] 1.3 Add to `remove-code.test.ts` the scenarios "The change list shows a removal" and "Undo of the wish" with `startAgentFixture` and `createScriptedAdapter`; show the failing run
- [x] 1.4 Implement `remove-code.ts` (D2, D4), the schemas, and the registration in `mcp.ts` after `editView` with `destructive: true` and the descriptions of D6; verify the tests of 1.2 and 1.3 and the tool-list test of `tool-server.test.ts` pass, with `removeScript` and `removeView` after `editView`
- [x] 1.5 Write the section "The remove tools" of `agent/README.md` (arguments, result, each refusal text, the importer rule, the undo), and name `removeScript` and `removeView` with the tools that send one `set-files` input in `docs/architecture/README.md`; verify that each README names both tools
- [x] 1.6 Add the changesets `2285-01-remove-code-tools.md` (agent minor) and `2285-04-dependents.md` (workbench-app, workbench-archive, designer-driver, docs-check, three-renderers: patch), and verify steps 1 and 2 of the test guide pass

## Task 2: A try file is no change of its target for reply

Read: design.md "Context", D5, "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/agent/tool-server` requirement "A script or a view that the wish added and removed is no change of its target"; spec `wishem/agent/tool-server` requirement "The tool reply checks the targets against the changes of the wish"; spec `wishem/agent/tool-server` requirement "A change after the reply removes the answer"

Files: `nodejs/wishem/agent/src/tools/types.ts`, `nodejs/wishem/agent/src/tools/change.ts`, `nodejs/wishem/agent/src/tools/reply.ts`, `nodejs/wishem/agent/src/tools/reply.test.ts`, `nodejs/wishem/agent/src/sessions.ts`, `nodejs/wishem/agent/src/sessions.test.ts`, `nodejs/wishem/agent/src/tools/remove-code.wish.test.ts` (new), `nodejs/wishem/agent/README.md`, `.changeset/2285-02-reply-try-files.md`
Interfaces: consumes `removeView` and `removeScript` (Task 1); produces `SessionState.touched`, `SessionState.added`, and the `added` member of `AnswerContext`

- [x] 2.1 Write the tests of the three scenarios of the new requirement in `reply.test.ts`, and a test in `sessions.test.ts` that the kept answer of a wish with a try view of the workbench and one change of the target `product` stays; show the failing run
- [x] 2.2 Implement D5 (`touched` and `added` in the session state, the paths in `submit`, the try paths in `answerProblem`, `state.added` in `sessions.ts`); verify the tests of 2.1 and the existing tests of `reply.test.ts`, `sessions.test.ts`, and `change.test.ts` pass with no change of their expectations
- [x] 2.3 Write `remove-code.wish.test.ts`, the fixture test of a repair wish of "Rules of the tests"; show the failing run on the code before 2.2 (or with `added` not set), then verify that it passes, 5 runs (3 plain, 2 under load)
- [x] 2.4 Add the try-path rule to the section of the tool `reply` in `agent/README.md`, add the changeset `2285-02-reply-try-files.md` (agent patch), and verify steps 3 and 4 of the test guide pass

## Task 3: The guide and the system prompt

Read: design.md D1, D6, "Rules of the tests", "The test guide"; spec `wishem/agent/guide` requirement "The guide and the system prompt give the tools that write code"; spec `wishem/agent/guide` requirement "The guide and the system prompt give the tools that remove code"; spec `wishem/agent/guide` requirement "The system prompt gives the rule for code of a try"

Files: `nodejs/wishem/agent/prompt/system.md`, `nodejs/wishem/agent/guide/script-api.md`, `nodejs/wishem/agent/guide/view-api.md`, `nodejs/wishem/agent/guide/workbench-and-product.md`, `nodejs/wishem/agent/src/system-prompt.test.ts`, `nodejs/wishem/agent/src/guide-topics.test.ts`, `.changeset/2285-03-try-rule.md`
Interfaces: consumes the tool names `removeScript` and `removeView` (Task 1)

- [x] 3.1 Write the tests: `system-prompt.test.ts` checks the two tool lines and the rule of a try word for word; `guide-topics.test.ts` checks that `script-api`, `view-api`, and `workbench-and-product` name `removeScript` and `removeView`, and that `workbench-and-product` says that one undo of the wish brings a removed script or view back; show the failing run
- [x] 3.2 Write the text of D6 in the prompt and the three topics; verify the tests of 3.1 and the existing tests of `guide-topics.test.ts`, `guide-examples.test.ts`, and `system-prompt.test.ts` pass
- [x] 3.3 Add the changeset `2285-03-try-rule.md` (agent patch), and verify step 5 of the test guide passes

## Workflow follow-up

- The lead adds one line for the rulings R1 and R2 to the review issue of the milestone [WSH] Design trial fixes.
- If this change merges before PR 2193, the lead agent tells the apply of #2147 to keep one of `codeImportersOf` and `importersOf`, for both tools, and to add `removeScript` and `removeView` after `editView` in the tool list of its tool-server delta.
- Archive the change after the review, and verify the archived specs.
