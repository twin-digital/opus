# Tasks

Write each test first and show the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Only the agent that has the one UI test run runs `test:ui`. Report each finding outside the task and do not correct it.

## Task 1: The format, the writer, and the summary of the session log

Read: design.md "Context", D1, D6, D7, "Interfaces", "Data Model", "Failure Modes", "Examples"; spec `wishem/workbench/session-actions` "Each session of the workbench has a session log", "The log has one line for each action", "A fault of the session log does not stop the workbench", "A command prints the summary of a session"

Files: `host-nodejs`: `src/session-log.ts` (new), `src/session-log.test.ts` (new); `.changeset/2004-01-session-log.md`
Interfaces: produces `ActionKind`, `ACTION_KINDS`, `Action`, `ActionLine`, `SessionLine`, `parseSessionLine`, `sessionId`, `createSessionLog`, `SessionLog`, `listSessions`, `summarizeSession`, `SessionSummary`, `formatSummary` (Tasks 2 to 5 consume them).

- [ ] 1.1 Write `session-log.test.ts` first, in a temporary folder that the test removes. Cases: `sessionId` of `2026-12-11T09:14:02.118Z`; `createSessionLog` creates the folder and writes the `session-start` line; `append` adds one line with `at` from `now`; a second log in the same millisecond gets `-1`; a log in a read-only folder throws at the create; a write that fails after the create (make the file a folder, or remove the write right) prints the line of the spec one time and writes nothing more; `parseSessionLine` refuses a line that is not JSON, an unknown kind, and a wrong field type; `listSessions` sorts and gives `[]` for a missing folder; `summarizeSession` of the session of the spec scenario "A known session" gives each count, the images, `durationMs`, and the errors; a session with only the first line gives each count 0 and `0s`; a last line that is not complete gives `skipped` 1; `formatSummary` gives the text of design "Examples" (the time `12m 31s`, `1h 2m 3s`, `4s`, `0s`, and `errors: none`). Show the failing run.
- [ ] 1.2 Write `session-log.ts` (D6, D7). Check that `@thrashplay/wishem-host-nodejs/session-log` resolves through the `./*` export. The test passes.
- [ ] 1.3 Add the changeset (`@thrashplay/wishem-host-nodejs` minor). Run typecheck, lint, and test of `@thrashplay/wishem-host-nodejs` with `heavy.mjs`, one command each.

## Task 2: The classifier of the actions

Read: design.md "Context", D2, D3, "Interfaces", "Rules of the tests"; spec `wishem/workbench/session-actions` "The kinds of action", "A generation has the count of its images", "An import and a change of an asset", "The select of a candidate"

Files: `workbench-app`: `scripts/session/classify.ts` (new), `scripts/session/classify.test.ts` (new); `.changeset/2004-02-classify.md`
Interfaces: consumes `Action` (Task 1); produces `classifyInput`, `SourceRoles` (Task 3 consumes them).

- [ ] 2.1 Write `classify.test.ts` first. Make states with a workbench store and a product store (the helpers of `core`), and a `Generation` component type. Cases, one for each rule of D2: `hub/rewind` gives nothing; `agent/wish` gives `wish`; `agent/undo` gives `undo`; `agent/report` gives nothing; a `store/add-asset` from the agent source gives nothing; a `tasks/result` that adds 2 `Generation` assets and sets `picked` gives one `generation` with `images` 2 and no `select`; the same generator again gives `regeneration`; a `tasks/result` with `error` gives nothing; a `tasks/result` that adds no candidate gives nothing; `product/add-asset` from the page gives `import`; a rename of a product asset from the page gives `asset-change`; a change of the bytes of a product asset from the product storage gives `asset-change`; a change of a product asset from a task source gives nothing; a page `store/set-field` that sets `picked` to an earlier candidate gives `select`; a `select` from a script source (an `update/*` source) also gives `select`; a set of a field of the type `asset` to an asset with no `Generation` component gives no `select`. Show the failing run.
- [ ] 2.2 Write `classify.ts` (D2, D3). The test passes.
- [ ] 2.3 Add the changeset (`@thrashplay/wishem-workbench-app` minor). Run typecheck, lint, and `vitest run scripts/session/classify.test.ts` of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 3: The session log in the start of the workbench

