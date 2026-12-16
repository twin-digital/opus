# Tasks

Each implementer follows "Tests and fixtures" of the design. Write each test first and show its failing run before the code. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Run `test:ui` only for one spec file, with `--grep`, or with `--project=<name>`: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- <spec file or option>`. For a browser test: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, and no process stays after a pass or a failure. Use no port from 4771 to 4773 and no port of `docs/flow/ports.md`. Report each finding outside the task and do not correct it. Start Task 1 only after #1661 merges into `main`; merge `main` into the branch first, and use the names of the list component of #1661 (design "Other work").

## Task 1: The filter of the list of the component types

Read: design.md "Context", "D1", "D2", "D3", "D4", "D5", "D6", "Interfaces", "UI", "Tests and fixtures", "Other work"; spec `wishem/workbench/product-panel` ("The list of the component types has a filter box", "The filter of the component types shows its count", "The filter of the component types has a message when no row matches", "The filter of the component types clears", "The group No component type stays with a filter", "The keys of the list of the component types with a filter", "The filter of the component types keeps its text"); spec `wishem/design-system/component-catalog` ("The style guide shows the list of the component types with a filter")

Files: `workbench-app`: the list component of #1661 (for example `src/components/ComponentTypeList.tsx`) and its test, `src/components/ProductPanel.tsx` (`key={source}` on the list), `src/components/ProductPanel.test.tsx`, `src/tools/ProductTool.type.test.tsx` (or the test of #1661 that opens a type panel from the list), `src/style-guide/sections/components/ProductPanelSpecimens.tsx` ("Component type list, filter", "Component type list, filter, no match"), `tests/style-guide.spec.ts` (the specimen names, if the test lists them), the baselines of the group `product`, `README.md` (the entry of the list component: `initialFilter`, the filter); `.changeset/1918-01-component-type-filter.md`
Interfaces: consumes `matchesFilter` (`list-filter.ts`) and `ListFilter` (`ListFilter.tsx`) of #1917, and the list component of #1661. Produces the prop `initialFilter` of the list component. Task 2 uses the box `Filter component types`.

- [ ] 1.1 Write the cases of "Tests and fixtures" for the list component test, `ProductPanel.test.tsx`, and the type panel test first, and show the failing run. Then change the list component and `ProductPanel.tsx` (D1 to D6). Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec vitest run <the three test files>`.
- [ ] 1.2 Add the specimens "Component type list, filter" (3 types `Coin`, `Image`, `Item`, text `co`, 1 match) and "Component type list, filter, no match" (text `zzz`, with the group `No component type` and one file). Verify that the axe tests of the style guide pass in light and dark. Take the screenshot baselines from the CI run of the pull request, and report each changed baseline and why.
- [ ] 1.3 Update `README.md`. Add the changeset (minor of `@thrashplay/wishem-workbench-app`: "The list of the component types of the product panel has a filter box"). Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 2: The test guide and its browser test

Read: design.md "The test guide", "Tests and fixtures"; spec `wishem/workbench/product-panel` ("The list of the component types has a filter box", "The filter of the component types clears", "The filter of the component types has a message when no row matches", "The filter of the component types keeps its text")

Files: `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`, `workbench-app`: `tests/list-filter.guide.spec.ts`
Interfaces: consumes the box `Filter component types` of Task 1 and the fixture `tests/fixtures/list-filter/model` of #1917.

- [ ] 2.1 Write the section of "The test guide" in the milestone test guide, after "The filters of the entity list and the asset list". Each step names its result. Do the steps by hand on the fixture, and report the result of each step.
- [ ] 2.2 Add one test to `tests/list-filter.guide.spec.ts` that follows each step of the section on the server of the spec. Break the code on purpose once (for example, the list ignores the filter text), show the failing run, and restore the code. Run the project `list-filter` 5 times (3 plain, 2 with `heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <the test command>`), and report each result line.
