# Tasks

Write each test first and show the failing run. A task with real processes follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Report each finding outside the task and do not correct it.

## Task 1: The generator option types

Read: design.md D1, "Interfaces", "Failure modes", "Rules of the tests", "Step 1: the generator option"; spec `wishem/renderer-html/view-types` requirement "The generator can write only the prop maps", requirement "A check with types false changes no file", requirement "The generator writes the prop map of a sidecar that has none", requirement "The generator is a part of the React renderer package", requirement "The generator writes the types of the props of each view", requirement "A sidecar whose component type has no definition gets an empty type"

Files: `renderer-react`: `src/view-types.ts` (`ViewTypesOptions.types`, the main loop of `generateViewTypes`), `src/view-types.test.ts`, `README.md:269`, add the option `types`; `.changeset/859-01-renderer-react-types-option.md`
Interfaces: produces `ViewTypesOptions.types` (Task 2 consumes it).

- [ ] 1.1 Write the tests of `view-types.test.ts` first, in a `describe` whose name holds `types false`: one test for each scenario of the requirement "The generator can write only the prop maps"; a sidecar of the kind `pixi` with no `props` gets its map; a second run changes no file and gives the sidecar as current; one test for the scenario of the requirement "A check with types false changes no file". Show the failing run, then write the code.
- [ ] 1.2 Run the tests of `types: true` with no change to them. They pass with no change, so the default keeps the behavior.
- [ ] 1.3 Add the changeset (minor of `@thrashplay/wishem-renderer-react`). Run build, typecheck, lint, and test of `@thrashplay/wishem-renderer-react`.

## Task 2: The keeper of the product views in the start script

Read: design.md D2, "Interfaces", "Failure modes", "Examples", "Rules of the tests", "Step 2: the start script with --product-views"; spec `wishem/renderer-html/view-types` requirement "The start script writes the prop maps of the product views", requirement "The keeper of the product views has its own lines and no off option", requirement "The start script keeps the generated files current", requirement "The start script reports what the generator did"

Files: `workbench-app`: `scripts/start.ts` (`KeeperOptions`, `keepViewTypesCurrent`, the second keeper in `startWorkbench` and its stop in `close()`), `src/start.test.ts` (a new `describe` "the prop maps of the product views"), `README.md` (the `start` script: the prop maps of the product views; row `--no-view-types` at :28: "Do not keep the generated files of the workbench views current. The prop maps of the product views stay on."); `nodejs/wishem/docs/architecture/README.md` (:265: the second output port `product-view-types`, which reads the part `product` and writes the prop maps of the sidecars of the product views folder, also in the installed workbench; :282: the row "Generator of the view types"); `.changeset/859-02-workbench-app-product-prop-maps.md`
Interfaces: consumes Task 1 (`types: false`).

- [ ] 2.1 Write the tests of `start.test.ts` first, with a copy of the sample product in a temporary folder: one test for each scenario of the requirements "The start script writes the prop maps of the product views" and "The keeper of the product views has its own lines and no off option"; the keeper attaches the output port `product-view-types` and closes it on stop; no keeper of the product with `product` and no `productViews`; a second start over the folder with the written maps prints no product line that names a sidecar and changes no file. Show the failing run, then write the code.
- [ ] 2.2 Run the tests of the describe "the generated files of the views" with no change to them. They pass.
- [ ] 2.3 Run each new test 5 times (3 plain runs, 2 with `under-load.mjs`) and give each result line.
- [ ] 2.4 Update the README. Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.

## Task 3: The installed workbench and the designer guide

Read: design.md D3, D4, "Rules of the tests", "Step 3: the installed workbench"; spec `wishem/distribution/project` requirement "The workbench of a project writes the prop maps of the product views", requirement "The workbench of a project writes nothing in the installed workbench"

Files: `workbench-archive`: `tests/project.guide.test.ts` (a new step after the last step that uses a running workbench); `nodejs/wishem/docs/designer-guide.md` ("Where each part of your product goes"); `workbench-archive/README.md:83` (with `viewTypes: false`, the sidecars of the product views still get their prop maps); `.changeset/859-03-wishem-guide.md`
Interfaces: consumes Task 2.

- [ ] 3.1 Write the new step of `project.guide.test.ts` first: start the workbench of the project, write `product/views/react/Picture.view.json` for the type `Image` with no `props`, wait for the line `wishem: product: changed Picture.view.json` (its own limit), and check the prop map, no `.view.gen.ts` in the project, and no change in the folder of the installed workbench. Show the failing run on the code before Task 2: build the commit before Task 2 (a git worktree, or `git checkout <task-1 commit> -- nodejs/wishem/workbench-app/scripts/start.ts`), show the failure, then restore. Then show the pass.
- [ ] 3.2 Run the new step 5 times (3 plain runs, 2 with `under-load.mjs`) and give each result line. `test:ui` of `workbench-archive` has no narrow run in work: run the step with `node --test --test-name-pattern "<name of the step>" tests/project.guide.test.ts` in the slot, after `pnpm --filter @thrashplay/wishem build`.
- [ ] 3.3 Edit the designer guide as D4 says. Check that no other text of `nodejs/wishem/docs/` or of `agent/guide/` tells a person to write a prop map by hand (`grep -rn "by hand" nodejs/wishem/docs nodejs/wishem/agent/guide`), and report each one that is not about #733.
- [ ] 3.4 Add the changeset (patch of `@thrashplay/wishem`). Run the build of `@thrashplay/wishem`, then typecheck and lint of `@thrashplay/wishem`. The lint fails before the build (open bug #1761). This change does not correct #1761.
