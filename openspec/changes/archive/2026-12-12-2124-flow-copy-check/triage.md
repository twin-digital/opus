T1-M1 | M | no test fails if the sort of changed or missing is removed | deferred | follow-up (logged by the reviewer)
T1-M2 | M | no test covers a non-blob entry that the check skips | deferred | follow-up (logged by the reviewer)
T1-M3 | M | git spawnSync in checkCopy has no timeout | deferred | follow-up (logged by the reviewer)
T3-M1 | M | no test covers the CLI --line fault with no flow-main | deferred | follow-up (logged by the reviewer)
T3-M2 | M | requireStateDir runs before the argument check, not pinned by a test | deferred | follow-up (logged by the reviewer)
T5-M1 | M | retention removes flow-main folders newer than the new one | fixed | the cleanup removes only stamp-named real folders that sort below the new name (I-1 of the flow-review)
T5-M2 | M | fixture clone of an empty origin prints git warnings | deferred | follow-up (logged by the reviewer)
T4-I1 | I | fault line of the child names no cause, tests check only a prefix | fixed | faultCause names the cause; 8 tests pass; re-reviewed
T4-M1 | M | no test covers a non-zero exit or the time limit of the child | fixed | the fix round added these tests
T4-I2 | I | fix report has no failing line with the code broken | fixed | text-only: failing lines added to T4-fix1.txt
T4-M2 | M | time limit of the child is tested only through faultCause | deferred | follow-up (logged by the reviewer)
T6-M1 | M | scripts.md gives one refusal text for the states old and unknown | deferred | follow-up (logged by the reviewer)
T6-M2 | M | lead card says refresh after each refusal, but unknown needs another action | deferred | follow-up (logged by the reviewer)
