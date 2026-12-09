# Design

## Context

See proposal.md, "Why".

- `wishem workbench` (`workbench-archive/src/launcher/workbench.ts`) calls `runWorkbench` of `workbench-app/scripts/start.ts`. `workbenchOptions` sets no `views` and `writeViews: false`. The start then uses `src/views` of the installed `workbench-app` as the views folder of the workbench code storage, and that folder is only read.
- The start already supports a views folder of a project (option `views`, `--views`). For a folder that is not `src/views` of the package, the start prints `wishem: workbench views <path>`, serves `/@wishem/workbench-views.json`, maps `@thrashplay/wishem-ui` for the views of the folder, adds the folder to the Tailwind sources, and reloads the page on a change. The page draws `mergeViews(builtIn, project)`: the built-in views of `src/views` (`AppBar`), and a project view replaces a built-in view of the same component type.
- A project has copies of the workbench parts that the designer edits: `workbench/model/` and `workbench/scripts/`. The product views are in `product/views/react/`.
- `serveFolders` of the launcher already holds the project root.

## Goals / Non-Goals

**Goals:**

- The agent can write a workbench view (a panel) in a project that `wishem workbench` starts.
- The installed workbench gets no write.

**Non-Goals:**

- No copy of the built-in views (`AppBar`) into the project. The installed workbench keeps them.
- No change of the agent guide. Its sentence "A view of the installed workbench cannot be written." stays true.
- No generated types (`viewTypes: false` stays). A view of the agent needs no `.view.gen.ts`, as for the product views of a project.
- No change of `workbench-app` code.

## Decisions

### D1: The folder `workbench/views/react/` of the project

The views folder of the workbench of a project is `<project>/workbench/views/react/`. It has the same form as `product/views/react/`, and it is next to `workbench/model/` and `workbench/scripts/`.

Alternatives:

- `workbench/views/` with no `react/`: shorter, because the workbench draws only React. Rejected: a designer sees two forms for one concept.
- A copy of `src/views` (with `AppBar.tsx`) in the project: `AppBar.tsx` imports `../components/AppBar.js` and `../views.js` of the package, so a copy does not compile in the project. The page already merges the built-in views.
- Write into `src/views` of the installed workbench (the workaround `launch.mjs`): an update of the workbench removes the panels, and the installed workbench gets writes.

### D2: The launcher gives the folder with `writeViews: true`

`ProjectPaths` gets the field `workbenchViews`. `workbenchOptions` sets `views: project.workbenchViews` and `writeViews: true`. The type of `ProjectWorkbenchOptions.writeViews` becomes `true`.

The workbench code storage then holds only the project folder. The views folder of the installed workbench is in no code storage, so a rewind cannot write it. The option `writeViews: false` of `runWorkbench` stays for other callers and its tests.

### D3: The start makes the folder for an earlier project

`projectPaths` gives `workbenchViews` also when the folder does not exist. `runWorkbenchCommand` makes it with `mkdirSync(..., { recursive: true })`, next to the `mkdirSync` of `product/tests`, before `prepareProject`. Without the folder, the start prints `the workbench views folder ... does not exist` and gives an empty list, so the make comes first. `wishem new` makes the empty folder in `writeLayout`.

### D4: The tests

- Unit tests (`project-paths.test.ts`, `new-project.test.ts`, `workbench.test.ts`): the field, the folder of a new project, the options, and the make of the folder by `runWorkbenchCommand` for an earlier project.
- The guide test `tests/project.guide.test.ts` of the installed workbench:
  - The start lines of step 1 hold `wishem: workbench views <project>/workbench/views/react`.
  - A `writeView` through the tool server writes `Note` into the project folder, and `/@wishem/workbench-views.json` lists it. `Note` uses the component type of `AppBar`, because the workbench model has only that component type.
  - Step 12 has the name `step 12: a rewind restores a view of the project and does not write the installed workbench`. Step 12 uses the `Note` of the `writeView`. It does not write its own `Note`. Before the mark, it waits until the part `code` holds `Note`. It edits `Note.tsx` of the project and `AppBar.tsx` of the installed workbench, rewinds, and checks: `Note.tsx` has its first bytes, `AppBar.tsx` keeps the edit, the part `code` has no key of the installed workbench, and the folder of the installed workbench has no other change.
  - Each new wait (`Note` in the part `code` before the mark, the result of `writeView`, the list of `/@wishem/workbench-views.json`) has its own limit from `VIEW_MS`. Each limit is at least 3 times the measured time and less than the timeout of its step. Step 12 keeps the timeout `140_000`, and the sum of its waits is less than that timeout.
  - Step 12 keeps the `sub.after` calls that send `SIGKILL` and the `finally` that restores `AppBar.tsx`. The `finally` also removes `Note.tsx` and `Note.view.json` of the project.
  - The agent that holds the one UI test run (or the gate runner) runs `tests/project.guide.test.ts` five times before the final review. All five runs pass.
  - No step of the guide test loads the page. Thus the `Note` for the component type of `AppBar` replaces the app bar on no page.
