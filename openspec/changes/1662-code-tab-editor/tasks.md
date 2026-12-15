# Tasks

The apply starts after #1640 is merged. When the merged props of the tab `Code` differ from the "Interfaces" of #1640 that this design names, stop and ask for a ruling.

The paths of `Files:` are relative to `nodejs/wishem/`, except `pnpm-workspace.yaml`, `pnpm-lock.yaml`, and `.changeset/` at the root of the repository.

## Task 1: saveCode on the tool server

Read: design.md D2, D3, "Interfaces", "Failure modes", "Rules of the tests"; spec `wishem/agent/code-write` (all)

Files: `agent/src/tools/save-code.ts` (new) and `agent/src/tools/save-code.test.ts` (new), `agent/src/tools/write-code.ts` (move the shared steps to functions that both use; no change of behavior), `agent/src/tool-server.ts` and `agent/src/tool-server.test.ts` (`saveCode`, the port `code-editor`, its close), `agent/src/index.ts` (export `SaveCodeArgs`, `SaveCodeOutcome`, `CODE_EDITOR_SOURCE`), `agent/README.md` (the save of a person), `.changeset/1662-01-agent-save-code.md`
Interfaces: produces `ToolServer.saveCode(args: SaveCodeArgs): Promise<SaveCodeOutcome>`, `CODE_EDITOR_SOURCE`

- [x] 1.1 Write the tests first and show the failing run: a save with a type error writes and gives the problem; a syntax error writes; the input has the source `code-editor` and `readScript` then gives `changedBy: "person"`; a sidecar path, a helper file, a read-only folder, and the workbench views folder are refused; a base that differs before the check, and a hand edit during the check (`holdBeforeSubmit` or a checker that waits) give `changed` and no input; code above the limit is refused with the text of `checkSizes`; a check error `time` writes with `checkNote`; `closed` is refused; the same text gives `unchanged` and no input; a hub refusal maps to the texts of `submit()`. Each test of `write-code.test.ts` and `edit-code.test.ts` still passes.
- [x] 1.2 Write the code. Run typecheck, lint, and test of `@thrashplay/wishem-agent` with `heavy.mjs`.
- [x] 1.3 Update the README. Add the changeset (minor of `@thrashplay/wishem-agent`).

## Task 2: The route of a save

Read: design.md D4, "Interfaces", "Examples", "The flow", "Rules of the tests"; spec `wishem/workbench/code-editor` "The route of a save"

Files: `workbench-app/scripts/code-routes.ts` (new) and `workbench-app/scripts/code-routes.test.ts` (new), `workbench-app/scripts/start.ts` (add `codePlugin` next to `sessionPlugin`), `workbench-app/src/start.code-save.test.ts` (new: a real start with a product copy, one save through the route), `workbench-app/src/tools/save-code.ts` (new: the page side) and its test, `workbench-app/README.md` (the route), `docs/architecture/README.md` (row Page: posts the code of a save to `POST /@wishem/code/save`; row Workbench process: the route and `scripts/code-routes.ts`; the tool server paragraph: `saveCode` and the hub port `code-editor`), `docs/architecture/render.mjs` (the label of the relationship Page to Workbench process; regenerate the SVG files with the `diagrams` skill), `.changeset/1662-02-workbench-app-code-route.md`
Interfaces: consumes `ToolServer.saveCode` of Task 1; produces `POST /@wishem/code/save`, `saveCode(args, fetcher?)` of the page

