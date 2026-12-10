# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or calls GitHub. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`).

## Task 1: The fault row writer

Read: design.md "Context", D1, "Interfaces", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/hook-refusals` "Each refusal of a hook adds one fault row", "The reason of a fault row is the refusal text, quoted and cut", "A fault of the row write does not change the answer"

Files: `hook-faults.mjs`, `hook-faults.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` ("The scripts")
Interfaces: produces `FAULTS_FILE`, `FAULTS_HEADER`, `faultRow(row)`, `appendFault(state, row)`.

- [ ] 1.1 Write `hook-faults.test.mjs` with the cases of design.md "Tests and fixtures" for `hook-faults.test.mjs`, and show the failing run. Add `hook-faults.mjs` (D1). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/hook-faults.test.mjs`.
- [ ] 1.2 In `scripts.md` "The scripts", add an item for `hook-faults.mjs`: the module, the file `<state>/hook-faults.csv`, its header and classes, the cut at 160 characters, and the write fault in `control/hook-errors.log`.
- [ ] 1.3 Add no changeset: the empty changeset `.changeset/1956-00-plan.md` of the plan commit covers the change (one change, no package). Verify with `git status --short`.

## Task 2: flow-hook writes one row for each deny

Read: design.md "Context", D1, D2, "Failure Modes", "Tests and fixtures"; spec `wishem/flow/hook-refusals` "Each refusal of a hook adds one fault row", "A fault of the row write does not change the answer", "Each refusal of flow-hook has one class"

Files: `flow-hook.mjs`, `flow-hook.test.mjs`, `flow-hook-check.test.mjs`, `nodejs/wishem/docs/flow/briefs-and-reviews.md` ("The dispatch hook")
Interfaces: consumes `appendFault` of Task 1.