- The scenario "The built-in views stay" of `wishem/distribution/project` has the test `mergeViews` "replaces the built-in view of a component type with the project view and keeps the others" of `workbench-app/src/view-guard.test.tsx`. The change adds no page test for it.
- The scenario "A project of an earlier version" of `wishem/distribution/project` has only a unit test of `runWorkbenchCommand` (Task 2.2). No guide step starts a project of an earlier version in a real process.
- The test `start.code.test.ts` (or the test that covers `writeViews: false` in `workbench-app`) covers the modified requirement of `wishem/workbench/code-state`. Task 2 checks that a test exists for it, and adds one only if none exists.

## Interfaces

Package `@thrashplay/wishem-workbench-archive` (private), `src/launcher/project-paths.ts`:

```ts
export interface ProjectPaths {
  root: string
  workbenchModel: string
  /**
   * The folder `workbench/views/react`, also when it does not exist.
   */
  workbenchViews: string
  productModel: string
  productViews: string
  productTests: string
  productScripts?: string
  workbenchScripts?: string
}
```

`src/launcher/workbench.ts`:

```ts
export interface ProjectWorkbenchOptions {
  // ...the fields that stay...
  /**
   * The views folder of the workbench of the project.
   */
  views: string
  /**
   * The agent writes the views of the project.
   */
  writeViews: true
}
```

## Examples

A new project:

```
$ wishem new my-game
wishem: project at /home/ana/games/my-game
$ ls my-game/workbench
model  package.json  scripts  views
$ ls my-game/workbench/views
react
```

The start:

```
$ cd my-game && wishem workbench
wishem: the packages are installed
wishem: model /home/ana/games/my-game/workbench/model
wishem: scripts /home/ana/games/my-game/workbench/scripts
wishem: workbench views /home/ana/games/my-game/workbench/views/react
wishem: product /home/ana/games/my-game/product/model
...
```

A project of an earlier version (no `workbench/views/react/`): the same lines, and the folder exists after the start.

The error case is not new: a folder that is not a project gives `wishem: /home/ana/games is not a Wishem project: workbench/model does not exist. Make one with: wishem new <folder>` and exit code 1. The command makes no views folder in that case.

## Package Impact

| Package                                | Published | Bump  | Why                                                                      |
| -------------------------------------- | --------- | ----- | ------------------------------------------------------------------------ |
| `@thrashplay/wishem-workbench-archive` | private   | minor | `wishem new` and `wishem workbench` give a writable project views folder |
| `@thrashplay/wishem-docs-check`        | private   | patch | dependent of `@thrashplay/wishem`                                        |

No published package changes. The docs in `nodejs/wishem/docs` belong to no package.

## Risks / Trade-offs

- [A project view for the component type of `AppBar` replaces the built-in app bar] → This is the merge rule of the page (`mergeViews`). The designer guide says it.
- [`readView` of `AppBar` for the target `workbench` finds no view, because the built-in views are in no code storage of `wishem workbench`] → Accepted. The agent can still write a project view for the component type of `AppBar`. A read of the built-in views is a separate issue.
- [A rewind cannot undo a hand edit of the installed workbench] → Accepted, as before: the installed workbench is not the place for edits.
- [Bug #1761: in a fresh worktree, the lint of `workbench-archive` gives 8 `no-unsafe-*` errors before its build] → Run the build of `@thrashplay/wishem-workbench-archive` before its lint. The change does not fix #1761.
- [Bug #1842 (the generator view that the agent writes has no style) and bug #1843 (Enter does not save the prompt) are in the panels that the agent writes] → Not changed by this change.

## Migration Plan

A project of an earlier version gets the folder at its next start (D3). No other step.
