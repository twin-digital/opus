# Design record

This file holds the text that no implementer needs: the outline, the goals, the alternatives, the other work, and the open bugs. The planner decided each item alone, as the brief of the lead says.

## The outline

The outline (`/workspace/.agent/wishem/reports/1275/plan/1275-outline.txt`) has three parts: the list on the page server, the views on the page (load, merge, guard, `ViewError`), and the test guide. The decision of Question #1278 adds two tasks: the toolkit package (Task 2) and the import of the toolkit from a workbench view (Task 3). Five tasks; no part merges alone with value: the guard can merge alone in code, but it is the error state of the issue and shares `ViewError` with the load errors. A separate change repeats a final review for one task (rule 3 of "The size of a plan"). The planner kept one change.

## Goals and non-goals

**Goals:** each item of #1275: a workbench view of the `--views` folder shows on the page; a change shows with no restart; a view with an error shows an error state, and the other views work. The error state also covers the built-in views.

**Non-goals:**

- The installed workbench (`wishem workbench`) passes no `--views` (`workbench-archive/src/launcher/workbench.ts`), so a project of `wishem new` has no workbench views folder. To give it `workbench/views/` is a later change of `workbench-archive` (a new issue is proposed in the report).
- The error state of a product view on the stage. A product view that throws on the stage still removes the page, as on `main`. A follow-up issue is proposed in the report.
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

## The state of main (067484d0, after the merge of #971 and #973)

- `src/main.tsx`: `loadViews()` = `collectAppViews()` with a catch of `ViewCollectionError`; `loadProductViews()` once.
- `scripts/start.ts`: `productViewsPlugin(productViews)`; `allowedFolders` only with product views or serve folders; `dedupe` only with product views; `viewFilesPlugin([views, productViews])`; `viewsImportRoot` of the tool server only for the default views folder (line 771).
- `scripts/e2e-server.ts`: copies `src/views/` (no test file) into `.e2e-<mode>-wb-views/` and passes it as `views`.
- The archived change 477 (design, line 704) accepted "a view that throws removes the page" for its slice.

## How #949, #951, and #1268 put a view in `--views`

- **#949** (`949-task-runner`, apply): step 3 of its test guide runs `start.ts` with no `--views`, so the React view of `Generator` is on no page. Step 8 also clicks the button of the product view `Shot` on the stage. After this change, step 3 (and step 8.3 of its tasks, the steps by hand) needs `--views <fixture>/workbench/views --product-views <fixture>/product/views`, and the fixture needs `workbench/views/Generator.{tsx,view.json}` (a view that imports only `react`). Its automated test goes through the link and needs no change. This change does not change the plan of #949; the report gives the need.
- **#951** (`951-task-status`, plan final): step 2 already passes `--views /tmp/t951/workbench/views`, and `Shot` is a product view of the stage. The view `Generator` imports `TaskStatus` "from the source folder of the page", which a project view cannot reach. The decision of Question #1278 (below) gives the import `@thrashplay/wishem-ui`. This change does not change the plan of #951; "What #951 must change" (below) gives the need.
- **#1268**: uses the views of #951.

## Other work that changes nearby files

- #949 (apply): `scripts/start.ts`, `workbench-app/README.md`, the architecture document (`render.mjs`, `README.md`). Either order; the second rebases.
- #950 (`origin/950-secrets`, Settings panel): adds the start line `wishem: secret store at <file>` and changes the exact-line checks of `src/start.test.ts`, `src/start.guide.test.ts`, and `src/start.scripts.child.test.ts`. The second to merge keeps both start lines and fixes the Examples of the other: the Example lines of design.md change when #950 merges first. It also changes `scripts/start.ts` (`onStart` and the routes), `src/Page.tsx`, `scripts/e2e-server.ts`, `playwright.config.ts`, `docs/flow/ports.md` (4206), the style guide (`Components.tsx`, `tests/style-guide.spec.ts`), the component diagram of the page. The second to merge rebases and takes the screenshots again.
- #951 (plan final): `scripts/e2e-server.ts` (mode `--tasks`, 4208), `playwright.config.ts`, `.gitignore`, `tests/style-guide.spec.ts` (group `tasks`), `Components.tsx`, `docs/flow/ports.md`, `workbench-app/README.md`.
- #971 and #973 are merged into `main` (067484d0). Their e2e modes `--agent-packages` (4204) and `--image-list` (4205) are in the `modeName` chain, so D6 also covers their `wb-views` folders. #971 adds the start option `packages`; it gives no start line with no `packages`, so the Examples stay true.
- #1264 (`origin/1264-task-chains`): changes `docs/architecture/render.mjs` and adds `src/start.chains.guide.test.ts` (it reads the start lines too). The second to merge rebases.

