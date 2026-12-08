# Tasks

Each command runs from the root of the worktree as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, for the changed packages only. Show a failing run of each new or changed test before its code.

## Task 1: `wishem new` writes the type Image

Read: design.md D1, D2, D3, D4, "Examples", "Package Impact", "The test guide"; spec `wishem/distribution/project` "A new project has the component type Image and no entity".

Files: `nodejs/wishem/workbench-archive/src/launcher/new-project.ts`, `src/launcher/new-project.test.ts`, `tests/project.guide.test.ts`, `tests/build-packages.guide.test.ts`, `tests/build.guide.test.ts`, `README.md`, `nodejs/wishem/docs/architecture/README.md`, `.changeset/1429-starter-image-type.md` (new)
Interfaces: produces the file `product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json` of a new project

- [x] 1.1 In `new-project.test.ts`, change the test of the layout: the definitions folder holds exactly the file of D1. Add a test that the text of the file is equal to `nodejs/wishem/sample-product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`, and that `validateModel` of `wishem-core` gives no problem for a model with this definition and no entity. Show the failing run. Then add the constant and the write of D1 to `writeLayout`, and change the doc comment of `newProject` (no "empty product"). Verify: `pnpm test --filter @thrashplay/wishem` passes (the unit tests; the guide tests are `test:ui`).
- [x] 1.2 In `tests/project.guide.test.ts`, step 5 expects `wishem: product: 1 component type, 0 entities`, and the part `product` holds the definition `ct_2835dcbe-2648-4881-90d5-75a8893d41c2`. Keep each time limit (margin of 3 times; each wait has its own limit below the test limit), and keep the kill of each process on a pass and on a failure. It needs the build of the package first (`pnpm build --filter "@thrashplay/wishem..."`). From the root of the worktree: 3 plain runs of `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/workbench-archive/tests/project.guide.test.ts`, and 2 runs of `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs node --test nodejs/wishem/workbench-archive/tests/project.guide.test.ts`. The report gives the result line of each run. In step 7 of `project.guide.test.ts`, between the stop and the second start, remove `product/model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json`. After the second start, assert that the definitions folder is empty and that the part `product` has no definition. Step 8 then copies the sample definitions as before. In `tests/build-packages.guide.test.ts`, change the comment to ``The folders of `wishem new` with no definition, and the workspace files.`` In `tests/build.guide.test.ts`, change the test name to `a new project has no view to build`.
- [x] 1.3 Change the text of a new project in `workbench-archive/README.md` (the row `new`, the line `wishem: product: 1 component type, 0 entities` of the sample session, and the layout paragraph) and the row "Wishem command process" of `docs/architecture/README.md` (D4). Verify: `pnpm test --filter @thrashplay/wishem-docs-check` passes.
- [x] 1.4 Add the changeset `.changeset/1429-starter-image-type.md`: `@thrashplay/wishem` minor, "`wishem new` writes the component type `Image`, so a new project imports PNG files." Run `pnpm test`, `pnpm lint`, and `pnpm typecheck` with `--filter @thrashplay/wishem`; all pass.

## Task 2: The guides tell the agent and the designer about the type Image

Read: design.md D3, D4, "Package Impact"; spec `wishem/workbench/import` "The type of an imported asset".

Files: `nodejs/wishem/agent/guide/assets.md`, `nodejs/wishem/docs/designer-guide.md`, `.changeset/1429-guide-image-type.md` (new)
Interfaces: consumes the type `Image` of Task 1

- [x] 2.1 Change step 1 of "Make an image and use it" in `agent/guide/assets.md` as D4 says. Write it in the style of the guide (ASD-STE100, short sentences). Verify: `pnpm test --filter @thrashplay/wishem-agent` passes.
- [x] 2.2 In `docs/designer-guide.md`, change the layout line `product/model/definitions/` to name the type `Image`, the start line to `wishem: product: 1 component type, 0 entities`, and the import text: a new project has the type `Image`; a product without a type for PNG images shows the refusal text (keep the code block of the text). Verify: the refusal text in the guide is equal to `NO_TARGET` in `workbench-app/src/tools/use-import.ts`.
- [x] 2.3 Add the changeset `.changeset/1429-guide-image-type.md`: `@thrashplay/wishem-agent` patch and `@thrashplay/wishem` patch, "The guide topic `assets` tells the agent to reuse the type `Image`, or to add one like it." Run Prettier on the changed files; `pnpm lint --filter @thrashplay/wishem-agent` passes.

## Workflow follow-up

- After GATE pass, the lead agent does the real-model step of design.md "The test guide" and records it on PR #1462. The PR does not merge before the step passes.
- Archive the change. Before the archive, read the main specs `wishem/distribution/project` and `wishem/workbench/import` on `main` again, and copy each new scenario of `main` into the delta.
- At the archive, change the `## Purpose` line of openspec/specs/wishem/distribution/project/spec.md to name a new project with the component type `Image`.
- Add the line of design.md "Blueprint changes" to #488.
