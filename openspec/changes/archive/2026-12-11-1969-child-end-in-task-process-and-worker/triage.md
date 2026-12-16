T1-I1 | I | test 3 passes with end at exit only | fixed | stdout handle hold, fails with the mutation in 5 of 5 runs
T1-M1 | M | step 1.2 has no rule when both sizes pass | deferred | follow-up: plan text, lead agent decides
T1-M2 | M | test 3 uses the private stdout _handle | deferred | follow-up: fails loudly if Node.js removes it
T2-M1 | M | test waits one setImmediate, not a hold point | deferred | follow-up: test still fails without D2
