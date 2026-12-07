# Design record

This file holds the text that no implementer needs: the options that the lead did not select, the alternatives, and the facts that the planner checked. The design is in `design.md`.

## The size of the plan

Ruling R1 of the lead: one change with three tasks (rule 3 of "The size of a plan"). Task 1 can merge alone, but Task 3 needs it, and a second change adds a final review stage, a pull request, and an archive for no earlier merge of the milestone run. Tasks 1 and 2 can run in parallel.

## The options of the UI (ruling R2)

- **A (selected).** The badge `Cycle` (`warning`) in the badge line of `TaskStatus`, and the line `A chain of tasks makes a cycle: <ids>` in the same live region when `error` is `null`. It has the form of `Out of date` of #951 (ruling O3).
- **B.** A `Callout` (`warning`) under the status with the cycle text. Rejected: it adds a second visual weight for one state of one component, and the failed task would show the cycle text two times (the error and the callout).
- **C.** The text line only, with no badge. Rejected: the badge line is where each other state of a task shows, so a person who reads only the badges does not see the cycle.

## The rewind of step 6 (ruling R3)

- **Selected.** A link client (`scripts/link-rewind.ts`) that rewinds to the input before the task mark of a component, and then to the input before that rewind. It has the form of `docs/milestones/a2-time/rewind-client.mjs` and of the `hub/rewind` of the agent (`agent/src/tools/code-state.ts`).
- **Rejected: a rewind control in the page.** Step 6 of #948 asks for a rewind of the workbench and names no control. The page has no rewind of the workbench on `main`: `RunTool.tsx` rewinds only the product construct play (`Step back`). A page control is a new feature of the workbench page, outside #1268. No open issue asks for it, and a control can be added later with no change to the data or to the record.
- **Rejected: a client that takes a `seq`.** The person does not see sequence numbers in the page. The entry of the component in the part `tasks` gives the `seq` of its last mark.
- **Rejected: the rewind client in the designer guide.** The script is in the repository and not in the installed workbench. The README of `workbench-app` documents it.

## Other alternatives

- **The cycle with names.** A view cannot read the names of components, and the terminal and the validation warning give IDs. The text stays with IDs.
- **A warning surface of the validation in the page.** The warning of step 9 stays a terminal line (#1264). The milestone asks only that the validation gives a warning.
- **One fixture of two components per step.** One pair serves steps 2 and 8: the result of `Generator` goes through `target` into `Trim`, and `Trim` runs its task. So the chain runs at each `Generate`, and step 8 reads the result that step 6 also makes.
- **A secret store per start in the mode `--tasks`.** The other modes make a new store folder for each start. Step 5 restarts the workbench, and the panel must still show `Stored`, so the store of the mode is in the tasks root.
- **A new port for the milestone fixture.** The option `--tasks-fixture` keeps port 4208. `workers: 1` of the Playwright config runs the specs one after the other.
- **A new read of the part tasks.** "A view can read the part tasks of a component" (#1268) is `taskOf` of #951.

## The facts that the planner checked

- `update/src/tasks.ts:102-150` (`fromResult`): the target entry gets `cycle` with `error` `null`, or a new idle entry; the own entry gets `cycle` and the error of the outcome.
- `update/src/through.ts:35-46`: `ThroughCycleError`, with the text of `describeComponentCycle`.
- `core/src/index.ts:20`: `describeComponentCycle`.
- `hub/README.md`: a rewind removes no input and gets the next `seq`; a target after `hub.seq` is refused.
- `workbench-app/scripts/start.ts:1175`: `wishem: link at <url>`. `e2e-server.ts:712`: `hubPort: 0`. `e2e-server.ts:356`: a new store folder for each mode.
- `update/src/run-task.ts` of #1272: `SECRET_MISSING` gives `The secret "<name>" is not in the secret store.`.
- `FAKE_PNG` has 105 bytes.
