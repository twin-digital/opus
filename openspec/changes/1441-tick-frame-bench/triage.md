# Triage

T1-I1 | I | result file has no loadAverage of D8 | fixed | commit 22e1dbed5, re-reviewed
T1-I2 | I | core count is not os.availableParallelism() of D7 | fixed | commit 22e1dbed5, re-reviewed
T1-M1 | M | bench text of documents omits the tick bench | deferred | follow-up: the lead applies the CLAUDE.md line; the other text is fixed
T1-M2 | M | no test of cleanup after a wait limit | fixed | commit 22e1dbed5, re-reviewed
T2-M1 | M | lost ticks of a reconnect are not counted | fixed | commit 8bf1a3453, re-reviewed
T2-M2 | M | some waits of the frame case have no limit | fixed | commit 8bf1a3453, re-reviewed
T2-M3 | M | a failed close skips later cleanup | fixed | commit 8bf1a3453, re-reviewed
T2-M4 | M | drawnBeforeProbe is written and never read | fixed | commit 8bf1a3453, re-reviewed
T2-M5 | M | late build can recreate the removed temporary folder | fixed | commit b908987f5, checked by the T3 review
T3-M1 | M | not decided text names a wrong reason | fixed | commit d487b50a4, re-reviewed
T3-M2 | M | tick table has no count of ticks | fixed | commit d487b50a4, re-reviewed
T3-M3 | M | report does not exclude the browser computer clearly | fixed | commit d487b50a4, re-reviewed
T3-M4 | M | the term run has two meanings | fixed | commit d487b50a4, re-reviewed