Read: design.md "Context", D1, D2, D6, "Interfaces", "The flows", "Failure Modes", "Rules of the tests", "Step 1: a session in the workbench"; spec `wishem/workbench/session-actions` "Each session of the workbench has a session log", "The log has one line for each action", "The kinds of action", "A generation has the count of its images", "A fault of the session log does not stop the workbench"

Files: `workbench-app`: `scripts/session/attach.ts` (new), `scripts/session/attach.test.ts` (new), `scripts/start.ts` (the option `sessions` and `--sessions`, the `SourceRoles`, the attach after `workbench at`), `src/start.session.test.ts` (new); `workbench-archive`: `src/launcher/workbench.ts` (give `--sessions <root>/.wishem/sessions`) and its test; `.changeset/2004-03-session-start.md`
Interfaces: consumes `createSessionLog`, `classifyInput`, `SourceRoles`; produces `attachSessionLog` and the start option `sessions` (Task 4 adds the route with the same `SessionLog`).

- [ ] 3.1 Probe: in a run of the start test of the generators (`src/start.generators.guide.test.ts`), log `source` and `type` of each applied input. Put the source IDs of the page, the product storage, and the agent in the report, and use them in `SourceRoles`.
- [ ] 3.2 Write `attach.test.ts` first, with a hub of `hub` and plain subsystems: each applied input gives the lines of `classifyInput`; the state before is the state of the last event; a classifier throw prints the line of design "Failure Modes" and the next input still gives its lines; the unsubscribe stops the lines. Show the failing run.
- [ ] 3.3 Write `src/start.session.test.ts` first, with the scripted agent and the fake image service, as the generators test does: a start with `sessions` writes the `session-start` line, and no line for the inputs of the start; one wish, one generation of 2 images, a second generation, an import, a rename of the asset, a select of the first candidate, and an undo give the lines in that order with the right counts; the record of the hub has no `at`; a start with no `sessions` writes no folder; a start with a read-only sessions folder prints the line of the spec and the page loads. Show the failing run.
- [ ] 3.4 Write `attach.ts` and change `start.ts`. Change `workbench.ts` of the launcher and its test (the arguments hold `--sessions`). The tests pass.
- [ ] 3.5 Add the changeset (`@thrashplay/wishem-workbench-app` minor, `@thrashplay/wishem` minor). Run typecheck and lint of both packages, and the new test files with `vitest run <file>`, with `heavy.mjs`.

## Task 4: The shown errors of the page and their route

Read: design.md "Context", D4, D5, "Interfaces", "The flows", "Failure Modes", "Examples", "Rules of the tests", "Step 3: a shown error"; spec `wishem/workbench/session-actions` "The page reports each error that it shows", "The route of shown errors"

Files: `ui`: `src/components/Callout.tsx`, `src/components/Callout.test.tsx`, `src/components/TaskStatus.tsx`, `src/components/TaskStatus.test.tsx`; `workbench-app`: `scripts/session-routes.ts` (new), `scripts/session-routes.test.ts` (new), `scripts/start.ts` (the plugin when the log exists), `src/session/shown-errors.ts` (new), `src/session/shown-errors.test.ts` (new), `src/main.tsx` (start the observer), `src/components/WishDock.tsx`, `src/components/PackageApproval.tsx`, `src/components/ImportControls.tsx` and their tests, `src/start.session.test.ts` (one route case); `.changeset/2004-04-shown-errors.md`
Interfaces: consumes `SessionLog`; produces `SESSION_ERRORS_PATH`, `createSessionRoutes`, `sessionPlugin`, `watchShownErrors`.

