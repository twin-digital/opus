# Tasks

All paths are under `nodejs/wishem/workbench-app/` unless they start with `openspec/` or `.changeset/`. Run each test, type check, and lint command through `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` from the root of the worktree.

## Task 1: The layout record keeps the views height

Read: design.md D3, D5, "Interfaces"; spec `wishem/workbench/page-layout` "The range of the views height", "The page keeps its layout"

Files: `src/layout-store.ts`, `src/layout-store.test.ts`
Interfaces: produces `PageLayout.viewsHeight?: number` and `clampViewsHeight(height: number, windowHeight: number): number`

- [ ] 1.1 Write the failing unit tests in `src/layout-store.test.ts`: `readLayout` keeps `"viewsHeight":400`; `readLayout` leaves out `viewsHeight` for `"tall"`, `0`, `-5`, and `null`, and keeps the other fields of the record; a record with no `viewsHeight` gives a layout with no `viewsHeight`; `writeLayout` then `readLayout` gives back `viewsHeight`; `clampViewsHeight(2000, 900)` is 630, `clampViewsHeight(0, 900)` is 96, `clampViewsHeight(400, 900)` is 400, `clampViewsHeight(400, 100)` is 96 (the least value wins). Verify that they fail with `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/layout-store.test.ts`.
- [ ] 1.2 Implement D3 and D5 in `src/layout-store.ts`. Verify that `src/layout-store.test.ts` passes.
- [ ] 1.3 Verify `pnpm --filter @thrashplay/wishem-workbench-app typecheck` and `lint` pass.

## Task 2: The handle Views height on the page

Read: design.md "Context", D2, D4, "UI", "The test guide"; spec `wishem/workbench/page-layout` "The height of the area of the views", "The range of the views height", "The area of the workbench views is bounded", "The page keeps its layout", "The narrow page", "The layout with a keyboard and a screen reader"

Files: `src/Page.tsx`, `src/Page.test.tsx`, `tests/dock-views.guide.spec.ts`, `tests/layout.guide.spec.ts`, `tests/__screenshots__/` (only from the CI run)
Interfaces: consumes `PageLayout.viewsHeight` and `clampViewsHeight` of Task 1; produces the `separator` with the name `Views height`

- [ ] 2.1 Write the failing unit tests in `src/Page.test.tsx`, in a `describe` whose name holds `views height`: the area `Workbench views` has no class `max-h-[30vh]` and has `style.maxHeight` of `Math.floor(0.3 * window.innerHeight)` pixels with no set height; the `separator` `Views height` comes right after the area in the document, with `aria-valuenow` equal to that maximum; ArrowDown makes the value and the `maxHeight` 16 pixels higher and writes `viewsHeight` to the record `wishem.workbench.layout`; a stored `viewsHeight` of 400 gives the value 400; a stored `viewsHeight` of 5000 gives the value of `clampViewsHeight(5000, window.innerHeight)`; Enter removes `viewsHeight` from the record and gives back the 30 percent value; an area with no view has no handle. Change the test "draws the views in a focusable group that scrolls both ways and keeps the banner role" so that it expects no class `max-h-[30vh]`. Verify that the new tests fail with `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/Page.test.tsx`.
- [ ] 2.2 Write the failing UI tests. In `tests/dock-views.guide.spec.ts`: a new view text of one panel of 448 by 512 pixels; the test of the scenario "A panel with a preview" at 1440 by 900 (fold the dock, End on `Views height`, then the area has `scrollHeight <= clientHeight` and `scrollWidth <= clientWidth`, the area box holds the full panel box, the main area is at least 192 pixels high, and `pressRun` passes); in the loop over `SIZES`, the steps of the scenario "A view that is taller than the page at the highest views height" (End on `Views height`, then the main area is at least 150 pixels high and `pressRun` passes with the dock at its highest height and with the dock folded). In `tests/layout.guide.spec.ts`: Tab reaches `Views height` before `Panel width`, ArrowDown moves it, and its name is `Views height`; the reload test sets `Views height` to 400 and expects the value 400 after the reload. Verify that the new steps fail with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui tests/dock-views.guide.spec.ts` and `... test:ui tests/layout.guide.spec.ts`.
- [ ] 2.3 Implement D2 and D4 in `src/Page.tsx`: the `Splitter` `Views height` (`orientation='horizontal'`, `direction={1}`, range of `clampViewsHeight`) right after the area, the `maxHeight` style of the area, the handle only while the measured area height is more than 0, and `viewsHeight` in the layout through `setLayout`. Update the doc comment of `Page`. Verify that `src/Page.test.tsx` passes, and that both UI test files of 2.2 pass except the screenshot comparisons of `layout.guide.spec.ts`.
- [ ] 2.4 Run each new or changed test 5 times: 3 plain, 2 under load with `node nodejs/wishem/docs/flow-scripts/under-load.mjs`. Verify 5 passes of each.
- [ ] 2.5 Verify `pnpm --filter @thrashplay/wishem-workbench-app typecheck`, `lint`, and `test` pass. Take the new page screenshot baselines of `tests/__screenshots__/` from the CI run of the pull request; do not make them locally.

## Workflow follow-up

- Add a changeset for `@thrashplay/wishem-workbench-app` (patch).
- Run the test guide of design.md and write its result file.
- Archive the change after the final review.
