# Design record

This file holds the text that no implementer needs: the outline, the goals, the alternatives, the other work, and the open bugs. The planner decided each item alone, as the brief of the lead says.

## The outline

The outline (`/workspace/.agent/wishem/reports/1275/plan/1275-outline.txt`) has three parts: the list on the page server, the views on the page (load, merge, guard, `ViewError`), and the test guide. Three tasks; no part merges alone with value: the guard can merge alone in code, but it is the error state of the issue and shares `ViewError` with the load errors. A separate change repeats a final review for one task (rule 3 of "The size of a plan"). The planner kept one change.

## Goals and non-goals

**Goals:** each item of #1275: a workbench view of the `--views` folder shows on the page; a change shows with no restart; a view with an error shows an error state, and the other views work. The error state also covers the built-in views.

**Non-goals:**

- The installed workbench (`wishem workbench`) passes no `--views` (`workbench-archive/src/launcher/workbench.ts`), so a project of `wishem new` has no workbench views folder. To give it `workbench/views/` is a later change of `workbench-archive` (a new issue is proposed in the report).
- The error state of a product view on the stage. A product view that throws on the stage still removes the page, as on `main`. A follow-up issue is proposed in the report.
- An import of the components of the page from a project view. A project view cannot import a catalog component. The import path waits for the owner answer in Question #1278. The answer goes into #1275 if its apply has not started, else into #951.
- The product page of a product build.

## Alternatives

- **The `--views` folder replaces `src/views/`.** Rejected: a project with no copy of `AppBar` loses the app bar, and a copy of `AppBar.tsx` cannot import `../components/` outside the package.
- **A built-in view wins over a project view.** Rejected: an edit of the agent or of a person to a project view of `AppBar` would not show, but the part `code` holds it.
- **Two views of one type in the two sets are an error.** Rejected: each e2e server and each project with a copy would have no app bar.
- **The error boundary in `renderer-react` (a prop `viewError`).** Rejected for now: it changes a package that the product page uses, and the error state is a component of the workbench catalog. The wrapper of D4 needs no change of `renderer-react`.
- **A full reload for each change of a project view.** Rejected: it loses the state of the page (the open panel, the text of the prompt box). The hot update of a product view is kept.
- **A custom event and an import with a `?t=` query for each changed view.** Rejected: it bypasses React Refresh and does not update a changed file that a view imports.
- **A banner at the top of the page for each failed view.** Rejected: it does not show which component failed, and it moves the layout.
- **A live region in `ViewError`.** Rejected: N components of one type say the same error N times; the console has one line.

## The state of main (78f705ba)

- `src/main.tsx`: `loadViews()` = `collectAppViews()` with a catch of `ViewCollectionError`; `loadProductViews()` once.
- `scripts/start.ts`: `productViewsPlugin(productViews)`; `allowedFolders` only with product views or serve folders; `dedupe` only with product views; `viewFilesPlugin([views, productViews])`; `viewsImportRoot` of the tool server only for the default views folder.
- `scripts/e2e-server.ts`: copies `src/views/` (no test file) into `.e2e-<mode>-wb-views/` and passes it as `views`.
- The archived change 477 (design, line 704) accepted "a view that throws removes the page" for its slice.

## How #949, #951, and #1268 put a view in `--views`

- **#949** (`949-task-runner`, apply): step 3 of its test guide runs `start.ts` with no `--views`, so the React view of `Generator` is on no page. Step 8 also clicks the button of the product view `Shot` on the stage. After this change, step 3 (and step 8.3 of its tasks, the steps by hand) needs `--views <fixture>/workbench/views --product-views <fixture>/product/views`, and the fixture needs `workbench/views/Generator.{tsx,view.json}` (a view that imports only `react`). Its automated test goes through the link and needs no change. This change does not change the plan of #949; the report gives the need.
- **#951** (`951-task-status`, plan final): step 2 already passes `--views /tmp/t951/workbench/views`, and `Shot` is a product view of the stage. The view `Generator` imports `TaskStatus` "from the source folder of the page". A project view in `/tmp/t951/` cannot import `workbench-app/src/components/`: no relative path reaches it, the checker gives a project folder no import root (spec "The folders of the workbench that the tool server gets"), and no package exports the page. Question #1278 holds the decision.
- **#1268**: uses the views of #951.

## Other work that changes nearby files

- #949 (apply): `scripts/start.ts`, `workbench-app/README.md`, the architecture document (`render.mjs`, `README.md`). Either order; the second rebases.
- #950 (`origin/950-secrets`, Settings panel): adds the start line `wishem: secret store at <file>` and changes the exact-line checks of `src/start.test.ts`, `src/start.guide.test.ts`, and `src/start.scripts.child.test.ts`. The second to merge keeps both start lines and fixes the Examples of the other: the Example lines of design.md change when #950 merges first. It also changes `scripts/start.ts` (`onStart` and the routes), `src/Page.tsx`, `scripts/e2e-server.ts`, `playwright.config.ts`, `docs/flow/ports.md` (4206), the style guide (`Components.tsx`, `tests/style-guide.spec.ts`), the component diagram of the page. The second to merge rebases and takes the screenshots again.
- #951 (plan final): `scripts/e2e-server.ts` (mode `--tasks`, 4208), `playwright.config.ts`, `.gitignore`, `tests/style-guide.spec.ts` (group `tasks`), `Components.tsx`, `docs/flow/ports.md`, `workbench-app/README.md`.
- #971 (finish): `scripts/e2e-server.ts` (4204), `docs/flow/ports.md`, `render.mjs`, the README of `workbench-app`.
- #973 (final review): `scripts/e2e-server.ts` (4205), `playwright.config.ts`, `.gitignore`, `docs/flow/ports.md`, `render.mjs`, the architecture README.
- #1264 (`origin/1264-task-chains`): changes `docs/architecture/render.mjs` and adds `src/start.chains.guide.test.ts` (it reads the start lines too). The second to merge rebases.

## Open bugs

- #1063 and #1039 (an e2e server left on its port after a cut or a timeout): they apply to the server `--project-views`. The implementer stops it and reports each case; the change does not fix them.
- #1222 (the Vite cache in full runs of `workbench-app`): `src/start.project-views.test.ts` starts Vite; it gives its own `cacheDir`, as the bug proposes. The change does not fix the other tests.
- #1202 (the Wishem root of the page check of `wishem build` is too wide): not touched; `product-build` does not change.
- #979 (the message for a name that is not in the prop map): a project view gets the same warnings of `viewWarnings`; not changed.
- #1224 (the wish box UI test at random): the empty `wb-views` folder of D6 changes the server of that test; the implementer runs it three times.
