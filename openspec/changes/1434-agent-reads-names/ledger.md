# Ledger: 1434-agent-reads-names

Plan: `tasks.md`. Specs: `specs/`. Issue #1434, draft PR #1564.

## Rulings

- Ruling: no screenshot update before PR #1581 merges (lead brief). Cost if wrong: one extra screenshot commit.
- Ruling: no break-test (lead brief and owner decision). The deliberate break of task step 4.2 stays, because it is part of the test rule.

## Tasks

Task 1: complete (commits 17c5846..d8bb983, review clean, 2 Minor rejected).
Task 2: complete (commits 41a4601..4745799, review clean after one fix; T2-M4 goes with Task 3).
Ruling: design D4 `existing` holds the names of assets/ and no restored path, because the literal text gave the path `ring-2` - cost if wrong: first paths differ from the written files.
Ruling: groupPaths leaves out a path that the core rule refuses (T2-I1; design D5, delta spec, README) - cost if wrong: such an asset shows no file name.
Merge of main with PR #1581: fe5b9b4, 0d22d08 (wait and names test), dcc1210 (screenshots). Conflicts resolved, both behaviors kept.
Ruling: the product-panel owner text `in asset <asset text>` binds the component-catalog scenario (MODIFIED block, screenshots 98d9d01), against design "no screenshot changes" and the step 3.3 text - cost if wrong: one revert.
Task 3: complete (commits 0593661..98d9d01, review clean after one fix, 1 Minor deferred).
Task 4: complete (commits ab8e2e8..2440335, review clean after one fix).
Open for the lead: gate runner and final review; follow-ups (T3-M1; backslash name in asset-files.json refuses the map at the next start; a start removes a second asset file with equal bytes; flaky src/start.test.ts:1115; workbench-app README project count); the owner has not seen the changed component diagram.