- [x] 2.1 Write the tests first and show the failing run: a good body gives 200 and the outcome; a foreign origin gives 403; `GET` gives 405 with `Allow: POST`; a body that is not JSON, a field that is not a string, and a target that is not `product` or `workbench` give 400; a body above 2 MiB gives 413; a refusal writes nothing. The page side gives `refused` `The workbench did not answer.` for a network fault and for a status that is not 200. The start test saves `scripts/Count.ts` and reads the file on the disk.
- [x] 2.2 Write the code. Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs` (the unit groups of `check-change.mjs` when one run is above 150 seconds).
- [x] 2.3 Update the README. Add the changeset (minor of `@thrashplay/wishem-workbench-app`).

## Task 3: The component CodeEditor

Read: design.md D1, D5, D11, "Interfaces", "UI", "Risks / Trade-offs"; spec `wishem/design-system/component-catalog` "The look of the code editor", "The marks of the code editor", "The style guide shows the code editor"; spec `wishem/workbench/code-editor` "The editor with a keyboard", "A save with problems is written"

Files: `pnpm-workspace.yaml` (catalog: the packages of D1), `workbench-app/package.json` (the dependencies with `catalog:`), `pnpm-lock.yaml`, `workbench-app/src/components/CodeEditor.tsx` (new) and `CodeEditor.test.tsx` (new), `workbench-app/src/style-guide/sections/components/CodeEditorSpecimens.tsx` (new: "Code editor, a file", "Code editor, problem line") and its test, `workbench-app/src/style-guide/sections/Components.tsx`, `workbench-app/tests/__screenshots__/` (new baselines from CI), `.changeset/1662-03-workbench-app-code-editor.md`
Interfaces: produces `CodeEditor`, `CodeEditorProps`, `createEditorState(path, text)`

- [x] 3.1 Add the catalog entries and run `pnpm install`. Record the license of each new package in the report, and the size of the page bundle before and after (`vite build` output).
- [x] 3.2 Write the tests first with the real `EditorView` and show the failing run: the text and the line numbers; `aria-label` `Code of scripts/Count.ts`; a key calls `onChange` with a new state; `Mod-s` calls `onSave` and the event has `defaultPrevented`; Tab inserts an indent; Esc, then Tab, does not insert one; problems give one diagnostic for each problem at its line and column; a line past the end goes to the last line; `markedLine` gives the line decoration; a new `state` prop replaces the text.
- [ ] 3.3 Write the code with the theme of tokens only (no raw color). Add the specimens in light and dark. Run `test:ui --project=style-guide --grep "type-panel"` with `heavy.mjs`; axe finds no violation. Take the baselines from the CI run of the pull request and look at each image.
- [x] 3.4 Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The tab Code edits and saves

Read: design.md D5, D6, D7, D9, D10, "Interfaces", "UI", "Failure modes"; spec `wishem/workbench/code-editor` "The files that the editor changes", "Each file keeps its text while the panel is open", "Save writes the file after the check", "The status line of a save", "A save with problems is written", "The mark of text that is not saved", "A change of the file outside the editor", "The choices of a change outside the editor", "The height of the editor", "The marked line of a go-to in the editor"; spec `wishem/workbench/component-type-panel` (all)

Files: `workbench-app/src/tools/code-drafts.ts` (new) and its test, `workbench-app/src/components/ComponentTypePanel.tsx` and its tests (`CodeEditProps`, the status line, the list `Problems of the last save`, the message of D7, `Not saved`, the help line, the flex layout), `workbench-app/src/tools/ComponentTypeTool.tsx` and its test (the drafts, the save, the follow of the part), `workbench-app/src/style-guide/sections/components/ComponentTypePanelSpecimens.tsx` and `CodeEditorSpecimens.tsx` ("Code editor, no file", "Code editor, not saved", "Code editor, saved with problems", "Code editor, changed outside"), `workbench-app/tests/__screenshots__/`, `workbench-app/tests/type-panel.guide.spec.ts` (when a test reads the read-only code region), `workbench-app/README.md` ("The component type panel"), `.changeset/1662-04-workbench-app-code-tab.md`
Interfaces: consumes `CodeEditor` of Task 3, `saveCode` of the page of Task 2, and `files`, `file`, `onFile`, `markedLine` of #1640

- [x] 4.1 Write the tests first and show the failing run: `isEditable` for each path kind and each target; the script of a product type shows in the editor, a sidecar and a workbench file read-only; a key shows `Not saved` and ` (not saved)` in `File`; Ctrl+S with the focus on `File` and on `Save` gives `defaultPrevented` and one save; a save sends `{ target, path, code, base }` and shows each status text of the spec; `Save` is disabled while a save runs; a refused save keeps the text; the problems list and the marks; a new text of the part with a clean draft shows in the editor; with a dirty draft it shows the message, and each button does what the spec says; the outcome `changed` shows the message; a draft survives a change of `File` and of the tab; `markedLine` of a go-to reaches the editor.
- [x] 4.2 Write the code. Add the specimens in light and dark. Run `test:ui --project=style-guide --grep "type-panel"` and `test:ui --project=type-panel` with `heavy.mjs`. Take the baselines from CI and look at each image.
- [x] 4.3 Update the README. Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 5: The check before a close

Read: design.md D8, "Interfaces", "UI"; spec `wishem/workbench/code-editor` "The check before a close"

Files: `workbench-app/src/tools/ComponentTypeTool.tsx` and its test (`onClose`, `closeGuard`, `requestClose`, `beforeunload`), `workbench-app/src/components/ComponentTypePanel.tsx` and its test (the leave check), `workbench-app/src/Page.tsx` and `Page.test.tsx` (each close of the panel through `closeGuard`), `workbench-app/src/style-guide/sections/components/CodeEditorSpecimens.tsx` ("Code editor, leave check"), `workbench-app/tests/__screenshots__/`, `.changeset/1662-05-workbench-app-leave-check.md`
Interfaces: consumes the drafts of Task 4

- [ ] 5.1 Write the tests first and show the failing run: `Back to the product panel` with no dirty draft closes at once; with a dirty draft it shows the check with the path, and the focus is on `Cancel`; `Cancel` keeps the panel and the text, and the focus goes back to `Back to the product panel`; `Leave` closes, and the focus rules of `Page` after a close still hold; a close from `Page` (the go-to of #1640) goes through the check; a dirty draft adds a `beforeunload` listener that calls `preventDefault`, and a clean one removes it.
- [ ] 5.2 Write the code. Add the specimen in light and dark. Run `test:ui --project=style-guide --grep "type-panel"` with `heavy.mjs`. Take the baselines from CI and look at each image.
- [ ] 5.3 Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 6: The editor in the browser and the guides

Read: design.md "Rules of the tests", "The test guide", "Package Impact"; spec `wishem/workbench/code-editor` (all)

Files: `workbench-app/scripts/e2e-server.ts` (mode `--code-edit`), `workbench-app/tests/e2e-urls.ts`, `workbench-app/playwright.config.ts` (server and project `code-edit`), `workbench-app/src/e2e-ports.test.ts` (when it lists the modes), `workbench-app/tests/code-edit.guide.spec.ts` (new), `docs/flow-scripts/ui-select.mjs` (the entry of `code-edit`), `docs/milestones/manual-game-creation-r1.md` (the section `Change the code of a component type`), `docs/` designer guide of the component type panel when it names the tab `Code`, `.changeset/1662-06-workbench-app-code-edit-guide.md` (patch of `@thrashplay/wishem-workbench-app`, `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem-docs-check`)
Interfaces: consumes each task before

- [ ] 6.1 Write the browser test of each step of "The test guide" (steps 1 to 9). Show one failing run (for example with the save route turned off), then the passing run: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/code-edit.guide.spec.ts`. Run it 5 times: 3 plain, 2 with `under-load.mjs`.
- [ ] 6.2 Write the section of the test guide with the steps for a person and `The same steps as a program`. Check that each command of the section runs as written.
- [ ] 6.3 Add the changeset. Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.
