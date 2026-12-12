# Tasks

## Task 1: The check of a helper file

Read: design.md "Context", D1, "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/agent/code-check` requirement "The check of a helper file applies the rules of the check of its folder"; spec `wishem/agent/code-check` requirement "The check of a helper file has the limits of the check of a script"

Files: `nodejs/wishem/agent/src/check/checker.ts`, `nodejs/wishem/agent/src/check/problems.ts`, `nodejs/wishem/agent/src/check/messages.ts`, `nodejs/wishem/agent/src/check/check-program.ts`, `nodejs/wishem/agent/src/check/worker.ts`, `nodejs/wishem/agent/src/check/helper-cases.test.ts` (new)
Interfaces: produces `CodeChecker.checkHelper(kind, file, code, files, options)` and `CodeRequest.helper`

- [ ] 1.1 Write `helper-cases.test.ts` with each scenario of the two requirements (scripts folder and views folder, a rule of a script, a type error, no default export, the size limit); show the failing run
- [ ] 1.2 Add the helper request to `startCheck` (D1: no sidecar, no generated types, no probe, `checkRules` with no component type, the rules of an imported helper, the diagnostics, no default-export check) and `checkHelper` to the checker; verify step 1 of the test guide passes
- [ ] 1.3 Verify that `script-cases.test.ts`, `view-cases.test.ts`, and `check-program.test.ts` still pass

## Task 2: The helper files of a code part, readHelper, and the query list

Read: design.md "Context", D2, D3, D6, "Interfaces", "Rules of the tests", "The test guide"; spec `wishem/agent/tool-server` requirement "The tool server is an MCP endpoint on the loopback address"; spec `wishem/agent/tool-server` requirement "readHelper gives the text of a helper file"; spec `wishem/agent/tool-server` requirement "readHelper says when the last change was a hand edit"; spec `wishem/agent/tool-server` requirement "query lists the helper files of the target"; spec `wishem/agent/code-write` requirement "The name of a helper file of a tool"

Files: `nodejs/wishem/agent/src/tools/helper-files.ts` (new), `nodejs/wishem/agent/src/tools/helper-files.test.ts` (new), `nodejs/wishem/agent/src/tools/read-helper.ts` (new), `nodejs/wishem/agent/src/tools/helper-tools.test.ts` (new), `nodejs/wishem/agent/src/tools/query.ts`, `nodejs/wishem/agent/src/tools/query.test.ts`, `nodejs/wishem/agent/src/tools/schemas.ts`, `nodejs/wishem/agent/src/mcp.ts`, `nodejs/wishem/agent/src/tool-server.test.ts`
Interfaces: produces `isHelperFile`, `isWritableHelperName`, `helperFiles`, `importersOf`, `reachingCodeFiles`, `readHelperSchema`, and the tool `readHelper`

- [ ] 2.1 Write `helper-files.test.ts` for the name rules, `helperFiles`, `importersOf` (a static import, an `export from`, a dynamic import, a `.js` path to a `.ts` file, an import type) and `reachingCodeFiles` (a chain of two helper files, a cycle); show the failing run, then implement `helper-files.ts` and verify the tests pass
- [ ] 2.2 Write the `readHelper` tests in `helper-tools.test.ts` (each scenario of the two readHelper requirements); show the failing run, then implement `read-helper.ts`, the schema, and the registration in `mcp.ts`; verify the tests and the tool-list test of `tool-server.test.ts` pass, with `readHelper` after `editView`
- [ ] 2.3 Add `helpers` to the result of `query` with a test of each scenario of "query lists the helper files of the target"; verify step 2 of the test guide passes for `helper-files.test.ts` and `query.test.ts`

## Task 3: writeHelper

Read: design.md "Context", D2, D4, D6, "Interfaces", "Examples", "Failure Modes", "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/agent/tool-server` requirement "The tool server is an MCP endpoint on the loopback address"; spec `wishem/agent/code-write` requirement "The name of a helper file of a tool"; spec `wishem/agent/code-write` requirement "writeHelper writes a checked helper file as one input of the wish"; spec `wishem/agent/code-write` requirement "writeHelper checks each file that imports the helper file"; spec `wishem/agent/code-write` requirement "writeHelper refuses a write that the storage cannot do"; spec `wishem/agent/code-write` requirement "A hand edit during the check of a helper file stops the write"

