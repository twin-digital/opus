T1-I1 | I | a partial run of an each stage never retries failures | fixed | ruling R14, commit 10c1b21e7, re-reviewed
T1-M1 | M | add true after a changed setting keeps old outputs | fixed | ruling R15, commit 10c1b21e7, re-reviewed
T1-M2 | M | png.decode rejects some 1 or 2 pixel pictures | deferred | follow-up in the minor log, limit of fast-png
T1-M3 | M | no test decodes packed rows under 8 bits | deferred | follow-up in the minor log
T1-M4 | M | some tests never failed on their own assertion | deferred | follow-up in the minor log, break checks show they fail
T1-M5 | M | a failed hash also in pictures stays in output | deferred | follow-up in the minor log, no planned stage does this
T2-I1 | I | R6 resends run after each failed Result run | escalated | plan gap of D9 R6, the lead rules before task 4
T2-I2 | I | docs-check is red until Task 7 adds the dependency | escalated | plan order of step 2.4 and task 7, the lead rules
T2-M1 | M | no problem for a stage after the result stage | deferred | follow-up in the minor log, design Risks line has no spec
T2-M2 | M | disabled stage input labels can name the wrong stage | deferred | follow-up in the minor log
T2-M3 | M | no test pins the failed mark rule for interrupted | deferred | follow-up in the minor log
T2-M4 | M | no test for disabled working stage and sized rule | deferred | follow-up in the minor log
