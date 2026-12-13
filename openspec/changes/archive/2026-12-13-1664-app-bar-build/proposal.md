---
issue: https://github.com/twin-digital/opus/issues/1664
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (finding F16) found that the app bar of the workbench holds only the title and the button `Reset title`. It has no project name, no menu, and no build control. A person can build the game only with the command `wishem build` in a terminal.

## What Changes

- The workbench of a project gets the model part `build`: the project name and the state of the build (`idle`, `running`, `done`, `failed`). The input `build/start` starts a build. The part refuses a start while a build runs, so one build runs at a time.
- A build runner in the workbench process runs `buildProduct` of `product-build` in a child Node.js process for the product of the project. It writes `<root>/build/<project name>` and `<root>/build/<project name>.tar.gz` with `replace`. It reports the folder, or the failure lines with each path of the project root made relative. The running product stays.
- The workbench start gets the option `project` (`--project <folder>`). `wishem workbench` gives the project root. With no project, the workbench has no part `build` and no build control.
- `ui` gets `MenuButton`: a button that opens a menu below it, with the keys of a menu button.
- The `AppBar` component shows the project name and a menu `Project` with the item `Build`, a running mark, and the result of the build. The view `AppBar` reads the part `build` and sends `build/start`.
- The style guide shows the menu button and the app bar with the name, the open menu, a build that runs, and each result, with screenshot tests and axe tests in light and dark.
- A guide test runs a build from the page of the project `my-game` and compares the files with a build of `wishem build`.
- The specifications, the designer guide, the `workbench-app` README, and the test guide of the milestone describe the name and the build.

### Decisions of the planner

- The issue names "the default output folder of the command". `wishem build` has none (`--out` is required). A build from the page writes `<root>/build/<project name>` and `<root>/build/<project name>.tar.gz` with `replace`, the folder of the designer guide. The guide test compares with `wishem build --product product/model --product-scripts ./product/scripts --product-views product/views/react --name my-game --out build/my-game --replace`.
- The project name is the `basename` of the project root.
- A failure gives the lines of `BuildError` (each with its `wishem:` prefix), with the project root made relative. A folder at `build/<project name>` that is not a Wishem build gives the `not-build` line.

### Decomposition

Task 3 (MenuButton in ui) can merge alone. Rule 3 of 'The size of a plan': kept in this change (6 tasks); a separate change repeats a final review, a PR, an archive, and CI, and #1906 (plan merged in PR 1914) blocks #1654 and #1907, which do not need MenuButton.

### The Guide item

The `Guide` item is in the follow-up issue #1921, because #1672 is open. This change keeps the optional prop `guideHref` of `AppBar` and the optional `href` of a `MenuButton` item. The workbench sets no value.

### Open bugs

- #1761: not fixed; Task 2.6 builds `workbench-archive` before its lint.
- #1850: not changed; Task 2.4 adds only `project.root` to the launcher options.
- #1660: not changed; the fixture view of Task 2 uses no global style.
- #2321: not changed; this change adds only the key `build` to the part list of `tests/project.guide.test.ts`.

## Capabilities

### New Capabilities

- `wishem/workbench/build-control`: the part `build`, its inputs, and the build runner of the workbench process.

### Modified Capabilities

- `wishem/design-system/component-catalog`: the menu button, the project name and the build control of the app bar, and their specimens.
- `wishem/distribution/product-build`: the folder and the replace of a build from the page.
- `wishem/workbench/start`: the option `project`.
- `wishem/distribution/project`: `wishem workbench` gives the project root to the workbench.

## Impact

- `@thrashplay/wishem-product-build` (private): the browser-safe subpath `part` (the part `build` and its inputs).
- `@thrashplay/wishem-ui` (private): the component `MenuButton`.
- `@thrashplay/wishem-workbench-app` (private): the build runner, the option `project`, the `AppBar` component and view, the page context of the parts, the e2e server mode `--project-build`, the style guide, and the tests. New dependency on `@thrashplay/wishem-product-build`.
- `@thrashplay/wishem-workbench-archive` (private): the launcher gives `project.root`.
- The apply starts after #1906 merges: `MenuButton` uses the shared popup classes of `ui` and the type `MenuItem` of #1906.
