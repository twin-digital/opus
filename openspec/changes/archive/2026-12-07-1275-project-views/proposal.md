---
issue: https://github.com/twin-digital/opus/issues/1275
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

The workbench page draws only the views of `src/views/` of `workbench-app`. The option `--views` sets the folder of the code storage and of the generated types, but a view that a project or the agent writes in that folder does not show on the page. The test guides of #951 and #1268 need a workbench view of a project on the page. A view that throws now also removes the whole page, because the page has no error boundary.

## What Changes

- The page server gives the page a list of the views of the `--views` folder at `/@wishem/workbench-views.json`, as it gives the views of the product at `/@wishem/product-views.json`. With no `--views`, or with `--views` set to `src/views/` of the package, the list is empty.
- The page loads each view of the list, and adds it to the table of views. A view of the project replaces the built-in view of the same component type.
- A saved change to a view of the project shows on the page with no restart. A new view and a removed view show after a page load that the server starts.
- A view with an error shows an error state at the place of each of its components. The other views continue to work. This applies to each view of the page: a view of the project and a built-in view of `src/views/`.
- The new catalog component `ViewError` shows the error state. The style guide shows it. One hidden status element of the page says each new failure to a screen reader.
- The `start` script prints `wishem: workbench views <path>` for a `--views` folder of a project.
- A new private package `@thrashplay/wishem-ui` (`nodejs/wishem/ui`) holds the general components of the catalog, the token values, and the CSS. Its one barrel exports only the components. `workbench-app` and its style guide import them from the package; the parts of the page stay in `workbench-app` (decision of Question #1278).
- A project view imports the toolkit from `@thrashplay/wishem-ui`. The page server gives that import the module of the page, and the code checker of the agent accepts it for the target `workbench`. The guide topic `view-api` documents it. The CSS of the page holds the classes of the project views.
- The e2e servers give the workbench an empty views folder in place of a copy of `src/views/`, because a copy of `AppBar.tsx` cannot import the page outside the package.
- A new e2e mode `--project-views` (port 4207) and Playwright specs do the test guide in a browser.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/start`: the list of the workbench views of the project, the line of the folder, the change of a view with no restart.
- `wishem/renderer-html/page`: the views of the project on the page, the replacement of a built-in view, the error state of a view, the import of the toolkit, and the classes of a project view.
- `wishem/renderer-html/views`: the errors of a sidecar and two views for one component type apply to one view of a project, not to the page.
- `wishem/design-system/component-catalog`: `ViewError` and its specimens, and the toolkit package.
- `wishem/architecture/diagrams`: the component diagram of the page shows the views of the project, and the package view shows `ui`.
- `wishem/agent/code-check`: a view of the target `workbench` imports `@thrashplay/wishem-ui`.
- `wishem/agent/guide`: the topic `view-api` gives the import of the toolkit.

## Impact

- `workbench-app`: `scripts/start.ts`, `scripts/view-files.ts`, `scripts/e2e-server.ts`, `playwright.config.ts`, `src/main.tsx`, `src/tools/` (the loader of the views of the project), `src/view-guard.tsx`, `src/components/ViewError.tsx`, the style guide, tests, and the README.
- `workbench-app`: the general components, their tests, and `src/styles/` move to the new package `ui`; the other components and the style guide import them from it.
- `agent`: the code checker and the topic `view-api`.
- `workbench-archive`: the launcher depends on `ui`, and the archive holds it in the closure of the page.
- `docs-check` and `turbo.json`: the path of the token file.
- `docs/architecture/` (the component diagram of the page, the text of the workbench process, and the package dependency view), `docs/flow/ports.md`, `nodejs/wishem/CLAUDE.md` (the package list), `.repo-kit.yml` (the entry of `ui`), and the README list of the packages.
- No change to `renderer-react`, `product-build`, or a product build.
