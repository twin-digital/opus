# Tasks

Each implementer follows the margin rule: each wait has its own limit of at least 3 times the expected time, under the test timeout; each test with real processes kills each process it started, also on a failure. A test written after its code is broken on purpose once, and the report gives the failing run. Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`.

## Task 1: The stored wish and the code mark in the scripts package

Read: design D2, Interfaces (`scripts`), Security; spec `wishem/scripts/script-contract` (all three requirements).
Files: `nodejs/wishem/scripts/src/stored-wish.ts`, `nodejs/wishem/scripts/src/stored-wish.test.ts`, `nodejs/wishem/scripts/src/index.ts`, `nodejs/wishem/scripts/README.md`
Interfaces: produces `StoredWish`, `WishAuthor`, `STORED_WISH_LIMIT`, `parseStoredWish`, `codeMark`.

- [ ] 1.1 Write failing tests: `codeMark('')` is `fnv1a64-cbf29ce484222325`; the mark of `a` is `fnv1a64-af63dc4c8601ec8c`; a text with a non-ASCII character and a surrogate pair hashes its UTF-8 bytes; two different texts give different marks; `parseStoredWish` for each scenario of the spec (correct, empty text, text over 20000, `by` not allowed, not an object, no key) with the exact problem text. Verify they fail.
- [ ] 1.2 Implement `stored-wish.ts` (`BigInt`, `TextEncoder`, no Node.js API) and export it from the root entry. Verify the tests pass and `pnpm build --filter @thrashplay/wishem-scripts` passes (the check of no Node.js API).
- [ ] 1.3 Add a test that `loadScriptSet` (or the check of `checkScripts`) gives the same script for a sidecar with `wish` and `wishCode` as with none. Verify it passes.
- [ ] 1.4 Name the exports in `scripts/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-scripts` passes.

## Task 2: writeScript writes the code mark and the stored wish

Read: design D3, Interfaces (`agent: stored-wish.ts`, `schemas.ts`), Examples (the refusal text), Security; spec `wishem/agent/code-write` (each MODIFIED and ADDED requirement); design-record "Open bugs" (#1215).
Files: `nodejs/wishem/agent/src/tools/stored-wish.ts`, `nodejs/wishem/agent/src/tools/stored-wish.test.ts`, `nodejs/wishem/agent/src/tools/write-code.ts`, `nodejs/wishem/agent/src/tools/write-code.test.ts`, `nodejs/wishem/agent/src/tools/schemas.ts`, `nodejs/wishem/agent/src/mcp.ts` (only if the schema needs it), `nodejs/wishem/agent/README.md`, each test of `agent` and `workbench-app` that expects the files of a `writeScript` result (for example `src/start.write-tools.guide.test.ts`, `src/start.write-tools.test.ts`, `tests/write-tools.guide.spec.ts`, `tests/wish-box.guide.spec.ts`)
Interfaces: consumes `codeMark`, `parseStoredWish`, `STORED_WISH_LIMIT` (Task 1), `liveInputs`, `AGENT_ID`; produces `storedWishOf` and the argument `wish` of `writeScript`.

- [ ] 2.1 Write failing tests in `write-code.test.ts` for each scenario of the three MODIFIED requirements (the mark in each script write, `unchanged` only with the same mark, a sidecar-only input for the same code with no mark, the key order) and of the two ADDED requirements (a type added by the wish, a type not added, the place `component-type` with `wish`, a designer wish, the designer text in a wish of a component type for that type and not for another type). Use a recorded `store/add-component-type` input of the wish and a part `agent` with the entry. Verify they fail.
- [ ] 2.2 Implement `stored-wish.ts` (`storedWishOf`) and the changes of `writtenSidecar` and of the schema. Verify the tests pass.
- [ ] 2.3 Update each test that expects the files of a script write (search `files: \[` and `"scripts/` in `agent` and `workbench-app`), and run `src/start.write-tools.guide.test.ts` 3 times. Report each changed position; do not change the cause of #1215.
- [ ] 2.4 Name the argument and the keys in `agent/README.md`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent --filter @thrashplay/wishem-workbench-app` passes.

## Task 3: The start of a wish of a component type and the guide

Read: design D4, D5, Sequence, Failure Modes (the first three rows), Interfaces (`StoreWishResult`, `WishSession`); spec `wishem/agent/agent-subsystem` (both requirements), spec `wishem/agent/guide`.
Files: `nodejs/wishem/agent/src/tools/stored-wish.ts`, `nodejs/wishem/agent/src/sessions.ts`, `nodejs/wishem/agent/src/tool-server.ts`, `nodejs/wishem/agent/src/runner/attach.ts`, their tests (`src/runner/attach.test.ts` or the test of the agent subsystem, `src/tool-server.test.ts`), `nodejs/wishem/agent/prompt/system.md`, `nodejs/wishem/agent/guide/workbench-and-product.md`, `nodejs/wishem/agent/guide/sidecars.md`, `src/system-prompt.test.ts`, `src/guide-topics.test.ts`, `nodejs/wishem/agent/README.md`
Interfaces: consumes Task 2; produces `WishSession.storeWish` and `storeDesignerWish`.

- [ ] 3.1 Write failing tests with the scripted adapter: a removed type fails with the exact text and the adapter gets no request; a changed stored wish gives one `product-code/set-files` with only the sidecar before the first tool call (hold point: the scripted adapter records the record length at its start); the same text gives no input; a type with no script gives no input; a read-only scripts folder and a sidecar that is not a JSON object fail with the texts of D4; one undo of the wish restores the earlier sidecar (a history where the earlier stored wish differs from the new one). Verify they fail.
- [ ] 3.2 Implement D4. Verify the tests pass.
- [ ] 3.3 Write the rules of D5 in the system prompt and the two topics; add the assertions of the spec scenarios to the guide and system prompt tests. Verify the guide example check of #1014 still passes.
- [ ] 3.4 Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-agent` passes.

## Task 4: The tabs component

Read: design UI (`Tabs`, states, keyboard), Interfaces (`TabsProps`); spec `wishem/design-system/component-catalog` (requirements "The tabs" and "The tabs with a keyboard").
Files: `nodejs/wishem/workbench-app/src/components/Tabs.tsx`, `Tabs.test.tsx`, `src/style-guide/sections/components/TabsSpecimens.tsx`, `src/style-guide/sections/Components.tsx`, `tests/style-guide.spec.ts`, `tests/__screenshots__/components-{light,dark}.png`
Interfaces: produces `Tabs`, `TabItem`, `TabsProps`.

- [ ] 4.1 Write failing unit tests: the roles and attributes, only the selected tab in the focus order, Left/Right with wrap, Home/End, a disabled tab skipped and not focusable, `onSelect` on a press. Verify they fail.
- [ ] 4.2 Implement `Tabs` with tokens and semantic classes only (the test `no-raw-colors` passes). Verify the unit tests pass.
- [ ] 4.3 Add the six specimens of the spec, with `data-force` for hover and focus, and the Playwright checks of the roles and of the keyboard in `style-guide.spec.ts`. Update the baselines in the pinned browser image. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test:ui --filter @thrashplay/wishem-workbench-app` passes (screenshots and axe in both themes).

## Task 5: The component type panel and the status of a script

Read: design D6, D9, UI (all), Interfaces (`ScriptInfo`, `scriptStatus`, `ComponentTypePanelProps`), Data Model (the state diagram); spec `wishem/workbench/component-type-panel` (requirements "The panel shows the parts of the component type", "The status of the script", "The status Error shows the error of the handler", "The panel has the tabs Wish and Code", "The tab Code shows the read-only code", "The tab Wish shows the stored wish", "Each text of the panel shows as plain text", "A type that is gone", "The layout of the panel"); spec `wishem/design-system/component-catalog` (requirement "The style guide shows the component type panel").
Files: `nodejs/wishem/workbench-app/src/components/script-status.ts`, `script-status.test.ts`, `ScriptStatusBadge.tsx`, `ComponentTypePanel.tsx`, `ComponentTypePanel.test.tsx`, `src/style-guide/sections/components/ComponentTypePanelSpecimens.tsx`, `src/style-guide/sections/Components.tsx`, `tests/style-guide.spec.ts`, `tests/__screenshots__/components-{light,dark}.png`
Interfaces: consumes `Tabs` (Task 4), `codeMark`, `parseStoredWish` (Task 1); produces `scriptStatus`, `ScriptStatusBadge`, `ComponentTypePanel`.

- [ ] 5.1 Write failing tests of `scriptStatus`: each status and the order of the rules, a sidecar that does not parse, two sidecars of one type (the first sorted), the views of the type, a stored wish that is not correct. Verify they fail; implement; verify they pass.
- [ ] 5.2 Write failing tests of `ComponentTypePanel`: the rows of `Color` and of `Sprite`, the empty texts, the badges, the error callout, the two tabs, the code region (`tabIndex` 0, its name), the line of the agent, `Not sent.`, the working and disabled box, the zero state of a gone type, and plain text with the HTML text of the spec (no `img`, `script`, `a`, `strong`, `em`; `textContent` holds the text). Add the test of D9 that reads each new file. Verify they fail; implement; verify they pass.
- [ ] 5.3 Add the specimens of the spec (one at 320 pixels) and their Playwright checks; update the baselines. Verify `test:ui` of `workbench-app` passes in the pinned browser image (screenshots and axe, both themes).

## Task 6: Open the panel and make a wish from it

Read: design D7, D8, UI (keyboard and focus), Examples (the payload), Failure Modes; spec `wishem/workbench/component-type-panel` (requirements "The panel shows in place of the product panel", "Make a wish sends the stored wish", "One wish runs at a time in the panel", "The box shows the stored wish after a wish", "The panel with a keyboard"), spec `wishem/workbench/product-panel`.
Files: `nodejs/wishem/workbench-app/src/tools/ComponentTypeTool.tsx`, `ComponentTypeTool.test.tsx`, `src/tools/ProductTool.tsx`, `src/components/ProductPanel.tsx`, `src/components/EntityInspector.tsx`, their tests, `src/Page.tsx`, `src/Page.test.tsx`
Interfaces: consumes `ComponentTypePanel`, `scriptStatus` (Task 5), the place `component-type` (Task 3); produces `ComponentTypeTool` and `onOpenType`.

- [ ] 6.1 Write failing tests: the legend button and its name, open and close with the selection kept and the focus on the heading and back on the button (also when the button is gone: the `nav`), the workbench model, the payload of a send (exact JSON of Examples with a fixed UUID), a refused send, `Stop` of an own wish, `A wish runs.` for another wish, `Not connected`, the box text after an end and after a change of the stored wish (a history where the stored wish differs at each step), the focus after the remount, and the status from the fault of the stage (product) and of the part `update` (workbench). Verify they fail.
- [ ] 6.2 Implement D7 and D8. Verify the tests pass and the style guide specimens of the inspector do not change (no `onOpenType` there).
- [ ] 6.3 Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-workbench-app` passes.

## Task 7: The test guide, its automated forms, and the documents

Read: design D10, The test guide, Other work and open bugs, Package Impact, C4 diagrams; spec `wishem/workbench/component-type-panel` (all scenarios), spec `wishem/agent/agent-subsystem` (scenario "One undo restores the earlier stored wish").
Files: `nodejs/wishem/workbench-app/scripts/e2e-server.ts`, `playwright.config.ts`, `.gitignore`, `src/e2e-server.modes.test.ts`, `tests/fixtures/type-panel/scripts.json`, `tests/fixtures/type-panel/entity.json`, `tests/type-panel.guide.spec.ts`, `src/start.type-panel.guide.test.ts`, `nodejs/wishem/workbench-app/README.md`, `nodejs/wishem/CLAUDE.md` (the lines of `scripts`, `agent`, `workbench-app`), `nodejs/wishem/docs/designer-guide.md` (a section "The component type panel"), `nodejs/wishem/docs/glossary.md` (the terms "Stored wish" and "Component type panel"), `.changeset/878-01-stored-wish.md`, `.changeset/878-02-type-panel.md`
Interfaces: consumes each earlier task.

- [ ] 7.1 Add the mode `--type-panel` (port 4200, its folders, the fixtures of D10, removal at the stop) and its test in `e2e-server.modes.test.ts`. Verify that the folders are gone after a stop.
- [ ] 7.2 Write `tests/type-panel.guide.spec.ts` with steps 1 to 11 of the test guide and their exact results. Break D3 (no mark) once and show the failing run of step 4; restore. Verify the file passes 3 times in the pinned browser image.
- [ ] 7.3 Write `src/start.type-panel.guide.test.ts` (real processes, Node.js 26, the Claude adapter with the fake command): a wish of a component type stores the designer wish before the first tool call (hold point: `fake: waiting`), one undo restores the earlier sidecar, and a restart keeps `From wish` (step 12). Verify it passes 3 times and leaves no process (`untilNoProcess`).
- [ ] 7.4 Write the documents in ASD-STE100 and the two changesets of Package Impact. Verify `node nodejs/wishem/docs/architecture/render.mjs --check` passes and `pnpm exec prettier --check` passes on the changed files.
- [ ] 7.5 Run the final checks: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter ...@thrashplay/wishem-scripts` and `test:ui` of `workbench-app`. Verify each passes.

## Workflow follow-up

- Break-test `scripts`, `agent`, and `workbench-app` (the `break-test` skill) before the final review.
- Archive the change after the final review, and read the main specs `wishem/agent/code-write` again before the archive (copy the MODIFIED text again if another change changed it).
- After #969 merges first: rebase, keep both modes and both panels, update the baselines, and run `test:ui`.
