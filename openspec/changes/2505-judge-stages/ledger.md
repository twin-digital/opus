# Ledger of 2505-judge-stages

- Worktree: .claude/worktrees/2505-apply, branch 2505-apply.
- Task 1: done (implementer, one review pass: 2 Minor, deferred). Reports in .superpowers/.
- Task 2: done (T2-I1 fixed with ModelCommandError, re-review clean; T4 must throw ModelCommandError for timeout and command failure).
- Task 3: done (1 Minor deferred). Open for T4/T5: the stage output text for held notes ('The notes were held back.').
- Task 4: done (3 Minor deferred). The host is exported from construct-manager src/node.ts (subpath ./node). The host throws ModelCommandError (timeout, failure) and ModelRefusedError (exit 3). Next: Task 5.
- Task 5: done (T5-I1 fixed, test-only one line; 2 Minor deferred). judgeFixedTexts is async. Held-notes text 'The notes were held back.' settled in design D9: Tasks 6 and 7 write it. Next: Task 6.
- Task 6: done (T6-I1 fixed under ruling R1: StageOutcome.renote; T6-I2 test-only fix; re-review clean). Task 7 must return renote:true and failed for a result with a problem, with a re-press test in 7.1.
- Task 7: done (commit fa00d71e1, file names 'Set judge.ts'; 4 Minor deferred). T4-M3 index.ts text already correct. Next: Task 8.
- Task 8: done (commit of T8; 3 Minor, T8-M1 fixed text-only). Open: guide-check.test.ts 21 failures exist without the change (not in scope); SVGs not viewed by the reviewer. Tasks 1 to 8 done: lead runs gate, break-test, final review.
