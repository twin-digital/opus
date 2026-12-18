T1-I1 | I | tab-stop test never focuses Coin first, so it cannot fail | fixed | fixer commit 60be9072a, re-review clean
T1-M1 | M | no-tab-stop test asserts only that no row exists | deferred | follow-up (logged by the reviewer)
T1-M2 | M | ProductPanel test repeats the typeInto helper inline | deferred | follow-up (logged by the reviewer)
T1-M3 | M | no fixer report shows the failing run of the new focus line | deferred | follow-up (logged by the reviewer); reviewer reproduced the failure
T2-M1 | M | break run shows only step 1 failing | deferred | follow-up (logged by the reviewer)
T2-M2 | M | step 3 does not assert the count 0 of 3 | deferred | follow-up (logged by the reviewer)
T2-M3 | M | report lacks the command line of the under-load runs | deferred | follow-up (logged by the reviewer)
I-1 | I | two #1661 requirements say one row for each type and the count only; contradict the filter | fixed | fixer commit 9cbba77cb
M-2 | M | design.md said the change adds requirements only | fixed | fixer commit 9cbba77cb
M-3 | M | PR body said Task 1 only; baseline note missing | fixed | ledger.md in commit 9cbba77cb; PR body of 2679 rewritten
