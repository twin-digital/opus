# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or calls GitHub. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`). Do not change a hook script (`flow-hook.mjs`, `bash-hook.mjs`, `subagent-stop-hook.mjs`, `lead-slot-hook.mjs`).

## Task 1: The rule table and the selection

Read: design.md "Context", D1, D2, "Interfaces", "Tests and fixtures"; spec `wishem/flow/hook-dispatch` "The dispatcher runs each rule that applies to the event", "The table holds each hook of the lead"

Files: `hook-rules.json`, `hook-dispatch.mjs`, `hook-dispatch.test.mjs`
Interfaces: produces `loadRules(file)`, `selectRules(rules, input)`, `scriptPath(rule, { table, state })`, and the table.

- [x] 1.1 Write the table tests of design.md "Tests and fixtures" (Table) in `hook-dispatch.test.mjs`, and show the failing run.
- [x] 1.2 Add `hook-rules.json` with the eleven rows of D1, and `loadRules`, `selectRules`, and `scriptPath` in `hook-dispatch.mjs`, with a header comment of at most 3 lines. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test --test-timeout=30000 nodejs/wishem/docs/flow-scripts/hook-dispatch.test.mjs`.

## Task 2: The classification and the merge

Read: design.md "Context", D3, "Interfaces", "Tests and fixtures"; spec `wishem/flow/hook-dispatch` "One output passes with no change", "A blocking exit code wins", "Two or more JSON outputs merge into one"

Files: `hook-dispatch.mjs`, `hook-dispatch.test.mjs`
Interfaces: produces `classify(result)` and `mergeResults(event, items)`, which Task 3 consumes.

- [x] 2.1 Write the merge tests of design.md "Tests and fixtures" (Merge), and show the failing run.
- [x] 2.2 Add `classify` and `mergeResults` (D3). Verify with the command of 1.2.
- [x] 2.3 (ruling R1 of #2102) In `fault()`, take the first line of standard error that matches `^\w*Error\b`, else the first line (D4). Add the tests of design.md "Tests and fixtures" (Merge, the line of a fault), show the failing run, then verify with the command of 1.2.

## Task 3: The dispatcher process and the record of a fault

Read: design.md "Context", D1, D2, D3, D4, "Interfaces", "Examples", "Failure Modes", "Tests and fixtures"; spec `wishem/flow/hook-dispatch` "The dispatcher reads the rule table at each call", "Each rule gets the input and the context of the dispatcher", "One output passes with no change", "The fault of a rule is recorded and the other rules apply", "A fault of the dispatcher permits the call"

Files: `hook-dispatch.mjs`, `hook-dispatch.test.mjs`, `hook-faults.mjs` (JSDoc and header comment only)
Interfaces: consumes `loadRules`, `selectRules`, `scriptPath` (Task 1), `classify`, `mergeResults` (Task 2), `appendFault` of `hook-faults.mjs`, `STATE_DIR` of `state-dir.mjs`, `isMain` of `main-guard.mjs`; produces `runRule`, `dispatch`, and the script.

- [x] 3.1 Write the process tests and the equivalence tests of design.md "Tests and fixtures" (Process, Equivalence), and show the failing run. The `state:` rules use the stub scripts of the Equivalence item; no test reads or copies a file of the real state folder (R-008).
- [x] 3.2 Add `runRule`, `dispatch`, the record of a fault (D4), and the main block (D2, guarded by `isMain`). Add `'hook-dispatch'` to the JSDoc type of `hook` and to the header comment of `hook-faults.mjs`. Verify with the command of 1.2, then the five repeat runs of design.md "Tests and fixtures".

## Task 4: The docs and the test guide

Read: design.md "Context", D1, D2, D4, "Examples", "Migration Plan", "Tests and fixtures" (Refresh), "The test guide"; spec `wishem/flow/hook-dispatch` "The table holds each hook of the lead", "The dispatcher reads the rule table at each call", "A fault of the dispatcher permits the call"

Files: `nodejs/wishem/docs/flow/starting-the-lead.md`, `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow/briefs-and-reviews.md`, `nodejs/wishem/docs/autonomous-flow.md`, `nodejs/wishem/docs/flow-scripts/refresh-flow-main.mjs`, `nodejs/wishem/docs/flow-scripts/refresh-flow-main.test.mjs`
Interfaces: none.

- [x] 4.0 (ruling R2 of #2102) Write the Refresh test of design.md "Tests and fixtures" and show the failing run. Add the table check to `refresh-flow-main.mjs` (design.md "Migration Plan") and update its header comment ("checks them with agents.mjs and the rule table"). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test nodejs/wishem/docs/flow-scripts/refresh-flow-main.test.mjs`.
- [x] 4.1 In `starting-the-lead.md`: in "What each part does", replace the two items of the `SessionStart` and `PreCompact` hooks with one item: the seven dispatcher entries, and the rows of `hook-rules.json` that they run. Replace step 2 of "The dispatch hook and the custom agents" with the seven entries of design.md "Examples" (one block, each event) and the sentences after it with one sentence for each row of D1. Add the steps "How to add a rule" (add a row, merge, refresh `flow-main`; a rule for a new event also needs one settings entry and one new start) and the migration and rollback of design.md "Migration Plan". Keep the text about the `SubagentStop` field `agent_id`. In step 1 "Make the copy", say that the script also checks `hook-rules.json` of the new copy with `loadRules`, and that a bad table gives `FAILED` and leaves flow-main as it was; add the check of the two new rows to the migration step 3.
- [x] 4.2 In `scripts.md` "The scripts", add one item for `hook-dispatch.mjs` (D2, D4, `WISHEM_HOOK_RULES`) and one item for `hook-rules.json` (D1). In the item of `hook-faults.mjs`, add `hook-dispatch` to the hooks. In `briefs-and-reviews.md`, add the section "The hook dispatcher" after "The Bash hook": the table, the selection, the merge, the record of a fault, and the fail-open rule of a bad table. In `autonomous-flow.md`, in the item about `lead-settings.json`, say that the `SessionStart` and `PreCompact` hooks are rows of `hook-rules.json` that the dispatcher runs. Replace the text "when the settings file has no entry of the hook" (line 200) with "when lead-settings.json has no dispatcher entry for PreToolUse, or hook-rules.json has no row dispatch".
- [x] 4.3 Run the steps of design.md "The test guide", and put each result in the report.
- [x] 4.4 Add no new changeset. Change the text of `.changeset/2102-00-plan.md` to "Run each hook of the lead through one dispatcher that reads hook-rules.json at each call (#2102)." (the front matter stays empty). Verify with `git status --short`.
- [x] 4.5 Write in the body of the pull request the migration of design.md "Migration Plan" for the owner or the concierge, and that the rows `bash-rules` and `control-write` become active in the lead.
