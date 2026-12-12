T1-I1 | I | runSeries parsed now as a string; design says number | fixed | now is a number in ms
T1-I2 | I | the 15-day test used a row a year old | fixed | the test has rows at 15, 14, and 13 days
T1-M1 | M | no test for a row exactly at now minus days | fixed | covered by the fixed test
T1-M2 | M | fix report gives counts, not failing lines, for break runs | deferred | follow-up (logged in the minor log)
T2-M1 | M | no test for a merge at created_at or an open bug with null createdAt | deferred | follow-up (logged in the minor log)
T3-M1 | M | design Interfaces Rework lacks the start field | deferred | follow-up (logged in the minor log)
T4-M1 | M | no test with a fail, pass, fail history for since | deferred | follow-up (logged in the minor log)
T4-M2 | M | no test that an older merged bug does not mark a newer fail | deferred | follow-up (logged in the minor log)
T5-I1 | I | a non-object receipt or a throwing reader crashed the collector | fixed | one errors line and exit 0
T5-M1 | M | no test for a wrong-shape receipt or a throwing reader | fixed | four tests added with the fix
T5-I2 | I | a null event line made agentsOf throw | fixed | each consumer skips a malformed entry
T5-M2 | M | token-log with no rows array or a null row threw | fixed | fixed with T5-I2
T5-M3 | M | a string from readReceipts gives one errors line per character | deferred | follow-up (logged in the minor log)
