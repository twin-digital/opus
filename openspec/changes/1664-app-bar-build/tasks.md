# Tasks

Start the apply after #1906 merges. Write each test first and show the failing run. A task with a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Only the agent that has the one UI test run runs `test:ui`. Report each finding outside the task and do not correct it.

Dependencies: Task 2 needs Task 1. Task 4 needs Tasks 1 and 3. Task 5 needs Tasks 2 and 4. Task 6 is last.

## Task 1: The part build and its inputs

Read: design.md D1, "Interfaces", "Data Model", "Failure Modes", "Rules of the tests", "Step 1: the part and the runner"; spec `wishem/workbench/build-control` "The part build", "One build runs at a time", "Only the build runner reports a build"

Files: `product-build`: `src/part.ts` (new), `src/part.test.ts` (new); `.changeset/1664-01-build-part.md`
Interfaces: produces `BUILD_ID`, `BUILD_RUNNER_ID`, `BuildState`, `BuildPart`, `BuildReport`, `createBuildState`, `buildInputs` (Tasks 2, 4, and 5 consume them).

- [ ] 1.1 Write `src/part.test.ts` first. Cases: the first part; `build/start` from `idle`, `done`, and `failed` gives `running` with the `startSeq` of the input; `build/start` while `running` is refused with `A build runs. One build runs at a time.`; `build/report` from the source `build-runner` with the same `startSeq` gives `done` with the folder, and `failed` with the lines; a report from another source is refused; a report with a different `startSeq` and a report while not `running` return the same part (identity); each payload of a wrong shape is refused with a path; an unknown input type is refused. Show the failing run.
- [ ] 1.2 Write `src/part.ts` (D1). Import no `node:` module and nothing of `src/index.ts`. Add a test that reads `src/part.ts` and checks that it has no import of `node:`, `vite`, or `tar`. `part.test.ts` passes.
- [ ] 1.3 Add the changeset (`@thrashplay/wishem-product-build` minor: the subpath `part`). Run typecheck, lint, and test of `@thrashplay/wishem-product-build`.

## Task 2: The build runner and the option project

Read: design.md D2, D3, "Interfaces", "Flow", "Failure Modes", "Examples", "Rules of the tests", "Risks / Trade-offs", "Step 1: the part and the runner"; spec `wishem/workbench/build-control` "The build runner builds the product of the project", "The lines of a failure hold no absolute path"; spec `wishem/workbench/start` "The option --project names the project root"; spec `wishem/distribution/project` "wishem workbench gives the project root to the workbench"; spec `wishem/distribution/product-build` "A build from the workbench page"

Files: `workbench-app`: `package.json` (dependency `@thrashplay/wishem-product-build: workspace:*`), `scripts/build-runner.ts` (new), `scripts/build-runner.test.ts` (new), `scripts/start.ts`, `src/start.project.test.ts` (new), `tests/fixtures/project-build/my-game/` (new: a buildable project); `workbench-archive`: `src/launcher/workbench.ts`, `src/launcher/workbench.test.ts`; `pnpm-lock.yaml`; the files of `node nodejs/wishem/docs/architecture/render.mjs`; `.changeset/1664-02-build-runner.md`, `.changeset/1664-03-launcher-project.md`
Interfaces: consumes Task 1. Produces `attachBuildRunner`, `relativeLines`, `WorkbenchOptions.project`.

- [ ] 2.1 Write `scripts/build-runner.test.ts` first, with a real hub and the part of Task 1 and a stub `build`. Cases: `build/start` calls `build` one time with `product`, `productScripts`, `productViews`, `name: 'my-game'`, `stepMs: 50`, `out: <root>/build/my-game`, `replace: true`; a success reports `done` with `build/my-game`; a `BuildError` with lines that hold the root reports `failed` with the root removed (`<root>/` to nothing, a lone `<root>` to `.`); an `Error('boom')` reports `failed` with `wishem: boom`; a second `build/start` during a build is refused and `build` is called one time; a part with `running` at the attach gets the `failed` line of D2; `close()` waits for a build that runs. Show the failing run.
- [ ] 2.2 Write `scripts/build-runner.ts` (D2). `build-runner.test.ts` passes.
- [ ] 2.3 Write `src/start.project.test.ts` first: `optionsFromValues` reads `--project` and resolves it; `--project` with no `--product` throws `--project needs --product`; `startWorkbench` with `project` and a copy of a buildable project fixture (the fixture of Task 5, `tests/fixtures/project-build/my-game`; make it in this task) has the part `build` with `my-game`; a `build/start` gives `done` with `build/my-game` with the real `buildProduct` while the page server runs, and `build/my-game/product.json` exists; with no `project`, the joined state has no part `build`. Show the failing run.
- [ ] 2.4 Change `scripts/start.ts` (D3). Change `workbenchOptions` of the launcher, and add a case in `workbench.test.ts`: the options have `project: { root }`. The tests pass.
- [ ] 2.5 Run `pnpm install`, then `node nodejs/wishem/docs/architecture/render.mjs`, then `render.mjs --check` (exit 0).
- [ ] 2.6 Add the changesets (`@thrashplay/wishem-workbench-app` minor: the build runner and `--project`; `@thrashplay/wishem-workbench-archive` patch: the launcher gives the project root). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem-workbench-archive`, one package for each command.

## Task 3: The MenuButton component

Read: design.md D7, D8, "Interfaces", "UI", "Rules of the tests"; spec `wishem/design-system/component-catalog` "The menu button", "The menu button with a keyboard", "The style guide shows the menu button and the build control"

Files: `ui`: `src/components/MenuButton.tsx` (new), `src/components/MenuButton.test.tsx` (new), `src/index.ts`, `src/index.test.ts` (the new export and the new count), `README.md` (`MenuButton` in the list of components, and a section `## MenuButton`); `workbench-app`: `src/style-guide/sections/components/MenuButtonSpecimens.tsx` (new), `src/style-guide/sections/Components.tsx`, `tests/style-guide.spec.ts` (`'menu-button'` in `groups`), `tests/__screenshots__/` (new baselines); `.changeset/1664-04-ui-menu-button.md`
Interfaces: consumes `MenuItem` and `popup.ts` of #1906. Produces `MenuButton`, `MenuButtonItem`, `MenuButtonProps` (Task 4 consumes them).

