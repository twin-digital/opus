# Tasks

Write each test first and show the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Follow the changeset rule `~/.claude/rules/changesets.md`. Run Prettier on the changed files. Report each finding outside the task and do not correct it.

## Task 1: The position in core and the placement of the React renderer

Read: design.md D1, D2, D3, "Interfaces", "Examples"; spec `wishem/renderer-html/renderer` requirement "The renderer places an entity that has a position", requirement "The order of the entities is the paint order of the placed entities", requirement "An entity with no position draws in the flow", and requirement "A held entity ignores its position"

Files: `core`: `src/position.ts` (new), `src/position.test.ts` (new), `src/index.ts` (the exports), `README.md` (the exports); `renderer-react`: `src/Renderer.tsx`, `src/Renderer.position.test.tsx` (new), `README.md` (the placement); `agent`: `guide/view-api.md` (a new section "The position of an entity": the type, the placement, the paint order, a view needs no `position` style, a held entity ignores its position, an `absolute` element of a view in a box takes the box as its containing block, a `smooth` field does not blend the box), `guide/model-contract.md` (the type `Position` and its fixed IDs; a type made again gets a new ID and does not place); `.changeset/1659-01-core-position.md` (`@thrashplay/wishem-core` minor), `.changeset/1659-02-renderer-react-position.md` (`@thrashplay/wishem-renderer-react` minor), `.changeset/1659-03-agent-position-guide.md` (`@thrashplay/wishem-agent` patch)

Interfaces: produces `POSITION_TYPE_ID`, `POSITION_X_FIELD_ID`, `POSITION_Y_FIELD_ID`, `EntityPosition`, and `positionOf` (core), and the element `data-wishem-position` of the renderer (Tasks 2, 3, 4).

- [ ] 1.1 Write `position.test.ts` first: an entity with an enabled `Position` (200, 120); no definition of the type (an older model); no component of the type; a disabled component; two components of the type (the first enabled one counts); a missing `y`, `NaN`, and `Infinity` (each counts as 0); a type with the label `Place` and the fixed ID (it counts); a type with the label `Position` and another ID (it does not count). Show the failing run, then implement `src/position.ts` (D2). Verify the tests of `core` pass.
- [ ] 1.2 Write `Renderer.position.test.tsx` first: the box of a placed entity at 200, 120 holds the wrappers of its components; a new value of `x` in the part `store` moves the box; the order of two boxes follows the order of the entities; an entity with no `Position` has no box and draws in the flow; a disabled `Position` gives no box; an entity with a `Position` and no view gives no box; a model with no definition of the type gives the same HTML as before; a held entity with a `Position` draws in its holder with no box. Show the failing run, then change `Renderer` (D3). Verify the tests of `renderer-react` pass.
- [ ] 1.3 Write the guide sections of "Files" and the READMEs. Verify the tests of `@thrashplay/wishem-agent` pass (the guide tests read the topics).
- [ ] 1.4 Run lint, the type check, and the tests of `@thrashplay/wishem-core`, `@thrashplay/wishem-renderer-react`, and `@thrashplay/wishem-agent` (one package for each command). Add the three changesets. Verify each command ends with exit code 0.

## Task 2: wishem new writes the type Position

Read: design.md D1, D5, "Examples"; spec `wishem/distribution/project` requirement "A new project has the component types Image and Position and no entity"

Files: `workbench-archive`: `src/launcher/new-project.ts` (`POSITION_TYPE_FILE`, `POSITION_TYPE`, the write, the doc comment of `newProject`), `src/launcher/new-project.test.ts` (the file of the type, its IDs equal the constants of `core`, the model of a new project is valid with two types), `tests/project.guide.test.ts` (`wishem: product: 2 component types, 0 entities`), `README.md` (the table row of `new`, the printed line, and the files of a new project); `nodejs/wishem/docs/designer-guide.md` (the folder line `(Image, Position)`, the printed line, and one sentence on the type `Position`); `.changeset/1659-04-workbench-archive-position.md` (`@thrashplay/wishem-workbench-archive` minor)

Interfaces: consumes `POSITION_TYPE_ID`, `POSITION_X_FIELD_ID`, and `POSITION_Y_FIELD_ID` (Task 1).

