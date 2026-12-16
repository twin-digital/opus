# Tasks

Each implementer follows "Tests and fixtures" of the design. Write each test first and show its failing run before the code. Run heavy commands from the root of the worktree as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Run `test:ui` only for one spec file, with `--grep`, or with `--project=<name>`: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- <spec file or option>`. A local `test:ui` compares no screenshot; take each new or changed baseline from the CI run of the pull request with `node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs <run-id>`, look at each image, and commit it. For a browser test: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, and no process stays after a pass or a failure. Run each new browser test 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`), and report each result line. Use no port from 4771 to 4773 and no port of `nodejs/wishem/docs/flow/ports.md`. Report each finding outside the task and do not correct it.

## Task 1: The rows and the loose files of a model

Read: design.md "Context", D1, D2, D7, "Interfaces", "Tests and fixtures"; spec `wishem/workbench/product-panel` ("The list shows each component type of the model", "A row shows the uses of its type", "A row marks the script and the view of its type", "The group No component type")

Files: `workbench-app`: `src/components/type-list.ts` (new), `src/components/type-list.test.ts` (new)
Interfaces: consumes `useCount`, `OwnerCount` (`type-edit.ts`). Produces `typeList`, `TypeList`, `TypeRow`, `LooseFile`. Tasks 2 and 3 use them.

- [ ] 1.1 Write `type-list.test.ts` (each case of "Tests and fixtures" for `type-list.test.ts`) first, and show the failing run. Then write `type-list.ts` (D1, D2, D7). Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/type-list.test.ts`.
- [ ] 1.2 Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`. No changeset: Task 3 names the change that a person sees.

## Task 2: The list component and its style guide specimens

Read: design.md D3, D4, D7, D8, "Interfaces", "UI", "Tests and fixtures"; spec `wishem/workbench/product-panel` ("The section Component types", "The list shows each component type of the model", "A row shows the uses of its type", "A row marks the script and the view of its type", "The list of the component types with a keyboard", "The list stays usable with many types", "The group No component type"); spec `wishem/design-system/component-catalog` ("The style guide shows the list of the component types")

Files: `workbench-app`: `src/components/ComponentTypeList.tsx` (new), `src/components/ComponentTypeList.test.tsx` (new), `src/style-guide/sections/components/ProductPanelSpecimens.tsx` (the specimens "Component type list, no type", "Component type list", "Component type list, no component type"), `src/style-guide/sections/components/ProductPanelSpecimens.test.tsx`, `tests/style-guide.spec.ts` (only if the test lists the specimen names), `README.md` (a new entry for `ComponentTypeList`, next to the entry of the section `Component types`)
Interfaces: consumes `TypeRow`, `LooseFile` (Task 1), `NewTypeForm`, `NewType`, `Badge`. Produces `ComponentTypeList` and `ComponentTypeListProps`. Task 3 uses them; #1918 adds `initialFilter` to the props.

- [ ] 2.1 Write `ComponentTypeList.test.tsx` (each case of "Tests and fixtures" for `ComponentTypeList.test.tsx`) first, and show the failing run. Then write `ComponentTypeList.tsx` (D3, D4, D7, D8, "UI"). Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/ComponentTypeList.test.tsx`.
- [ ] 2.2 Add the three specimens of "UI" (the rows from `typeList` of a model of the specimen file, the focus ring on `Image` with `Forced state='focus'`) and their cases in `ProductPanelSpecimens.test.tsx`. Run `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide` and report the result line: the axe tests pass, and no screenshot is compared locally.
- [ ] 2.3 Add the `README.md` entry. Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`. No changeset: Task 3 names the change that a person sees.

## Task 3: The list in the product panel, the open, and the focus after the close

Read: design.md "Context", D3, D5, D6, D9, "Interfaces", "UI", "Tests and fixtures", "Other work"; spec `wishem/workbench/product-panel` ("The section Component types", "The parts that the product panel reads", "The code parts that the list of the component types reads", "The list shows each component type of the model", "A row opens the component type panel of its type", "The list of the component types with a keyboard", "The group No component type", "The items of the group No component type", "The list follows the model and the code")

Files: `workbench-app`: `src/components/ProductPanel.tsx` (`ComponentTypesSection`, the props `code` and `onOpenListType`), `src/components/ProductPanel.test.tsx`, `src/tools/ProductTool.tsx` (the part `code`, the origin `list`), `src/tools/ProductTool.test.tsx` or `src/tools/ProductTool.type.test.tsx`, `src/Page.tsx` (the origin `list`, the focus after the close), `src/Page.test.tsx`, `src/style-guide/sections/components/ProductPanelSpecimens.tsx` (the specimens `Component types ...` of #1649 get the rows of their model), `README.md` (the entry of the section `Component types`: the list, the origin `list`, the parts that `ProductTool` reads); `nodejs/wishem/docs/architecture/README.md` (the row "Product panel" and the alt text of the page components: the product panel reads `product-code` for the model `Game` and `code` for `Workbench (tools)`, for the list of the component types and the problem marks); `nodejs/wishem/docs/architecture/render.mjs` (the same text in the description and the label of the edge of the product panel; render the SVG files again); `.changeset/1661-component-type-list.md`
Interfaces: consumes `typeList` (Task 1) and `ComponentTypeList` (Task 2). Produces `ProductPanelProps.code`, `ProductPanelProps.onOpenListType`, and the origin `list` of `onOpenType`.

- [ ] 3.1 Write the new cases of `ProductPanel.test.tsx` of "Tests and fixtures" first, and show the failing run. Then change `ComponentTypesSection` and `ProductPanel` (D3, D6). Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/components/ProductPanel.test.tsx`.
- [ ] 3.2 Write the new cases of the `ProductTool` test and of `Page.test.tsx` first, and show the failing run. Then change `ProductTool.tsx` (the part `code`, `code` and `onOpenListType` for `ProductPanel`) and `Page.tsx` (D5). Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run <the two test files>`.
- [ ] 3.3 Give the specimens `Component types ...` of #1649 the rows of their model. Run `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide` and `-- --project=type-edit`, and report each result line. Report each baseline that changes and why.
- [ ] 3.4 Update `README.md`. Add the changeset (minor of `@thrashplay/wishem-workbench-app`: "The product panel lists the component types of the model, with their uses, scripts, and views, and opens a type from its row"). Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The test guide and its browser test

Read: design.md "The test guide", "Tests and fixtures", D9; spec `wishem/workbench/product-panel` ("The list shows each component type of the model", "A row opens the component type panel of its type", "The list of the component types with a keyboard", "The group No component type", "The list follows the model and the code")

Files: `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`; `workbench-app`: `tests/type-list.guide.spec.ts` (new), its fixture `tests/fixtures/type-list/` (new: `model/`, `scripts/`, `coin.json`), `tests/e2e-urls.ts` (the name `type-list`), `playwright.config.ts` (the project `type-list`)
Interfaces: consumes the work of Tasks 1, 2, and 3.

- [ ] 4.1 Write the section "The list of the component types" of "The test guide" in the milestone test guide, with the subsection "The list as a program". Each step names its result.
- [ ] 4.2 Write the fixture and `tests/type-list.guide.spec.ts`, which follows each step of the section on its own server, as `tests/list-filter.guide.spec.ts`. The wait for the row `Coin` after the copy of `coin.json` has the limit 5 seconds. Break the code on purpose once (for example, `typeList` gives no row for a type with no use), show the failing run, and restore the code. Run the test 5 times (3 plain, 2 under load), and report each result line.
