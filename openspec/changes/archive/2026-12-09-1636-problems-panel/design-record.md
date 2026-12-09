# Design record

This file holds the text that no implementer needs: the outline, the reasons for the size of the change, and the open work in the same files.

## The outline

- Parts: the record and the list in `core`; the model source in `host-nodejs`; the table and the tabs in `ui`; the dock and the panel in `workbench-app`; the browser test guide and the milestone guide.
- Seams: `ProductProblem` and `ProblemList.set` (core to host-nodejs and to later sources); the part `problems` (process to page); `Table` and `Tabs` (ui to page); `joinProblems` (page sources).
- Tasks: 1 core; 2 host-nodejs (needs 1); 3 ui (independent); 4 workbench-app panel and dock (needs 1, 2, 3; also the tests `src/start.guide.test.ts`, `src/start.code.guide.test.ts`, `src/start.child.guide.test.ts`, `src/start.test.ts`, and `src/test/replay-record.ts`); 5 the browser guide and the milestone guide (needs 2, 4).
- Size: 5 tasks. The process part (Tasks 1 and 2) can merge alone, but it shows nothing to a person, and the acceptance criteria of #1636 need the panel. The lead agent asked for one change. One change saves a final review stage.

## The decisions that were not taken

- A value outside the record (a Vite route with a poll, or a custom event of the Vite WebSocket). Rejected in D1: a second channel to the page.
- The problems in the state of each store (`store`, `product`). Rejected: a source that is not a store (a script, a view, the code check) has no store, and a rewind of the store must not change the problems of a file.
- A hand-written JSON scanner for the line. Rejected in D6.
- A count in the app bar, and a panel that collapses. Rejected in D8.
- A live region for the counts. Rejected: a save of a person gives an announcement for each read; the name of the tab holds the counts.

## Open work in the same files

- #1635 (a product view draws outside the stage) can change `Page.tsx` and the layout of the main area. The dock of this change is below the main area. When #1635 merges first, keep its layout and put the dock below it.
- #1626 (the reload after a product view throws) changes `src/hot.ts` and the view guard, not the dock.
- #1564 (the workbench and the agent read the same asset names) changes the names of entities in the product panel. The label of a thing (D7) uses the short ID, not that name.
- The planned changes #1637, #1638, #1639, #1640, #1641, and #1642 build on the interfaces of D9.
