# Tasks

Each implementer of a task with real processes or a browser follows "Tests and fixtures" of the design: each wait has its own limit of at least 3 times the expected time, the sum of the limits is less than the test timeout, no process is left on a pass or a failure, a rewind targets the sequence number BEFORE the input to undo, and each restored value differs from the current one. No test sends an event during a start; a later test that does so uses an event as the hold point, not a delay or a poll. The tests with real processes run with Node.js 24 and Node.js 26. A test of real processes that is written after its code is broken on purpose once, and the report shows the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Report each finding outside the task and do not correct it.

## Task 1: The last 8 items in the panel and the style guide

Read: design.md "Context", "Goals / Non-Goals", D1, D2, D3, D4, D5, D6, "Interfaces", "UI", "Examples", "Package Impact", "Tests and fixtures" (the unit tests), "Open work in the same files" (#951, #1330); spec `wishem/workbench/product-panel` (each requirement of the delta); spec `wishem/design-system/component-catalog` (each requirement of the delta)

Files: `workbench-app`: `src/components/list-limit.ts` (new), `src/components/list-limit.test.ts` (new), `src/components/LongListLine.tsx` (new, exported), `src/components/FieldRow.tsx`, `src/components/FieldRow.test.tsx`, `src/style-guide/sections/components/LongListSpecimens.tsx` (new), `src/style-guide/sections/Components.tsx`, `tests/style-guide.spec.ts` (the group `long-lists` in `groups`, a test of the narrow specimens at 390 pixels, and a test of the names, the `aria-expanded` values, and the count texts of the specimens), `tests/__screenshots__/components-long-lists-{light,dark}.png` (new), `README.md` (the row of a list of images and the list control of assets: the last 8 items; the prop `initialShowAll` of `FieldRow`); `nodejs/wishem/docs/designer-guide.md` ("Add images to your product": the two paragraphs of `asset-list` and `image-list` get the last 8 items, the count text, and the button); `.changeset/1354-01-long-lists.md`
Interfaces: produces `LIST_LIMIT`, `shownItems`, and `LongListLine` (Task 2 and Task 3 use `LIST_LIMIT`; #1355 uses all three), the prop `initialShowAll`, and the DOM of D3 (Task 3 tests it).

- [x] 1.1 Write `list-limit.test.ts` first (0, 8, 9, and 20 items, closed and open: `shown`, `first`, `long`), show the failing run, then write `list-limit.ts`.
- [x] 1.2 Write the unit tests of "Tests and fixtures" in `FieldRow.test.tsx` first (a new `describe('a long list')` for both field types, each scenario of the deltas), show the failing run, then change `FieldRow.tsx` (D3 to D6). A `reference-list` row with 20 items still shows 20 items and no line (a test). Verify with `heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-workbench-app -- src/components/FieldRow.test.tsx src/components/list-limit.test.ts`.
- [x] 1.3 Add the ten specimens of "The style guide shows the control of a long list" in the group `long-lists` (after `assets`), the entry in `groups`, and the two tests of `style-guide.spec.ts`. Take the new baselines with `test:ui:update` for the group `long-lists` only, look at each new screenshot in each theme, and verify that no other screenshot changes. Run `heavy.mjs pnpm exec turbo run test:ui --filter @thrashplay/wishem-workbench-app` (Docker; screenshots and axe, light and dark).
- [x] 1.4 Update the README of `workbench-app` and the designer guide. Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 2: The rule of a long list in the guide topic view-api

Read: design.md D1, D7, "Package Impact", "Open work in the same files" (#951); spec `wishem/agent/guide` (the requirement of the delta)

Files: `agent`: `guide/view-api.md` (section "The rules of a view": the line of D7), `src/guide-topics.test.ts`; `workbench-app`: `src/components/list-limit.test.ts` (the test that ties `LIST_LIMIT` to the topic); `.changeset/1354-02-view-api-limit.md`
Interfaces: consumes `LIST_LIMIT` of Task 1 and `readGuideTopic` of `@thrashplay/wishem-agent`.

- [x] 2.1 Write the test of the scenario "The rule in the topic" in `guide-topics.test.ts` and the test of "The rule and the panel agree" in `list-limit.test.ts` first, show the failing runs, then add the line of D7 to `view-api.md`. Change `LIST_LIMIT` to 9 for a moment and show that the test of `workbench-app` fails, then restore it.
- [x] 2.2 Add the changeset (patch of `@thrashplay/wishem-agent`). Run build, typecheck, lint, and test of `@thrashplay/wishem-agent` and the test of `list-limit.test.ts` with `heavy.mjs`.

## Task 3: The test guide in the browser

Read: design.md D2, D3, D4, D5, D6, "Examples", "Tests and fixtures", "The test guide", "Package Impact", "Open work in the same files" (the open bugs); spec `wishem/workbench/product-panel` (each requirement of the delta); spec `wishem/design-system/component-catalog` ("The control of a long list with a keyboard and a screen reader")

Files: `workbench-app`: `tests/image-list.limit.guide.spec.ts` (new), `tests/asset-list.limit.guide.spec.ts` (new), `playwright.config.ts` (the `testMatch` of the projects `image-list` and `asset-list` becomes a list of the old file and the new file); `README.md` (the lines of the test guides of the two lists and of the projects `image-list` and `asset-list`: the new files and steps, and "the file runs two tests"); `.changeset/1354-03-dependents.md`
Interfaces: consumes the DOM of Task 1 (the names `Show all <count> <label>` and `Show the last 8 <label>`, `aria-expanded`, `aria-controls`, the count text, the `start` of the `ol`).

- [x] 3.1 Write `image-list.limit.guide.spec.ts` for steps 1 to 4 of the test guide, and `asset-list.limit.guide.spec.ts` for steps 5 to 7, in the way of the existing guide specs of the two servers (`within`, `connect`, the link client). Each wait has the constant `WAIT` of the existing guide spec of its server; `test.setTimeout` is the sum plus 20 %, written in a comment as in the existing files. The rewind and the close of the link client are in a `finally`.
- [x] 3.2 Run both files with `WISHEM_E2E_SERVERS=image-list,asset-list` through `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/browser-server.ts playwright test tests/image-list.limit.guide.spec.ts tests/asset-list.limit.guide.spec.ts`, once with Node.js 24 and once with Node.js 26 (`PATH=/home/sean/.nvm/versions/node/v26.13.1/bin:$PATH`). Then run the four guide specs of the two servers together, to show that the order of the files does not matter. Set `LIST_LIMIT` to 9 for a moment, show the failing run, and restore it. Check that no server stays on 4202 or 4205 after each run.
- [x] 3.3 Add the changeset of the dependents (patch of `@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, and `@thrashplay/wishem-three-renderers`). Run `node nodejs/wishem/docs/architecture/render.mjs --check`, and lint and typecheck of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Workflow follow-up

- The final review runs build, typecheck, lint, and test with the filters `...@thrashplay/wishem-workbench-app` and `...@thrashplay/wishem-agent`, `test:ui` of `workbench-app`, `render.mjs --check`, and each step of the test guide.
- Archive the change, then finish the branch with `superpowers:finishing-a-development-branch`.
