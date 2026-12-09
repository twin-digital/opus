# Tasks

## Task 1: The views folder of a project

Read: design.md "Context", D1, D3, "Interfaces", "Examples"; spec `wishem/distribution/project` "A new project has the views folder of the workbench"

Files: `nodejs/wishem/workbench-archive/src/launcher/project-paths.ts`, `nodejs/wishem/workbench-archive/src/launcher/project-paths.test.ts`, `nodejs/wishem/workbench-archive/src/launcher/new-project.ts`, `nodejs/wishem/workbench-archive/src/launcher/new-project.test.ts`, `nodejs/wishem/workbench-archive/README.md`, `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/architecture/README.md`
Interfaces: produces `ProjectPaths.workbenchViews` (`<root>/workbench/views/react`, also when the folder does not exist)

- [ ] 1.1 Add `workbenchViews` to `ProjectPaths` and `projectPaths`. Verify with a failing, then passing, test in `project-paths.test.ts` for a project with the folder and for a project without it.
- [ ] 1.2 Make the empty folder `workbench/views/react/` in `writeLayout`. Verify with a failing, then passing, test in `new-project.test.ts` that the folder of a new project exists and is empty.
- [ ] 1.3 Add `workbench/views/react/` to the layout of a new project in `workbench-archive/README.md` and in the layout block of `docs/designer-guide.md` ("the workbench views of your project (empty)"). In `docs/architecture/README.md`, add the empty folder `workbench/views/react/` to the text of `wishem new` in the last cell of the row "Wishem command process". Verify that `pnpm --filter @thrashplay/wishem-workbench-archive test` (through `heavy.mjs`) passes.

## Task 2: wishem workbench writes the views of the project

Read: design.md "Context", D1, D2, D3, D4, "Interfaces", "Examples", "Risks / Trade-offs"; spec `wishem/distribution/project` "wishem workbench gives the views of the project to the workbench", "The workbench of a project writes nothing in the installed workbench"; spec `wishem/workbench/code-state` "A rewind does not write the views of the installed workbench"; spec `wishem/workbench/start` "The tool server gets the views of the installed workbench as only read"

Files: `nodejs/wishem/workbench-archive/src/launcher/workbench.ts`, `nodejs/wishem/workbench-archive/src/launcher/workbench.test.ts`, `nodejs/wishem/workbench-archive/tests/project.guide.test.ts`, `nodejs/wishem/workbench-archive/README.md`, `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/render.mjs` and its SVG files (only if the card changes), `nodejs/wishem/workbench-app/src/start.code.test.ts` (only if no test covers `writeViews: false` for the code-state requirement)
Interfaces: consumes `ProjectPaths.workbenchViews`; produces `ProjectWorkbenchOptions.views` and `ProjectWorkbenchOptions.writeViews: true`

- [ ] 2.1 Set `views: project.workbenchViews` and `writeViews: true` in `workbenchOptions`, and change the type of `ProjectWorkbenchOptions`. Verify with a failing, then passing, test of `workbenchOptions` in `workbench.test.ts`.
- [ ] 2.2 Make the folder in `runWorkbenchCommand` before `prepareProject` when it does not exist. Verify with a failing, then passing, test in `workbench.test.ts` for a project with no `workbench/views/react/`.
- [ ] 2.3 Find the test in `workbench-app` that covers the code-state requirement with `writeViews: false` (the read-only folder and the line after a rewind). Add one only if none exists. Record the test name in the report.
- [ ] 2.4 Change the guide test `tests/project.guide.test.ts`: the start line `wishem: workbench views <project>/workbench/views/react`, a `writeView` of `Note` into the project folder with the list `/@wishem/workbench-views.json`, and step 12 as D4 says. Give each new wait its own limit from `VIEW_MS` (at least 3 times the measured time, less than the timeout of the step; step 12 keeps `140_000`, and the sum of its waits fits in it). Keep the `sub.after` calls that send `SIGKILL` and the `finally` that restores `AppBar.tsx`, and remove `Note.tsx` and `Note.view.json` in the `finally`. Verify with `pnpm --filter @thrashplay/wishem-workbench-archive typecheck`, then its build, then its lint (all through `heavy.mjs`; bug #1761: the lint fails before the build). The agent that holds the one UI test run (or the gate runner) runs `tests/project.guide.test.ts` five times before the final review (R-005). Record in the report that it is not run when you do not hold that run.
- [ ] 2.5 Document the start in `workbench-archive/README.md` (the options of `runWorkbench`: `views` and `writeViews: true`; replace the paragraph on `writeViews: false`; the make of the folder for an earlier project), in `docs/designer-guide.md` (the line `wishem: workbench views ...` in the start output; a short section on the panels of the workbench: the agent writes them into `workbench/views/react/`, a view for the component type of `AppBar` replaces the app bar; a rewind restores them), and in `docs/architecture/README.md`: the row "Workbench process" (`wishem workbench` gives `workbench/views/react/` of the project); the paragraph at line 48 (`wishem workbench` gives the views folder of the project, and the agent writes it; the views folder of the installed workbench is in no code storage, so a rewind never writes it); the row "Views folders" (name `workbench/views/react/` of a project; the views folder of the installed workbench is in no code storage of `wishem workbench`). If the description of the card "Views folders" in `docs/architecture/render.mjs` must name the project folder, change it and run `node nodejs/wishem/docs/architecture/render.mjs`. Verify with `pnpm --filter @thrashplay/wishem-docs-check test` through `heavy.mjs`.

## Task 3: The test guide of the milestone without the workaround

Read: design.md D1, D2; spec `wishem/distribution/project` "wishem workbench gives the views of the project to the workbench"

Files: `nodejs/wishem/docs/milestones/static-sprite-pipeline.md`, `nodejs/wishem/docs/milestones/static-sprite-pipeline/launch.mjs` (remove)
Interfaces: consumes the behavior of Task 2

- [ ] 3.1 In `static-sprite-pipeline.md`, start the workbench with `node "$WISHEM" workbench /tmp/sprites/game` (the variable `WISHEM` of the section "The project and the workbench"), with the result line `wishem: workbench views <project>/workbench/views/react`. Remove the paragraph on `launch.mjs` and `git clean`. Say that the panels of the agent are files in `workbench/views/react/` of the project. Change the note in step 1.2 that names the start with no views folder. Remove #1850 from "Faults of the test". Mark each result after the start that depends on the views folder as a result to check again after the change: the gate runner runs the guide again after the change.
- [ ] 3.2 Remove `launch.mjs`. Verify with `git grep -n "launch.mjs\|#1850" nodejs/wishem/docs` that no reference stays, and that the docs check of Task 2.5 passes.

## Workflow follow-up

- Add the changeset: `@thrashplay/wishem-workbench-archive` minor.
- Add the dependents changeset: `@thrashplay/wishem-docs-check` patch (a dependent of `@thrashplay/wishem`).
- Archive the change after the final review.
