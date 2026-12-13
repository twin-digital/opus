T1-I1 | I | a partial run of an each stage never retries failures | fixed | ruling R14, commit 10c1b21e7, re-reviewed
T1-M1 | M | add true after a changed setting keeps old outputs | fixed | ruling R15, commit 10c1b21e7, re-reviewed
T1-M2 | M | png.decode rejects some 1 or 2 pixel pictures | deferred | follow-up in the minor log, limit of fast-png
T1-M3 | M | no test decodes packed rows under 8 bits | deferred | follow-up in the minor log
T1-M4 | M | some tests never failed on their own assertion | deferred | follow-up in the minor log, break checks show they fail
T1-M5 | M | a failed hash also in pictures stays in output | deferred | follow-up in the minor log, no planned stage does this
