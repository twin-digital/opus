# Tasks

The implementer writes the tests first and shows the failing run in the report. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or calls GitHub. Write docs in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`).

## Task 1: The retrospective reviews the fault pool, and the lead adds its own faults

Read: design.md "Context", D1, D2, D3, D4, "The test guide", "Tests and fixtures"; spec `wishem/flow/lead-faults` "The retrospective rotates and reviews the fault pool", "The retrospective uses the reviewed faults", "The lead agent adds its own faults"

Files: `nodejs/wishem/docs/flow-scripts/retrospective.test.mjs` (new), `nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`, `nodejs/wishem/docs/flow/retrospective.md`, `nodejs/wishem/docs/flow/lead-card.md`, `nodejs/wishem/docs/flow/scripts.md`

- [x] 1.1 Write `retrospective.test.mjs` and the new case of `lead-card.test.mjs` (design.md "Tests and fixtures"). Show the failing run of `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/retrospective.test.mjs nodejs/wishem/docs/flow-scripts/lead-card.test.mjs`.
- [x] 1.2 Edit `retrospective.md` steps 1, 2, and 7 (D1, D2), the section "The record" of `lead-card.md` (D3), and the two items of `scripts.md` (D4). Verify with the command of 1.1 (all pass).
- [x] 1.3 Do test guide step 2 with a temporary `WISHEM_STATE_DIR`, and put the output in the report.
- [x] 1.4 Add no changeset: the empty changeset `.changeset/1936-00-plan.md` of the plan commit covers the change. Verify with `git status --short`.

## Workflow follow-up

- The PR uses `Refs #1936`. The lead agent closes #1936 after the result comment of the next retrospective on #521.
- Test guide step 3 is done by the lead agent at the first retrospective after the merge.
