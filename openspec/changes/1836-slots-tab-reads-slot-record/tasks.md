# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder, `/proc`, or `~/.claude`. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`) or a settings file. The empty changeset `.changeset/1836-00-plan.md` of the plan commit covers the change (no package); add no changeset.

Sublead runs: Task 1.

## Task 1: The script `slot-tab.mjs`

Read: design.md "Context", D1, D2, D3, D4, D5, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/slot-tab` "The groups come from the slot record", "The rows come from the slot record only", "A child claim shows under its parent", "The rows have display numbers only", "The status of a row", "The current tool call is an input", "The counts agree with the dispatch check", "A snapshot with no slot record"

Files: `slot-tab.mjs` (new), `slot-tab.test.mjs` (new), `nodejs/wishem/docs/flow/scripts.md`
Interfaces: produces `slotTab` and `SILENT_MS`; consumes `logFacts` (`claim-check.mjs`), and in the test `buildSnapshot` (`work-lib.mjs`), `capacity`, `liveClaims`, `openClaims` (`capacity.mjs`), `appendEventTo` (`work-events.mjs`), `DEFAULT_LIMITS` (`limits.mjs`).

- [ ] 1.1 Write the tests of design.md "Tests and fixtures": the unit tests for each spec scenario and each row of "Failure Modes", and the parity test. Show the failing run with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/slot-tab.test.mjs`.
- [ ] 1.2 Add `slot-tab.mjs` (D1 to D4) with a short head comment and a doc comment on `slotTab`. Verify with the command of 1.1, and with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/slots.test.mjs nodejs/wishem/docs/flow-scripts/claim-check.test.mjs`.
- [ ] 1.3 In `flow/scripts.md`, add one sentence group for `slot-tab.mjs` after the text of `slots.mjs` in the entry of `capacity.mjs`: a module with no command; `slotTab(snapshot, { factsOf, nowOf, now })` makes the data for the slots tab of the control page from the section `slots` of the snapshot; the groups, the rows, the children, the display numbers, the status (`unread`, `silent` after 20 minutes, `running`), the error `slots: not built`; it writes nothing. Do not write that the page uses it (design.md D5). Verify that each name in the text exists in `slot-tab.mjs` with `grep`.
