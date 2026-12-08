# Design record

Background of the change. No task needs this file.

## The options that the ruling refuses

The ruling is in design.md D1 (option A).

- B (ignore only the write to a missing field): the old code runs with a part of its props and writes the others. A stale sidecar stays hidden, and the designer sees no status.
- C (the construct manager sends the field additions, waits for the reload, then sends the removals): the manager must know the digest of the code that it waits for and must handle a failed reload. It does not cover a removal and a script write that are two separate inputs.
- D (the construct manager pauses the product construct from the model change to the reload): the same wait and failure problems as C, more inputs in the record, and the same gap for two separate inputs.

Option A is one rule in one place. It comes only from the model and the code version, which the record holds, so a rewind and a replay give the same result. It needs no wait between processes. It also covers a removal of a field by hand and a removal before a script write.

## Open work in the same files

The change that merges second rebases.

- #1418 (`1358-tasks-guide`): `workbench-app/README.md`, `playwright.config.ts`, `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `tests/server-cleanup.ts`. Keep both Playwright projects.
- #1578 (`1557-task-adds-assets`): `update/src/part.ts`, `src/update.ts`, `src/run-task.ts`, `update/README.md`, `agent/guide/script-api.md`, `workbench-app/README.md`. Both change `UpdatePart` and `taskResult`/`runHandlers` nearby. Run the `update` tests and the replay tests again.
- #1566 (`975-each-image-cache`): `update/src/index.ts`, `update/README.md`, the architecture README, `workbench-app/README.md`. Text and export lists merge.
- #1564 (`1434-agent-reads-names`): `ProductPanel.tsx`, `ProductTool.tsx` and their tests, the deltas of `product-panel` and `component-catalog`, `designer-guide.md`, the architecture README. Both give `ProductPanel` new props. Run the tests of `workbench-app` and take the screenshots again.

Open bugs:

- #1434 (two entities show with the same name): `ProductPanel.tsx`. The badge follows the entity, not its name.
- #1058 (a list value with `toJSON` or a Proxy in the result of a handler ends the process): `update/src/update.ts`. A waiting script returns no result.
- #1580 (a refused package through a `.js` file in the scripts folder): no overlap with this change.
