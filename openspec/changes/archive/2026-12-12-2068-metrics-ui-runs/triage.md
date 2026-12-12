T1-I1 | I | runSeries parsed now as a string; design says number | fixed | now is a number in ms
T1-I2 | I | the 15-day test used a row a year old | fixed | the test has rows at 15, 14, and 13 days
T1-M1 | M | no test for a row exactly at now minus days | fixed | covered by the fixed test
T1-M2 | M | fix report gives counts, not failing lines, for break runs | deferred | follow-up (logged in the minor log)
T2-M1 | M | no test for a merge at created_at or an open bug with null createdAt | deferred | follow-up (logged in the minor log)
T3-M1 | M | design Interfaces Rework lacks the start field | fixed | design.md Rework has start
T4-M1 | M | no test with a fail, pass, fail history for since | deferred | follow-up (logged in the minor log)
T4-M2 | M | no test that an older merged bug does not mark a newer fail | deferred | follow-up (logged in the minor log)
T5-I1 | I | a non-object receipt or a throwing reader crashed the collector | fixed | one errors line and exit 0
T5-M1 | M | no test for a wrong-shape receipt or a throwing reader | fixed | four tests added with the fix
T5-I2 | I | a null event line made agentsOf throw | fixed | each consumer skips a malformed entry
T5-M2 | M | token-log with no rows array or a null row threw | fixed | fixed with T5-I2
T5-M3 | M | a string from readReceipts gives one errors line per character | deferred | follow-up (logged in the minor log)
FR-I1 | I | fixOf took the earliest merged pull request, often the plan pull request (#1858, #1985) | fixed | D3, the spec, and fixOf take the closing pull request, else the latest
FR-M1 | M | no test for the newest fail bug older than days, and the days filter | fixed | two collector tests
FR-M2 | M | header comment named only runs and failure rate | fixed | header lists all series
FR-M3 | M | scripts.md text not STE and about the state after #2114 | deferred | follow-up (logged in the minor log)
FR-M4 | M | a durationMs that is not a number gave NaN minutes with no errors line | fixed | 0 minutes and one errors line
FIN-I1 | I | the fallback took the plan pull request as the fix of an open bug | fixed | fixOf: fallback only for a bug closed as completed, at or before closed_at; D3 and the spec match
FIN-I2 | I | a part id matched the part id of other changes and counted as rework | fixed | redWindows and partsOf keep only spec file paths; one test
FIN-I3 | I | a node --test part log gave the part id in the sweep log (#2117) | fixed | testsOfPart reads the test at <file>:<line>:<col> lines; one test
FIN-M1 | M | no changeset for the #2117 fix | fixed | .changeset/2068-06-sweep-specs.md
FIN-M2 | M | scripts.md errors lines not complete | fixed | all lines listed
FIN-M3 | M | closing pattern took another repository and missed the URL form | fixed | pattern narrowed; tests for both forms
FIN-M4 | M | no ledger.md in the change folder | deferred | the finisher commits it