- [ ] 3.1 Write `MenuButton.test.tsx` first (jsdom). Cases: the button has the label and `aria-haspopup='menu'`; a click opens the menu with the role `menu` and the name of the label; Enter, Space, and Down Arrow on the button open it with the first item that is not disabled highlighted; Down Arrow skips a disabled item; Home and End move to the first and last item; Escape closes it, calls nothing, and the button has the focus; a click on an item calls `onSelect` one time with the ID, closes it, and the button has the focus; a click on a disabled item calls nothing; an item with `href` is an `a` with that `href` and calls no `onSelect`; `disabled` gives a disabled button; with `open`, the menu shows with no interaction, in the element of the nearest `ThemeScope`. Show the failing run.
- [ ] 3.2 Write `MenuButton.tsx` (D7) and export it and its types from `src/index.ts`. The tests pass. Add the README section.
- [ ] 3.3 Add `MenuButtonSpecimens.tsx` (D8), the group `menu-button` in `Components.tsx`, and `'menu-button'` in `groups`.
- [ ] 3.4 With the one UI test run: run `test:ui --project=style-guide --grep "menu-button"` with `--update-snapshots`, look at the new baselines, then run `test:ui --project=style-guide --grep "menu-button|menu|forms"` with no update. Axe finds no violation. Add a browser test in `tests/style-guide.spec.ts` for "Menu button, try it": Tab to the button, Enter opens, Down Arrow moves, Escape closes and the button is focused, Enter on `Build` shows `Last choice: Build`. Run it 5 times (3 plain, 2 with `under-load.mjs`).
- [ ] 3.5 Add the changeset (`@thrashplay/wishem-ui` minor: the component `MenuButton`; `@thrashplay/wishem-workbench-app` patch: the style guide group `menu-button`). Run typecheck, lint, and test of `@thrashplay/wishem-ui` and `@thrashplay/wishem-workbench-app`, one package for each command.

## Task 4: The app bar with the project name and the build control

Read: design.md D4, D5, D6, D8, "Interfaces", "UI", "Examples", "Rules of the tests"; spec `wishem/design-system/component-catalog` "The app bar shows the project name", "The app bar has the build control", "The style guide shows the menu button and the build control"; spec `wishem/workbench/build-control` "One build runs at a time"

Files: `workbench-app`: `src/components/AppBar.tsx`, `src/components/AppBar.test.tsx`, `src/tools/page-parts.ts` (new), `src/tools/page-parts.test.tsx` (new), `src/Page.tsx`, `src/Page.test.tsx`, `src/views/AppBar.tsx`, `src/views/AppBar.test.tsx`, `src/style-guide/sections/components/AppBarBuildSpecimens.tsx` (new), `src/style-guide/sections/Components.tsx`, `tests/style-guide.spec.ts` (`'app-bar'` in `groups`), `tests/__screenshots__/` (new baselines); `.changeset/1664-05-app-bar-build.md`
Interfaces: consumes Tasks 1 and 3. Produces the props `project`, `build`, `onBuild`, `guideHref` of `AppBar`, and `PagePartsContext`, `useBuildPart`.