## Open bugs

- #1063 and #1039 (an e2e server left on its port after a cut or a timeout): they apply to the server `--project-views`. The implementer stops it and reports each case; the change does not fix them.
- #1222 (the Vite cache in full runs of `workbench-app`): `src/start.project-views.test.ts` starts Vite; it gives its own `cacheDir`, as the bug proposes. The change does not fix the other tests.
- #1202 (the Wishem root of the page check of `wishem build` is too wide): not touched; `product-build` does not change.
- #979 (the message for a name that is not in the prop map): a project view gets the same warnings of `viewWarnings`; not changed.
- #1224 (the wish box UI test at random): the empty `wb-views` folder of D6 changes the server of that test; the implementer runs it three times.

## The decision of Question #1278

The owner decided on 2026-12-06 ([#1278](https://github.com/twin-digital/opus/issues/1278#issuecomment-7457719831)): a project view imports the toolkit from `@thrashplay/wishem-ui`, a real package `nodejs/wishem/ui` with one barrel that exports only the top-level components. `workbench-app` imports them from the package, and the parts of the page stay in `workbench-app`. The page server maps the name to the copy that the workbench uses, and the checker uses the same map. #951 adds `TaskStatus` to the package.

## The toolkit package

**The components and the reason for each.** A general component has no state of the page, no Wishem model type in its props, and a use outside one panel.

- `Badge`, `Callout`, `Spinner`: the status marks of each panel and of a task (`TaskStatus` of #951 uses them). Named by the owner.
- `Button`: the one button of the catalog, with its variants and states. Named by the owner.
- `Checkbox`, `TextInput`, `TextArea`, `Select`, `Field`: the controls with their label and error; a view of a project can ask for a value. `Field` keeps the hooks of the controls inside the package.
- `ThemeScope`: `Select` draws its menu in the element of the nearest scope, so it goes with `Select`.
- `Panel`, `Divider`, `Tabs`, `ZeroState`: layout parts with no data of the page.
- `Quote`: a general block of text; `Markdown` of the page uses it.
- `Thumbnail`: a square image of a hash with its states; it takes the URL function as a prop.

**Stay in `workbench-app`** (parts of the page): `AppBar`, `AddPackageForm`, `AssetList`, `ComponentTypePanel`, `DropOverlay`, `EntityInspector`, `EntityList`, `FieldRow`, `ImportControls`, `InstallStatus`, `PackageApproval`, `PackageList`, `PackagesPanel`, `ProductPanel`, `PromptBox`, `RemovePackageCheck`, `RunBar`, `ScriptStatusBadge`, `StageFrame`, `StageRefusal`, `UndoCheck`, `WishDock`, `WishTurn`, `ViewError` (the guard of the page draws it), `MakerLine`, `SpiritLine`, `SpiritAside` (the voices of the wish conversation), and `Markdown` (the replies of the agent; it would add `react-markdown` to the toolkit). Each of them reads a model type, a part of the hub, or a state of the page, or has one place on the page only.

**The tokens and the CSS.** `tokens.css` and `theme.css` move to the package, because its components need the classes and the package is the toolkit. The style guide, its token list `tokens.ts`, and the token checks stay in `workbench-app`, because the owner keeps the style guide there.

**The barrel and the types of the props.** The decision of [#1278](https://github.com/twin-digital/opus/issues/1278) says that the barrel "exports only the top-level components". The lead reads it so: the barrel exports the top-level components and the props types of those components (type-only exports, no value at run time; the page needs `SelectOption`, `TabItem`, `BadgeVariant`, `Theme`, and `Status`). It exports no helper, hook, or part of a component.

**The CSS of a project view.** Tailwind 4.3.3 (`@tailwindcss/vite`) scans `**/*` of the Vite root with no git-ignored file, plus each `@source`. The Vite root is `workbench-app`, so a `--views` folder outside the package and each `.e2e-*` folder (git-ignored) are not scanned. D9 adds the folder.

**Alternatives.**

- **The agent depends on `ui`, and the checker resolves it from the agent.** Rejected: the owner asked for one map for the page server and the checker, and the agent is a Node.js package that needs only the types.
- **The CSS stays in `workbench-app`, with a `@source` of the package.** Rejected: the toolkit then has no styles of its own.
- **A `resolve.alias` to the folder of the package.** Rejected: with the condition `source`, the page resolves `src/index.ts`; an alias to the folder can give a second module. `viewPackagesPlugin` asks Vite for the module of the page.
- **A `@source` of the project folder in a static CSS file.** Rejected: the folder is a run-time option.

**Risks.** The archive of `workbench-archive` holds the closure of the dependencies of the page, so it gets `ui` (`src/` and `dist/`); Task 2 runs its tests. The check of a view that imports the package needs `dist/` of `ui`, as it needs `dist/` of `renderer-react` now.

## What #951 must change

This change does not change the plan of #951. When #951 is updated or applied after this change:

- `TaskStatus` goes to `nodejs/wishem/ui/src/components/TaskStatus.tsx` with its test, and the barrel exports `TaskStatus` and `type TaskStatusProps`. The spec requirement "The toolkit package" lists the value exports, so #951 modifies it.
- `TaskStatusProps` uses `TaskView` and `InputOutcome`, so `ui` gets a dependency on the package of each type (`@thrashplay/wishem-core`, and `@thrashplay/wishem-renderer-react` or a local type). The package view then has the arrows from `ui`, and `render.mjs --check` runs.
- The UI section and the Interfaces of #951 say `@thrashplay/wishem-ui` in place of "the source folder of the page". The fixture view `Generator` imports `TaskStatus` from `@thrashplay/wishem-ui`, and its check passes through the map of D8.
- Replace the placeholder `#PROJECT-VIEWS` (line 11 of the design of #951 and "Steps 2 to 8 need #PROJECT-VIEWS" in its test guide) with #1275.
- The test of `TaskStatus` in `ui` uses `src/test/render.ts` of `ui`, or #951 adds Testing Library as a dependency of `ui` (task 5.1 of #951 uses it, and neither `ui` nor `workbench-app` has it).
- The Package Impact table of #951 adds `@thrashplay/wishem-ui` (minor). Task 5 of #951 names the files in `nodejs/wishem/ui/`. The specimens of the group `tasks` stay in the style guide of `workbench-app`, and import `TaskStatus` from the package.

## Detail moved from the design

**Security.** A project view runs in the page as a built-in view and as a product view of the stage run: same origin, same JavaScript realm. It can read the DOM of the page, open a link at `/link` (the link refuses the code and package inputs of a page client), call each route of the page server (for example `/import`, and the routes of #950), and use the network of the browser. The code of a project view can also read the keys that a person types into the Settings panel of #950, and can set or remove a secret through its routes. A product view on the stage has the same reach on `main`, so the change gives no new reach to the code of a project. A follow-up issue is proposed for the isolation of views (for example, a sandboxed frame). The page server serves one more folder (`--views`) through `/@fs/`, and `viewFilesPlugin` still refuses a file that the part `code` does not hold. The list route takes no input, and it is behind the host check and the CORS rule of Vite, as the list of the product views is. `/@fs/` checks the real path of a file against `fs.allow`. `renderer-react`, `product-build`, and the product page do not change: a product view in a product build reaches what it reaches on `main`. Difference: on `main`, `--views` gave a folder whose code never ran in the page; now its code runs there.

**D6 reason.** With D1 a copy of `AppBar.tsx` in a `wb-views` folder replaces the built-in view and fails, because it imports `../components/AppBar.js`. The empty folder still keeps each rewind out of `src/views/`.

**Why the first sentence of D1 holds.** The part `code` holds the `--views` folder, so a project view is the state; a project with no view of `AppBar` still gets the built-in app bar.

**The banner.** A banner at the top of the page for each failed view was rejected (see Alternatives).
