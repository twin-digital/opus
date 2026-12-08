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