- [ ] 2.1 In `flow-hook.test.mjs` and `flow-hook-check.test.mjs`, add one test for each row of the class map of D2 (each checks exactly one new row, its class, and its reason with no prefix), a test that an allowed dispatch and a `PostToolUse` input add no row, and a test with a folder in the place of `hook-faults.csv`. Show the failing run.
- [ ] 2.2 Add `refuse(kind, reason, what)` and the row write of D2 to `flow-hook.mjs`. Do not change a text or a decision. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/flow-hook.test.mjs nodejs/wishem/docs/flow-scripts/flow-hook-check.test.mjs`.
- [ ] 2.3 In `briefs-and-reviews.md` "The dispatch hook", item "The way back" or a new item: each refusal adds one row to `hook-faults.csv` with its class (the class map of D2). Update the header comment of `flow-hook.mjs` in one line.

## Task 3: Clearer refusal texts

Read: design.md "Context", D3, D4, D5, "Interfaces", "Examples", "Tests and fixtures", "The test guide"; spec `wishem/flow/hook-refusals` "A Check line refusal names all bad options at once", "The text for no Check line shows the template", "The text for the Role first line shows the exact first line", "The model text names the role and the model to use"

Files: `brief-head.mjs`, `brief-head.test.mjs`, `dispatch-check.mjs`, `dispatch-check.test.mjs`, `role.mjs`, `role.test.mjs`, `flow-hook.mjs`, `flow-hook.test.mjs`, `flow-hook-check.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` (the items of `role.mjs`, `dispatch-check.mjs`, `flow-hook.mjs`, and a new item for `brief-head.mjs`), `nodejs/wishem/docs/flow/briefs-and-reviews.md` ("The dispatch hook"), `nodejs/wishem/docs/milestones/token-use.md`
Interfaces: consumes `refuse` of Task 2; produces `checkLine(role)`, `briefHead(role, issue)`, `argvFaults(argv)`, `roleSource({ agent, brief })`, `modelFault(role, model, ownerRule, source)`.

- [ ] 3.1 Write `brief-head.test.mjs` and the new cases of `dispatch-check.test.mjs` and `role.test.mjs` (design.md "Tests and fixtures"). Show the failing run. Add `brief-head.mjs` (D3), `argvFaults` (D4), and the texts of `role.mjs` (D5). Keep each decision of `dispatch()` as it is. Update each old assertion of a changed text. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/brief-head.test.mjs nodejs/wishem/docs/flow-scripts/dispatch-check.test.mjs nodejs/wishem/docs/flow-scripts/role.test.mjs`.
- [ ] 3.2 Write the tests of the texts of D5 in `flow-hook.test.mjs` and `flow-hook-check.test.mjs` (the Check line with faults of both kinds, no Check line, the Role first line, the model with each `roleSource`). Show the failing run. Change `flow-hook.mjs` (D5). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/flow-hook.test.mjs nodejs/wishem/docs/flow-scripts/flow-hook-check.test.mjs`, then test guide steps 1 to 3.
- [ ] 3.3 Update the docs: in `scripts.md` line 122 (the item of `dispatch-check.mjs`), replace the text `model <model> is not permitted for the role <role> (permitted: <list>)` of `DISPATCH no` with the new model text of D5, and in `milestones/token-use.md` (line 24, the result line of the test guide) do the same; in `scripts.md`, the items of `role.mjs` (`roleSource`), `dispatch-check.mjs` (exit code 2 gives the line `not valid: <faults>` before the usage), and a new item for `brief-head.mjs`; in `briefs-and-reviews.md` "The dispatch hook", replace "with the reason in one line" and "the reason holds the usage of the script" with the texts of D5 (the first line holds the fault).

## Task 4: lead-slot-hook in the repository

Read: design.md "Context", D1, D3, D6, "Interfaces", "Failure Modes", "Migration Plan", "Tests and fixtures", "The test guide"; spec `wishem/flow/hook-refusals` "Each refusal of a hook adds one fault row", "The Stop block of lead-slot-hook shows the brief head"

Files: `lead-slot-hook.mjs`, `lead-slot-hook.test.mjs`, `nodejs/wishem/docs/flow/scripts.md` ("The scripts")
Interfaces: consumes `appendFault` of Task 1 and `briefHead` of Task 3; produces `hook(input, deps)`, `freeSlots`, `stopLine`, `throttled`, `decide`.

- [ ] 4.1 Copy `/workspace/.agent/wishem/lead-slot-hook.mjs` (read it; do not change it) to `lead-slot-hook.mjs`. Write `lead-slot-hook.test.mjs` with the cases of design.md "Tests and fixtures", and show the failing run. Make the changes of D6 only. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-slot-hook.test.mjs`, then test guide step 5.
- [ ] 4.2 In `scripts.md` "The scripts", add an item for `lead-slot-hook.mjs`: the Stop hook, what it blocks, the brief head in the reason, the `stop` row, the files `lead-stops.csv`, `control/hold`, `control/hook-off`, `control/stop-ping`, and that it loads `tools/agents-lib.mjs` of the state folder at run time.

## Task 5: The brief head on the lead card

Read: design.md D3, "Examples", "Tests and fixtures", "The test guide"; spec `wishem/flow/hook-refusals` "The lead card shows the brief head"

Files: `nodejs/wishem/docs/flow/lead-card.md`, `lead-card.test.mjs`, `nodejs/wishem/docs/autonomous-flow.md`
Interfaces: consumes `briefHead()` of Task 3.

- [x] 5.1 In `lead-card.test.mjs`, add a test that the fenced block of the section "## The brief head" equals `briefHead()`. Show the failing run.
- [x] 5.3 In `autonomous-flow.md`, in the item "At a dispatch", add a link to `flow/lead-card.md#the-brief-head` as the one source of the first three lines of the brief, and add a test in `lead-card.test.mjs` that the item holds that link. Show the failing run first.
- [x] 5.2 In `lead-card.md`, add the section "## The brief head" after "## The dispatch": one sentence (the first three lines of each brief; the hooks show the same block) and the fenced block of design.md "Examples". Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`, then test guide steps 4 and 6.

## Workflow follow-up

- The gate, the final review (a flow change: `docs/flow/` and `docs/flow-scripts/`), the archive, and the pull request follow the flow.
- After the merge and the refresh of `flow-main`, the lead agent sends the `request` mail of design.md "Migration Plan" to the concierge.