- [ ] 2.1 Write the tests of `new-project.test.ts` and the changed line of `project.guide.test.ts` first. Show the failing run of `new-project.test.ts`, then change `new-project.ts` (D5). Verify the tests of `workbench-archive` pass, `project.guide.test.ts` included.
- [ ] 2.2 Update the documents of "Files". Run lint, the type check, and the tests of `@thrashplay/wishem-workbench-archive`, the tests of `docs-check`, and Prettier on the changed files. Add the changeset. Verify each command ends with exit code 0.

## Task 3: The page of a build places the views

Read: design.md D3, D4, "Rules of the tests", "Risks / Trade-offs"; spec `wishem/distribution/product-page` requirement "The page of a build places an entity that has a position"

Files: `product-build`: `src/page/index.html` (`#root-views` gets `position: relative`), `tests/fixtures/position/` (new: the definitions `Position` (the text of Task 2) and `Coin` (one number field `value`), the view `Coin.tsx` (a box of 40 by 40 px with no `position` style) and `Coin.view.json`, a script `Move` that adds 1 to `x` of its `Position` at each tick, after the files of `tests/fixtures/motion/`, and `model/state.json` with three entities: `Position` (200, 120) + `Coin` + `Move`, `Position` (210, 130) + `Coin`, and `Coin` only), `tests/position.page.ui.test.ts` (new), `README.md` (the containing block of the page); `.changeset/1659-05-product-build-position.md` (`@thrashplay/wishem-product-build` patch)

Interfaces: consumes the element `data-wishem-position` (Task 1).

- [ ] 3.1 Write `position.page.ui.test.ts` first, after `motion.page.ui.test.ts`: build the fixture, start it, and check that before Start the first box is at 200, 120 and the second at 210, 130 from the top left corner of `#root-views` (within 1 px), the second box is on top where they overlap (`elementFromPoint`), and the coin with no `Position` is in the flow at the top left corner of `#root-views`; after Start, the first box moves right. Show the failing run on the code before D4. Only the agent that has the one UI test run runs this step; otherwise report "not run: no UI slot".
- [ ] 3.2 Change `index.html` (D4). Run the test 5 times and report each result line. Run the other page UI tests of `product-build` one time. Verify each run passes.
- [ ] 3.3 Run lint, the type check, and the unit tests of `@thrashplay/wishem-product-build`, and Prettier on the changed files. Add the changeset. Verify each command ends with exit code 0.

## Task 4: The stage test and the test guide

Read: design.md D3, "Rules of the tests"; spec `wishem/workbench/stage` requirement "The stage places an entity that has a position"; spec `wishem/renderer-html/renderer` requirement "The renderer places an entity that has a position"

Files: `workbench-app`: `tests/position.guide.spec.ts` (new; it uses the server `--stage-fit` and the helpers of `stage-fit.guide.spec.ts`; it writes the definitions `Position` and `Coin`, the view `Coin.tsx`, and the entities into the folders that `/__wish-requests` gives, and restores them; when the answer has no folder of the product model, it adds that folder to the answer in `scripts/e2e-server.ts`), `playwright.config.ts` (only if a new spec needs an entry); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (a new section "An entity has a position" with the steps of a person in a new project: add `Position` and `Coin` to an entity, set `x` 200 and `y` 120, see the coin at 200, 120; add a second entity; remove the `Position` of one entity and see it in the flow; and "The same steps as a program" names `position.guide.spec.ts` and `position.page.ui.test.ts`); `.changeset/1659-06-workbench-app-position-test.md` (`@thrashplay/wishem-workbench-app` patch)

Interfaces: consumes the element `data-wishem-position` (Task 1).

- [ ] 4.1 Write `position.guide.spec.ts`: (a) two placed coins at 200, 120 and 210, 130 from the top left corner of the picture, the second on top, the code of `Coin.tsx` has no `position`; (b) an entity with no `Position` draws in the flow at the origin; (c) a new value of `x` in the state file moves the box; (d) a coin at `x` 1500 scales the picture down, and a click at a game position of the coin reads that position within 2 px (after the click test of `stage-fit.guide.spec.ts`). Show the failing run on the code before Task 1 (git stash or the commit before it). Only the agent that has the one UI test run runs this step; otherwise report "not run: no UI slot".
- [ ] 4.2 Run the spec 5 times on the code of Tasks 1 to 3 and report each result line. Run `stage-fit.guide.spec.ts` one time. Verify each run passes.
- [ ] 4.3 Write the section of the test guide. Run lint and the type check of `@thrashplay/wishem-workbench-app`, the tests of `docs-check`, and Prettier on the changed files. Add the changeset. Verify each command ends with exit code 0.