Files: `nodejs/wishem/agent/src/tools/write-helper.ts` (new), `nodejs/wishem/agent/src/tools/code-refusals.ts` (new, functions moved from `write-code.ts`), `nodejs/wishem/agent/src/tools/write-code.ts`, `nodejs/wishem/agent/src/tools/write-code-test-support.ts` (exists after #2148: add the `rig` and `Setup` helpers that both test files need to it), `nodejs/wishem/agent/src/tools/write-code.test.ts`, `nodejs/wishem/agent/src/tools/helper-tools.test.ts`, `nodejs/wishem/agent/src/tools/schemas.ts`, `nodejs/wishem/agent/src/mcp.ts`, `nodejs/wishem/agent/src/tool-server.test.ts`, `nodejs/wishem/agent/README.md`, `nodejs/wishem/docs/architecture/README.md`
Interfaces: consumes `checkHelper` (Task 1), `isWritableHelperName`, `isHelperFile`, `reachingCodeFiles` (Task 2); produces the tool `writeHelper`

- [ ] 3.1 Write the `writeHelper` tests in `helper-tools.test.ts` (each scenario of the five requirements, with two importing scripts and one importing view); show the failing run
- [ ] 3.2 Move the shared refusal functions (`refusal`, `problemLine`, the case and disk-entry checks) of `write-code.ts`, as #2148 left it, to `code-refusals.ts` with no change of text, so that `writeScript`, `writeView`, `editScript`, and `editView` use it; verify `write-code.test.ts` and `edit-code.test.ts` pass with no change of their expectations
- [ ] 3.3 Implement `writeHelper` (D4, D6) and register it after `readHelper`; verify the tests of 3.1 and the tool-list test pass
- [ ] 3.4 Write the section "The helper tools" of `agent/README.md` (`readHelper`, `writeHelper`, the helper list of `query`, and `checkHelper` in "The code checker"), and name `readHelper`, `writeHelper`, and the `query` helper list in the tools that read and write code of `docs/architecture/README.md`; verify that each README names the three tools with the names of the code

## Task 4: removeHelper

Read: design.md "Context", D2, D5, D6, "Examples", "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/agent/tool-server` requirement "The tool server is an MCP endpoint on the loopback address"; spec `wishem/agent/code-write` requirement "The name of a helper file of a tool"; spec `wishem/agent/code-write` requirement "removeHelper removes a helper file that no file imports"

Files: `nodejs/wishem/agent/src/tools/write-helper.ts`, `nodejs/wishem/agent/src/tools/helper-tools.test.ts`, `nodejs/wishem/agent/src/tools/schemas.ts`, `nodejs/wishem/agent/src/mcp.ts`, `nodejs/wishem/agent/src/tool-server.test.ts`, `nodejs/wishem/agent/README.md`, `nodejs/wishem/docs/architecture/README.md`
Interfaces: consumes `importersOf`, `reachingCodeFiles` (Task 2) and `code-refusals.ts` (Task 3); produces the tool `removeHelper`

- [ ] 4.1 Write the `removeHelper` tests (each scenario of the requirement, a helper file that another helper file imports, and a hand edit during the call); show the failing run
- [ ] 4.2 Implement `removeHelper` (D5, D6) and register it after `writeHelper`; add it to "The helper tools" of `agent/README.md` and to `docs/architecture/README.md`; verify step 2 and step 3 of the test guide pass

## Task 5: The load error names the helper file at fault

Read: design.md "Context", D7, "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/scripts/script-contract` requirement "A load error names the helper file at fault"; spec `wishem/scripts/script-contract` requirement "The loader loads the scripts of a folder"

Files: `nodejs/wishem/scripts/src/read-sources.ts`, `nodejs/wishem/scripts/src/node.test.ts`, `nodejs/wishem/scripts/README.md`
Interfaces: produces the load error text `<code file>: the code file cannot be loaded: <helper file>:<line>: <text>`

- [ ] 5.1 Add tests to `node.test.ts` for each scenario of "A load error names the helper file at fault"; show the failing run
- [ ] 5.2 Implement `faultPlace` and use it in `readScriptSources`; verify step 4 of the test guide passes, and verify that `node.test.ts`, `script-errors.test.ts`, and the `product-build` tests that read `LOAD_ERROR` still pass
- [ ] 5.3 Add the form `<code file>: the code file cannot be loaded: <helper file>:<line>: <errorText>` to the load error text of `scripts/README.md`

## Task 6: The Problems row of a failed reload

Read: design.md "Context", D8, "Interfaces", "Examples", "Package Impact", "UI", "Rules of the tests", "The test guide"; spec `wishem/workbench/problems-panel` requirement "The panel shows a failed reload of the scripts"; spec `wishem/workbench/problems-panel` requirement "The panel follows the part"; spec `wishem/workbench/run-controls` requirement "The controls show a failed reload"

Files: `nodejs/wishem/workbench-app/src/tools/reload-problems.ts` (new), `nodejs/wishem/workbench-app/src/tools/reload-problems.test.ts` (new), `nodejs/wishem/workbench-app/src/Page.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProblemsSpecimens.tsx`, `nodejs/wishem/workbench-app/README.md`
Interfaces: consumes the load error text of Task 5 (the row also works with the text before Task 5); produces `reloadFile`, `reloadProblems`, `useReloadProblems`

- [ ] 6.1 Write `reload-problems.test.ts` for `reloadFile` (a helper file with a line, a code file only, a message of an other form) and `reloadProblems` (product, workbench, both, none); show the failing run, then implement and verify step 5 of the test guide passes
- [ ] 6.2 Pass the list to `useProblems` in `BottomDock`, with a component test that a part `update` with `reloadError` gives the row and that the row goes when `reloadError` is `null`; verify the test passes
- [ ] 6.3 Add the specimen row to `ProblemsSpecimens.tsx`; the style guide accessibility tests are a UI test run: run them only when the brief gives a UI test run, else CI gives the result and the screenshot baselines
- [ ] 6.4 Add the failed-reload row and `reload-problems.ts` to the Problems sources of `workbench-app/README.md` (the list of the sources and the text of `useProblems`)

## Task 7: A running game and the page load a changed helper file

Read: design.md "Context", D7, D8, "Rules of the tests", "The test guide"; spec `wishem/agent/code-write` requirement "A running game loads a written helper file with no restart"; spec `wishem/workbench/problems-panel` requirement "The panel shows a failed reload of the scripts"

Files: `nodejs/wishem/workbench-app/src/start.helper-tools.test.ts` (new), `nodejs/wishem/workbench-app/src/start.project-views.test.ts`, a shared support file for the HMR socket helpers (new, in `workbench-app/src/`)
Interfaces: consumes `writeHelper` (Task 3), the load error of Task 5, and the row of Task 6

- [ ] 7.1 Write `start.helper-tools.test.ts` with the pattern of `start.write-tools.test.ts`: `play` runs a `Count.ts` that adds `STEP` of `./rules.ts`; `writeHelper` writes `STEP` 10; each next tick adds 10 and the count does not go back
- [ ] 7.2 In the same file: a hand edit of `rules.ts` with a syntax error at line 4 gives `reloadError` that names `rules.ts:4`, and a correct save clears it
- [ ] 7.3 In the same file: use the HMR socket harness of `start.project-views.test.ts` (`openSocket`, `waitFor`, `updated`, `reloaded`, `loadNote`); move each helper that both files need to the shared support file, do not copy it. Request `Count.tsx` from the page server before the write. `picture.tsx` exports the string `LABEL` (not a component), so the update goes to the boundary `Count.tsx`. `writeHelper` of `views/picture.tsx` gives an `update` message for `Count.tsx` and no full reload; verify step 6 of the test guide passes, 5 runs (3 plain, 2 under load)

## Task 8: The guide, the prompt, and a scripted wish with a helper file

Read: design.md "Context", "Examples", "Package Impact", "Rules of the tests", "The test guide"; spec `wishem/agent/guide` requirement "The guide says when to use a helper file"; spec `wishem/agent/guide` requirement "A scripted wish moves a shared function into a helper file"; spec `wishem/agent/tool-server` requirement "The system prompt names the tools of a helper file"; spec `wishem/agent/code-write` requirement "The undo and the change list of a wish cover a helper file"

Before the apply: PR 2168 (#2148) merges first. Put each new section and line after the edit-tool text of #2148.

Files: `nodejs/wishem/agent/guide/script-api.md`, `nodejs/wishem/agent/guide/view-api.md`, `nodejs/wishem/agent/prompt/system.md`, `nodejs/wishem/agent/src/guide-topics.test.ts`, `nodejs/wishem/agent/src/system-prompt.test.ts`, `nodejs/wishem/agent/src/runner/undo.test.ts`, `.changeset/2147-*.md`
Interfaces: consumes the three tools (Tasks 2 to 4)

- [ ] 8.1 Add tests to `guide-topics.test.ts` for the section `Helper files` of both topics, and to `system-prompt.test.ts` for the three lines of the prompt; show the failing run, then write the text (STE). `checkMarkdown` checks each block as one module, so the helper file is one `ts` block that exports only, and the import of `./rules.ts` in a script shows as inline code, not as a `ts` block (each `ts` block is a whole module). Verify step 8 of the test guide passes
- [ ] 8.2 Add the scripted wish test to `undo.test.ts` (two scripts with `overlaps`, `readScript` ×2, `writeHelper`, `writeScript` ×2, the change list, one undo); verify step 7 of the test guide passes
- [ ] 8.3 Add the three changesets of "Package Impact"; verify `pnpm exec changeset status` lists the four packages

## Workflow follow-up

- Break-test `@thrashplay/wishem-agent` (the new helper modules) before the final review.
- Archive the change after the final review.
