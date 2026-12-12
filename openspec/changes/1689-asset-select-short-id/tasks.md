# Tasks

Each implementer follows "Tests and fixtures" of the design. Write each test first and show its failing run before the code. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Run `test:ui` only for one spec file, with `--grep`, or with `--project=<name>`: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- <spec file or option>`. A local `test:ui` compares no screenshot; CI gives the baselines (D3). For a browser test: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, and no process stays after a pass or a failure. Run each new or changed browser test 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`), and report each result line. Use no port from 4771 to 4773 and no port of `docs/flow/ports.md`. Report each finding outside the task and do not correct it.

## Task 1: The short ID in the closed asset select

Read: design.md "Context", D1, D2, "Interfaces", "Package Impact", "Tests and fixtures"; spec `wishem/workbench/product-panel` ("The closed asset select shows the short ID of the value"); spec `wishem/design-system/component-catalog` ("The field row of an asset field")

Files: `nodejs/wishem/workbench-app/src/components/FieldRow.tsx`, `nodejs/wishem/workbench-app/src/components/FieldRow.test.tsx`, `.changeset/1689-01-asset-select-short-id.md`, `.changeset/1689-02-dependents.md`
Interfaces: produces the layer `[data-closed-text]` (name part, short ID part with `shortIdClass`) and the select class `[-webkit-text-fill-color:transparent]`. Task 2 checks them in a browser.

- [ ] 1.1 Write the cases of `FieldRow.test.tsx` of "Tests and fixtures" first, show the failing run, then change `FieldRow.tsx` (D1, D2), with `shortIdClass` for each short ID (not for the type label, `Saving`, or the candidate `<dt>`: see D1). Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/FieldRow.test.tsx`.
- [ ] 1.2 Add the two changesets of "Package Impact". Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`, and Prettier on the changed files.

## Task 2: The style guide and the browser checks

Read: design.md "Context", D1, D3, "UI", "Tests and fixtures", "The test guide"; spec `wishem/design-system/component-catalog` ("The field row of an asset field"); spec `wishem/workbench/product-panel` ("The closed asset select shows the short ID of the value")

Files: `nodejs/wishem/workbench-app/tests/style-guide.spec.ts`, `nodejs/wishem/workbench-app/tests/import.guide.spec.ts`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx` (the box of the specimen "Field row, asset, long name" changes from `w-48` to `w-96`), `nodejs/wishem/workbench-app/README.md` (the entry of `FieldRow`, when it tells the closed asset select)
Interfaces: consumes the layer and the select class of Task 1.

- [ ] 2.1 Change the checks of the specimen "Field row, asset, long name" in `style-guide.spec.ts` ("Tests and fixtures"). Show a failing run on the code before Task 1 (`git stash` of `FieldRow.tsx`, or a run on the commit before Task 1), then the pass. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide --grep "components section"`; the axe check of the section passes in light and dark.
- [ ] 2.2 Add the check of the `image` row to step 3 of `import.guide.spec.ts`, and the two tests of the long label at 240 pixels and of the hand edit of `state.json` ("Tests and fixtures"). Verify with the run of that one spec file (its project in `playwright.config.ts`), 5 times as the head of this file says.
- [ ] 2.3 Update the `README.md` entry of `FieldRow` if it tells the closed asset select. Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`, and Prettier on the changed files. The baselines `components-product-light.png` and `components-product-dark.png` come from the CI run of the pull request (D3), not from this task.

## Workflow follow-up

- The gate runner does "The test guide" and takes the baselines from CI with `ci-baselines.mjs <run-id>`.
- Archive the change after the final review.