- [ ] 4.1 Write the tests first: `Callout` with `variant='danger'` has `data-shown-error` and the other variants do not; `TaskStatus` with `failed` has it and the other states do not; the marks of `WishDock`, `PackageApproval`, and `ImportControls` (D4); `shown-errors.test.ts` (jsdom): an alert that shows posts its text one time, a second render with the same text posts nothing, a changed text posts again, an empty text posts nothing, a text of 600 characters posts 500, a mark inside a new subtree posts, a failed post warns one time; `session-routes.test.ts`: 204 and one line, 400 for each bad body of the spec, 403 for another origin and another host, 405 for `GET`, 413 for 5000 bytes, and no line for each refusal; in `start.session.test.ts`, a post to the route of a started workbench adds one `error` line, and a start with no `sessions` answers 404. Show the failing run.
- [ ] 4.2 Write the code (D4, D5). The tests pass. No class string changes, so the style guide screenshots do not change.
- [ ] 4.3 Add the changeset (`@thrashplay/wishem-ui` patch, `@thrashplay/wishem-workbench-app` minor). Run typecheck, lint, and test of `@thrashplay/wishem-ui`, and typecheck, lint, and the changed test files of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 5: The command `wishem actions` and the guide

Read: design.md D6, D7, "Interfaces", "Examples", "Rules of the tests", "Step 2: the summary"; spec `wishem/workbench/session-actions` "A command prints the summary of a session", "The command refuses a missing session"

Files: `workbench-archive`: `src/launcher/actions.ts` (new), `src/launcher/actions.test.ts` (new), `src/launcher/cli.ts` (the subcommand `actions`), `src/launcher/usage.ts`; `docs/designer-guide.md` (a section `## Count the actions of a session` after "Keep a play-test": what the log holds, each kind, the note on tabs and on errors that two places show, the command with an example of its output and of an error); `.changeset/2004-05-actions-command.md`
Interfaces: consumes `listSessions`, `summarizeSession`, `formatSummary`; produces `runActions` and `wishem actions`.

- [ ] 5.1 Write `actions.test.ts` first, in a temporary project folder: the known session of the spec (written with `createSessionLog` and a fixed `now`) gives the text of design "Examples" and exit code 0; `--json` gives the same summary as JSON; with two sessions the newest is used, and `--session` picks the older one; no sessions folder, an empty folder, an unknown `--session`, and a folder that is not a project each give their line and exit code 1; `--all` gives the usage and exit code 2; a line that is not complete gives the stderr line and the summary. Show the failing run.
- [ ] 5.2 Write `actions.ts`, the subcommand, and the usage line. The tests pass.
- [ ] 5.3 Write the guide section. Its example output is the output of the test of 5.1.
- [ ] 5.4 Add the changeset (`@thrashplay/wishem` minor). Run typecheck, lint, and test of `@thrashplay/wishem` with `heavy.mjs`.

## Task 6: The architecture document and the diagrams

Read: design.md "Context", D1, D4, D6, D7, "Data Model"; spec `wishem/architecture/diagrams` "The diagrams show the session log", "The entity diagram of the session log"

Files: `docs/architecture/render.mjs`, `docs/architecture/README.md`, `docs/architecture/containers-*.svg`, `docs/architecture/components-workbench-process-*.svg`, `docs/architecture/components-page-*.svg`, `docs/architecture/entities-session-log-light.svg` and `-dark.svg` (new); `.changeset/2004-06-architecture.md` (empty)

- [ ] 6.1 With the `diagrams` skill, add to `render.mjs` the container "Session log" and its two relationships, the session log writer and the route in the component diagram of the workbench process, the reporter of shown errors in the component diagram of the page, and the entity diagram of the session log. Add the rows and the text of the specs to `README.md`, and the count of containers in the `alt` text.
- [ ] 6.2 Run `node nodejs/wishem/docs/architecture/render.mjs`, then `--check`. Look at each changed image in each theme. Run the test of `@thrashplay/wishem-docs-check` with `heavy.mjs`.
- [ ] 6.3 Add an empty changeset (`pnpm exec changeset --empty`).
