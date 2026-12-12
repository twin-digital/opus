# Ledger

- T1 done: core duplicateEntity, review clean (T1-review.txt, 0 findings).
- T2 done: agent tool duplicateEntity, review clean (T2-review.txt, 0 findings). 23 tests of agent undo.test.ts and tool-server.test.ts fail on a clean tree too (not caused by this change; reported to the lead).
- T3 done: actions of the entity list in the product panel, review 0 C/I, 2 M deferred (T3-review.txt). PR #2001 is merged (step 3.1 ok).
- T4 done: menu and keys of the entity list. T4-I1 escalated: the lead must run the hover test (fail first) and axe (UI run); T4-M1 fixed, T4-M2 deferred.
- T5 done (written, not run): guide section and duplicate.guide.spec.ts; 5.2 break and 5.3 five runs are open for the lead (UI run). ui-select.test.mjs fails on missing list-filter entry (not this change, from #2001).
