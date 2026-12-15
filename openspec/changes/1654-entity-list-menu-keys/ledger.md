# Ledger

- T1 done: core duplicateEntity, review clean (T1-review.txt, 0 findings).
- T2 done: agent tool duplicateEntity, review clean (T2-review.txt, 0 findings). The 23 agent test failures on a clean tree came from a missing install (m43-fix.md).
- T3 done: actions of the entity list in the product panel, review 0 C/I, 2 M deferred (T3-review.txt). PR #2001 is merged (step 3.1 ok).
- T4 done: menu and keys of the entity list. T4-I1 escalated: the lead must run the hover test (fail first) and axe (UI run); T4-M1 fixed, T4-M2 deferred.
- T5 done (written, not run): guide section and duplicate.guide.spec.ts; 5.2 break and 5.3 five runs done by the gate (gate-m43.md). ui-select.test.mjs fails on missing list-filter entry (not this change, from #2001).
- Gate m43: break: no map in duplicate.ts, duplicate.guide.spec.ts failed, restored. Five runs: plain 1 pass 4.9s, plain 2 pass 4.0s, plain 3 pass 4.0s, under load 1 pass 6.7s, under load 2 pass 10s.