- [ ] 4.1 Write the tests first. `AppBar.test.tsx`: with `project` the bar shows `/` and the name; with no `project` the bar is as before; with `onBuild` the bar has `Project` with `Build`, and choosing `Build` calls `onBuild`; `Guide` shows only with `guideHref`, as a link with that `href`; `running` shows `Building` with the role `status` and `Build` is disabled; `done` shows `Built: build/my-game` with the role `status`; `failed` shows an alert with `The build failed.` and each line. `page-parts.test.tsx`: `useBuildPart` gives the part of the port, draws again when it changes, and gives `undefined` with no port. `views/AppBar.test.tsx`: with a part, the view passes the name and the state, and `Build` calls `wishem.submit` with `buildInputs.start()`; with no part, no name and no menu. `Page.test.tsx`: `Page` gives the port to `PagePartsContext`. Show the failing run.
- [ ] 4.2 Write D4, D5, and D6. The workbench passes no `guideHref`. The tests pass.
- [ ] 4.3 Add `AppBarBuildSpecimens.tsx` (D8), the group `app-bar`, and `'app-bar'` in `groups`.
- [ ] 4.4 With the one UI test run: run `test:ui --project=style-guide --grep "app-bar"` with `--update-snapshots`, look at the baselines in light and dark (the narrow specimen truncates the name before the title), then run `test:ui --project=style-guide` with no update: no baseline of another group changes, and axe finds no violation.
- [ ] 4.5 Add the changeset (`@thrashplay/wishem-workbench-app` minor: the project name and the build control of the app bar). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.

## Task 5: The guide test of a build from the page

Read: design.md D2, D9, "Rules of the tests", "Risks / Trade-offs", "Step 2: the build from the page, by hand", "Step 3: the same steps as a program"; spec `wishem/workbench/build-control` "The build runner builds the product of the project", "The lines of a failure hold no absolute path"; spec `wishem/distribution/product-build` "A build from the workbench page"; spec `wishem/design-system/component-catalog` "The menu button with a keyboard"

Files: `workbench-app`: `scripts/e2e-server.ts` (mode `--project-build`, `--build-root`), `src/e2e-server.modes.test.ts`, `tests/e2e-urls.ts` (`'project-build'`), `playwright.config.ts` (project `project-build`, no `webServer` entry), `tests/project-build.guide.spec.ts` (new), `.gitignore` of the package when the mode makes a folder in the package; `.changeset/1664-06-build-guide-test.md`
Interfaces: consumes Tasks 2 and 4, and the fixture `tests/fixtures/project-build/my-game` of Task 2.

- [ ] 5.1 Add the mode (D9) and a case in `e2e-server.modes.test.ts`. Show the failing run first.
- [ ] 5.2 Write `tests/project-build.guide.spec.ts` (one UI test run). It starts its own server with `--build-root <temp>`. Steps: the app bar shows `my-game` (AC1); keyboard only: Tab to `Project`, Enter opens, Down Arrow and Up Arrow move, Escape closes and `Project` is focused (AC7); press `Run` and keep the `startSeq` of `play`; open `Project` and select `Build`: `Building` shows and `Build` is disabled; a second choice of `Build` (with `force`) and a `build/start` sent through the page do not change the part (AC5); at the end `Built: build/my-game` shows (AC2, AC3); `play` runs with the same `startSeq` and the page did not reload (AC6); copy the project to a second temp folder and run `<wishem-command>/dist/cli.js build --product product/model --product-scripts ./product/scripts --product-views product/views/react --name my-game --out build/my-game --replace` in it; the two `build/my-game` folders have the same file list and the same bytes (Risks: report a file that differs for a reason outside the change); add `product/scripts/broken.ts` that throws at load in both copies, build from the page and with the command: the alert lines equal the stderr lines of the command with `<root>/` removed, and no line holds the root (AC4). Show a failing run with `relativeLines` broken on purpose, then restore it.
- [ ] 5.3 Run the spec 5 times: 3 plain runs and 2 with `under-load.mjs`. Put each result line in the report.
- [ ] 5.4 Add the changeset (`@thrashplay/wishem-workbench-app` patch: the guide test of the build). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app`.

## Task 6: The specifications and the documents

Read: design.md "Context", D3, D6, "Examples", "UI", "The test guide"; spec `wishem/workbench/build-control` "The part build"; spec `wishem/distribution/product-build` "A build from the workbench page"; spec `wishem/design-system/component-catalog` "The app bar has the build control"

Files: `nodejs/wishem/docs/designer-guide.md` (step 6 and "Build your product": the build from the page), `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (a section of the name and the build, with steps by hand and the program of Task 5), `nodejs/wishem/workbench-app/README.md` (the option `--project`, the part `build`, the mode `--project-build`), `nodejs/wishem/docs/glossary.md` (the entry "Product build": also a build from the page); `.changeset/1664-07-docs.md`

- [ ] 6.1 Write the documents in ASD-STE100. Each example line is a line that the code gives (copy them from the tests of Tasks 2, 4, and 5).
- [ ] 6.2 Run Prettier on the changed files, and `pnpm --filter @thrashplay/wishem-docs-check test` with `heavy.mjs` when the package checks the changed documents.
- [ ] 6.3 Add the changeset (`@thrashplay/wishem-workbench-app` patch: README).
