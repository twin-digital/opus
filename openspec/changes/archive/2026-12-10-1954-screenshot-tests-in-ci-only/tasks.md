# Tasks

The implementer writes the tests first and shows the failing run in the report. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). In work, run `test:ui` only for one spec file, one project, or `--grep`. Write docs and comments in ASD-STE100. Report each finding outside the task and do not correct it.

## Task 1: Local UI runs compare no screenshot

Read: design.md "Context", D1, "Interfaces", "Package Impact", "Tests and fixtures", "The test guide"; spec `wishem/design-system/visual-tests` "Only the pull request checks compare screenshots"

Files: `nodejs/wishem/browser-server/src/visual-runs.ts`, `nodejs/wishem/browser-server/src/visual-runs.test.ts`, `nodejs/wishem/browser-server/README.md`, `nodejs/wishem/workbench-app/playwright.config.ts`, `nodejs/wishem/pixi-page/playwright.config.ts`, `nodejs/wishem/workbench-app/README.md` (section "Run the screenshot tests"), `.changeset/1954-visual-runs-helper.md`, `.changeset/1954-local-ui-runs-skip-screenshots.md`
Interfaces: produces `visualRunOptions(env)` of `@thrashplay/wishem-browser-server/visual-runs`.

- [x] 1.1 Write `visual-runs.test.ts` with the cases of design.md "Tests and fixtures", and show the failing run. Add `visual-runs.ts` (D1, "Interfaces"). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-browser-server`.
- [x] 1.2 Spread `visualRunOptions(process.env)` at the top level of the config of `workbench-app` (in `defineConfig`, so that the exported config keeps it) and of `pixi-page`. Verify with test guide step 1 and step 2. Record the time of step 1 and of the same run with `CI=1` in the report.
- [x] 1.3 In the README of `browser-server`, add the subpath `visual-runs`. In the README of `workbench-app`, section "Run the screenshot tests", say that a run with no `CI` compares no screenshot and skips each `: screenshot` test, and that the pull request checks compare them. Remove the sentence "A baseline from a development computer passes in the checks."
- [x] 1.4 Add the two changesets of design.md "Package Impact" (the helper; local runs compare no screenshot). Run Prettier on the changed files. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-browser-server --filter @thrashplay/wishem-workbench-app --filter @thrashplay/wishem-pixi-page`.

## Task 2: The pixi-page test proves its behavior with no comparison

Read: design.md "Context", D2, "Tests and fixtures"; spec `wishem/renderer-pixi/page` "A screenshot test proves that the picture follows the construct through the link", "A local run of the screenshot test of the PixiJS page checks the behavior"

Files: `nodejs/wishem/pixi-page/tests/pixi-page.spec.ts`, `nodejs/wishem/pixi-page/README.md` (section "The screenshot test")
Interfaces: consumes the config of Task 1 (no `CI`: `ignoreSnapshots`).

- [x] 2.1 Break the input on purpose (the period key sends nothing) and run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-pixi-page test:ui -- tests/pixi-page.spec.ts` with no `CI`. Record whether the test fails. Restore the input.
- [x] 2.2 Change the test as D2 says. Show that it fails with the broken input of 2.1 and no `CI`, and restore the input. Verify the five runs of the rule (3 plain, 2 with `under-load.mjs`) with no `CI`, and one run with `CI=1`; give each result line.
- [x] 2.3 In the README of `pixi-page`, section "The screenshot test", say which checks run with no `CI` and which run only in the pull request checks. Run Prettier on the changed files.

## Task 3: Baselines come from the CI images

Read: design.md "Context", D3, D4, "Interfaces", "Examples", "Failure Modes", "Package Impact", "Tests and fixtures", "The test guide"; spec `wishem/design-system/visual-tests` "The same result on each computer", "A command updates the baselines"

Files: `nodejs/wishem/docs/flow-scripts/ci-baselines.mjs`, `nodejs/wishem/docs/flow-scripts/ci-baselines.test.mjs`, `nodejs/wishem/workbench-app/package.json`, `nodejs/wishem/pixi-page/package.json`, `nodejs/wishem/workbench-app/README.md` (sections "Baselines of the page", "Update the baselines", "A popup is in the theme scope of its control", and step 5 of the new token), `nodejs/wishem/pixi-page/README.md` (the command table and "Update the baselines"), `nodejs/wishem/CLAUDE.md`, `nodejs/wishem/docs/flow/briefs-and-reviews.md`, `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow/agents/implementer.md`, `nodejs/wishem/docs/flow/agents/gate-runner.md`, `.changeset/1954-baselines-from-ci.md`
Interfaces: produces `baselineCopies(files)` and `main(argv, deps)` of `ci-baselines.mjs`.

- [x] 3.1 Write `ci-baselines.test.mjs` with the cases of design.md "Tests and fixtures", and show the failing run. Add `ci-baselines.mjs` (D3, "Interfaces", "Failure Modes"). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/ci-baselines.test.mjs`, and with test guide step 4 and step 5.
- [x] 3.2 Remove the script `test:ui:update` from `workbench-app` and `pixi-page`. Verify with test guide step 6.
- [x] 3.3 Write the documents of D4. In the READMEs, replace each instruction to run `test:ui:update` with the steps: push, let the checks fail, run `ci-baselines.mjs <run-id>`, look at each image, commit. Add the item of `ci-baselines.mjs` to "The scripts" of `scripts.md` with its usage and its test command. In `CLAUDE.md`, `briefs-and-reviews.md` ("Reviews"), `implementer.md`, and `gate-runner.md`, say that a local `test:ui` compares no screenshot and that baselines come from the CI images. Verify with `grep -rn "test:ui:update" nodejs/wishem --include=*.md`: no line outside `docs/flow/scripts.md` (the pattern of `heavy.mjs`) and `openspec/`.
- [x] 3.4 Add the changeset of `test:ui:update` (design.md "Package Impact"). Run Prettier on the changed files. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint --filter @thrashplay/wishem-workbench-app --filter @thrashplay/wishem-pixi-page`.

## Workflow follow-up

- The gate, the final review (a flow change: `docs/flow/` and an agent file), the archive, and the pull request follow the flow.
- A change of an agent file applies after the owner starts the lead session again.
